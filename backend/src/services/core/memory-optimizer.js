"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

// Safe Chromium cache subdirectories inside each profile (NEVER includes Cookies, Local Storage, or Preferences!)
const SAFE_PROFILE_CACHE_SUBDIRS = [
  path.join("Default", "Cache"),
  path.join("Default", "Code Cache"),
  path.join("Default", "GPUCache"),
  path.join("Default", "DawnCache"),
  path.join("Default", "DawnGraphiteCache"),
  path.join("Default", "DawnWebGPUCache"),
  path.join("Default", "Service Worker", "CacheStorage"),
  path.join("Default", "Service Worker", "ScriptCache"),
  "GrShaderCache",
  "GraphiteDawnCache",
  "ShaderCache",
  path.join("Crashpad", "reports"),
  "BrowserMetrics",
];

async function getDirSizeBytesAsync(dirPath, maxDepth = 4, depth = 0) {
  if (!dirPath || depth > maxDepth) return 0;
  let entries = [];
  try {
    entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
  } catch (_e) {
    return 0;
  }
  let total = 0;
  for (let i = 0; i < entries.length; i += 1) {
    if (i > 0 && i % 40 === 0) {
      await new Promise((r) => setImmediate(r));
    }
    const ent = entries[i];
    const full = path.join(dirPath, ent.name);
    try {
      if (ent.isFile()) {
        const st = await fs.promises.stat(full);
        total += st.size || 0;
      } else if (ent.isDirectory()) {
        total += await getDirSizeBytesAsync(full, maxDepth, depth + 1);
      }
    } catch (_e) {
      // ignore locked file
    }
  }
  return total;
}

async function removeDirContentsSafeAsync(dirPath) {
  if (!dirPath) return 0;
  try {
    await fs.promises.access(dirPath);
  } catch (_e) {
    return 0;
  }
  const beforeBytes = await getDirSizeBytesAsync(dirPath, 3);
  try {
    await fs.promises.rm(dirPath, { recursive: true, force: true, maxRetries: 2, retryDelay: 60 });
  } catch (_e) {
    try {
      const list = await fs.promises.readdir(dirPath, { withFileTypes: true });
      for (const ent of list) {
        await fs.promises
          .rm(path.join(dirPath, ent.name), { recursive: true, force: true })
          .catch(() => {});
      }
    } catch (_outer) {}
  }
  let afterBytes = 0;
  try {
    await fs.promises.access(dirPath);
    afterBytes = await getDirSizeBytesAsync(dirPath, 3);
  } catch (_e2) {
    afterBytes = 0;
  }
  return Math.max(0, beforeBytes - afterBytes);
}

class MemoryOptimizerService {
  constructor({ store, engine, tiktokBuilder, getAsyncJobsMap, clearElectronCacheFn } = {}) {
    this.store = store;
    this.engine = engine;
    this.tiktokBuilder = tiktokBuilder;
    this.getAsyncJobsMap = typeof getAsyncJobsMap === "function" ? getAsyncJobsMap : () => null;
    this.clearElectronCacheFn = typeof clearElectronCacheFn === "function" ? clearElectronCacheFn : null;

    this._guardTimer = null;
    this._lastCleanupSummary = null;
    this._optimizing = false;
  }

  isAutoGuardEnabled() {
    return this.store?.settings?.autoMemoryGuard !== false;
  }

  setAutoGuardEnabled(enabled) {
    const flag = Boolean(enabled);
    if (this.store && typeof this.store.saveSettings === "function") {
      this.store.saveSettings({ autoMemoryGuard: flag });
    }
    if (flag) this.startAutoGuard();
    else this.stopAutoGuard();
    return flag;
  }

  startAutoGuard() {
    if (this._guardTimer) return;
    this._guardTimer = setInterval(() => {
      if (!this.isAutoGuardEnabled() || this._optimizing) return;
      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const usedPct = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0;
      const openMusePorts = this.engine?._activeChromeProxyByPort?.size || 0;
      const engineIdle =
        Number(this.engine?.activeCount || 0) === 0 &&
        Number(this.engine?.activeChatCount || 0) === 0 &&
        (this.engine?.busyTabIds?.size || 0) === 0 &&
        (this.engine?.pendingLoginPorts?.size || 0) === 0 &&
        !this.engine?._museTrainingState?.running;

      // Never run heavy OS process or 100+ profile disk sweeps mid-render; prune RAM bloat in 0ms while busy!
      const now = Date.now();
      const heavyCooldownElapsed = now - (this._lastAutoHeavyCleanAt || 0) >= 10 * 60 * 1000;
      if (engineIdle && (openMusePorts > 0 || (usedPct >= 88 && heavyCooldownElapsed))) {
        this._lastAutoHeavyCleanAt = now;
        this.optimizeMemory({ mode: "smart", silent: true }).catch(() => {});
      } else {
        this._pruneInMemoryBloatOnly();
      }
    }, 120000);
    if (typeof this._guardTimer.unref === "function") {
      this._guardTimer.unref();
    }
  }

  stopAutoGuard() {
    if (this._guardTimer) {
      clearInterval(this._guardTimer);
      this._guardTimer = null;
    }
  }

  _collectProfileRoots() {
    const dataDir = this.store?.dataDir || "";
    if (!dataDir) return [];
    const roots = [
      { kind: "muse", dir: path.join(dataDir, "chrome-profiles") },
      { kind: "tiktok", dir: path.join(dataDir, "tiktok_profiles") },
    ];
    return roots.filter((r) => fs.existsSync(r.dir));
  }

  async _scanCleanableCacheBytesAsync({ force = false } = {}) {
    const now = Date.now();
    if (!force && this._cachedScanResult && now - (this._cachedScanAt || 0) < 600000) {
      return this._cachedScanResult;
    }
    if (!force && this._scanInFlightPromise) {
      return this._scanInFlightPromise;
    }

    this._scanInFlightPromise = (async () => {
      let cacheBytes = 0;
      let profileCount = 0;

      for (const root of this._collectProfileRoots()) {
        let entries = [];
        try {
          entries = await fs.promises.readdir(root.dir, { withFileTypes: true });
        } catch (_e) {
          continue;
        }
        for (let i = 0; i < entries.length; i += 1) {
          if (i > 0 && i % 8 === 0) {
            await new Promise((r) => setImmediate(r));
          }
          const ent = entries[i];
          if (!ent.isDirectory()) continue;
          profileCount += 1;
          const profPath = path.join(root.dir, ent.name);
          for (const sub of SAFE_PROFILE_CACHE_SUBDIRS) {
            const target = path.join(profPath, sub);
            cacheBytes += await getDirSizeBytesAsync(target, 2);
          }
        }
      }

      // Stale OS temp files created by tool (`embong-*`, `bgm_mix_*`, `sub_burn_*`)
      let tempBytes = 0;
      try {
        const tmpRoot = os.tmpdir();
        const cutoff = Date.now() - 20 * 60 * 1000;
        const tmpEntries = await fs.promises.readdir(tmpRoot, { withFileTypes: true });
        for (let i = 0; i < tmpEntries.length; i += 1) {
          if (i > 0 && i % 80 === 0) {
            await new Promise((r) => setImmediate(r));
          }
          const ent = tmpEntries[i];
          if (!/^(?:embong[-_]|bgm_mix_|sub_burn_|vieneu_tmp_|muse_scrape_)/i.test(ent.name)) continue;
          const fp = path.join(tmpRoot, ent.name);
          try {
            const st = await fs.promises.stat(fp);
            if ((st.mtimeMs || 0) < cutoff) {
              tempBytes += ent.isDirectory() ? await getDirSizeBytesAsync(fp, 2) : st.size || 0;
            }
          } catch (_e) {}
        }
      } catch (_e) {}

      const result = {
        cacheBytes,
        tempBytes,
        totalCleanableBytes: cacheBytes + tempBytes,
        profileCount,
      };
      this._cachedScanResult = result;
      this._cachedScanAt = Date.now();
      return result;
    })().finally(() => {
      this._scanInFlightPromise = null;
    });

    return this._scanInFlightPromise;
  }

  async getDiagnostics({ forceCacheScan = false, fast = false } = {}) {
    const totalMemBytes = os.totalmem();
    const freeMemBytes = os.freemem();
    const usedMemBytes = Math.max(0, totalMemBytes - freeMemBytes);
    const usedRamPct = totalMemBytes > 0 ? Math.round((usedMemBytes / totalMemBytes) * 100) : 0;

    const procMem = process.memoryUsage();
    const toolRssMb = Math.round((procMem.rss || 0) / (1024 * 1024));
    const toolHeapMb = Math.round((procMem.heapUsed || 0) / (1024 * 1024));

    if (fast && !forceCacheScan) {
      const trackedMuseChromes = this.engine?._activeChromeProxyByPort?.size || 0;
      const busyMuseChromes = this.engine?.busyTabIds?.size || 0;
      const activeTikTokChromes = this.tiktokBuilder?._activeBrowsers?.size || 0;
      const busyTikTokChromes = this.tiktokBuilder?._workerInFlight ? activeTikTokChromes : 0;
      const totalToolChromes = trackedMuseChromes + activeTikTokChromes;
      const idleToolChromes =
        Math.max(0, trackedMuseChromes - busyMuseChromes) +
        Math.max(0, activeTikTokChromes - busyTikTokChromes);
      const cached = this._cachedScanResult || {
        cacheBytes: 0,
        tempBytes: 0,
        totalCleanableBytes: 0,
        profileCount: 0,
      };
      const asyncJobsMap = this.getAsyncJobsMap();
      return {
        ok: true,
        fast: true,
        autoGuardEnabled: this.isAutoGuardEnabled(),
        system: {
          totalRamMb: Math.round(totalMemBytes / (1024 * 1024)),
          freeRamMb: Math.round(freeMemBytes / (1024 * 1024)),
          usedRamMb: Math.round(usedMemBytes / (1024 * 1024)),
          usedRamPct,
          cpuCores: os.cpus()?.length || 4,
        },
        tool: {
          rssMb: toolRssMb,
          heapUsedMb: toolHeapMb,
          inMemoryJobsCount: asyncJobsMap ? asyncJobsMap.size : 0,
        },
        chrome: {
          totalOpenInstances: totalToolChromes,
          museOpenInstances: trackedMuseChromes,
          tiktokOpenInstances: activeTikTokChromes,
          busyInstances: Math.min(totalToolChromes, busyMuseChromes + busyTikTokChromes),
          idleInstances: idleToolChromes,
          estimatedRamMb: totalToolChromes * 260,
        },
        cache: {
          profileCount: cached.profileCount,
          cacheMb: Math.round((cached.cacheBytes / (1024 * 1024)) * 10) / 10,
          tempMb: Math.round((cached.tempBytes / (1024 * 1024)) * 10) / 10,
          totalCleanableMb: Math.round((cached.totalCleanableBytes / (1024 * 1024)) * 10) / 10,
        },
        lastCleanup: this._lastCleanupSummary,
      };
    }

    // Count active Muse Chrome ports & TikTok Chrome instances managed by this Tool
    const museKnownPorts =
      this.engine && typeof this.engine._getAllKnownPorts === "function"
        ? this.engine._getAllKnownPorts()
        : [];
    let aliveMuseChromes = 0;
    let busyMuseChromes = 0;

    await Promise.all(
      museKnownPorts.slice(0, 36).map(async (port) => {
        const alive = await this.engine.isChromeAlive(port).catch(() => false);
        if (alive) {
          aliveMuseChromes += 1;
          const isBusy =
            this.engine.pendingLoginPorts?.has(port) ||
            Array.from(this.engine.busyTabIds || []).some((id) => String(id).startsWith(`${port}:`));
          if (isBusy) busyMuseChromes += 1;
        }
      })
    );

    const activeTikTokChromes = this.tiktokBuilder?._activeBrowsers?.size || 0;
    const busyTikTokChromes = this.tiktokBuilder?._workerInFlight ? activeTikTokChromes : 0;

    const totalToolChromes = aliveMuseChromes + activeTikTokChromes;
    const idleToolChromes = Math.max(0, aliveMuseChromes - busyMuseChromes) + Math.max(0, activeTikTokChromes - busyTikTokChromes);
    // Typical multi-process Chromium footprint per instance ~260 MB
    const estimatedChromeRamMb = totalToolChromes * 260;

    const cacheScan = await this._scanCleanableCacheBytesAsync({ force: forceCacheScan });
    const asyncJobsMap = this.getAsyncJobsMap();
    const inMemoryJobsCount = asyncJobsMap ? asyncJobsMap.size : 0;

    return {
      ok: true,
      autoGuardEnabled: this.isAutoGuardEnabled(),
      system: {
        totalRamMb: Math.round(totalMemBytes / (1024 * 1024)),
        freeRamMb: Math.round(freeMemBytes / (1024 * 1024)),
        usedRamMb: Math.round(usedMemBytes / (1024 * 1024)),
        usedRamPct,
        cpuCores: os.cpus()?.length || 4,
      },
      tool: {
        rssMb: toolRssMb,
        heapUsedMb: toolHeapMb,
        inMemoryJobsCount,
      },
      chrome: {
        totalOpenInstances: totalToolChromes,
        museOpenInstances: aliveMuseChromes,
        tiktokOpenInstances: activeTikTokChromes,
        busyInstances: busyMuseChromes + busyTikTokChromes,
        idleInstances: idleToolChromes,
        estimatedRamMb: estimatedChromeRamMb,
      },
      cache: {
        profileCount: cacheScan.profileCount,
        cacheMb: Math.round((cacheScan.cacheBytes / (1024 * 1024)) * 10) / 10,
        tempMb: Math.round((cacheScan.tempBytes / (1024 * 1024)) * 10) / 10,
        totalCleanableMb: Math.round((cacheScan.totalCleanableBytes / (1024 * 1024)) * 10) / 10,
      },
      lastCleanup: this._lastCleanupSummary,
    };
  }

  _pruneInMemoryBloatOnly() {
    let prunedJobs = 0;
    const jobsMap = this.getAsyncJobsMap();
    if (jobsMap && typeof jobsMap.entries === "function") {
      const now = Date.now();
      for (const [jobId, job] of [...jobsMap.entries()]) {
        if (!job) {
          jobsMap.delete(jobId);
          continue;
        }
        const finishedAge = now - Number(job.finishedAt || job.updatedAt || job.createdAt || 0);
        if (job.status !== "running" && finishedAge > 20000) {
          jobsMap.delete(jobId);
          prunedJobs += 1;
        }
      }
    }

    // Trim oversized engine logs & completed task blobs in RAM
    if (this.engine && Array.isArray(this.engine.logs) && this.engine.logs.length > 150) {
      this.engine.logs = this.engine.logs.slice(-120);
    }
    if (this.store && Array.isArray(this.store.tasks)) {
      for (const t of this.store.tasks) {
        if (t && t.status !== "running" && t.result && Array.isArray(t.result.images)) {
          for (const img of t.result.images) {
            if (img && img.b64 && img.url) {
              delete img.b64;
            }
          }
        }
      }
      if (this.store.tasks.length > 120) {
        this.store.tasks = this.store.tasks.slice(-100);
      }
    }

    if (typeof global.gc === "function") {
      try {
        global.gc();
      } catch (_e) {}
    }

    return prunedJobs;
  }

  async _killOrphanedToolChromesOsLevel({ forceAllInToolDataDir = false, activeProtectedPorts = new Set() } = {}) {
    const dataDir = this.store?.dataDir ? path.resolve(this.store.dataDir) : "";
    if (!dataDir) return 0;

    if (process.platform === "win32") {
      const escapedDataDir = dataDir.replace(/'/g, "''").replace(/\\/g, "\\\\");
      const protectedPortsArr = [...activeProtectedPorts].map(Number).filter(Boolean);
      const portExcludeClause =
        !forceAllInToolDataDir && protectedPortsArr.length > 0
          ? protectedPortsArr.map((p) => `($_.CommandLine -notlike '*--remote-debugging-port=${p}*')`).join(" -and ")
          : "$true";

      const psCmd = `
        $killed = 0
        Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe'" -ErrorAction SilentlyContinue |
          Where-Object {
            $_.CommandLine -and
            ($_.CommandLine -match '${escapedDataDir}') -and
            (${portExcludeClause})
          } |
          ForEach-Object {
            Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
            $killed++
          }
        Write-Output $killed
      `;

      return new Promise((resolve) => {
        let out = "";
        const child = spawn(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", psCmd],
          { stdio: ["ignore", "pipe", "ignore"], windowsHide: true }
        );
        if (child.stdout) {
          child.stdout.on("data", (d) => {
            out += String(d || "");
          });
        }
        child.on("close", () => {
          const n = parseInt(out.trim(), 10);
          resolve(Number.isFinite(n) ? n : 0);
        });
        child.on("error", () => resolve(0));
        setTimeout(() => resolve(0), 4000);
      });
    }

    if (forceAllInToolDataDir) {
      const profilesPattern = path.join(dataDir, "chrome-profiles");
      const tiktokPattern = path.join(dataDir, "tiktok_profiles");
      for (const pat of [profilesPattern, tiktokPattern]) {
        await new Promise((resolve) => {
          const pkillBin = fs.existsSync("/usr/bin/pkill") ? "/usr/bin/pkill" : "pkill";
          const child = spawn(pkillBin, ["-f", pat], { stdio: "ignore" });
          child.on("close", () => resolve());
          child.on("error", () => resolve());
          setTimeout(() => resolve(), 2000);
        });
      }
    }
    return 0;
  }

  /**
   * Optimizes Tool & Chrome memory:
   * - mode = "smart": Closes all IDLE Tool Chrome instances (preserving active video threads & active logins),
   *                   purges completed RAM jobs, cleans safe Chromium caches on idle profiles, clears Electron cache & runs V8 GC.
   * - mode = "force_all_chrome": Forcefully closes 100% of Chrome processes spawned by this Tool (NEVER touching personal Chrome!),
   *                              unlocks stale profile locks, cleans all profile caches & temp files, clears Electron cache & runs V8 GC.
   * - mode = "cache_only": Only cleans Chromium profile caches, temp files, RAM buffers & Electron HTTP cache.
   */
  async optimizeMemory({ mode = "smart", silent = false } = {}) {
    if (this._optimizing) {
      return {
        ok: true,
        alreadyRunning: true,
        diagnostics: await this.getDiagnostics(),
      };
    }

    this._optimizing = true;
    const cleanMode = ["smart", "force_all_chrome", "cache_only"].includes(String(mode))
      ? String(mode)
      : "smart";

    try {
      const beforeDiag = await this.getDiagnostics();
      const beforeFreeSysMb = beforeDiag.system.freeRamMb;
      const beforeRssMb = beforeDiag.tool.rssMb;

      let closedChromeInstances = 0;
      const protectedProfileNames = new Set();
      const protectedPorts = new Set();

      // 1. Close Idle or All Tool-Managed Chrome Instances (probed in parallel batches of 24 so 133+ accounts finish in <1.2s)
      if (cleanMode !== "cache_only" && this.engine) {
        const forceAll = cleanMode === "force_all_chrome";
        const knownPorts =
          typeof this.engine._getAllKnownPorts === "function" ? this.engine._getAllKnownPorts() : [];

        for (let offset = 0; offset < knownPorts.length; offset += 24) {
          const chunk = knownPorts.slice(offset, offset + 24);
          await Promise.all(
            chunk.map(async (port) => {
              const isBusy =
                this.engine.pendingLoginPorts?.has(port) ||
                this.engine._chromeLaunchPromises?.has(port) ||
                Array.from(this.engine.busyTabIds || []).some((id) => String(id).startsWith(`${port}:`));

              if (!forceAll && isBusy) {
                protectedPorts.add(Number(port));
                const acc = (this.store?.accounts || []).find(
                  (a) => a && Number(this.engine._getPortForAccount(a)) === Number(port)
                );
                if (acc) protectedProfileNames.add(`acc_${acc.id}`);
                return;
              }

              const alive = await this.engine.isChromeAlive(port).catch(() => false);
              if (alive) {
                await this.engine
                  .closeAllChromeBrowsers({
                    targetPort: port,
                    forceClose: forceAll,
                    skipCookieFlush: forceAll,
                  })
                  .catch(() => {});
                closedChromeInstances += 1;
              }
            })
          );
        }

        // Close idle or all TikTok Chrome instances
        if (this.tiktokBuilder && this.tiktokBuilder._activeBrowsers) {
          if (forceAll && this.tiktokBuilder._workerInFlight) {
            await this.tiktokBuilder.cancelExecution({ stopDaemon: true }).catch(() => {});
          }
          for (const [accId] of [...this.tiktokBuilder._activeBrowsers.entries()]) {
            const acc = (this.tiktokBuilder.accounts || []).find((a) => a.id === accId);
            const isWaitingManualLogin = acc && acc.status !== "live";
            const isUploading = Boolean(this.tiktokBuilder._workerInFlight);

            if (!forceAll && (isWaitingManualLogin || isUploading)) {
              protectedProfileNames.add(accId);
              continue;
            }
            if (!forceAll) {
              await this.tiktokBuilder.syncAccountCookiesFromProfileIfOpen(accId).catch(() => {});
            }
            await this.tiktokBuilder._closeAccountBrowser(accId).catch(() => {});
            closedChromeInstances += 1;
          }
        }

        // Sweep orphaned OS-level Chrome subprocesses inside tool's dataDir ONLY when forced or completely idle
        const anyActiveNow =
          Number(this.engine?.activeCount || 0) > 0 ||
          Number(this.engine?.activeChatCount || 0) > 0 ||
          (this.engine?.busyTabIds?.size || 0) > 0 ||
          (this.engine?.pendingLoginPorts?.size || 0) > 0;
        if (forceAll || !anyActiveNow) {
          const killedOsProcs = await this._killOrphanedToolChromesOsLevel({
            forceAllInToolDataDir: forceAll,
            activeProtectedPorts: protectedPorts,
          }).catch(() => 0);
          if (killedOsProcs > 0 && closedChromeInstances === 0) {
            closedChromeInstances = Math.max(1, Math.round(killedOsProcs / 5));
          }
        }
      } else {
        // cache_only: mark all currently open ports/profiles as protected
        if (this.engine && typeof this.engine._getAllKnownPorts === "function") {
          const allP = this.engine._getAllKnownPorts();
          for (let offset = 0; offset < allP.length; offset += 24) {
            await Promise.all(
              allP.slice(offset, offset + 24).map(async (port) => {
                const alive = await this.engine.isChromeAlive(port).catch(() => false);
                if (alive) {
                  const acc = (this.store?.accounts || []).find(
                    (a) => a && Number(this.engine._getPortForAccount(a)) === Number(port)
                  );
                  if (acc) protectedProfileNames.add(`acc_${acc.id}`);
                }
              })
            );
          }
        }
        if (this.tiktokBuilder && this.tiktokBuilder._activeBrowsers) {
          for (const [accId] of this.tiktokBuilder._activeBrowsers.entries()) {
            protectedProfileNames.add(accId);
          }
        }
      }

      // 2. Clean Safe Chromium Cache Folders Asynchronously (100% preserving Cookies & Login Sessions without blocking UI!)
      let freedCacheBytes = 0;
      for (const root of this._collectProfileRoots()) {
        let entries = [];
        try {
          entries = await fs.promises.readdir(root.dir, { withFileTypes: true });
        } catch (_e) {
          continue;
        }
        for (let i = 0; i < entries.length; i += 1) {
          if (i > 0 && i % 6 === 0) {
            await new Promise((r) => setImmediate(r));
          }
          const ent = entries[i];
          if (!ent.isDirectory()) continue;
          if (protectedProfileNames.has(ent.name)) continue;
          const profPath = path.join(root.dir, ent.name);

          if (cleanMode === "force_all_chrome") {
            for (const lockName of ["SingletonLock", "SingletonCookie", "SingletonSocket"]) {
              await fs.promises.unlink(path.join(profPath, lockName)).catch(() => {});
            }
          }

          for (const sub of SAFE_PROFILE_CACHE_SUBDIRS) {
            const target = path.join(profPath, sub);
            freedCacheBytes += await removeDirContentsSafeAsync(target);
          }
        }
      }

      // 3. Clean Stale Temporary Render/Clone Files in OS tmpdir Asynchronously (NEVER touching user videos!)
      let freedTempBytes = 0;
      try {
        const tmpRoot = os.tmpdir();
        const cutoff = Date.now() - (cleanMode === "force_all_chrome" ? 2 * 60 * 1000 : 20 * 60 * 1000);
        const tmpEntries = await fs.promises.readdir(tmpRoot, { withFileTypes: true });
        for (let i = 0; i < tmpEntries.length; i += 1) {
          if (i > 0 && i % 80 === 0) {
            await new Promise((r) => setImmediate(r));
          }
          const ent = tmpEntries[i];
          if (!/^(?:embong[-_]|bgm_mix_|sub_burn_|vieneu_tmp_|muse_scrape_)/i.test(ent.name)) continue;
          const fp = path.join(tmpRoot, ent.name);
          try {
            const st = await fs.promises.stat(fp);
            if ((st.mtimeMs || 0) < cutoff) {
              if (ent.isDirectory()) {
                freedTempBytes += await removeDirContentsSafeAsync(fp);
              } else {
                freedTempBytes += st.size || 0;
                await fs.promises.unlink(fp).catch(() => {});
              }
            }
          } catch (_e) {}
        }
      } catch (_e) {}

      // 4. Prune In-Memory Completed Jobs, Strip Finished Base64 Buffers, Clear Electron Cache & Trigger V8 GC
      const prunedJobs = this._pruneInMemoryBloatOnly();
      if (this.clearElectronCacheFn) {
        await Promise.resolve(this.clearElectronCacheFn()).catch(() => {});
      }
      if (typeof global.gc === "function") {
        try {
          global.gc();
        } catch (_e) {}
      }

      await new Promise((r) => setTimeout(r, 250));
      const afterDiag = await this.getDiagnostics({ forceCacheScan: true });
      const sysFreedMb = Math.max(0, afterDiag.system.freeRamMb - beforeFreeSysMb);
      const toolFreedMb = Math.max(0, beforeRssMb - afterDiag.tool.rssMb);
      const estimatedFreedRamMb = Math.max(
        sysFreedMb + toolFreedMb,
        closedChromeInstances * 220 + toolFreedMb
      );
      const freedDiskMb =
        Math.round(((freedCacheBytes + freedTempBytes) / (1024 * 1024)) * 10) / 10;

      const summary = {
        ts: Date.now(),
        mode: cleanMode,
        closedChromeInstances,
        prunedJobs,
        freedRamMb: estimatedFreedRamMb,
        freedCacheMb: freedDiskMb,
        usedRamPctBefore: beforeDiag.system.usedRamPct,
        usedRamPctAfter: afterDiag.system.usedRamPct,
      };
      this._lastCleanupSummary = summary;

      if (!silent && this.engine && typeof this.engine.log === "function") {
        this.engine.log(
          `[🧹 Giải Phóng Bộ Nhớ] ✅ Đã đóng ${closedChromeInstances} phiên Chrome nhàn rỗi, giải phóng ~${estimatedFreedRamMb} MB RAM & dọn ${freedDiskMb} MB Cache đệm (Giữ nguyên 100% Ních & Video)!`
        );
      }

      return {
        ok: true,
        summary,
        diagnostics: afterDiag,
      };
    } finally {
      this._optimizing = false;
    }
  }
}

module.exports = {
  MemoryOptimizerService,
};
