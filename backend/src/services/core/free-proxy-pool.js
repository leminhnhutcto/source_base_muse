"use strict";

const fs = require("fs");
const path = require("path");
const { countryCodeToFlag } = require("./proxy-bridge");
const { XrayTunnelManager, parseXrayUri, fetchTextWithCdnFallback } = require("./xray-tunnel");

const AUTO_PROXY_TOKEN = "AUTO_US_CA";
const SUPPORTED_PROXY_COUNTRIES = ["US", "CA", "MX", "SG"];
const SUPPORTED_COUNTRY_SET = new Set(SUPPORTED_PROXY_COUNTRIES);
const HPROXY_RAW_BASE = "https://raw.githubusercontent.com/hproxy-com/free-proxy-list/main";
const HPROXY_REPO_URL =
  "Hệ thống Multi-Cloud 40+ Nguồn Kênh Mã Hóa & Proxy Uy Tín (Mỹ · Canada · Mexico · Singapore)";
const STATE_SCHEMA_VERSION = 7;
const TLS_FRIENDLY_PORTS = new Set([443, 8443, 2053, 2083, 2087, 2096]);

const CLOUD_ASN_REGEX =
  /amazon|aws|zscaler|digitalocean|microsoft|azure|google\s*cloud|oracle|linode|akamai\s*connected|vultr|choopa|constant\s*company|performive|total\s*server|packetexchange|reliablesite|leaseweb|ovh|hetzner|contabo|datacamp|m247|tzulo|psychz|colocrossing|quadranet|frantech|buyvm|light\s*node|velocihost|itglobal|alva\s*hosting|hostinger|hostwinds|ionos|kamatera|upcloud|scaleway|latitude\.sh|zenlayer|sharktech|multacom|hivelocity|clouvider|terraswitch|datacenter|vps|cloud\s*hosting/i;

function isCloudOrHostingProvider(isp = "", org = "", asText = "", hostingFlag = false) {
  if (hostingFlag) return true;
  return CLOUD_ASN_REGEX.test(`${isp || ""} ${org || ""} ${asText || ""}`);
}

function pickPreferredScheme(protocols = []) {
  const list = Array.isArray(protocols) ? protocols.map((x) => String(x).toLowerCase()) : [];
  if (list.includes("vless")) return "vless";
  if (list.includes("trojan")) return "trojan";
  if (list.includes("vmess")) return "vmess";
  if (list.includes("ss")) return "ss";
  if (list.includes("socks5")) return "socks5";
  // Note: in public proxy lists, "https" means HTTP proxy supporting CONNECT to :443 (http://ip:port)
  if (list.includes("https")) return "http";
  if (list.includes("socks4")) return "socks4";
  return "http";
}

function rankProtocols(protocols = []) {
  const list = Array.isArray(protocols) ? protocols : [];
  if (list.includes("vless") || list.includes("trojan")) return -3;
  if (list.includes("vmess")) return -2;
  if (list.includes("socks5")) return -1;
  if (list.includes("ss")) return 0;
  if (list.includes("https")) return 1;
  if (list.includes("socks4")) return 2;
  return 3;
}

function extractItemPort(item) {
  const rawAddr = String(item?.addr || "").split("#")[0];
  const idx = rawAddr.lastIndexOf(":");
  if (idx <= 0) return 443;
  const p = Number(rawAddr.slice(idx + 1));
  return Number.isFinite(p) && p > 0 ? p : 443;
}

/**
 * Composite stability + speed score (lower = faster & more stable for Muse WebSocket + Video rendering).
 * Strongly favors verified US/CA VLESS/Trojan/VMess TLS-443 channels with low EMA latency and zero ECONNRESET,
 * while pushing congested or high-port Shadowsocks (`ss://...:19999`) to last-resort fallback.
 */
function computeProxyQualityScore(item) {
  if (!item) return 99999;
  const effLat = Number(item.emaLatencyMs || item.latencyMs || item.repoLatencyMs || 1500);
  const port = extractItemPort(item);
  const isTlsPort = TLS_FRIENDLY_PORTS.has(port);
  const protos = Array.isArray(item.protocols) ? item.protocols : [];
  const scheme = String(item.activeScheme || protos[0] || "").toLowerCase();

  let protoAdj = 0;
  if (scheme === "vless" || scheme === "trojan" || protos.includes("vless") || protos.includes("trojan")) {
    protoAdj = isTlsPort ? -240 : -90;
  } else if (scheme === "vmess" || protos.includes("vmess")) {
    protoAdj = isTlsPort ? -160 : -60;
  } else if (scheme === "ss" || protos.includes("ss")) {
    protoAdj = port === 443 ? 130 : 420;
  } else if (scheme === "socks5" || protos.includes("socks5")) {
    protoAdj = -20;
  }

  const museBonus = item.museAssignedVerified ? -160 : 0;
  const exitBonus = item.verifiedExitUsCa ? -80 : 0;
  const stabilityBonus = -Math.min(120, Number(item.successCount || 0) * 15);
  const faultPenalty =
    Number(item.failStreak || 0) * 450 + Number(item.resetCount || 0) * 500;

  return effLat + protoAdj + museBonus + exitBonus + stabilityBonus + faultPenalty;
}

/**
 * Interleaves proxy items across distinct /16 subnets so concurrent checks never hammer the same host/subnet at once.
 */
function spreadBySubnet(sortedList) {
  const buckets = new Map();
  for (const item of sortedList) {
    const octs = String(item.addr || "").split(".");
    const subnetKey = octs.length >= 2 ? `${octs[0]}.${octs[1]}` : item.addr;
    if (!buckets.has(subnetKey)) buckets.set(subnetKey, []);
    buckets.get(subnetKey).push(item);
  }
  const result = [];
  const queues = Array.from(buckets.values());
  let added = true;
  let depth = 0;
  while (added) {
    added = false;
    for (const q of queues) {
      if (depth < q.length) {
        result.push(q[depth]);
        added = true;
      }
    }
    depth += 1;
  }
  return result;
}

function buildCandidateUrlsForItem(item) {
  if (item.isEncryptedTunnel && item.rawUri) {
    return [item.rawUri];
  }
  const protos = Array.isArray(item.protocols) && item.protocols.length ? item.protocols : ["http"];
  const urls = [];
  const add = (scheme) => {
    const u = `${scheme}://${item.addr}`;
    if (!urls.includes(u)) urls.push(u);
  };
  if (item.activeScheme) add(item.activeScheme);
  if (protos.includes("socks5")) add("socks5");
  if (protos.includes("https") || protos.includes("http")) add("http");
  if (protos.includes("socks4")) add("socks4");
  return urls;
}

class FreeProxyPool {
  constructor({ rootDir, dataDir, store, proxyManager, onLog = null }) {
    this.rootDir = rootDir || path.resolve(__dirname, "..");
    this.dataDir = dataDir;
    this.store = store;
    this.proxyManager = proxyManager;
    this.onLog = typeof onLog === "function" ? onLog : () => {};

    this.xraySeedFile = fs.existsSync(path.join(__dirname, "data", "xray-us-ca-seed.json"))
      ? path.join(__dirname, "data", "xray-us-ca-seed.json")
      : path.join(this.rootDir, "src", "data", "xray-us-ca-seed.json");
    this.seedFile = fs.existsSync(path.join(__dirname, "data", "hproxy-us-ca-seed.json"))
      ? path.join(__dirname, "data", "hproxy-us-ca-seed.json")
      : path.join(this.rootDir, "src", "data", "hproxy-us-ca-seed.json");
    this.stateFile = path.join(this.dataDir, "free-proxy-pool.json");
    this.xrayTunnel = new XrayTunnelManager({
      rootDir: this.rootDir,
      dataDir: this.dataDir,
      onLog: this.onLog,
    });
    if (this.proxyManager && typeof this.proxyManager.setXrayTunnel === "function") {
      this.proxyManager.setXrayTunnel(this.xrayTunnel);
    }

    this.itemsMap = new Map(); // addr ("ip:port") -> item
    this.lastSyncedAt = 0;
    this.syncing = false;

    this.portAssignments = new Map(); // port -> addr
    this._rrCursor = 0;

    this.checkJob = {
      running: false,
      stopRequested: false,
      scope: "",
      totalTarget: 0,
      checked: 0,
      liveFound: 0,
      deadFound: 0,
      startedAt: 0,
      finishedAt: 0,
    };

    this._warmPromise = null;
    this._replenishTimer = null;
    this._saveTimer = null;
    this._poisonedCookieAccountIds = new Set();
    this._verifiedHealthyCookieAccountId = "";
    this._unconfirmedUnavailableStreak = 0;

    this._loadInitialPool();
  }

  log(msg, level = "info") {
    try {
      this.onLog(msg, level);
    } catch (_e) {
      // ignore
    }
  }

  _loadInitialPool() {
    // 0. Load high-speed encrypted VLESS / Trojan TLS 443 US & Canada tunnels FIRST (Priority #1 — verified for Muse Video!)
    try {
      if (fs.existsSync(this.xraySeedFile)) {
        const xSeed = JSON.parse(fs.readFileSync(this.xraySeedFile, "utf-8"));
        if (xSeed.updatedAt) this.lastSyncedAt = Math.max(this.lastSyncedAt, Number(xSeed.updatedAt) || 0);
        for (const node of xSeed.usCaNodes || []) {
          if (!node || !node.uri) continue;
          const parsed = parseXrayUri(node.uri);
          if (!parsed) continue;
          const rawCc = String(node.country || "US").toUpperCase();
          const country = SUPPORTED_COUNTRY_SET.has(rawCc) ? rawCc : "US";
          const displayAddr = `${parsed.proto}://${node.exitIp || parsed.host}:${parsed.port}`;
          this.itemsMap.set(parsed.addr, {
            key: parsed.addr,
            addr: parsed.addr,
            displayAddr,
            rawUri: parsed.rawUri,
            isEncryptedTunnel: true,
            country,
            flag: countryCodeToFlag(country),
            city: node.city || "",
            isp: `⚡ Kênh ${parsed.proto.toUpperCase()} TLS${node.isp ? ` · ${node.isp}` : ""}`,
            isDatacenter: false,
            protocols: [parsed.proto],
            activeScheme: parsed.proto,
            proxyUrl: parsed.rawUri,
            repoAlive: true,
            repoLatencyMs: Number(node.latencyMs || 1400),
            uptimePct: 100,
            status: "untested",
            latencyMs: 0,
            lastCheckedAt: 0,
            lastError: "",
            failStreak: 0,
            successCount: 0,
          });
        }
      }
    } catch (_xErr) {
      // ignore xray seed parse error
    }

    // 1. Load bundled US & Canada SOCKS/HTTP seed backups
    try {
      if (fs.existsSync(this.seedFile)) {
        const seed = JSON.parse(fs.readFileSync(this.seedFile, "utf-8"));
        if (seed.syncedAt) this.lastSyncedAt = Number(seed.syncedAt) || 0;
        for (const raw of seed.items || []) {
          if (!raw || !raw.p) continue;
          const rawCc = String(raw.c || "US").toUpperCase();
          const country = SUPPORTED_COUNTRY_SET.has(rawCc) ? rawCc : "US";
          const protocols = Array.isArray(raw.protos) && raw.protos.length ? raw.protos : ["http"];
          const activeScheme = pickPreferredScheme(protocols);
          this.itemsMap.set(raw.p, {
            key: raw.p,
            addr: raw.p,
            country,
            flag: countryCodeToFlag(country),
            city: raw.city || "",
            isp: raw.isp || "",
            isDatacenter: Boolean(raw.dc),
            protocols,
            activeScheme,
            proxyUrl: `${activeScheme}://${raw.p}`,
            repoAlive: Boolean(raw.a),
            repoLatencyMs: Number(raw.ms || 9999),
            uptimePct: Number(raw.up || 0),
            status: "untested", // "live" | "die" | "untested"
            latencyMs: 0,
            lastCheckedAt: 0,
            lastError: "",
            failStreak: 0,
            successCount: 0,
          });
        }
      }
    } catch (_err) {
      // ignore seed parse error
    }

    // 2. Merge persisted runtime state (accept v7 verified exit-geo state; migrate v6 candidate pool while resetting unverified live tunnels!)
    try {
      if (fs.existsSync(this.stateFile)) {
        const saved = JSON.parse(fs.readFileSync(this.stateFile, "utf-8"));
        const savedSchema = Number(saved.schemaVersion || 0);
        if (savedSchema === STATE_SCHEMA_VERSION || savedSchema === 6) {
          const isLegacyV6 = savedSchema === 6;
          if (saved.lastSyncedAt && saved.lastSyncedAt > this.lastSyncedAt) {
            this.lastSyncedAt = saved.lastSyncedAt;
          }
          for (const st of saved.items || []) {
            if (!st || !st.addr) continue;
            const existing = this.itemsMap.get(st.addr);
            if (existing) {
              if (Array.isArray(st.protocols) && st.protocols.length) {
                existing.protocols = Array.from(new Set([...existing.protocols, ...st.protocols]));
              }
              if (st.activeScheme && !existing.isEncryptedTunnel) {
                existing.activeScheme = st.activeScheme;
                existing.proxyUrl = `${st.activeScheme}://${existing.addr}`;
              } else if (existing.isEncryptedTunnel && existing.rawUri) {
                existing.proxyUrl = existing.rawUri;
              }
              if (st.repoAlive !== undefined) existing.repoAlive = Boolean(st.repoAlive);
              if (st.isDatacenter !== undefined) existing.isDatacenter = Boolean(st.isDatacenter);
              if (st.isp) existing.isp = st.isp;
              if (st.city) existing.city = st.city;
              if (st.status === "live" || st.status === "die") {
                const ageMs = Date.now() - Number(st.lastCheckedAt || 0);
                if (
                  st.status === "live" &&
                  (isLegacyV6 || ageMs > 45 * 60 * 1000 || existing.isDatacenter)
                ) {
                  existing.status = "untested";
                } else {
                  existing.status = st.status;
                }
                existing.latencyMs = Number(st.latencyMs || 0);
                existing.emaLatencyMs = Number(st.emaLatencyMs || st.latencyMs || 0);
                existing.museAssignedVerified = !isLegacyV6 && Boolean(st.museAssignedVerified);
                existing.verifiedExitUsCa = !isLegacyV6 && Boolean(st.verifiedExitUsCa);
                existing.resetCount = Number(st.resetCount || 0);
                existing.lastCheckedAt = Number(st.lastCheckedAt || 0);
                existing.lastError = String(st.lastError || "");
                existing.failStreak = Number(st.failStreak || 0);
                existing.successCount = Number(st.successCount || 0);
              }
            } else if (SUPPORTED_COUNTRY_SET.has(String(st.country || "").toUpperCase())) {
              const parsedX = st.rawUri ? parseXrayUri(st.rawUri) : null;
              const protocols =
                Array.isArray(st.protocols) && st.protocols.length
                  ? st.protocols
                  : parsedX
                  ? [parsedX.proto]
                  : ["http"];
              const activeScheme = st.activeScheme || pickPreferredScheme(protocols);
              const restoredStatus = st.isDatacenter
                ? "die"
                : isLegacyV6 && st.status === "live"
                ? "untested"
                : st.status || "untested";
              this.itemsMap.set(st.addr, {
                key: st.addr,
                addr: st.addr,
                displayAddr: st.displayAddr || undefined,
                rawUri: st.rawUri || undefined,
                isEncryptedTunnel: Boolean(st.isEncryptedTunnel || parsedX),
                country: st.country,
                flag: countryCodeToFlag(st.country),
                city: st.city || "",
                isp: st.isp || "",
                isDatacenter: Boolean(st.isDatacenter),
                protocols,
                activeScheme,
                proxyUrl: st.rawUri || `${activeScheme}://${st.addr}`,
                repoAlive: Boolean(st.repoAlive),
                repoLatencyMs: Number(st.repoLatencyMs || 9999),
                uptimePct: Number(st.uptimePct || 0),
                status: restoredStatus,
                latencyMs: Number(st.latencyMs || 0),
                emaLatencyMs: Number(st.emaLatencyMs || st.latencyMs || 0),
                museAssignedVerified: !isLegacyV6 && Boolean(st.museAssignedVerified),
                verifiedExitUsCa: !isLegacyV6 && Boolean(st.verifiedExitUsCa),
                resetCount: Number(st.resetCount || 0),
                lastCheckedAt: Number(st.lastCheckedAt || 0),
                lastError: String(st.lastError || ""),
                failStreak: Number(st.failStreak || 0),
                successCount: Number(st.successCount || 0),
              });
            }
          }
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  invalidateCaches() {
    this._assignablePoolCache = null;
    this._assignablePoolCacheAt = 0;
    this._statsCache = null;
    this._statsCacheAt = 0;
  }

  _scheduleSave() {
    this.invalidateCaches();
    if (this._shuttingDown) return;
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      if (!this._shuttingDown) {
        this.saveNow({ asyncWrite: true });
      }
    }, 1800);
    if (typeof this._saveTimer.unref === "function") {
      this._saveTimer.unref();
    }
  }

  shutdown() {
    this._shuttingDown = true;
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this.stopAutoReplenishLoop();
    if (typeof this.stopBatchCheck === "function") {
      this.stopBatchCheck();
    }
    if (this.xrayTunnel && typeof this.xrayTunnel.closeAll === "function") {
      this.xrayTunnel.closeAll();
    }
  }

  saveNow({ asyncWrite = false } = {}) {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    try {
      // Persist checked items + repoAlive items compactly (capped to 1800 items so JSON stays tiny & fast)
      const compactItems = [];
      for (const item of this.itemsMap.values()) {
        if (item.status !== "untested" || item.repoAlive) {
          compactItems.push({
            addr: item.addr,
            displayAddr: item.displayAddr || undefined,
            rawUri: item.rawUri || undefined,
            isEncryptedTunnel: item.isEncryptedTunnel ? 1 : undefined,
            country: item.country,
            city: item.city || undefined,
            isp: item.isp || undefined,
            isDatacenter: item.isDatacenter ? 1 : 0,
            protocols: item.protocols,
            activeScheme: item.activeScheme,
            repoAlive: item.repoAlive ? 1 : 0,
            repoLatencyMs: item.repoLatencyMs,
            status: item.status,
            latencyMs: item.latencyMs,
            emaLatencyMs: item.emaLatencyMs || item.latencyMs || undefined,
            museAssignedVerified: item.museAssignedVerified ? 1 : undefined,
            verifiedExitUsCa: item.verifiedExitUsCa ? 1 : undefined,
            resetCount: item.resetCount || undefined,
            lastCheckedAt: item.lastCheckedAt,
            lastError: item.lastError ? item.lastError.slice(0, 90) : undefined,
            failStreak: item.failStreak || 0,
            successCount: item.successCount || 0,
          });
          if (compactItems.length >= 1800) break;
        }
      }
      const payload = JSON.stringify({
        schemaVersion: STATE_SCHEMA_VERSION,
        lastSyncedAt: this.lastSyncedAt,
        items: compactItems,
      });
      if (asyncWrite) {
        fs.promises.writeFile(this.stateFile, payload, "utf-8").catch(() => {});
      } else {
        fs.writeFileSync(this.stateFile, payload, "utf-8");
      }
    } catch (_err) {
      // ignore
    }
  }

  getAllowedCountries() {
    const raw = String(this.store?.settings?.freeProxyCountries || "US,CA").toUpperCase();
    const list = [];
    for (const cc of SUPPORTED_PROXY_COUNTRIES) {
      if (raw.includes(cc)) list.push(cc);
    }
    return list.length ? list : [...SUPPORTED_PROXY_COUNTRIES];
  }

  isPoolActiveInSystem() {
    if (this.store?.settings?.useFreeProxyPool) return true;
    return (this.store?.accounts || []).some(
      (a) => String(a.proxy || "").trim().toUpperCase() === AUTO_PROXY_TOKEN
    );
  }

  async autoHealAllAccounts() {
    if (!this.isPoolActiveInSystem() || this._autoHealingAccounts) return;
    this._autoHealingAccounts = true;
    try {
      const accounts = this.store?.accounts || [];
      const targetWarm = Math.min(14, Math.max(6, Math.min(12, accounts.length || 6)));
      await this.ensureWarmLiveProxies(targetWarm, 7500);
      let accountsUpdated = false;
      let refreshedCount = 0;
      for (const acc of accounts) {
        if (!acc || acc.status === "die" || acc.status === "disabled" || acc.confirmed_dead) continue;
        const rawP = String(acc.proxy || "").trim().toUpperCase();
        if (rawP === "DIRECT" || (rawP && rawP !== AUTO_PROXY_TOKEN)) continue;
        const port = Number(acc.cdp_port || 9225);
        if (refreshedCount < 4) {
          const curAddr = this.portAssignments.get(port);
          const curItem = curAddr ? this.itemsMap.get(curAddr) : null;
          const isStaleOrDead =
            !curItem ||
            curItem.status !== "live" ||
            curItem.failStreak > 0 ||
            Date.now() - Number(curItem.lastCheckedAt || 0) > 8 * 60 * 1000;
          if (isStaleOrDead) {
            refreshedCount += 1;
            await this.ensureVerifiedLiveProxyForPort(port, { maxAgeMs: 8 * 60 * 1000 }).catch(
              () => null
            );
          }
        }
        if (
          acc.last_error &&
          /proxy|datacenter|something went wrong|status=unavailable|chặn quốc gia/i.test(
            String(acc.last_error)
          )
        ) {
          acc.last_error = "";
          accountsUpdated = true;
        }
      }
      if (accountsUpdated && this.store && typeof this.store._saveAccounts === "function") {
        this.store._saveAccounts();
      }
    } catch (_err) {
      // ignore background heal error
    } finally {
      this._autoHealingAccounts = false;
    }
  }

  startAutoReplenishLoop() {
    if (this._replenishTimer) return;
    this._bootHealTimer = setTimeout(() => {
      this._bootHealTimer = null;
      if (this.isPoolActiveInSystem()) {
        this.autoHealAllAccounts().catch(() => {});
      }
    }, 2500);
    if (typeof this._bootHealTimer.unref === "function") {
      this._bootHealTimer.unref();
    }

    this._replenishTimer = setInterval(() => {
      if (!this.isPoolActiveInSystem()) return;
      // Refresh Cloud proxy feeds if older than 30 minutes
      if (Date.now() - this.lastSyncedAt > 30 * 60 * 1000 && !this.syncing) {
        this.syncFromCloudSources().catch(() => {});
      }
      // Keep verified LIVE proxies warm without spamming heavy Xray/TLS probes when pool is already healthy!
      const liveNow = this.getLiveItems().length;
      if (liveNow < 8 && !this.checkJob.running) {
        this.ensureWarmLiveProxies(10, 10000).catch(() => {});
        this.autoHealAllAccounts().catch(() => {});
      }
    }, 240 * 1000);
    if (typeof this._replenishTimer.unref === "function") {
      this._replenishTimer.unref();
    }
  }

  stopAutoReplenishLoop() {
    if (this._bootHealTimer) {
      clearTimeout(this._bootHealTimer);
      this._bootHealTimer = null;
    }
    if (this._replenishTimer) {
      clearInterval(this._replenishTimer);
      this._replenishTimer = null;
    }
    this.stopBatchCheck();
    if (this.xrayTunnel) {
      this.xrayTunnel.closeAll();
    }
    this.saveNow();
  }

  /**
   * Syncs latest US & Canada encrypted channels (VLESS/VMess/Trojan/Shadowsocks)
   * + multi-source US/CA SOCKS5/HTTP proxies from 30+ Cloud feeds.
   */
  async syncFromCloudSources() {
    if (this.syncing) return this.getStats();
    this.syncing = true;
    try {
      const fetchText = async (url, timeoutMs = 11000) => {
        const txt = await fetchTextWithCdnFallback(url, timeoutMs);
        if (!txt) throw new Error("Empty response");
        return txt;
      };

      const fetchJsonSafe = async (url, timeoutMs = 11000) => {
        try {
          const txt = await fetchText(url, timeoutMs);
          return JSON.parse(txt);
        } catch (_e) {
          return null;
        }
      };

      const upsertPlainProxy = ({
        addr,
        country,
        protocols = ["http"],
        city = "",
        isp = "",
        isDatacenter = undefined,
        repoAlive = false,
        latencyMs = 9999,
        uptimePct = 0,
      }) => {
        const cleanAddr = String(addr || "").trim();
        if (!/^\d+\.\d+\.\d+\.\d+:\d+$/.test(cleanAddr)) return 0;
        const cc = String(country || "").toUpperCase();
        if (!SUPPORTED_COUNTRY_SET.has(cc)) return 0;
        const cleanProtos = (Array.isArray(protocols) ? protocols : [protocols])
          .map((p) => String(p || "").toLowerCase().trim())
          .filter((p) => ["socks5", "socks4", "https", "http"].includes(p));
        const finalProtos = cleanProtos.length ? cleanProtos : ["http"];

        const existing = this.itemsMap.get(cleanAddr);
        if (existing) {
          if (existing.isEncryptedTunnel) return 0;
          if (repoAlive) existing.repoAlive = true;
          existing.protocols = Array.from(new Set([...existing.protocols, ...finalProtos]));
          if (existing.status !== "live") {
            existing.activeScheme = pickPreferredScheme(existing.protocols);
            existing.proxyUrl = `${existing.activeScheme}://${cleanAddr}`;
          }
          if (city && !existing.city) existing.city = String(city).slice(0, 36);
          if (isp && !existing.isp) existing.isp = String(isp).slice(0, 40);
          if (isDatacenter !== undefined && existing.isDatacenter === undefined) {
            existing.isDatacenter = Boolean(isDatacenter);
          }
          if (latencyMs && latencyMs < existing.repoLatencyMs) {
            existing.repoLatencyMs = Number(latencyMs);
          }
          return 0;
        }

        const activeScheme = pickPreferredScheme(finalProtos);
        this.itemsMap.set(cleanAddr, {
          key: cleanAddr,
          addr: cleanAddr,
          country: cc,
          flag: countryCodeToFlag(cc),
          city: city ? String(city).slice(0, 36) : "",
          isp: isp ? String(isp).slice(0, 40) : undefined,
          isDatacenter: isDatacenter !== undefined ? Boolean(isDatacenter) : undefined,
          protocols: finalProtos,
          activeScheme,
          proxyUrl: `${activeScheme}://${cleanAddr}`,
          repoAlive: Boolean(repoAlive),
          repoLatencyMs: Number(latencyMs || 9999),
          uptimePct: Number(uptimePct || 0),
          status: "untested",
          latencyMs: 0,
          lastCheckedAt: 0,
          lastError: "",
          failStreak: 0,
          successCount: 0,
        });
        return 1;
      };

      const [
        liveTxt,
        usTxt,
        caTxt,
        mxTxt,
        sgTxt,
        s5Txt,
        s4Txt,
        httpsTxt,
        psV4Json,
        psSocks5Txt,
        psHttpTxt,
        proxiflyUsJson,
        proxiflyCaJson,
        proxiflyMxJson,
        proxiflySgJson,
        proxiflySocks5Json,
        geonodeUsJson,
        geonodeCaJson,
        geonodeMxJson,
        geonodeSgJson,
        jetkaiAdvJson,
        vakhovJson,
      ] = await Promise.all([
        fetchText(`${HPROXY_RAW_BASE}/live.json`).catch(() => "[]"),
        fetchText(`${HPROXY_RAW_BASE}/by-country/US.txt`).catch(() => ""),
        fetchText(`${HPROXY_RAW_BASE}/by-country/CA.txt`).catch(() => ""),
        fetchText(`${HPROXY_RAW_BASE}/by-country/MX.txt`).catch(() => ""),
        fetchText(`${HPROXY_RAW_BASE}/by-country/SG.txt`).catch(() => ""),
        fetchText(`${HPROXY_RAW_BASE}/socks5.txt`).catch(() => ""),
        fetchText(`${HPROXY_RAW_BASE}/socks4.txt`).catch(() => ""),
        fetchText(`${HPROXY_RAW_BASE}/https.txt`).catch(() => ""),
        fetchJsonSafe(
          "https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&country=us,ca,mx,sg&proxy_format=protocolipport&format=json&timeout=5000"
        ),
        fetchText(
          "https://api.proxyscrape.com/v2/?request=displayproxies&protocol=socks5&timeout=5000&country=US&ssl=all&anonymity=all"
        ).catch(() => ""),
        fetchText(
          "https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=5000&country=US&ssl=yes&anonymity=elite"
        ).catch(() => ""),
        fetchJsonSafe(
          "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/countries/US/data.json"
        ),
        fetchJsonSafe(
          "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/countries/CA/data.json"
        ),
        fetchJsonSafe(
          "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/countries/MX/data.json"
        ),
        fetchJsonSafe(
          "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/countries/SG/data.json"
        ),
        fetchJsonSafe(
          "https://raw.githubusercontent.com/proxifly/free-proxy-list/main/proxies/protocols/socks5/data.json"
        ),
        fetchJsonSafe(
          "https://proxylist.geonode.com/api/proxy-list?country=US&limit=200&page=1&sort_by=lastChecked&sort_type=desc"
        ),
        fetchJsonSafe(
          "https://proxylist.geonode.com/api/proxy-list?country=CA&limit=100&page=1&sort_by=lastChecked&sort_type=desc"
        ),
        fetchJsonSafe(
          "https://proxylist.geonode.com/api/proxy-list?country=MX&limit=150&page=1&sort_by=lastChecked&sort_type=desc"
        ),
        fetchJsonSafe(
          "https://proxylist.geonode.com/api/proxy-list?country=SG&limit=150&page=1&sort_by=lastChecked&sort_type=desc"
        ),
        fetchJsonSafe(
          "https://raw.githubusercontent.com/jetkai/proxy-list/main/online-proxies/json/proxies-advanced.json",
          12000
        ),
        fetchJsonSafe("https://raw.githubusercontent.com/vakhov/fresh-proxy-list/master/proxylist.json"),
      ]);

      const s5Set = new Set(s5Txt.split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
      const s4Set = new Set(s4Txt.split(/\r?\n/).map((s) => s.trim()).filter(Boolean));
      const httpsSet = new Set(httpsTxt.split(/\r?\n/).map((s) => s.trim()).filter(Boolean));

      for (const item of this.itemsMap.values()) {
        if (!item.isEncryptedTunnel) item.repoAlive = false;
      }

      let added = 0;

      // 1. HProxy live.json + US.txt + CA.txt
      try {
        const liveArr = JSON.parse(liveTxt || "[]");
        for (const entry of Array.isArray(liveArr) ? liveArr : []) {
          if (!entry || !entry.proxy) continue;
          added += upsertPlainProxy({
            addr: entry.proxy,
            country: entry.country,
            protocols: entry.protocols,
            city: entry.city || "",
            repoAlive: true,
            latencyMs: Number(entry.latency_ms || 9999),
            uptimePct: Number(entry.uptime_24h || entry.uptime_pct || 0),
          });
        }
      } catch (_e) {}

      const ingestCountryLines = (txt, country, defaultProto = "") => {
        const lines = String(txt || "")
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);
        for (const addr of lines) {
          if (!/^\d+\.\d+\.\d+\.\d+:\d+$/.test(addr)) continue;
          const protos = [];
          if (defaultProto) protos.push(defaultProto);
          if (s5Set.has(addr) && !protos.includes("socks5")) protos.push("socks5");
          if (httpsSet.has(addr) && !protos.includes("https")) protos.push("https");
          if (s4Set.has(addr) && !protos.includes("socks4")) protos.push("socks4");
          if (!protos.length) protos.push("http");
          added += upsertPlainProxy({ addr, country, protocols: protos, repoAlive: Boolean(defaultProto) });
        }
      };

      ingestCountryLines(usTxt, "US");
      ingestCountryLines(caTxt, "CA");
      ingestCountryLines(mxTxt, "MX");
      ingestCountryLines(sgTxt, "SG");
      ingestCountryLines(psSocks5Txt, "US", "socks5");
      ingestCountryLines(psHttpTxt, "US", "https");

      // 2. ProxyScrape v4 JSON (rich ISP + hosting metadata for US, CA, MX, SG)
      if (psV4Json && Array.isArray(psV4Json.proxies)) {
        for (const p of psV4Json.proxies) {
          if (!p || !p.ip || !p.port) continue;
          const ipd = p.ip_data || {};
          const cc = String(ipd.countryCode || p.country || "US").toUpperCase();
          if (!SUPPORTED_COUNTRY_SET.has(cc)) continue;
          const ispStr = ipd.isp || ipd.org || "";
          const isDc = isCloudOrHostingProvider(ispStr, ipd.org, ipd.as, Boolean(ipd.hosting));
          added += upsertPlainProxy({
            addr: `${p.ip}:${p.port}`,
            country: cc,
            protocols: [p.protocol || "socks5"],
            city: ipd.city || "",
            isp: ispStr,
            isDatacenter: isDc,
            repoAlive: Boolean(p.alive !== false),
            latencyMs: Math.round(Number(p.average_timeout || 1500)),
            uptimePct: Number(p.uptime || 90),
          });
        }
      }

      // 3. Proxifly 5-min updated US, CA, MX, SG & SOCKS5 JSON
      for (const [arr, fallbackCc] of [
        [proxiflyUsJson, "US"],
        [proxiflyCaJson, "CA"],
        [proxiflyMxJson, "MX"],
        [proxiflySgJson, "SG"],
        [proxiflySocks5Json, ""],
      ]) {
        if (!Array.isArray(arr)) continue;
        for (const p of arr) {
          if (!p || !p.ip || !p.port) continue;
          const cc = String(p.geolocation?.country || fallbackCc).toUpperCase();
          if (!SUPPORTED_COUNTRY_SET.has(cc)) continue;
          added += upsertPlainProxy({
            addr: `${p.ip}:${p.port}`,
            country: cc,
            protocols: [p.protocol || (p.https ? "https" : "socks5")],
            city: p.geolocation?.city || "",
            repoAlive: true,
            latencyMs: cc === "SG" ? 650 : 1100,
          });
        }
      }

      // 4. GeoNode US, CA, MX & SG JSON API
      for (const gj of [geonodeUsJson, geonodeCaJson, geonodeMxJson, geonodeSgJson]) {
        if (!gj || !Array.isArray(gj.data)) continue;
        for (const p of gj.data) {
          if (!p || !p.ip || !p.port) continue;
          const cc = String(p.country || "").toUpperCase();
          if (!SUPPORTED_COUNTRY_SET.has(cc)) continue;
          const ispStr = p.isp || p.org || "";
          const isDc = isCloudOrHostingProvider(ispStr, p.org, p.asn, false);
          added += upsertPlainProxy({
            addr: `${p.ip}:${p.port}`,
            country: cc,
            protocols: Array.isArray(p.protocols) ? p.protocols : ["socks5"],
            city: p.city || "",
            isp: ispStr,
            isDatacenter: isDc,
            repoAlive: true,
            latencyMs: Math.round(Number(p.latency || 1200)),
            uptimePct: Number(p.upTime || 80),
          });
        }
      }

      // 4b. JetKai Verified Advanced Geolocation JSON (US, CA, MX, SG)
      if (jetkaiAdvJson && Array.isArray(jetkaiAdvJson.proxies)) {
        for (const p of jetkaiAdvJson.proxies) {
          if (!p || !p.ip || !p.port) continue;
          const loc = p.location || {};
          const cc = String(loc.isocode || loc.countrycode || "").toUpperCase();
          if (!SUPPORTED_COUNTRY_SET.has(cc)) continue;
          const protos = Array.isArray(p.protocols)
            ? p.protocols.map((x) => (typeof x === "string" ? x : x?.type || "")).filter(Boolean)
            : ["socks5"];
          const ispStr = String(p.asname || loc.org || "");
          const isDc = isCloudOrHostingProvider(ispStr, loc.org, String(p.as || ""), false);
          added += upsertPlainProxy({
            addr: `${p.ip}:${p.port}`,
            country: cc,
            protocols: protos.length ? protos : ["socks5"],
            city: loc.city || "",
            isp: ispStr,
            isDatacenter: isDc,
            repoAlive: true,
            latencyMs: Math.round(Number(p.ping || 1100)),
          });
        }
      }

      // 5. Fresh-Proxy-List Residential/ISP JSON (vakhov)
      if (Array.isArray(vakhovJson)) {
        for (const p of vakhovJson) {
          if (!p || !p.ip || !p.port) continue;
          const cc = String(p.country_code || "").toUpperCase();
          if (!SUPPORTED_COUNTRY_SET.has(cc)) continue;
          const protos = [];
          if (String(p.socks5) === "1") protos.push("socks5");
          if (String(p.ssl) === "1") protos.push("https");
          if (String(p.socks4) === "1") protos.push("socks4");
          if (String(p.http) === "1") protos.push("http");
          added += upsertPlainProxy({
            addr: `${p.ip}:${p.port}`,
            country: cc,
            protocols: protos.length ? protos : ["socks5"],
            city: p.city || "",
            repoAlive: Number(p.lastseen || 999) < 600,
            latencyMs: Number(p.delay || 1400),
          });
        }
      }

      // Classify any newly discovered plain IPs via ip-api batch (cap to 500 IPs per sync so it stays fast & avoids rate limit)
      const unknownIps = Array.from(
        new Set(
          Array.from(this.itemsMap.values())
            .filter(
              (x) =>
                !x.isEncryptedTunnel &&
                x.repoAlive &&
                x.isDatacenter === undefined &&
                x.isp === undefined
            )
            .map((x) => x.addr.split(":")[0])
        )
      ).slice(0, 500);
      for (let i = 0; i < unknownIps.length; i += 100) {
        try {
          const chunk = unknownIps.slice(i, i + 100);
          const r = await fetch(
            "http://ip-api.com/batch?fields=query,status,countryCode,city,isp,org,as,hosting",
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(chunk),
              signal: AbortSignal.timeout(7000),
            }
          );
          if (r.ok) {
            const arr = await r.json();
            const map = new Map(arr.filter((x) => x && x.query).map((x) => [x.query, x]));
            for (const [addrKey, item] of Array.from(this.itemsMap.entries())) {
              if (item.isEncryptedTunnel) continue;
              const ip = item.addr.split(":")[0];
              const m = map.get(ip);
              if (m && m.status === "success") {
                if (!SUPPORTED_COUNTRY_SET.has(m.countryCode)) {
                  this.itemsMap.delete(addrKey);
                  continue;
                }
                item.country = m.countryCode;
                item.flag = countryCodeToFlag(m.countryCode);
                if (m.city) item.city = m.city;
                item.isp = String(m.isp || m.org || "").slice(0, 40);
                item.isDatacenter = isCloudOrHostingProvider(m.isp, m.org, m.as, m.hosting);
              }
            }
          }
        } catch (_e) {
          break;
        }
      }

      // 6. Sync & verify latest encrypted VLESS / VMess / Trojan / Shadowsocks US/CA/MX/SG tunnels from 34+ Cloud feeds!
      try {
        const v2rayNodes = await this.xrayTunnel.fetchCloudV2rayCandidates({
          maxTcpCheck: 750,
          maxTcpAlive: 260,
        });
        if (v2rayNodes.length > 0) {
          const probed = await this._probeEncryptedBatchWithCookieFallback(v2rayNodes, {
            timeoutMs: 5800,
            verifyGeo: true,
          });
          const syncedLiveUris = [];
          for (const pr of probed) {
            if (!pr.ok || !pr.geo) continue;
            if (!SUPPORTED_COUNTRY_SET.has(pr.geo.countryCode)) continue;
            const pNode = pr.node;
            const displayAddr = `${pNode.proto}://${pr.geo.query || pNode.host}:${pNode.port}`;
            if (!this.itemsMap.has(pNode.addr)) added += 1;
            this.itemsMap.set(pNode.addr, {
              key: pNode.addr,
              addr: pNode.addr,
              displayAddr,
              rawUri: pNode.rawUri,
              isEncryptedTunnel: true,
              country: pr.geo.countryCode,
              flag: countryCodeToFlag(pr.geo.countryCode),
              city: pr.geo.city || "",
              isp: `⚡ Kênh ${pNode.proto.toUpperCase()}${pr.geo.isp ? ` · ${pr.geo.isp}` : ""}`,
              isDatacenter: false,
              protocols: [pNode.proto],
              activeScheme: pNode.proto,
              proxyUrl: pNode.rawUri,
              repoAlive: true,
              repoLatencyMs: pr.latencyMs,
              uptimePct: 100,
              status: "live",
              latencyMs: pr.latencyMs,
              emaLatencyMs: pr.latencyMs,
              museAssignedVerified: Boolean(pr.museAssignedVerified),
              verifiedExitUsCa: true,
              resetCount: 0,
              lastCheckedAt: Date.now(),
              lastError: "",
              failStreak: 0,
              successCount: 1,
            });
            syncedLiveUris.push(pNode.rawUri);
          }
          if (syncedLiveUris.length > 0 && this.xrayTunnel) {
            await this.xrayTunnel.ensureActiveUris(syncedLiveUris.slice(0, 32)).catch(() => {});
          }
        }
      } catch (_v2Err) {
        // ignore v2ray feed error
      }

      this.lastSyncedAt = Date.now();
      this.saveNow();
      this.log(
        `[⚡🇺🇸 Kho Kênh Mã Hóa & Proxy US/CA] Đã đồng bộ mới từ 30+ nguồn Cloud: Tổng ${this.itemsMap.size} kênh (Mới thêm: ${added}, Đang LIVE: ${this.getLiveItems().length})!`
      );
      return { ok: true, added, ...this.getStats() };
    } finally {
      this.syncing = false;
    }
  }

  async syncFromGithub() {
    return this.syncFromCloudSources();
  }

  _getSampleCookieCandidateForMuseVerification() {
    const accounts = Array.isArray(this.store?.accounts) ? this.store.accounts : [];
    const buildHdr = (acc) =>
      (acc.cookies || [])
        .filter((c) => c && c.name && c.value)
        .map((c) => `${c.name}=${c.value}`)
        .join("; ");

    if (this._verifiedHealthyCookieAccountId) {
      const confirmedAcc = accounts.find(
        (a) =>
          a &&
          a.id === this._verifiedHealthyCookieAccountId &&
          a.status !== "die" &&
          (a.cookies || []).some((c) => c.name === "hatch_sess" && c.value)
      );
      if (confirmedAcc) {
        return { accountId: confirmedAcc.id, cookieHdr: buildHdr(confirmedAcc), confirmed: true };
      }
      this._verifiedHealthyCookieAccountId = "";
    }

    const candidates = accounts
      .filter(
        (acc) =>
          acc &&
          acc.status !== "die" &&
          !this._poisonedCookieAccountIds.has(acc.id) &&
          (acc.cookies || []).some((c) => c.name === "hatch_sess" && c.value)
      )
      .sort((a, b) => {
        const aScore =
          (a.status === "live" ? 10 : 0) +
          (a.vm_state === "RUNNING" ? 5 : 0) +
          (Number(a.use_count || 0) > 0 ? 4 : 0) -
          Number(a.error_count || 0);
        const bScore =
          (b.status === "live" ? 10 : 0) +
          (b.vm_state === "RUNNING" ? 5 : 0) +
          (Number(b.use_count || 0) > 0 ? 4 : 0) -
          Number(b.error_count || 0);
        return bScore - aScore;
      });

    if (candidates.length > 0) {
      return {
        accountId: candidates[0].id,
        cookieHdr: buildHdr(candidates[0]),
        confirmed: false,
      };
    }
    return { accountId: "", cookieHdr: "", confirmed: false };
  }

  _getSampleCookieHeaderForMuseVerification() {
    return this._getSampleCookieCandidateForMuseVerification().cookieHdr;
  }

  /**
   * Probes encrypted nodes against Muse.ai and automatically detects & rotates away from
   * any account cookie that itself has account-level `status: "unavailable"` (preventing false DIEs!).
   */
  async _probeEncryptedBatchWithCookieFallback(
    parsedNodes,
    { timeoutMs = 5600, verifyGeo = false } = {}
  ) {
    if (!this.xrayTunnel || !parsedNodes || !parsedNodes.length) return [];

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const sample = this._getSampleCookieCandidateForMuseVerification();
      const probed = await this.xrayTunnel.probeNodesBatch(parsedNodes, {
        proxyManager: this.proxyManager,
        sampleCookieHdr: sample.cookieHdr,
        timeoutMs,
        verifyGeo,
      });

      const okCount = probed.filter((p) => p.ok).length;
      const unavailableCount = probed.filter((p) => p.unavailable).length;

      if (okCount > 0 && sample.accountId) {
        this._verifiedHealthyCookieAccountId = sample.accountId;
        this._unconfirmedUnavailableStreak = 0;
        return probed;
      }

      // If an unconfirmed account cookie caused >= 4 distinct tunnels to return "unavailable" and 0 OK,
      // that account itself is region/waitlist-flagged (`status: "unavailable"`). Exclude it and retry immediately!
      if (
        sample.accountId &&
        !sample.confirmed &&
        okCount === 0 &&
        unavailableCount >= Math.min(4, parsedNodes.length)
      ) {
        this._poisonedCookieAccountIds.add(sample.accountId);
        this.log(
          `[🛡️ Bảo vệ Check Proxy] Bỏ qua phiên mẫu của ních (${sample.accountId}) bị khóa vùng riêng, tự chuyển sang phiên chuẩn để kiểm tra chính xác!`
        );
        continue;
      }

      return probed;
    }

    return this.xrayTunnel.probeNodesBatch(parsedNodes, {
      proxyManager: this.proxyManager,
      sampleCookieHdr: "",
      timeoutMs,
      verifyGeo,
    });
  }

  _recordProxyLatency(item, sampleMs, { museAssigned = false, verifiedExitUsCa = false } = {}) {
    if (!item) return;
    const cleanMs = Math.max(15, Math.round(Number(sampleMs || item.latencyMs || 500)));
    item.status = "live";
    item.latencyMs = cleanMs;
    item.emaLatencyMs =
      item.emaLatencyMs && item.emaLatencyMs > 0
        ? Math.round(item.emaLatencyMs * 0.55 + cleanMs * 0.45)
        : cleanMs;
    if (museAssigned) {
      item.museAssignedVerified = true;
      item.verifiedExitUsCa = true;
    } else if (verifiedExitUsCa) {
      item.verifiedExitUsCa = true;
    }
    item.lastCheckedAt = Date.now();
    item.lastError = "";
    item.failStreak = 0;
    item.resetCount = 0;
    item.successCount = (item.successCount || 0) + 1;
  }

  recordVerifiedMuseSession(port, addrOrUrl = "", sampleMs = 0) {
    const numPort = Number(port || 9225);
    let item = null;
    if (addrOrUrl) {
      item = this.itemsMap.get(addrOrUrl);
      if (!item) {
        for (const cand of this.itemsMap.values()) {
          if (cand.rawUri === addrOrUrl || cand.proxyUrl === addrOrUrl) {
            item = cand;
            break;
          }
        }
      }
    }
    if (!item) {
      const assigned = this.portAssignments.get(numPort);
      if (assigned) item = this.itemsMap.get(assigned);
    }
    if (!item) return;
    this._recordProxyLatency(item, sampleMs || item.latencyMs || 350, {
      museAssigned: true,
      verifiedExitUsCa: true,
    });
    this._scheduleSave();
  }

  /**
   * Directly tests a single US/CA proxy against https://muse.ai/api/session!
   * Rejects Datacenter/Cloud IPs (`hosting: true` or `/api/session` -> `status: "unavailable"`)
   * that cause Muse's "Something went wrong" screen, keeping ONLY genuine Residential/ISP IPs!
   */
  async checkSingleProxy(addrOrKey, timeoutMs = 5800) {
    const item =
      typeof addrOrKey === "object" ? addrOrKey : this.itemsMap.get(String(addrOrKey || "").trim());
    if (!item) {
      throw new Error("Không tìm thấy Proxy trong kho US/Canada");
    }

    // Fast reject known Datacenter hosting IPs (`hosting: true` like Zscaler, DigitalOcean, Azure, AWS, Leaseweb)
    if (item.isDatacenter) {
      item.status = "die";
      item.lastCheckedAt = Date.now();
      item.lastError = "IP Datacenter bị Muse chặn (Something went wrong)";
      for (const [port, assignedAddr] of this.portAssignments.entries()) {
        if (assignedAddr === item.addr) this.portAssignments.delete(port);
      }
      this._scheduleSave();
      return {
        ok: false,
        status: "die",
        error: item.lastError,
        item: this._serializeItem(item),
      };
    }

    const sampleObj = this._getSampleCookieCandidateForMuseVerification();
    let sampleCookieHdr = sampleObj.cookieHdr;
    const candidateUrls = buildCandidateUrlsForItem(item);
    let lastErr = "Không kết nối được";

    for (const candidateUrl of candidateUrls) {
      const t0 = Date.now();
      try {
        let res = await this.proxyManager.fetchViaProxy(
          candidateUrl,
          "https://muse.ai/api/session",
          {
            timeoutMs,
            maxBytes: 32 * 1024,
            headers: {
              ...(sampleCookieHdr ? { Cookie: sampleCookieHdr } : {}),
              "Accept-Language": "en-US,en;q=0.9",
              Referer: "https://muse.ai/thread/new",
            },
          }
        );
        const elapsed = Date.now() - t0;
        let bodyText = res.text();

        // If we sent a valid session cookie and Muse replied 200: verify status !== "unavailable"!
        if (res.status === 200) {
          let parsedJson = null;
          try {
            parsedJson = JSON.parse(bodyText);
          } catch (_e) {}
          if (parsedJson && parsedJson.status === "unavailable") {
            if (sampleObj.accountId && !sampleObj.confirmed) {
              this._unconfirmedUnavailableStreak = (this._unconfirmedUnavailableStreak || 0) + 1;
              if (this._unconfirmedUnavailableStreak >= 5) {
                this._poisonedCookieAccountIds.add(sampleObj.accountId);
                this._unconfirmedUnavailableStreak = 0;
                const nextSample = this._getSampleCookieCandidateForMuseVerification();
                sampleCookieHdr = nextSample.cookieHdr;
                res = await this.proxyManager.fetchViaProxy(
                  candidateUrl,
                  "https://muse.ai/api/session",
                  {
                    timeoutMs,
                    maxBytes: 32 * 1024,
                    headers: {
                      ...(sampleCookieHdr ? { Cookie: sampleCookieHdr } : {}),
                      "Accept-Language": "en-US,en;q=0.9",
                      Referer: "https://muse.ai/thread/new",
                    },
                  }
                );
                bodyText = res.text();
                try {
                  parsedJson = JSON.parse(bodyText);
                } catch (_e2) {
                  parsedJson = null;
                }
              }
            }
          }
          if (parsedJson && parsedJson.status === "unavailable") {
            if (!item.isEncryptedTunnel) {
              item.isDatacenter = true;
            }
            lastErr = "Bị Muse chặn ASN/IP (Something went wrong)";
            break;
          }
          if (parsedJson && (parsedJson.status === "assigned" || parsedJson.status === "none")) {
            if (sampleObj.accountId) {
              this._verifiedHealthyCookieAccountId = sampleObj.accountId;
              this._unconfirmedUnavailableStreak = 0;
            }
            if (!item.isEncryptedTunnel) {
              const scheme = candidateUrl.split("://")[0];
              item.activeScheme = scheme;
              item.proxyUrl = candidateUrl;
            }
            this._recordProxyLatency(item, elapsed, {
              museAssigned: true,
              verifiedExitUsCa: true,
            });
            this._scheduleSave();
            return { ok: true, status: "live", latencyMs: elapsed, item: this._serializeItem(item) };
          }
        }

        // Unauthenticated (401 {"error":"Authentication required"}): verify true US/CA country & non-datacenter ISP if unknown
        if (res.status === 401 && bodyText.includes("Authentication required")) {
          if (item.isEncryptedTunnel && !item.verifiedExitUsCa) {
            try {
              const cfRes = await this.proxyManager.fetchViaProxy(
                candidateUrl,
                "https://cloudflare.com/cdn-cgi/trace",
                { timeoutMs: 2800, maxBytes: 4096 }
              );
              if (cfRes && cfRes.status === 200) {
                const cfTxt = cfRes.text();
                const locMatch = cfTxt.match(/(?:^|\n)loc=([A-Z]{2})\b/);
                const ipMatch = cfTxt.match(/(?:^|\n)ip=([^\r\n]+)/);
                const exitLoc = locMatch ? locMatch[1].toUpperCase() : "";
                if (exitLoc && !SUPPORTED_COUNTRY_SET.has(exitLoc)) {
                  this.itemsMap.delete(item.addr);
                  lastErr = `Exit IP ngoài vùng US/CA/MX/SG (${exitLoc})`;
                  break;
                }
                if (SUPPORTED_COUNTRY_SET.has(exitLoc)) {
                  item.country = exitLoc;
                  item.flag = countryCodeToFlag(exitLoc);
                  item.verifiedExitUsCa = true;
                  if (ipMatch && ipMatch[1]) {
                    const portPart = extractItemPort(item);
                    item.displayAddr = `${item.activeScheme || "vless"}://${ipMatch[1].trim()}:${portPart}`;
                  }
                }
              }
            } catch (_cfErr) {}
          }
          if (!item.isEncryptedTunnel && item.isDatacenter === undefined && !item.isp) {
            try {
              const ip = item.addr.split(":")[0];
              const metaR = await fetch(
                `http://ip-api.com/json/${ip}?fields=status,countryCode,city,isp,org,as,hosting`,
                { signal: AbortSignal.timeout(3500) }
              );
              if (metaR.ok) {
                const m = await metaR.json();
                if (m.status === "success" && !SUPPORTED_COUNTRY_SET.has(m.countryCode)) {
                  this.itemsMap.delete(item.addr);
                  lastErr = `IP không thuộc US/CA/MX/SG (${m.countryCode})`;
                  break;
                }
                if (SUPPORTED_COUNTRY_SET.has(m.countryCode)) {
                  item.country = m.countryCode;
                  item.flag = countryCodeToFlag(m.countryCode);
                  item.verifiedExitUsCa = true;
                }
                if (m.city) item.city = m.city;
                item.isDatacenter = isCloudOrHostingProvider(m.isp, m.org, m.as, m.hosting);
                item.isp = String(m.isp || m.org || "").slice(0, 40);
                if (item.isDatacenter) {
                  lastErr = "IP Datacenter/Cloud bị Muse chặn (Something went wrong)";
                  break;
                }
              }
            } catch (_e) {}
          }
          if (!item.isEncryptedTunnel) {
            const scheme = candidateUrl.split("://")[0];
            item.activeScheme = scheme;
            item.proxyUrl = candidateUrl;
          }
          this._recordProxyLatency(item, elapsed, {
            museAssigned: false,
            verifiedExitUsCa: Boolean(item.verifiedExitUsCa),
          });
          this._scheduleSave();
          return { ok: true, status: "live", latencyMs: elapsed, item: this._serializeItem(item) };
        }

        lastErr = `HTTP ${res.status}`;
      } catch (err) {
        lastErr = err.message || "Timeout";
      }
    }

    item.status = "die";
    item.lastCheckedAt = Date.now();
    item.lastError = lastErr;
    item.failStreak = (item.failStreak || 0) + 1;
    // Remove from active port assignments if it died
    for (const [port, assignedAddr] of this.portAssignments.entries()) {
      if (assignedAddr === item.addr) {
        this.portAssignments.delete(port);
      }
    }
    this._scheduleSave();
    return { ok: false, status: "die", error: lastErr, item: this._serializeItem(item) };
  }

  _getSortedCandidates({ countries = null, scope = "priority" } = {}) {
    const allowed = new Set(countries || this.getAllowedCountries());
    let list = Array.from(this.itemsMap.values()).filter((x) => allowed.has(x.country));

    if (scope === "live") {
      list = list.filter((x) => x.status === "live" && !x.isDatacenter);
    } else if (scope === "untested") {
      list = list.filter((x) => x.status === "untested" && !x.isDatacenter);
    } else if (scope === "priority") {
      const prio = list.filter((x) => !x.isDatacenter);
      const encryptedPrio = prio
        .filter((x) => x.isEncryptedTunnel)
        .sort((a, b) => computeProxyQualityScore(a) - computeProxyQualityScore(b));
      const plainPrio = prio
        .filter((x) => !x.isEncryptedTunnel)
        .sort(
          (a, b) =>
            (b.status === "live" ? 1 : 0) - (a.status === "live" ? 1 : 0) ||
            (b.repoAlive ? 1 : 0) - (a.repoAlive ? 1 : 0) ||
            computeProxyQualityScore(a) - computeProxyQualityScore(b)
        );
      return [...encryptedPrio, ...spreadBySubnet(plainPrio)];
    }

    list.sort(
      (a, b) =>
        (a.isDatacenter ? 1 : 0) - (b.isDatacenter ? 1 : 0) ||
        (b.status === "live" ? 1 : 0) - (a.status === "live" ? 1 : 0) ||
        (b.repoAlive ? 1 : 0) - (a.repoAlive ? 1 : 0) ||
        rankProtocols(a.protocols) - rankProtocols(b.protocols) ||
        (a.latencyMs || a.repoLatencyMs) - (b.latencyMs || b.repoLatencyMs)
    );
    return spreadBySubnet(list);
  }

  startBatchCheck({ scope = "priority", countries = null, concurrency = 24 } = {}) {
    if (this.checkJob.running) {
      return { ok: true, alreadyRunning: true, checkJob: { ...this.checkJob } };
    }

    const targets = this._getSortedCandidates({ countries, scope });
    this.checkJob = {
      running: true,
      stopRequested: false,
      scope,
      totalTarget: targets.length,
      checked: 0,
      liveFound: 0,
      deadFound: 0,
      startedAt: Date.now(),
      finishedAt: 0,
    };

    const workerCount = Math.max(1, Math.min(Number(concurrency) || 24, 30, targets.length || 1));
    let cursor = 0;

    this.log(
      `[🇺🇸🇨🇦 Check Proxy US/CA] Bắt đầu kiểm tra LIVE/DIE trực tiếp ${targets.length} Proxy (${workerCount} luồng song song)...`
    );

    const runWorkers = async () => {
      try {
        // Step 1: Parallel-probe all encrypted VLESS/Trojan TLS tunnels in one fast Xray sweep (~4s!)
        const encTargets = targets.filter((x) => x.isEncryptedTunnel && x.rawUri);
        const plainTargets = targets.filter((x) => !(x.isEncryptedTunnel && x.rawUri));

        if (encTargets.length > 0 && this.xrayTunnel && !this.checkJob.stopRequested) {
          const parsedBatch = [];
          const mapByAddr = new Map();
          for (const it of encTargets) {
            const p = parseXrayUri(it.rawUri);
            if (p) {
              parsedBatch.push(p);
              mapByAddr.set(p.addr, it);
            } else {
              this.checkJob.deadFound += 1;
              this.checkJob.checked += 1;
            }
          }
          if (parsedBatch.length > 0) {
            const probed = await this._probeEncryptedBatchWithCookieFallback(parsedBatch, {
              timeoutMs: 4800,
              verifyGeo: true,
            });
            const liveItemsFound = [];
            for (const pr of probed) {
              const it = mapByAddr.get(pr.node.addr);
              if (it) {
                it.lastCheckedAt = Date.now();
                if (pr.ok) {
                  if (pr.geo && SUPPORTED_COUNTRY_SET.has(pr.geo.countryCode)) {
                    it.country = pr.geo.countryCode;
                    it.flag = countryCodeToFlag(pr.geo.countryCode);
                    if (pr.geo.city) it.city = pr.geo.city;
                    if (pr.geo.query) {
                      it.displayAddr = `${pr.node.proto}://${pr.geo.query}:${pr.node.port}`;
                    }
                  }
                  this._recordProxyLatency(it, pr.latencyMs, {
                    museAssigned: Boolean(pr.museAssignedVerified),
                    verifiedExitUsCa: Boolean(pr.verifiedExitUsCa || pr.geo),
                  });
                  this.checkJob.liveFound += 1;
                  liveItemsFound.push(it);
                } else {
                  it.status = "die";
                  it.lastError = pr.error || "Timeout";
                  if (pr.nonUsExit) {
                    this.itemsMap.delete(it.addr);
                  }
                  this.checkJob.deadFound += 1;
                }
              }
              this.checkJob.checked += 1;
            }
            if (liveItemsFound.length > 0) {
              liveItemsFound.sort((a, b) => computeProxyQualityScore(a) - computeProxyQualityScore(b));
              await this.xrayTunnel
                .ensureActiveUris(liveItemsFound.slice(0, 32).map((x) => x.rawUri))
                .catch(() => {});
            }
          }
        }

        // Step 2: Check remaining SOCKS/HTTP targets
        let plainCursor = 0;
        const worker = async () => {
          while (!this.checkJob.stopRequested && plainCursor < plainTargets.length) {
            const item = plainTargets[plainCursor];
            plainCursor += 1;
            try {
              const r = await this.checkSingleProxy(item, 5500);
              if (r.ok) this.checkJob.liveFound += 1;
              else this.checkJob.deadFound += 1;
            } catch (_e) {
              this.checkJob.deadFound += 1;
            }
            this.checkJob.checked += 1;
          }
        };
        if (plainTargets.length > 0 && !this.checkJob.stopRequested) {
          const pWorkers = Math.max(1, Math.min(workerCount, plainTargets.length));
          await Promise.all(Array.from({ length: pWorkers }, () => worker()));
        }
        if (this.getLiveItems().length === 0 && !this.syncing && !this.checkJob.stopRequested) {
          // Auto-sync fresh encrypted channels from 30+ Cloud sources if current pool yielded 0 LIVE!
          await this.syncFromCloudSources().catch(() => {});
          this.checkJob.liveFound = this.getLiveItems().length;
        }
      } finally {
        this.checkJob.running = false;
        this.checkJob.finishedAt = Date.now();
        this.saveNow({ asyncWrite: true });
        this.log(
          `[⚡🇺🇸 Check Kênh US/CA] Hoàn tất kiểm tra ${this.checkJob.checked}/${this.checkJob.totalTarget}: 🟢 ${this.checkJob.liveFound} LIVE · 🔴 ${this.checkJob.deadFound} DIE!`
        );
      }
    };

    runWorkers().catch(() => {});
    return { ok: true, started: true, checkJob: { ...this.checkJob } };
  }

  stopBatchCheck() {
    if (this.checkJob.running) {
      this.checkJob.stopRequested = true;
    }
    return { ok: true, checkJob: { ...this.checkJob } };
  }

  getLiveItems(countries = null) {
    const allowed = new Set(countries || this.getAllowedCountries());
    const now = Date.now();
    const candidates = Array.from(this.itemsMap.values()).filter(
      (x) =>
        allowed.has(x.country) &&
        !x.isDatacenter &&
        x.status === "live" &&
        x.failStreak < 2 &&
        (x.resetCount || 0) < 2 &&
        now - (x.lastCheckedAt || 0) < 40 * 60 * 1000
    );
    candidates.sort((a, b) => computeProxyQualityScore(a) - computeProxyQualityScore(b));

    // Speed guard: when >= 6 fast channels (<=1450ms) are available, exclude sluggish >1850ms stragglers!
    const fastSubset = candidates.filter(
      (x) => Number(x.emaLatencyMs || x.latencyMs || 0) <= 1450
    );
    if (fastSubset.length >= 6) {
      return candidates.filter((x) => Number(x.emaLatencyMs || x.latencyMs || 0) <= 1850);
    }
    return candidates;
  }

  /**
   * Guarantees that the proxy assigned to `port` is genuinely LIVE on Muse.ai right now
   * before starting video generation or account verification. Automatically swaps dead/blocked IPs!
   */
  async ensureVerifiedLiveProxyForPort(port, { maxAgeMs = 40000 } = {}) {
    const numPort = Number(port || 9225);
    const curAddr = this.portAssignments.get(numPort) || "";
    const curItem = curAddr ? this.itemsMap.get(curAddr) : null;

    if (curItem && !curItem.isDatacenter) {
      const ageMs = Date.now() - Number(curItem.lastCheckedAt || 0);
      if (curItem.status === "live" && curItem.failStreak === 0 && ageMs < maxAgeMs) {
        if (curItem.isEncryptedTunnel && curItem.rawUri && this.xrayTunnel) {
          await this.xrayTunnel.ensureSingleUri(curItem.rawUri).catch(() => {});
        }
        return this._serializeItem(curItem);
      }

      const checkRes = await this.checkSingleProxy(curItem, 4800).catch(() => ({ ok: false }));
      if (checkRes && checkRes.ok && curItem.status === "live" && !curItem.isDatacenter) {
        if (curItem.isEncryptedTunnel && curItem.rawUri && this.xrayTunnel) {
          await this.xrayTunnel.ensureSingleUri(curItem.rawUri).catch(() => {});
        }
        return this._serializeItem(curItem);
      }
    }

    return this.rotatePort(numPort, { excludeAddr: curAddr, verifyLive: true });
  }

  /**
   * Guarantees at least `minNeeded` verified LIVE Residential/ISP US/CA proxies are ready right now!
   */
  async ensureWarmLiveProxies(minNeeded = 3, maxWaitMs = 8500) {
    if (this._shuttingDown) return [];
    const currentLive = this.getLiveItems();
    if (currentLive.length >= minNeeded) {
      return currentLive;
    }

    if (this._warmPromise) {
      await Promise.race([
        this._warmPromise,
        new Promise((r) => setTimeout(r, maxWaitMs)),
      ]);
      return this.getLiveItems();
    }

    this._warmPromise = (async () => {
      const allowed = new Set(this.getAllowedCountries());
      const sampleCookieHdr = this._getSampleCookieHeaderForMuseVerification();

      // Phase 1: Ultra-fast parallel Xray probe on encrypted VLESS/Trojan TLS-443 US/CA tunnels FIRST!
      const encryptedCandidates = Array.from(this.itemsMap.values())
        .filter(
          (x) =>
            x.isEncryptedTunnel &&
            x.rawUri &&
            !x.isDatacenter &&
            allowed.has(x.country) &&
            x.status !== "live"
        )
        .sort(
          (a, b) =>
            (a.status === "untested" ? 0 : 1) - (b.status === "untested" ? 0 : 1) ||
            computeProxyQualityScore(a) - computeProxyQualityScore(b)
        );

      if (
        encryptedCandidates.filter((x) => x.status === "untested").length < 4 &&
        !this.syncing &&
        Date.now() - (this.lastSyncedAt || 0) > 10 * 60 * 1000
      ) {
        this.syncFromCloudSources().catch(() => {});
      }
      if (!this._shuttingDown && encryptedCandidates.length > 0 && this.xrayTunnel) {
        const parsedBatch = [];
        const itemByAddr = new Map();
        for (const it of encryptedCandidates.slice(0, 52)) {
          const p = parseXrayUri(it.rawUri);
          if (p) {
            parsedBatch.push(p);
            itemByAddr.set(p.addr, it);
          }
        }
        if (parsedBatch.length > 0) {
          this.log(
            `[⚡🇺🇸 Kênh Mã Hóa US/CA] Đang kiểm tra nhanh ${parsedBatch.length} kênh mã hóa Mỹ/Canada tốc độ cao vào thẳng Muse.ai...`
          );
          const probed = await this._probeEncryptedBatchWithCookieFallback(parsedBatch, {
            timeoutMs: 4600,
            verifyGeo: true,
          });
          const liveItemsFound = [];
          for (const pr of probed) {
            const it = itemByAddr.get(pr.node.addr);
            if (!it) continue;
            it.lastCheckedAt = Date.now();
            if (pr.ok) {
              if (pr.geo && SUPPORTED_COUNTRY_SET.has(pr.geo.countryCode)) {
                it.country = pr.geo.countryCode;
                it.flag = countryCodeToFlag(pr.geo.countryCode);
                if (pr.geo.city) it.city = pr.geo.city;
                if (pr.geo.query) {
                  it.displayAddr = `${pr.node.proto}://${pr.geo.query}:${pr.node.port}`;
                }
              }
              this._recordProxyLatency(it, pr.latencyMs, {
                museAssigned: Boolean(pr.museAssignedVerified),
                verifiedExitUsCa: Boolean(pr.verifiedExitUsCa || pr.geo),
              });
              liveItemsFound.push(it);
            } else {
              it.status = "die";
              it.lastError = pr.error || "Timeout";
              it.failStreak = (it.failStreak || 0) + 1;
              if (pr.nonUsExit) {
                this.itemsMap.delete(it.addr);
              }
            }
          }
          if (liveItemsFound.length > 0) {
            liveItemsFound.sort((a, b) => computeProxyQualityScore(a) - computeProxyQualityScore(b));
            await this.xrayTunnel
              .ensureActiveUris(liveItemsFound.slice(0, 32).map((x) => x.rawUri))
              .catch(() => {});
            this._scheduleSave();
          }
          if (this.getLiveItems().length >= minNeeded) {
            return this.getLiveItems();
          }
        }
      }

      // Phase 2: Fallback probe on clean Residential SOCKS5/HTTP items if still below minNeeded
      const sortedNonDc = Array.from(this.itemsMap.values())
        .filter((x) => !x.isEncryptedTunnel && allowed.has(x.country) && !x.isDatacenter && x.status !== "live")
        .sort(
          (a, b) =>
            (a.status === "untested" ? 0 : 1) - (b.status === "untested" ? 0 : 1) ||
            (b.repoAlive ? 1 : 0) - (a.repoAlive ? 1 : 0) ||
            rankProtocols(a.protocols) - rankProtocols(b.protocols) ||
            a.repoLatencyMs - b.repoLatencyMs
        );
      const probePool = spreadBySubnet(sortedNonDc).slice(0, 24);
      if (!probePool.length) {
        return this.getLiveItems();
      }

      await new Promise((resolve) => {
        let resolvedEarly = false;
        let finished = 0;
        const timer = setTimeout(() => {
          if (!resolvedEarly) {
            resolvedEarly = true;
            resolve();
          }
        }, maxWaitMs);
        if (typeof timer.unref === "function") timer.unref();

        for (const cand of probePool) {
          this.checkSingleProxy(cand, 5200)
            .then(() => {
              if (!resolvedEarly && this.getLiveItems().length >= minNeeded) {
                resolvedEarly = true;
                clearTimeout(timer);
                resolve();
              }
            })
            .catch(() => {})
            .finally(() => {
              finished += 1;
              if (finished >= probePool.length && !resolvedEarly) {
                resolvedEarly = true;
                clearTimeout(timer);
                resolve();
              }
            });
        }
      });
      // If still 0 LIVE after probing current seed/cache, pull fresh Cloud channels immediately!
      if (this.getLiveItems().length === 0 && !this.syncing) {
        await this.syncFromCloudSources().catch(() => {});
      }
      return this.getLiveItems();
    })().finally(() => {
      this._warmPromise = null;
    });

    return this._warmPromise;
  }

  /**
   * Returns ordered [primaryStickyLiveProxy, backup1, backup2, backup3] for a given Chrome port.
   * Ensures each Chrome port gets a rotated US/CA IP and ALWAYS has backups ready!
   */
  async getCandidatesForPort(port, { forceFreshProbe = false } = {}) {
    const numPort = Number(port || 9225);
    let liveList = this.getLiveItems();

    if (liveList.length === 0 || (forceFreshProbe && liveList.length < 2)) {
      await this.ensureWarmLiveProxies(3, 7500);
      liveList = this.getLiveItems();
    } else if (
      liveList.length < 6 &&
      !this.checkJob.running &&
      !this._warmPromise &&
      Date.now() - (this._lastBgWarmAt || 0) > 45000
    ) {
      // Background warm-up with 45s cooldown so pool stays warm without spamming probes
      this._lastBgWarmAt = Date.now();
      this.ensureWarmLiveProxies(10, 10000).catch(() => {});
    }

    // Fallback to top non-datacenter untested candidates (NEVER already-known-DIE items!) before check finishes
    if (!liveList.length) {
      const allowed = new Set(this.getAllowedCountries());
      liveList = Array.from(this.itemsMap.values())
        .filter((x) => allowed.has(x.country) && !x.isDatacenter && x.status !== "die")
        .sort(
          (a, b) =>
            (b.isEncryptedTunnel ? 1 : 0) - (a.isEncryptedTunnel ? 1 : 0) ||
            (b.repoAlive ? 1 : 0) - (a.repoAlive ? 1 : 0) ||
            rankProtocols(a.protocols) - rankProtocols(b.protocols) ||
            a.repoLatencyMs - b.repoLatencyMs
        )
        .slice(0, 6);
    }

    if (!liveList.length) return [];

    let assignedAddr = this.portAssignments.get(numPort);
    let primary = assignedAddr ? liveList.find((x) => x.addr === assignedAddr) : null;

    const usedByOthers = new Set();
    for (const [otherPort, addr] of this.portAssignments.entries()) {
      if (otherPort !== numPort) usedByOthers.add(addr);
    }

    // Auto-upgrade sticky port assignment if it's stuck on a sluggish (>1150ms), unstable, or legacy ss:// channel
    // whenever a much faster Tier-1 unused VLESS/Trojan/VMess US/CA channel is ready!
    const primaryIsSuboptimal =
      primary &&
      (primary.failStreak > 0 ||
        (primary.resetCount || 0) > 0 ||
        Number(primary.emaLatencyMs || primary.latencyMs || 0) > 1150 ||
        (primary.activeScheme === "ss" && extractItemPort(primary) !== 443));

    if (primaryIsSuboptimal) {
      const primaryScore = computeProxyQualityScore(primary);
      const muchFasterUnused = liveList.find(
        (x) =>
          x.addr !== primary.addr &&
          !usedByOthers.has(x.addr) &&
          x.failStreak === 0 &&
          (x.resetCount || 0) === 0 &&
          computeProxyQualityScore(x) + 320 < primaryScore
      );
      if (muchFasterUnused) {
        primary = muchFasterUnused;
        this.portAssignments.set(numPort, primary.addr);
      }
    }

    if (!primary || (forceFreshProbe && primary.failStreak > 0)) {
      // Pick top quality live proxy not currently used by another port if possible
      const topPoolLen = Math.min(liveList.length, Math.max(8, Math.ceil(liveList.length * 0.6)));
      let chosen = null;
      for (let i = 0; i < topPoolLen; i += 1) {
        const idx = (this._rrCursor + i) % topPoolLen;
        if (!usedByOthers.has(liveList[idx].addr)) {
          chosen = liveList[idx];
          this._rrCursor = (idx + 1) % topPoolLen;
          break;
        }
      }
      if (!chosen) {
        for (let i = 0; i < liveList.length; i += 1) {
          const idx = (this._rrCursor + i) % liveList.length;
          if (!usedByOthers.has(liveList[idx].addr)) {
            chosen = liveList[idx];
            this._rrCursor = (idx + 1) % liveList.length;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = liveList[this._rrCursor % topPoolLen];
        this._rrCursor = (this._rrCursor + 1) % topPoolLen;
      }
      primary = chosen;
      this.portAssignments.set(numPort, primary.addr);
    }

    const result = [primary];
    const usedByOthersSet = new Set();
    for (const [otherPort, addr] of this.portAssignments.entries()) {
      if (otherPort !== numPort) usedByOthersSet.add(addr);
    }
    for (const item of liveList) {
      if (result.length >= 6) break;
      if (item.addr !== primary.addr && !usedByOthersSet.has(item.addr)) {
        result.push(item);
      }
    }
    for (const item of liveList) {
      if (result.length >= 6) break;
      if (!result.some((r) => r.addr === item.addr)) {
        result.push(item);
      }
    }
    return result;
  }

  reportTunnelOutcome(port, cand, ok, err) {
    const addr = typeof cand === "string" ? cand.replace(/^[a-z0-9]+:\/\//i, "") : cand?.addr;
    if (!addr) return;
    const item = this.itemsMap.get(addr);
    if (!item) return;

    const numPort = Number(port || 9225);
    if (ok) {
      item.status = "live";
      item.failStreak = 0;
      item.resetCount = 0;
      item.lastError = "";
      item.lastCheckedAt = Date.now();
      item.successCount = (item.successCount || 0) + 1;
      this.portAssignments.set(numPort, item.addr);
      this._scheduleSave();
    } else {
      const errMsg = err?.message || "Connection failed";
      const isHardDead = /không phản hồi TCP|ECONNREFUSED|ENETUNREACH|EHOSTUNREACH/i.test(errMsg);
      const isSocketReset = /ECONNRESET|0 bytes|socket hang up|EPIPE|ETIMEDOUT/i.test(errMsg);
      if (isSocketReset) {
        item.resetCount = (item.resetCount || 0) + 1;
        item.emaLatencyMs = Math.max(1450, Number(item.emaLatencyMs || item.latencyMs || 900) + 450);
      }
      item.failStreak = (item.failStreak || 0) + (isHardDead ? 2 : 1);
      item.lastError = errMsg;
      if (item.failStreak >= 2 || (item.resetCount || 0) >= 2) {
        item.status = "die";
        item.lastCheckedAt = Date.now();
        if (this.portAssignments.get(numPort) === item.addr) {
          this.portAssignments.delete(numPort);
        }
        if (this.getLiveItems().length < 6 && !this.checkJob.running && !this._warmPromise) {
          this.ensureWarmLiveProxies(10, 10000).catch(() => {});
        }
      }
      this._scheduleSave();
    }
  }

  async markPortProxyBlocked(port, reason = "Muse chặn IP", explicitAddr = "") {
    const numPort = Number(port || 9225);
    const prevAddr = explicitAddr || this.portAssignments.get(numPort) || "";
    if (prevAddr && this.itemsMap.has(prevAddr)) {
      const it = this.itemsMap.get(prevAddr);
      it.status = "die";
      if (!it.isEncryptedTunnel) {
        it.isDatacenter = true;
      }
      it.lastError = reason;
      it.lastCheckedAt = Date.now();
      if (this.portAssignments.get(numPort) === prevAddr) {
        this.portAssignments.delete(numPort);
      }
      this._scheduleSave();
    }
    return this.rotatePort(numPort, { excludeAddr: prevAddr, verifyLive: true });
  }

  async markPortProxyDead(port, reason = "Proxy mất kết nối giữa chừng", explicitAddr = "") {
    const numPort = Number(port || 9225);
    const prevAddr = explicitAddr || this.portAssignments.get(numPort) || "";
    if (prevAddr && this.itemsMap.has(prevAddr)) {
      const it = this.itemsMap.get(prevAddr);
      it.status = "die";
      it.failStreak = Math.max(2, (it.failStreak || 0) + 2);
      it.lastError = reason;
      it.lastCheckedAt = Date.now();
      if (this.portAssignments.get(numPort) === prevAddr) {
        this.portAssignments.delete(numPort);
      }
      this._scheduleSave();
    }
    return this.rotatePort(numPort, { excludeAddr: prevAddr, verifyLive: true });
  }

  async rotatePort(port, { excludeAddr = "", verifyLive = false } = {}) {
    const numPort = Number(port || 9225);
    const prevAddr = excludeAddr || this.portAssignments.get(numPort) || "";
    await this.ensureWarmLiveProxies(2, 7000);
    let liveList = this.getLiveItems();
    if (!liveList.length) {
      const allowed = new Set(this.getAllowedCountries());
      liveList = Array.from(this.itemsMap.values())
        .filter(
          (x) =>
            allowed.has(x.country) &&
            !x.isDatacenter &&
            x.status !== "die" &&
            x.addr !== prevAddr
        )
        .sort(
          (a, b) =>
            (b.isEncryptedTunnel ? 1 : 0) - (a.isEncryptedTunnel ? 1 : 0) ||
            rankProtocols(a.protocols) - rankProtocols(b.protocols) ||
            (b.repoAlive ? 1 : 0) - (a.repoAlive ? 1 : 0) ||
            a.repoLatencyMs - b.repoLatencyMs
        )
        .slice(0, 8);
    }
    if (!liveList.length) {
      throw new Error(
        "Hiện chưa có Proxy US/Canada nào phản hồi LIVE. Hãy bấm [⚡ Check LIVE/DIE] hoặc kiểm tra kết nối mạng!"
      );
    }

    const usedByOthers = new Set();
    for (const [otherPort, addr] of this.portAssignments.entries()) {
      if (otherPort !== numPort) usedByOthers.add(addr);
    }

    const buildOrderedChoices = (list) => {
      const len = list.length;
      if (!len) return [];
      const rotated = [];
      for (let i = 0; i < len; i += 1) {
        rotated.push(list[(this._rrCursor + i) % len]);
      }
      const distinctUnused = rotated.filter((x) => x.addr !== prevAddr && !usedByOthers.has(x.addr));
      const distinctAny = rotated.filter((x) => x.addr !== prevAddr && usedByOthers.has(x.addr));
      const fallbackSame = rotated.filter((x) => x.addr === prevAddr);
      return [...distinctUnused, ...distinctAny, ...fallbackSame];
    };

    let ordered = buildOrderedChoices(liveList);
    let next = ordered[0] || liveList[0];

    // Live-verify candidate on real failover so we NEVER hand Chrome another silently dead proxy!
    if (verifyLive && ordered.length > 0) {
      const recentLive = ordered.find(
        (x) => x.addr !== prevAddr && Date.now() - (x.lastCheckedAt || 0) < 15000
      );
      if (recentLive) {
        next = recentLive;
      } else {
        let verifiedWinner = null;
        const probeSlice = ordered.filter((x) => x.addr !== prevAddr).slice(0, 4);
        for (const cand of probeSlice) {
          const checkRes = await this.checkSingleProxy(cand, 4800).catch(() => ({ ok: false }));
          if (checkRes && checkRes.ok && cand.status === "live" && !cand.isDatacenter) {
            verifiedWinner = cand;
            break;
          }
        }
        if (!verifiedWinner) {
          await this.ensureWarmLiveProxies(3, 8000).catch(() => {});
          liveList = this.getLiveItems();
          ordered = buildOrderedChoices(liveList);
          verifiedWinner = ordered[0] || null;
        }
        if (verifiedWinner) {
          next = verifiedWinner;
        }
      }
    }

    if (!next) {
      throw new Error(
        "Hiện chưa có Proxy US/Canada nào phản hồi LIVE. Hãy bấm [⚡ Check LIVE/DIE] hoặc kiểm tra kết nối mạng!"
      );
    }

    const idxInLive = liveList.findIndex((x) => x.addr === next.addr);
    this._rrCursor = idxInLive >= 0 ? (idxInLive + 1) % Math.max(1, liveList.length) : this._rrCursor + 1;
    this.portAssignments.set(numPort, next.addr);
    this.invalidateCaches();
    if (next.isEncryptedTunnel && next.rawUri && this.xrayTunnel) {
      await this.xrayTunnel.ensureSingleUri(next.rawUri).catch(() => {});
    }
    // Drop existing HTTP/2 keep-alive sockets on this port's bridge so Chrome opens a new tunnel immediately!
    if (this.proxyManager && typeof this.proxyManager.resetDynamicBridgeSockets === "function") {
      await this.proxyManager.resetDynamicBridgeSockets(`usca_port_${numPort}`).catch(() => {});
    }
    return this._serializeItem(next);
  }

  /**
   * Allocates a dedicated, distinct verified LIVE US/Canada proxy specifically for an individual account
   * (avoiding proxies already bound to other accounts or sibling bulk-login threads).
   */
  async pickDedicatedLiveProxyForAccount(port, excludeKeys = new Set(), minWarm = 6) {
    const numPort = Number(port || 9225);
    let liveList = this.getLiveItems();
    if (liveList.length < Math.min(4, minWarm)) {
      await this.ensureWarmLiveProxies(Math.max(4, minWarm), 8500).catch(() => {});
      liveList = this.getLiveItems();
    }
    if (!liveList.length) {
      return null;
    }

    const excluded = new Set(Array.from(excludeKeys || []).map((k) => String(k || "").trim()));
    for (const acc of this.store?.accounts || []) {
      const p = String(acc?.proxy || "").trim();
      if (p && p.toUpperCase() !== AUTO_PROXY_TOKEN && p.toUpperCase() !== "DIRECT") {
        excluded.add(p);
      }
    }
    for (const [otherPort, addr] of this.portAssignments.entries()) {
      if (otherPort !== numPort) excluded.add(addr);
    }

    const now = Date.now();
    let chosen = null;
    let staleProbes = 0;

    for (let pass = 0; pass < 2 && !chosen; pass += 1) {
      for (let i = 0; i < liveList.length; i += 1) {
        const idx = (this._rrCursor + i) % liveList.length;
        const cand = liveList[idx];
        if (!cand || cand.status !== "live") continue;
        if (pass === 0 && (excluded.has(cand.addr) || excluded.has(cand.proxyUrl))) continue;

        const ageMs = now - Number(cand.lastCheckedAt || 0);
        if (ageMs <= 90000) {
          chosen = cand;
          this._rrCursor = (idx + 1) % Math.max(1, liveList.length);
          break;
        }
        if (staleProbes < 4 && typeof this.checkSingleProxy === "function") {
          staleProbes += 1;
          const pr = await this.checkSingleProxy(cand, 4500).catch(() => ({ ok: false }));
          if (pr && pr.ok && cand.status === "live") {
            chosen = cand;
            this._rrCursor = (idx + 1) % Math.max(1, liveList.length);
            break;
          }
        }
      }
      if (!chosen && pass === 0) {
        await this.ensureWarmLiveProxies(Math.max(4, minWarm), 8000).catch(() => {});
        liveList = this.getLiveItems();
      }
    }

    if (!chosen && liveList.length > 0) {
      chosen = liveList[this._rrCursor % liveList.length];
      this._rrCursor = (this._rrCursor + 1) % liveList.length;
    }
    if (!chosen) return null;

    this.portAssignments.set(numPort, chosen.addr);
    this.invalidateCaches();
    if (chosen.isEncryptedTunnel && chosen.rawUri && this.xrayTunnel) {
      await this.xrayTunnel.ensureSingleUri(chosen.rawUri).catch(() => {});
    }
    return this._serializeItem(chosen);
  }

  _extractItemHost(item) {
    if (!item) return "";
    const raw = String(item.displayAddr || item.addr || item.proxyUrl || "")
      .replace(/^[a-z0-9+.-]+:\/\//i, "")
      .replace(/^xray:/i, "")
      .replace(/^[^@]+@/, "");
    return String(raw.split(":")[0] || "").trim().toLowerCase();
  }

  getAssignablePoolItems(countries = null) {
    const allowedArr = countries || this.getAllowedCountries();
    const allowed = new Set(allowedArr);
    const liveItems = this.getLiveItems(allowedArr);
    const liveAddrSet = new Set(liveItems.map((x) => x.addr));

    const cacheKey = `${allowedArr.join(",")}:${this.itemsMap.size}`;
    const now = Date.now();
    let warmSorted = null;
    if (
      this._assignablePoolCache &&
      this._assignablePoolCacheKey === cacheKey &&
      now - (this._assignablePoolCacheAt || 0) < 4000
    ) {
      warmSorted = this._assignablePoolCache;
    } else {
      warmSorted = [];
      for (const x of this.itemsMap.values()) {
        if (
          allowed.has(x.country) &&
          !x.isDatacenter &&
          x.status !== "die" &&
          (x.failStreak || 0) < 2
        ) {
          warmSorted.push(x);
        }
      }
      warmSorted.sort(
        (a, b) =>
          (b.repoAlive ? 1 : 0) - (a.repoAlive ? 1 : 0) ||
          (b.isEncryptedTunnel ? 1 : 0) - (a.isEncryptedTunnel ? 1 : 0) ||
          rankProtocols(a.protocols) - rankProtocols(b.protocols) ||
          (a.repoLatencyMs || 9999) - (b.repoLatencyMs || 9999)
      );
      this._assignablePoolCache = warmSorted;
      this._assignablePoolCacheKey = cacheKey;
      this._assignablePoolCacheAt = now;
    }

    const combined = [...liveItems];
    for (const x of warmSorted) {
      if (x.status !== "die" && !x.isDatacenter && !liveAddrSet.has(x.addr)) {
        combined.push(x);
      }
    }

    // Prioritize distinct IPv4 hosts first so 200+ accounts never display duplicate host IPs
    const seenHosts = new Set();
    const uniqueHostFirst = [];
    const overflowSameHost = [];
    for (const it of combined) {
      const h = this._extractItemHost(it);
      if (h && !seenHosts.has(h)) {
        seenHosts.add(h);
        uniqueHostFirst.push(it);
      } else {
        overflowSameHost.push(it);
      }
    }
    return [...uniqueHostFirst, ...overflowSameHost];
  }

  /**
   * Batch-enriches listed accounts in O(N) while guaranteeing 1 account = 1 distinct IP
   * (eliminating both duplicate live[0] IP cloning and O(N * M log M) per-account pool scans).
   */
  assignDistinctProxiesForAccounts(rawAccounts = [], inFlightSet = null) {
    if (!Array.isArray(rawAccounts) || !rawAccounts.length) return [];
    const allowed = new Set(this.getAllowedCountries());
    const usedAddrs = new Set();
    const usedHosts = new Set();
    const validItemByIndex = new Array(rawAccounts.length).fill(null);
    const needsAssignIndices = [];

    for (let i = 0; i < rawAccounts.length; i += 1) {
      const acc = rawAccounts[i];
      if (!acc || !acc.using_free_pool) continue;
      const numPort = Number(acc.cdp_port || 9225 + i);
      const curAddr = this.portAssignments.get(numPort);
      const curItem = curAddr ? this.itemsMap.get(curAddr) : null;
      const curHost = curItem ? this._extractItemHost(curItem) : "";
      if (
        curItem &&
        curItem.status !== "die" &&
        !curItem.isDatacenter &&
        allowed.has(curItem.country) &&
        !usedAddrs.has(curItem.addr) &&
        (!curHost || !usedHosts.has(curHost))
      ) {
        usedAddrs.add(curItem.addr);
        if (curHost) usedHosts.add(curHost);
        validItemByIndex[i] = curItem;
      } else {
        needsAssignIndices.push(i);
      }
    }

    if (needsAssignIndices.length > 0) {
      const poolItems = this.getAssignablePoolItems();
      if (poolItems.length > 0) {
        let hostCursor = 0;
        let addrCursor = 0;
        let changedAssignments = false;

        for (let k = 0; k < needsAssignIndices.length; k += 1) {
          const accIdx = needsAssignIndices[k];
          const acc = rawAccounts[accIdx];
          const numPort = Number(acc.cdp_port || 9225 + accIdx);
          let chosen = null;

          // Pass 1: strictly distinct IP host & distinct addr
          while (hostCursor < poolItems.length) {
            const cand = poolItems[hostCursor];
            hostCursor += 1;
            const h = this._extractItemHost(cand);
            if (!usedAddrs.has(cand.addr) && (!h || !usedHosts.has(h))) {
              chosen = cand;
              break;
            }
          }

          // Pass 2: distinct addr (if unique hosts were smaller than total accounts)
          if (!chosen) {
            while (addrCursor < poolItems.length) {
              const cand = poolItems[addrCursor];
              addrCursor += 1;
              if (!usedAddrs.has(cand.addr)) {
                chosen = cand;
                break;
              }
            }
          }

          // Pass 3: even round-robin across entire pool only when accounts > total pool size
          if (!chosen) {
            chosen = poolItems[(numPort - 9225 + k) % poolItems.length];
          }

          if (chosen) {
            usedAddrs.add(chosen.addr);
            const h = this._extractItemHost(chosen);
            if (h) usedHosts.add(h);
            this.portAssignments.set(numPort, chosen.addr);
            validItemByIndex[accIdx] = chosen;
            changedAssignments = true;
          }
        }
        if (changedAssignments) {
          this._statsCache = null;
        }
      }
    }

    const serializedByAddr = new Map();
    const out = new Array(rawAccounts.length);
    for (let i = 0; i < rawAccounts.length; i += 1) {
      const acc = rawAccounts[i];
      const autoRepairing = Boolean(inFlightSet && inFlightSet.has(acc.id));
      if (acc.using_free_pool) {
        const it = validItemByIndex[i];
        let assigned = null;
        if (it) {
          assigned = serializedByAddr.get(it.addr);
          if (!assigned) {
            assigned = this._serializeItem(it);
            serializedByAddr.set(it.addr, assigned);
          }
        }
        out[i] = { ...acc, auto_repairing: autoRepairing, pool_assigned_proxy: assigned };
      } else {
        out[i] = { ...acc, auto_repairing: autoRepairing };
      }
    }
    return out;
  }

  async rotateAllPorts(ports = []) {
    await this.ensureWarmLiveProxies(Math.max(3, Math.min(12, ports.length || 6)), 8000);
    const poolItems = this.getAssignablePoolItems();
    const liveList = this.getLiveItems();
    const assignments = {};
    if (!poolItems.length) return { ok: false, assignments };

    const targetPorts = ports.length
      ? ports
      : Array.from(
          new Set([
            9225,
            ...(this.store?.accounts || []).map((a) => Number(a.cdp_port || 9225)),
            ...Array.from(this.portAssignments.keys()),
          ])
        );

    const usedAddrs = new Set();
    const usedHosts = new Set();
    const startOffset = (this._rrCursor || 0) % poolItems.length;
    this._rrCursor = (startOffset + 1) % poolItems.length;

    for (let idx = 0; idx < targetPorts.length; idx += 1) {
      const p = Number(targetPorts[idx]);
      const prevAddr = this.portAssignments.get(p) || "";
      let chosen = null;

      for (let step = 0; step < poolItems.length; step += 1) {
        const cand = poolItems[(startOffset + idx + step) % poolItems.length];
        const h = this._extractItemHost(cand);
        if (cand.addr !== prevAddr && !usedAddrs.has(cand.addr) && (!h || !usedHosts.has(h))) {
          chosen = cand;
          break;
        }
      }
      if (!chosen) {
        for (let step = 0; step < poolItems.length; step += 1) {
          const cand = poolItems[(startOffset + idx + step) % poolItems.length];
          if (cand.addr !== prevAddr && !usedAddrs.has(cand.addr)) {
            chosen = cand;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = poolItems[(startOffset + idx) % poolItems.length];
      }

      usedAddrs.add(chosen.addr);
      const h = this._extractItemHost(chosen);
      if (h) usedHosts.add(h);
      this.portAssignments.set(p, chosen.addr);
      assignments[p] = this._serializeItem(chosen);
      if (this.proxyManager && typeof this.proxyManager.resetDynamicBridgeSockets === "function") {
        await this.proxyManager.resetDynamicBridgeSockets(`usca_port_${p}`).catch(() => {});
      }
    }
    this.invalidateCaches();
    return { ok: true, liveCount: liveList.length, assignments };
  }

  getAssignedItemForPort(port) {
    const numPort = Number(port || 9225);
    const allowed = new Set(this.getAllowedCountries());
    const addr = this.portAssignments.get(numPort);
    if (addr && this.itemsMap.has(addr)) {
      const it = this.itemsMap.get(addr);
      if (it && it.status !== "die" && !it.isDatacenter && allowed.has(it.country)) {
        return this._serializeItem(it);
      }
    }

    const poolItems = this.getAssignablePoolItems();
    if (!poolItems.length) return null;

    const usedAddrs = new Set();
    const usedHosts = new Set();
    for (const [otherPort, otherAddr] of this.portAssignments.entries()) {
      if (otherPort === numPort) continue;
      usedAddrs.add(otherAddr);
      const otherIt = this.itemsMap.get(otherAddr);
      if (otherIt) {
        const h = this._extractItemHost(otherIt);
        if (h) usedHosts.add(h);
      }
    }

    let chosen =
      poolItems.find((it) => {
        const h = this._extractItemHost(it);
        return !usedAddrs.has(it.addr) && (!h || !usedHosts.has(h));
      }) ||
      poolItems.find((it) => !usedAddrs.has(it.addr)) ||
      poolItems[Math.abs(numPort - 9225) % poolItems.length];

    if (chosen) {
      this.portAssignments.set(numPort, chosen.addr);
      this._statsCache = null;
      return this._serializeItem(chosen);
    }
    return null;
  }

  _serializeItem(item) {
    return {
      key: item.key,
      addr: item.addr,
      displayAddr: item.displayAddr || item.proxyUrl,
      rawUri: item.rawUri || undefined,
      isEncryptedTunnel: Boolean(item.isEncryptedTunnel),
      proxyUrl: item.proxyUrl,
      country: item.country,
      flag: item.flag,
      city: item.city || "",
      isp: item.isp || "",
      isDatacenter: Boolean(item.isDatacenter),
      protocols: item.protocols,
      activeScheme: item.activeScheme,
      repoAlive: item.repoAlive,
      repoLatencyMs: item.repoLatencyMs,
      status: item.status,
      latencyMs: item.latencyMs || 0,
      emaLatencyMs: item.emaLatencyMs || item.latencyMs || 0,
      museAssignedVerified: Boolean(item.museAssignedVerified),
      verifiedExitUsCa: Boolean(item.verifiedExitUsCa),
      qualityScore: Math.round(computeProxyQualityScore(item)),
      lastCheckedAt: item.lastCheckedAt || 0,
      lastError: item.lastError || "",
    };
  }

  getStats() {
    const now = Date.now();
    if (
      this._statsCache &&
      !this.checkJob.running &&
      !this.syncing &&
      this._statsMapSize === this.itemsMap.size &&
      this._statsAssignSize === this.portAssignments.size &&
      now - (this._statsCacheAt || 0) < 1200
    ) {
      return {
        ...this._statsCache,
        lastSyncedAt: this.lastSyncedAt,
        syncing: this.syncing,
        useFreeProxyPool: Boolean(this.store?.settings?.useFreeProxyPool),
        freeProxyCountries: this.store?.settings?.freeProxyCountries || "US,CA",
        checkJob: { ...this.checkJob },
      };
    }

    let usTotal = 0;
    let caTotal = 0;
    let mxTotal = 0;
    let sgTotal = 0;
    let liveCount = 0;
    let liveUs = 0;
    let liveCa = 0;
    let liveMx = 0;
    let liveSg = 0;
    let dieCount = 0;
    let untestedCount = 0;
    let repoAliveCount = 0;

    for (const item of this.itemsMap.values()) {
      if (item.country === "US") usTotal += 1;
      else if (item.country === "CA") caTotal += 1;
      else if (item.country === "MX") mxTotal += 1;
      else if (item.country === "SG") sgTotal += 1;

      if (item.repoAlive) repoAliveCount += 1;
      if (item.status === "live") {
        liveCount += 1;
        if (item.country === "US") liveUs += 1;
        else if (item.country === "CA") liveCa += 1;
        else if (item.country === "MX") liveMx += 1;
        else if (item.country === "SG") liveSg += 1;
      } else if (item.status === "die") {
        dieCount += 1;
      } else {
        untestedCount += 1;
      }
    }

    const activeAssignments = {};
    const serializedByAddr = new Map();
    for (const [port, addr] of this.portAssignments.entries()) {
      const it = this.itemsMap.get(addr);
      if (it) {
        let ser = serializedByAddr.get(addr);
        if (!ser) {
          ser = this._serializeItem(it);
          serializedByAddr.set(addr, ser);
        }
        activeAssignments[port] = ser;
      }
    }

    const snapshot = {
      sourceRepo: HPROXY_REPO_URL,
      total: this.itemsMap.size,
      usTotal,
      caTotal,
      mxTotal,
      sgTotal,
      repoAliveCount,
      liveCount,
      liveUs,
      liveCa,
      liveMx,
      liveSg,
      dieCount,
      untestedCount,
      lastSyncedAt: this.lastSyncedAt,
      syncing: this.syncing,
      useFreeProxyPool: Boolean(this.store?.settings?.useFreeProxyPool),
      freeProxyCountries: this.store?.settings?.freeProxyCountries || "US,CA",
      checkJob: { ...this.checkJob },
      activeAssignments,
    };
    this._statsCache = snapshot;
    this._statsCacheAt = now;
    this._statsMapSize = this.itemsMap.size;
    this._statsAssignSize = this.portAssignments.size;
    return snapshot;
  }

  queryItems({
    status = "all",
    country = "all",
    protocol = "all",
    q = "",
    limit = 150,
    offset = 0,
  } = {}) {
    const search = String(q || "").trim().toLowerCase();
    let list = Array.from(this.itemsMap.values());

    const upperCountry = String(country || "").toUpperCase();
    if (SUPPORTED_COUNTRY_SET.has(upperCountry)) {
      list = list.filter((x) => x.country === upperCountry);
    }
    if (status === "live" || status === "die" || status === "untested") {
      list = list.filter((x) => x.status === status);
    } else if (status === "repo_alive") {
      list = list.filter((x) => x.repoAlive);
    }
    if (protocol === "encrypted") {
      list = list.filter((x) => Boolean(x.isEncryptedTunnel));
    } else if (protocol !== "all" && protocol) {
      list = list.filter(
        (x) => x.activeScheme === protocol || (x.protocols || []).includes(protocol)
      );
    }
    if (search) {
      list = list.filter(
        (x) =>
          x.addr.toLowerCase().includes(search) ||
          (x.displayAddr && x.displayAddr.toLowerCase().includes(search)) ||
          (x.city && x.city.toLowerCase().includes(search)) ||
          (x.isp && x.isp.toLowerCase().includes(search))
      );
    }

    list.sort((a, b) => {
      const scoreStatus = (s) => (s === "live" ? 0 : s === "untested" ? 1 : 2);
      const ds = scoreStatus(a.status) - scoreStatus(b.status);
      if (ds !== 0) return ds;
      if (a.status === "live" && b.status === "live") {
        return (a.latencyMs || 9999) - (b.latencyMs || 9999);
      }
      if (Boolean(a.isDatacenter) !== Boolean(b.isDatacenter)) {
        return a.isDatacenter ? 1 : -1;
      }
      if (a.repoAlive !== b.repoAlive) return a.repoAlive ? -1 : 1;
      const dp = rankProtocols(a.protocols) - rankProtocols(b.protocols);
      if (dp !== 0) return dp;
      return a.repoLatencyMs - b.repoLatencyMs;
    });

    const totalFiltered = list.length;
    const lim = Math.max(1, Math.min(500, Number(limit) || 150));
    const off = Math.max(0, Number(offset) || 0);
    const items = list.slice(off, off + lim).map((x) => this._serializeItem(x));

    return {
      totalFiltered,
      offset: off,
      limit: lim,
      items,
    };
  }
}

module.exports = {
  FreeProxyPool,
  AUTO_PROXY_TOKEN,
  SUPPORTED_PROXY_COUNTRIES,
  HPROXY_REPO_URL,
  rankProtocols,
  computeProxyQualityScore,
};
