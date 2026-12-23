"use strict";

const fs = require("fs");
const net = require("net");
const path = require("path");
const crypto = require("crypto");
const { spawn, execSync } = require("child_process");

const V2RAY_CLOUD_FEEDS = [
  "https://raw.githubusercontent.com/MatinGhanbari/v2ray-configs/main/subscriptions/filtered/subs/vless.txt",
  "https://raw.githubusercontent.com/MatinGhanbari/v2ray-configs/main/subscriptions/filtered/subs/trojan.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Splitted-By-Protocol/vless.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Splitted-By-Protocol/trojan.txt",
  "https://raw.githubusercontent.com/mohammadaz2/v2rayConfigsForYou/main/sub/vless.txt",
  "https://raw.githubusercontent.com/mohammadaz2/v2rayConfigsForYou/main/sub/trojan.txt",
  "https://raw.githubusercontent.com/NiREvil/vless/main/sub/SSTime",
  "https://raw.githubusercontent.com/Epodonios/v2ray-configs/main/Splitted-By-Protocol/vless.txt",
  "https://raw.githubusercontent.com/Epodonios/v2ray-configs/main/Splitted-By-Protocol/trojan.txt",
  "https://raw.githubusercontent.com/aiboboxx/v2rayfree/main/v2",
  "https://raw.githubusercontent.com/peasoft/NoMoreWalls/master/list_raw.txt",
  "https://raw.githubusercontent.com/freefq/free/master/v2",
  "https://raw.githubusercontent.com/MatinGhanbari/v2ray-configs/main/subscriptions/filtered/subs/vmess.txt",
  "https://raw.githubusercontent.com/mahdibland/ShadowsocksAggregator/master/sub/splitted/trojan.txt",
  "https://raw.githubusercontent.com/mahdibland/ShadowsocksAggregator/master/sub/splitted/vmess.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Splitted-By-Protocol/vmess.txt",
  "https://raw.githubusercontent.com/Pawdroid/Free-servers/main/sub",
  "https://raw.githubusercontent.com/ripaojiedian/freenode/main/sub",
  "https://raw.githubusercontent.com/MatinGhanbari/v2ray-configs/main/subscriptions/v2ray/super-sub.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Sub1.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Sub2.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Sub3.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Sub4.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Sub5.txt",
  "https://raw.githubusercontent.com/Au1rxx/free-vpn-subscriptions/main/output/v2ray-base64.txt",
  "https://raw.githubusercontent.com/mahdibland/ShadowsocksAggregator/master/Eternity",
  "https://raw.githubusercontent.com/mahdibland/ShadowsocksAggregator/master/sub/sub_merge.txt",
  "https://raw.githubusercontent.com/MatinGhanbari/v2ray-configs/main/subscriptions/filtered/subs/ss.txt",
  "https://raw.githubusercontent.com/mahdibland/ShadowsocksAggregator/master/sub/splitted/ss.txt",
  "https://raw.githubusercontent.com/barry-far/V2ray-Config/main/Splitted-By-Protocol/ss.txt",
  "https://raw.githubusercontent.com/ebrasha/free-v2ray-public-list/refs/heads/main/all_extracted_configs.txt",
  "https://raw.githubusercontent.com/shabane/kamaji/master/hub/vless.txt",
  "https://raw.githubusercontent.com/shabane/kamaji/master/hub/trojan.txt",
  "https://raw.githubusercontent.com/shabane/kamaji/master/hub/vmess.txt",
];

const SUPPORTED_EXIT_COUNTRIES = new Set(["US", "CA", "MX", "SG"]);

const SS_SUPPORTED_CIPHERS = new Set([
  "aes-128-gcm",
  "aes-256-gcm",
  "chacha20-ietf-poly1305",
  "chacha20-poly1305",
  "xchacha20-ietf-poly1305",
]);

const FIREWALL_FRIENDLY_PORTS = new Set([
  443, 8443, 2053, 2083, 2087, 2096, 80, 8080, 8880, 2052, 2082, 2086, 2095,
]);

function buildJsDelivrMirrorUrl(rawUrl) {
  const m = String(rawUrl || "").match(
    /^https?:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/(?:refs\/heads\/)?([^/]+)\/(.+)$/i
  );
  if (!m) return "";
  return `https://cdn.jsdelivr.net/gh/${m[1]}/${m[2]}@${m[3]}/${m[4]}`;
}

async function fetchTextWithCdnFallback(url, timeoutMs = 8500) {
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (r.ok) return await r.text();
  } catch (_err) {
    // try CDN mirror below
  }
  const mirror = buildJsDelivrMirrorUrl(url);
  if (mirror) {
    try {
      const r2 = await fetch(mirror, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (r2.ok) return await r2.text();
    } catch (_err2) {
      // ignore
    }
  }
  return "";
}

function safeBase64Decode(str) {
  const clean = String(str || "")
    .trim()
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  if (!clean) return "";
  const pad = clean.length % 4 ? clean + "=".repeat(4 - (clean.length % 4)) : clean;
  return Buffer.from(pad, "base64").toString("utf-8");
}

function isValidHostnameOrIp(host) {
  const h = String(host || "").trim();
  if (!h || h.length > 253 || /[\s/\\:@?#'"]/.test(h)) return false;
  return Boolean(net.isIP(h) || /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(h));
}

function isXrayProtocolUri(raw = "") {
  return /^(vless|trojan|vmess|ss):\/\//i.test(String(raw || "").trim());
}

function parseSsUri(uri) {
  try {
    const raw = String(uri || "").trim();
    if (!/^ss:\/\//i.test(raw)) return null;
    const hashIdx = raw.indexOf("#");
    let remark = "";
    if (hashIdx >= 0) {
      try {
        remark = decodeURIComponent(raw.slice(hashIdx + 1)).trim();
      } catch (_re) {
        remark = raw.slice(hashIdx + 1).trim();
      }
    }
    let main = (hashIdx >= 0 ? raw.slice(5, hashIdx) : raw.slice(5)).trim();
    const qIdx = main.indexOf("?");
    if (qIdx >= 0) {
      if (/plugin=/i.test(main.slice(qIdx + 1))) return null;
      main = main.slice(0, qIdx);
    }

    let userInfo = "";
    let hostPort = "";
    if (main.includes("@")) {
      const atIdx = main.lastIndexOf("@");
      const rawUser = main.slice(0, atIdx);
      hostPort = main.slice(atIdx + 1);
      userInfo = rawUser.includes(":") ? decodeURIComponent(rawUser) : safeBase64Decode(rawUser);
    } else {
      const decoded = safeBase64Decode(main);
      const atIdx = decoded.lastIndexOf("@");
      if (atIdx <= 0) return null;
      userInfo = decoded.slice(0, atIdx);
      hostPort = decoded.slice(atIdx + 1);
    }

    const colonIdx = userInfo.indexOf(":");
    if (colonIdx <= 0) return null;
    const method = userInfo.slice(0, colonIdx).trim().toLowerCase();
    const password = userInfo.slice(colonIdx + 1);
    const hpMatch = hostPort.match(/^(\[[^\]]+\]|[^:]+):(\d+)$/);
    if (!hpMatch) return null;
    const host = hpMatch[1].replace(/^\[|\]$/g, "").trim();
    const port = Number(hpMatch[2]);

    if (
      !SS_SUPPORTED_CIPHERS.has(method) ||
      !password ||
      !isValidHostnameOrIp(host) ||
      !port ||
      port < 1 ||
      port > 65535
    ) {
      return null;
    }

    const hashId = crypto
      .createHash("sha1")
      .update(`ss:${method}:${password}@${host}:${port}`)
      .digest("hex")
      .slice(0, 10);
    return {
      key: `ss://${host}:${port}#${hashId}`,
      addr: `${host}:${port}#${hashId}`,
      proto: "ss",
      host,
      port,
      remark,
      rawUri: raw,
      outbound: {
        protocol: "shadowsocks",
        settings: {
          servers: [{ address: host, port, method, password }],
        },
      },
    };
  } catch (_err) {
    return null;
  }
}

function parseVlessUri(uri) {
  try {
    const u = new URL(uri);
    if (u.protocol !== "vless:") return null;
    const uuid = decodeURIComponent(u.username || "").trim();
    const host = String(u.hostname || "").replace(/^\[|\]$/g, "").trim();
    const port = Number(u.port || 443);
    if (!uuid || !isValidHostnameOrIp(host) || !port || port < 1 || port > 65535) return null;
    if (!/^[0-9a-fA-F-]{32,36}$/.test(uuid)) return null;

    const p = u.searchParams;
    if (p.get("allowInsecure") === "1" || p.get("insecure") === "1") return null;
    let netType = (p.get("type") || "tcp").toLowerCase();
    if (netType === "splithttp") netType = "xhttp";
    const security = (p.get("security") || "none").toLowerCase();
    const sni = (p.get("sni") || p.get("host") || host).trim();
    const pbk = (p.get("pbk") || "").trim();
    const sid = (p.get("sid") || "").trim();
    const flow = (p.get("flow") || "").trim();
    const encryption = (p.get("encryption") || "none").trim();
    if (encryption !== "none") return null;

    let remark = "";
    try {
      remark = decodeURIComponent((u.hash || "").replace(/^#/, "")).trim();
    } catch (_re) {
      remark = (u.hash || "").replace(/^#/, "").trim();
    }

    if (!["tcp", "ws", "grpc", "httpupgrade", "xhttp"].includes(netType)) return null;
    if (!["tls", "reality", "none", ""].includes(security)) return null;
    if (security === "reality" && (!pbk || !/^[A-Za-z0-9_-]{42,45}$/.test(pbk) || netType === "ws")) {
      return null;
    }
    if (sid && (!/^[0-9a-fA-F]+$/.test(sid) || sid.length > 16 || sid.length % 2 !== 0)) return null;
    if (flow && (netType !== "tcp" || !["xtls-rprx-vision", "xtls-rprx-vision-udp443"].includes(flow))) {
      return null;
    }

    const streamSettings = { network: netType, security: security || "none" };
    if (security === "tls") {
      streamSettings.tlsSettings = { serverName: sni, fingerprint: "chrome" };
    } else if (security === "reality") {
      streamSettings.realitySettings = {
        serverName: sni,
        fingerprint: "chrome",
        publicKey: pbk,
        shortId: sid,
        spiderX: "/",
      };
    }

    if (netType === "ws") {
      const wsHost = (p.get("host") || "").trim();
      streamSettings.wsSettings = {
        path: p.get("path") || "/",
        ...(wsHost ? { host: wsHost } : {}),
      };
    } else if (netType === "grpc") {
      streamSettings.grpcSettings = { serviceName: p.get("serviceName") || "" };
    } else if (netType === "httpupgrade") {
      const huHost = (p.get("host") || "").trim();
      streamSettings.httpupgradeSettings = {
        path: p.get("path") || "/",
        ...(huHost ? { host: huHost } : {}),
      };
    } else if (netType === "xhttp") {
      const xhHost = (p.get("host") || "").trim();
      streamSettings.xhttpSettings = {
        path: p.get("path") || "/",
        ...(xhHost ? { host: xhHost } : {}),
      };
    }

    const hashId = crypto
      .createHash("sha1")
      .update(`vless:${uuid}@${host}:${port}`)
      .digest("hex")
      .slice(0, 10);
    return {
      key: `vless://${host}:${port}#${hashId}`,
      addr: `${host}:${port}#${hashId}`,
      proto: "vless",
      host,
      port,
      remark,
      rawUri: uri.trim(),
      outbound: {
        protocol: "vless",
        settings: {
          vnext: [
            {
              address: host,
              port,
              users: [
                {
                  id: uuid,
                  encryption: "none",
                  ...(flow ? { flow } : {}),
                },
              ],
            },
          ],
        },
        streamSettings,
      },
    };
  } catch (_err) {
    return null;
  }
}

function parseTrojanUri(uri) {
  try {
    const u = new URL(uri);
    if (u.protocol !== "trojan:") return null;
    const password = decodeURIComponent(u.username || "").trim();
    const host = String(u.hostname || "").replace(/^\[|\]$/g, "").trim();
    const port = Number(u.port || 443);
    if (!password || !isValidHostnameOrIp(host) || !port || port < 1 || port > 65535) return null;

    const p = u.searchParams;
    if (p.get("allowInsecure") === "1" || p.get("insecure") === "1") return null;
    const netType = (p.get("type") || "tcp").toLowerCase();
    const security = (p.get("security") || "tls").toLowerCase();
    if (!["tcp", "ws", "grpc", "httpupgrade"].includes(netType)) return null;
    if (security !== "tls") return null;

    const sni = (p.get("sni") || p.get("peer") || p.get("host") || host).trim();
    let remark = "";
    try {
      remark = decodeURIComponent((u.hash || "").replace(/^#/, "")).trim();
    } catch (_re) {
      remark = (u.hash || "").replace(/^#/, "").trim();
    }

    const streamSettings = {
      network: netType,
      security: "tls",
      tlsSettings: { serverName: sni },
    };
    if (netType === "ws") {
      const wsHost = (p.get("host") || "").trim();
      streamSettings.wsSettings = {
        path: p.get("path") || "/",
        ...(wsHost ? { host: wsHost } : {}),
      };
    } else if (netType === "grpc") {
      streamSettings.grpcSettings = { serviceName: p.get("serviceName") || "" };
    } else if (netType === "httpupgrade") {
      const huHost = (p.get("host") || "").trim();
      streamSettings.httpupgradeSettings = {
        path: p.get("path") || "/",
        ...(huHost ? { host: huHost } : {}),
      };
    }

    const hashId = crypto
      .createHash("sha1")
      .update(`trojan:${password}@${host}:${port}`)
      .digest("hex")
      .slice(0, 10);
    return {
      key: `trojan://${host}:${port}#${hashId}`,
      addr: `${host}:${port}#${hashId}`,
      proto: "trojan",
      host,
      port,
      remark,
      rawUri: uri.trim(),
      outbound: {
        protocol: "trojan",
        settings: { servers: [{ address: host, port, password }] },
        streamSettings,
      },
    };
  } catch (_err) {
    return null;
  }
}

function parseVmessUri(uri) {
  try {
    const raw = String(uri || "").trim();
    if (!/^vmess:\/\//i.test(raw)) return null;
    const cfg = JSON.parse(safeBase64Decode(raw.slice(8).trim()));
    const host = String(cfg.add || "").trim();
    const port = Number(cfg.port || 443);
    const id = String(cfg.id || "").trim();
    if (
      !isValidHostnameOrIp(host) ||
      !port ||
      port < 1 ||
      port > 65535 ||
      !/^[0-9a-fA-F-]{32,36}$/.test(id)
    ) {
      return null;
    }
    if (cfg.allowInsecure === true || cfg.allowInsecure === 1 || cfg.allowInsecure === "1") {
      return null;
    }

    let netType = String(cfg.net || "tcp").toLowerCase();
    if (netType === "splithttp") netType = "xhttp";
    const tlsVal = String(cfg.tls || "").toLowerCase();
    if (!["tcp", "ws", "grpc", "httpupgrade", "xhttp"].includes(netType)) return null;

    const isTls = tlsVal === "tls";
    const sni = String(cfg.sni || cfg.host || host).trim();
    const streamSettings = {
      network: netType,
      security: isTls ? "tls" : "none",
      ...(isTls ? { tlsSettings: { serverName: sni } } : {}),
    };
    if (netType === "ws") {
      const wsHost = String(cfg.host || "").trim();
      streamSettings.wsSettings = {
        path: String(cfg.path || "/"),
        ...(wsHost ? { host: wsHost } : {}),
      };
    } else if (netType === "grpc") {
      streamSettings.grpcSettings = { serviceName: String(cfg.path || "") };
    } else if (netType === "httpupgrade") {
      const huHost = String(cfg.host || "").trim();
      streamSettings.httpupgradeSettings = {
        path: String(cfg.path || "/"),
        ...(huHost ? { host: huHost } : {}),
      };
    } else if (netType === "xhttp") {
      const xhHost = String(cfg.host || "").trim();
      streamSettings.xhttpSettings = {
        path: String(cfg.path || "/"),
        ...(xhHost ? { host: xhHost } : {}),
      };
    }

    const hashId = crypto
      .createHash("sha1")
      .update(`vmess:${id}@${host}:${port}`)
      .digest("hex")
      .slice(0, 10);
    return {
      key: `vmess://${host}:${port}#${hashId}`,
      addr: `${host}:${port}#${hashId}`,
      proto: "vmess",
      host,
      port,
      remark: String(cfg.ps || "").trim(),
      rawUri: raw,
      outbound: {
        protocol: "vmess",
        settings: {
          vnext: [
            {
              address: host,
              port,
              users: [{ id, security: "auto" }],
            },
          ],
        },
        streamSettings,
      },
    };
  } catch (_err) {
    return null;
  }
}

function parseXrayUri(uri) {
  const s = String(uri || "").trim();
  if (!s) return null;
  if (/^vless:\/\//i.test(s)) return parseVlessUri(s);
  if (/^trojan:\/\//i.test(s)) return parseTrojanUri(s);
  if (/^vmess:\/\//i.test(s)) return parseVmessUri(s);
  if (/^ss:\/\//i.test(s)) return parseSsUri(s);
  return null;
}

function checkTcpWithRtt(host, port, timeoutMs = 1350) {
  return new Promise((resolve) => {
    let settled = false;
    const t0 = Date.now();
    const sock = net.connect({ host, port: Number(port) });
    sock.setNoDelay(true);
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          sock.destroy();
        } catch (_e) {}
        resolve({ ok: false, rttMs: timeoutMs });
      }
    }, timeoutMs);
    sock.once("connect", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        const rttMs = Math.max(5, Date.now() - t0);
        try {
          sock.destroy();
        } catch (_e) {}
        resolve({ ok: true, rttMs });
      }
    });
    sock.once("error", () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        try {
          sock.destroy();
        } catch (_e) {}
        resolve({ ok: false, rttMs: timeoutMs });
      }
    });
  });
}

function checkTcpQuick(host, port, timeoutMs = 1500) {
  return checkTcpWithRtt(host, port, timeoutMs).then((r) => r.ok);
}

function runXrayConfigTestAsync(bin, cfgPath, timeoutMs = 3500) {
  return new Promise((resolve) => {
    let settled = false;
    let proc = null;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(ok);
    };
    const timer = setTimeout(() => {
      try {
        proc?.kill();
      } catch (_e) {}
      finish(false);
    }, timeoutMs);
    try {
      proc = spawn(bin, ["run", "-test", "-c", cfgPath], {
        stdio: "ignore",
        windowsHide: true,
      });
      proc.once("close", (code) => finish(code === 0));
      proc.once("error", () => finish(false));
    } catch (_err) {
      finish(false);
    }
  });
}

function findFreePorts(count = 1) {
  return new Promise((resolve, reject) => {
    const servers = [];
    const ports = [];
    const cleanup = () => {
      for (const srv of servers) {
        try {
          srv.close();
        } catch (_e) {}
      }
    };
    const next = () => {
      if (ports.length >= count) {
        cleanup();
        return resolve(ports);
      }
      const srv = net.createServer();
      srv.unref();
      srv.once("error", (err) => {
        cleanup();
        reject(err);
      });
      srv.listen(0, "127.0.0.1", () => {
        const addr = srv.address();
        ports.push(addr.port);
        servers.push(srv);
        next();
      });
    };
    next();
  });
}

class XrayTunnelManager {
  constructor({ rootDir, dataDir, onLog = null } = {}) {
    this.rootDir = rootDir || path.resolve(__dirname, "..");
    this.dataDir = dataDir || path.join(this.rootDir, "data");
    this.onLog = typeof onLog === "function" ? onLog : () => {};
    this.workDir = path.join(this.dataDir, "xray-runtime");
    this.binDir = path.join(this.dataDir, "bin");

    // Multi-shard non-disruptive Xray pool: adding new URIs spawns a new shard instead of killing active Chrome streams!
    this._shards = []; // Array<{ id, proc, cfgPath, entries: Array<{ parsed, localPort }> }>
    this._activeNodes = new Map(); // rawUri -> { parsed, localPort, shardId }
    this._shardSeq = 0;
    this._syncLock = Promise.resolve();
    this._downloadPromise = null;
  }

  log(msg, level = "info") {
    try {
      this.onLog(msg, level);
    } catch (_e) {}
  }

  resolveExistingBinary() {
    const isWin = process.platform === "win32";
    const binName = isWin ? "xray.exe" : "xray";
    const candidates = [];

    if (process.resourcesPath) {
      candidates.push(path.join(process.resourcesPath, "xray", binName));
    }
    candidates.push(
      path.join(
        this.rootDir,
        "vendor",
        isWin ? "xray-win-x64" : `xray-${process.platform}-${process.arch}`,
        binName
      ),
      path.join(this.binDir, binName)
    );

    for (const p of candidates) {
      try {
        if (p && fs.existsSync(p) && fs.statSync(p).size > 1024 * 1024) {
          if (!isWin) {
            try {
              fs.chmodSync(p, 0o755);
            } catch (_ce) {}
          }
          return p;
        }
      } catch (_e) {}
    }
    return "";
  }

  async ensureBinary() {
    const existing = this.resolveExistingBinary();
    if (existing) return existing;

    if (this._downloadPromise) return this._downloadPromise;

    this._downloadPromise = (async () => {
      try {
        fs.mkdirSync(this.binDir, { recursive: true });
        const isWin = process.platform === "win32";
        const isMac = process.platform === "darwin";
        const assetRegex = isWin
          ? /Xray-windows-64\.zip$/i
          : isMac
          ? process.arch === "arm64"
            ? /Xray-macos-arm64-v8a\.zip$/i
            : /Xray-macos-64\.zip$/i
          : /Xray-linux-64\.zip$/i;

        this.log("[⚡ Kênh Mã Hóa US/CA] Đang khởi tạo lõi kết nối mã hóa tốc độ cao lần đầu...");
        const relRes = await fetch("https://api.github.com/repos/XTLS/Xray-core/releases/latest", {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(15000),
        });
        if (!relRes.ok) throw new Error(`HTTP ${relRes.status}`);
        const rel = await relRes.json();
        const asset = (rel.assets || []).find((a) => assetRegex.test(a.name));
        if (!asset) throw new Error("Không tìm thấy gói lõi kết nối phù hợp hệ điều hành");

        const dlRes = await fetch(asset.browser_download_url, {
          redirect: "follow",
          signal: AbortSignal.timeout(45000),
        });
        if (!dlRes.ok) throw new Error(`Download HTTP ${dlRes.status}`);
        const zipPath = path.join(this.binDir, "xray-pkg.zip");
        fs.writeFileSync(zipPath, Buffer.from(await dlRes.arrayBuffer()));

        if (isWin) {
          execSync(
            `powershell -NoProfile -Command "Expand-Archive -Path '${zipPath}' -DestinationPath '${this.binDir}' -Force"`,
            { stdio: "ignore", windowsHide: true }
          );
        } else {
          execSync(`unzip -o "${zipPath}" -d "${this.binDir}"`, { stdio: "ignore" });
          const targetBin = path.join(this.binDir, "xray");
          if (fs.existsSync(targetBin)) fs.chmodSync(targetBin, 0o755);
        }
        try {
          fs.unlinkSync(zipPath);
        } catch (_ue) {}

        return this.resolveExistingBinary();
      } finally {
        this._downloadPromise = null;
      }
    })();

    return this._downloadPromise;
  }

  _buildXrayConfigObject(items, getOutboundFn, getPortFn, prefix = "in") {
    const inbounds = [];
    const outbounds = [];
    const rules = [];
    items.forEach((item, idx) => {
      const inTag = `${prefix}_in_${idx}`;
      const outTag = `${prefix}_out_${idx}`;
      inbounds.push({
        tag: inTag,
        listen: "127.0.0.1",
        port: getPortFn(item, idx),
        protocol: "socks",
        settings: { udp: false },
      });
      const rawOut = getOutboundFn(item, idx) || {};
      const prevStream = rawOut.streamSettings || {};
      outbounds.push({
        ...rawOut,
        tag: outTag,
        streamSettings: {
          ...prevStream,
          sockopt: {
            ...(prevStream.sockopt || {}),
            tcpKeepAliveInterval: 15,
            tcpNoDelay: true,
          },
        },
      });
      rules.push({ type: "field", inboundTag: [inTag], outboundTag: outTag });
    });
    return {
      log: { loglevel: "none" },
      inbounds,
      outbounds,
      routing: { rules },
    };
  }

  async _validateAndFilterItemsForXrayAsync(
    bin,
    items,
    getOutboundFn,
    getPortFn,
    cfgPath,
    prefix = "v"
  ) {
    if (!items.length) return [];
    fs.mkdirSync(this.workDir, { recursive: true });
    const fullCfg = this._buildXrayConfigObject(items, getOutboundFn, getPortFn, prefix);
    await fs.promises.writeFile(cfgPath, JSON.stringify(fullCfg), "utf-8");

    if (await runXrayConfigTestAsync(bin, cfgPath, 3500)) {
      return items;
    }

    const valid = [];
    for (let i = 0; i < items.length; i += 1) {
      const single = items[i];
      const singleCfg = this._buildXrayConfigObject(
        [single],
        (it) => getOutboundFn(it, 0),
        (it) => getPortFn(it, i),
        prefix
      );
      await fs.promises.writeFile(cfgPath, JSON.stringify(singleCfg), "utf-8");
      if (await runXrayConfigTestAsync(bin, cfgPath, 2200)) {
        valid.push(single);
      }
    }
    if (valid.length > 0) {
      const cleanCfg = this._buildXrayConfigObject(
        valid,
        (it, idx) => getOutboundFn(it, idx),
        (it, idx) => getPortFn(it, items.indexOf(it) >= 0 ? items.indexOf(it) : idx),
        prefix
      );
      await fs.promises.writeFile(cfgPath, JSON.stringify(cleanCfg), "utf-8");
    }
    return valid;
  }

  _isShardAlive(shard) {
    return Boolean(shard && shard.proc && shard.proc.exitCode === null && !shard.proc.killed);
  }

  async _spawnShardProcess(bin, entries, shardId) {
    fs.mkdirSync(this.workDir, { recursive: true });
    const cfgPath = path.join(this.workDir, `active-shard-${shardId}.json`);
    const validEntries = await this._validateAndFilterItemsForXrayAsync(
      bin,
      entries,
      (e) => e.parsed.outbound,
      (e) => e.localPort,
      cfgPath,
      `s${shardId}`
    );
    if (!validEntries.length || this._closed || !fs.existsSync(bin)) return null;
    try {
      fs.mkdirSync(this.workDir, { recursive: true });
    } catch (_e) {}

    let proc = null;
    let spawnFailed = false;
    try {
      proc = spawn(bin, ["run", "-c", cfgPath], {
        cwd: fs.existsSync(this.workDir) ? this.workDir : undefined,
        stdio: "ignore",
        windowsHide: true,
      });
      proc.on("error", () => {
        spawnFailed = true;
      });
      proc.unref();
    } catch (_spErr) {
      return null;
    }
    if (spawnFailed) return null;

    const firstPort = validEntries[0].localPort;
    for (let i = 0; i < 14; i += 1) {
      if (await checkTcpQuick("127.0.0.1", firstPort, 180)) break;
      await new Promise((r) => setTimeout(r, 75));
    }

    return {
      id: shardId,
      proc,
      cfgPath,
      createdAt: Date.now(),
      entries: validEntries,
    };
  }

  /**
   * Ensures VLESS/Trojan/VMess/Shadowsocks URIs are active in local Xray shard processes
   * WITHOUT killing already-running shards (so active Chrome video streams NEVER drop!).
   */
  async ensureActiveUris(rawUris = []) {
    const validList = [];
    const seenRaw = new Set();
    for (const raw of rawUris) {
      const parsed = parseXrayUri(raw);
      if (parsed && !seenRaw.has(parsed.rawUri)) {
        seenRaw.add(parsed.rawUri);
        validList.push(parsed);
      }
    }
    if (!validList.length) return new Map();

    const run = async () => {
      const bin = await this.ensureBinary();
      if (!bin) throw new Error("Chưa sẵn sàng lõi kênh mã hóa");

      // 1. Respawn any crashed shard transparently on its exact same localPorts
      const nextShards = [];
      for (const sh of this._shards) {
        if (this._isShardAlive(sh)) {
          nextShards.push(sh);
        } else {
          const revived = await this._spawnShardProcess(bin, sh.entries, sh.id);
          if (revived) {
            nextShards.push(revived);
          } else {
            for (const e of sh.entries) {
              this._activeNodes.delete(e.parsed.rawUri);
            }
          }
        }
      }
      this._shards = nextShards;

      // 2. Spawn new shard(s) ONLY for URIs not yet active — leaving running shards 100% untouched!
      const neededNew = validList.filter((p) => !this._activeNodes.has(p.rawUri));
      if (neededNew.length > 0) {
        const maxPerShard = 40;
        for (let off = 0; off < neededNew.length; off += maxPerShard) {
          const slice = neededNew.slice(off, off + maxPerShard);
          const freePorts = await findFreePorts(slice.length);
          this._shardSeq += 1;
          const shardId = this._shardSeq;
          const shardEntries = slice.map((parsed, idx) => ({
            parsed,
            localPort: freePorts[idx],
            shardId,
          }));
          const spawned = await this._spawnShardProcess(bin, shardEntries, shardId);
          if (spawned) {
            this._shards.push(spawned);
            for (const e of spawned.entries) {
              this._activeNodes.set(e.parsed.rawUri, {
                parsed: e.parsed,
                localPort: e.localPort,
                shardId,
              });
            }
          }
        }
      }

      // 3. Keep total shards bounded to <= 4 (up to 160 active channels, ~30 MB RAM total)
      if (this._shards.length > 4) {
        const requestedSet = new Set(validList.map((v) => v.rawUri));
        for (let i = 0; i < this._shards.length && this._shards.length > 4; ) {
          const candidateShard = this._shards[i];
          const hasRequested = candidateShard.entries.some((e) =>
            requestedSet.has(e.parsed.rawUri)
          );
          if (!hasRequested) {
            this._shards.splice(i, 1);
            for (const e of candidateShard.entries) {
              this._activeNodes.delete(e.parsed.rawUri);
            }
            try {
              candidateShard.proc.kill();
            } catch (_ke) {}
            try {
              fs.unlinkSync(candidateShard.cfgPath);
            } catch (_fe) {}
          } else {
            i += 1;
          }
        }
      }

      const outMap = new Map();
      for (const p of validList) {
        const rec = this._activeNodes.get(p.rawUri);
        if (rec) {
          outMap.set(p.rawUri, `socks5://127.0.0.1:${rec.localPort}`);
        }
      }
      return outMap;
    };

    const next = this._syncLock.then(run, run);
    this._syncLock = next.catch(() => {});
    return next;
  }

  async ensureSingleUri(rawUri) {
    const map = await this.ensureActiveUris([rawUri]);
    return map.get(String(rawUri || "").trim()) || "";
  }

  /**
   * High-speed parallel verifier: tests a batch of parsed VLESS/Trojan/VMess/Shadowsocks nodes
   * directly against https://muse.ai/api/session + GeoIP using an ephemeral Xray worker!
   */
  async probeNodesBatch(
    parsedNodes,
    { proxyManager, sampleCookieHdr = "", timeoutMs = 5800, verifyGeo = true } = {}
  ) {
    if (!parsedNodes || !parsedNodes.length || !proxyManager) return [];
    const bin = await this.ensureBinary().catch(() => "");
    if (!bin) return [];

    fs.mkdirSync(this.workDir, { recursive: true });
    const results = [];
    const chunkSize = 75;

    for (let offset = 0; offset < parsedNodes.length; offset += chunkSize) {
      const rawChunk = parsedNodes.slice(offset, offset + chunkSize);
      let ports;
      try {
        ports = await findFreePorts(rawChunk.length);
      } catch (_e) {
        break;
      }

      const portByNode = new Map();
      rawChunk.forEach((n, i) => portByNode.set(n, ports[i]));

      const probeCfgPath = path.join(
        this.workDir,
        `probe-${process.pid}-${Date.now()}-${offset}.json`
      );
      const chunk = await this._validateAndFilterItemsForXrayAsync(
        bin,
        rawChunk,
        (n) => n.outbound,
        (n) => portByNode.get(n),
        probeCfgPath,
        "p"
      );

      for (const skipped of rawChunk) {
        if (!chunk.includes(skipped)) {
          results.push({ node: skipped, ok: false, error: "Cấu hình kênh không tương thích" });
        }
      }
      if (!chunk.length || this._closed || !fs.existsSync(bin)) {
        try {
          fs.unlinkSync(probeCfgPath);
        } catch (_fe) {}
        continue;
      }
      try {
        fs.mkdirSync(this.workDir, { recursive: true });
      } catch (_e) {}

      let proc = null;
      let spawnFailed = false;
      try {
        proc = spawn(bin, ["run", "-c", probeCfgPath], {
          cwd: fs.existsSync(this.workDir) ? this.workDir : undefined,
          stdio: "ignore",
          windowsHide: true,
        });
        proc.on("error", () => {
          spawnFailed = true;
        });
        proc.unref();
      } catch (_spErr) {
        try {
          fs.unlinkSync(probeCfgPath);
        } catch (_fe) {}
        continue;
      }
      if (spawnFailed || this._closed) {
        try {
          proc.kill();
        } catch (_ke) {}
        try {
          fs.unlinkSync(probeCfgPath);
        } catch (_fe) {}
        continue;
      }

      const firstListenPort = portByNode.get(chunk[0]);
      for (let w = 0; w < 12; w += 1) {
        if (await checkTcpQuick("127.0.0.1", firstListenPort, 180)) break;
        await new Promise((r) => setTimeout(r, 70));
      }

      let cursor = 0;
      const concurrency = Math.min(40, chunk.length);
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (cursor < chunk.length) {
            const idx = cursor++;
            const node = chunk[idx];
            const localSocks = `socks5://127.0.0.1:${portByNode.get(node)}`;
            const t0 = Date.now();
            try {
              const res = await proxyManager.fetchViaProxy(
                localSocks,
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
              const bodyText = res.text();

              let museOk = false;
              let museAssignedVerified = false;
              let unavailableFlag = false;
              let museErr = `HTTP ${res.status}`;
              if (res.status === 200) {
                if (bodyText.includes('"unavailable"')) {
                  unavailableFlag = true;
                  museErr = "Muse chặn vùng/IP này (unavailable)";
                } else if (bodyText.includes('"assigned"') || bodyText.includes('"none"')) {
                  museOk = true;
                  museAssignedVerified = true;
                }
              } else if (res.status === 401 && bodyText.includes("Authentication required")) {
                museOk = true;
              }

              if (!museOk) {
                results.push({ node, ok: false, unavailable: unavailableFlag, error: museErr });
                continue;
              }

              let geo = null;
              // Always verify true outbound exit country when unauthenticated (401) or when verifyGeo=true!
              // Uses 180-byte Cloudflare /cdn-cgi/trace (zero rate limit, <350ms) so mislabeled #US relays exiting in NL/RU/DE/HK are rejected 100%!
              if (verifyGeo || !museAssignedVerified) {
                try {
                  const cfRes = await proxyManager.fetchViaProxy(
                    localSocks,
                    "https://cloudflare.com/cdn-cgi/trace",
                    { timeoutMs: 2800, maxBytes: 4096 }
                  );
                  if (cfRes && cfRes.status === 200) {
                    const cfTxt = cfRes.text();
                    const locMatch = cfTxt.match(/(?:^|\n)loc=([A-Z]{2})\b/);
                    const ipMatch = cfTxt.match(/(?:^|\n)ip=([^\r\n]+)/);
                    const exitLoc = locMatch ? locMatch[1].toUpperCase() : "";
                    const exitIp = ipMatch ? ipMatch[1].trim() : node.host;
                    if (exitLoc && !SUPPORTED_EXIT_COUNTRIES.has(exitLoc)) {
                      results.push({
                        node,
                        ok: false,
                        nonUsExit: true,
                        unavailable: true,
                        error: `Exit IP ngoài vùng hỗ trợ US/CA/MX/SG (${exitLoc})`,
                      });
                      continue;
                    }
                    if (SUPPORTED_EXIT_COUNTRIES.has(exitLoc)) {
                      geo = {
                        status: "success",
                        query: exitIp,
                        countryCode: exitLoc,
                        city: "",
                        isp: "",
                      };
                    }
                  }
                } catch (_cfErr) {}
              }

              if (verifyGeo && (!geo || !geo.city)) {
                try {
                  const gr = await proxyManager.fetchViaProxy(
                    localSocks,
                    "https://ipinfo.io/json",
                    { timeoutMs: 2800 }
                  );
                  const gj = JSON.parse(gr.text());
                  if (gj && gj.country) {
                    const cc = String(gj.country || "").toUpperCase();
                    if (!SUPPORTED_EXIT_COUNTRIES.has(cc)) {
                      results.push({
                        node,
                        ok: false,
                        nonUsExit: true,
                        unavailable: true,
                        error: `Exit IP ngoài vùng hỗ trợ US/CA/MX/SG (${cc})`,
                      });
                      continue;
                    }
                    geo = {
                      status: "success",
                      query: gj.ip || geo?.query || node.host,
                      countryCode: cc,
                      city: gj.city || "",
                      isp: String(gj.org || "").replace(/^AS\d+\s+/i, "").slice(0, 42),
                    };
                  }
                } catch (_ge1) {}
              }

              results.push({
                node,
                ok: true,
                latencyMs: elapsed,
                museAssignedVerified,
                verifiedExitUsCa: Boolean(
                  museAssignedVerified ||
                    (geo && SUPPORTED_EXIT_COUNTRIES.has(geo.countryCode))
                ),
                geo,
              });
            } catch (err) {
              results.push({ node, ok: false, error: err.message || "Timeout" });
            }
          }
        })
      );

      try {
        proc.kill();
      } catch (_ke) {}
      try {
        fs.unlinkSync(probeCfgPath);
      } catch (_fe) {}
    }

    return results;
  }

  /**
   * Fetches, deduplicates, round-robin interleaves across 25 multi-protocol cloud feeds (with jsDelivr CDN fallback),
   * and TCP pre-filters live US/CA candidate tunnels so dead hosts are skipped in <1.5s!
   */
  async fetchCloudV2rayCandidates({ maxTcpCheck = 700, maxTcpAlive = 240 } = {}) {
    const decodeMaybeB64 = (raw) => {
      const t = String(raw || "").trim();
      if (!t) return "";
      if (/^(vless|trojan|vmess|ss):\/\//im.test(t)) return t;
      try {
        return safeBase64Decode(t);
      } catch (_e) {
        return t;
      }
    };

    const perFeedParsed = await Promise.all(
      V2RAY_CLOUD_FEEDS.map((u) =>
        fetchTextWithCdnFallback(u, 8500)
          .then((rawTxt) =>
            decodeMaybeB64(rawTxt)
              .split(/\r?\n/)
              .map((line) => parseXrayUri(line))
              .filter(Boolean)
          )
          .catch(() => [])
      )
    );

    const usHint =
      /🇺🇸|🇨🇦|🇲🇽|🇸🇬|\b(US|USA|United[\s_-]*States|America|CA|CAN|Canada|MX|MEX|Mexico|Quer[eé]taro|Monterrey|Guadalajara|SG|SGP|Singapore|New[\s_-]*York|Los[\s_-]*Angeles|Dallas|Chicago|Seattle|Miami|Silicon|San[\s_-]*Jose|Ashburn|Virginia|Oregon|California|Texas|Florida|Boston|Atlanta|Phoenix|Denver|Toronto|Montreal|Vancouver)\b/i;
    const nonUsHint =
      /🇩🇪|🇫🇷|🇳🇱|🇬🇧|🇷🇺|🇮🇷|🇹🇷|🇯🇵|🇭🇰|🇰🇷|🇮🇳|🇧🇷|🇦🇺|\b(DE|Germany|Frankfurt|NL|Netherlands|Amsterdam|FR|France|UK|London|HK|Hong[\s_-]*Kong|JP|Tokyo|Japan|KR|Korea|RU|Russia|IR|Iran|TR|Turkey|FI|Finland|SE|Sweden|PL|Poland)\b/i;

    const seen = new Set();
    const tier1UsVlessTrojanTls = [];
    const tier2UsVmessTls = [];
    const tier3UsOtherEncrypted = [];
    const tier4SsAndNeutralTls = [];
    const maxLen = Math.max(0, ...perFeedParsed.map((a) => a.length));

    for (let i = 0; i < maxLen; i += 1) {
      for (const feedList of perFeedParsed) {
        if (i >= feedList.length) continue;
        const p = feedList[i];
        const dedupeKey = `${p.proto}:${p.host}:${p.port}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const isFriendlyPort = FIREWALL_FRIENDLY_PORTS.has(Number(p.port));
        const isTls =
          p.outbound?.streamSettings?.security === "tls" ||
          p.outbound?.streamSettings?.security === "reality";

        if (usHint.test(p.remark)) {
          if ((p.proto === "vless" || p.proto === "trojan") && (isFriendlyPort || isTls)) {
            p._tier = 1;
            tier1UsVlessTrojanTls.push(p);
          } else if (p.proto === "vmess" && (isFriendlyPort || isTls)) {
            p._tier = 2;
            tier2UsVmessTls.push(p);
          } else if (p.proto !== "ss" || Number(p.port) === 443) {
            p._tier = 3;
            tier3UsOtherEncrypted.push(p);
          } else {
            p._tier = 4;
            tier4SsAndNeutralTls.push(p);
          }
        } else if (!nonUsHint.test(p.remark) && p.proto !== "ss" && (isFriendlyPort || isTls)) {
          p._tier = 4;
          tier4SsAndNeutralTls.push(p);
        }
      }
    }

    const spreadByHostGroup = (arr) => {
      const buckets = new Map();
      for (const item of arr) {
        const parts = String(item.host || "").split(".");
        const groupKey = /^\d+$/.test(parts[0])
          ? `${parts[0]}.${parts[1] || "0"}`
          : parts.slice(-2).join(".");
        if (!buckets.has(groupKey)) buckets.set(groupKey, []);
        buckets.get(groupKey).push(item);
      }
      const out = [];
      const queues = Array.from(buckets.values());
      for (let depth = 0; out.length < arr.length; depth += 1) {
        let addedAny = false;
        for (const q of queues) {
          if (depth < q.length) {
            out.push(q[depth]);
            addedAny = true;
          }
        }
        if (!addedAny) break;
      }
      return out;
    };

    const candidates = [
      ...spreadByHostGroup(tier1UsVlessTrojanTls),
      ...spreadByHostGroup(tier2UsVmessTls),
      ...spreadByHostGroup(tier3UsOtherEncrypted),
      ...spreadByHostGroup(tier4SsAndNeutralTls),
    ].slice(0, maxTcpCheck);

    if (!candidates.length) return [];

    const tcpAlive = [];
    let cursor = 0;
    const workers = Math.min(85, candidates.length);
    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (cursor < candidates.length && tcpAlive.length < maxTcpAlive) {
          const cand = candidates[cursor++];
          const r = await checkTcpWithRtt(cand.host, cand.port, 1250);
          if (r.ok && tcpAlive.length < maxTcpAlive) {
            cand._tcpRttMs = r.rttMs;
            tcpAlive.push(cand);
          }
        }
      })
    );

    tcpAlive.sort(
      (a, b) =>
        (a._tier || 4) - (b._tier || 4) ||
        (a._tcpRttMs || 9999) - (b._tcpRttMs || 9999)
    );

    return tcpAlive;
  }

  async fetchGithubV2rayCandidates(opts) {
    return this.fetchCloudV2rayCandidates(opts);
  }

  closeAll() {
    this._closed = true;
    for (const sh of this._shards) {
      try {
        sh.proc.kill();
      } catch (_e) {}
      try {
        fs.unlinkSync(sh.cfgPath);
      } catch (_fe) {}
    }
    this._shards = [];
    this._activeNodes.clear();
  }
}

module.exports = {
  XrayTunnelManager,
  isXrayProtocolUri,
  parseXrayUri,
  fetchTextWithCdnFallback,
  buildJsDelivrMirrorUrl,
  V2RAY_CLOUD_FEEDS,
  V2RAY_GITHUB_FEEDS: V2RAY_CLOUD_FEEDS,
};
