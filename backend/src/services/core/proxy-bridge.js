"use strict";

const http = require("http");
const https = require("https");
const net = require("net");
const tls = require("tls");
const dns = require("dns");
const { XrayTunnelManager, isXrayProtocolUri, parseXrayUri } = require("./xray-tunnel");

const _publicDnsResolver = new dns.promises.Resolver();
try {
  _publicDnsResolver.setServers(["1.1.1.1", "8.8.8.8"]);
} catch (_e) {
  // ignore
}
const _ipv4DnsCache = new Map(); // hostname -> { ip, expiresAt }

async function resolveHostToIpv4ForSocks(hostname) {
  const h = String(hostname || "").trim();
  if (!h || net.isIP(h)) return h;
  if (h.toLowerCase() === "localhost") return "127.0.0.1";
  const cached = _ipv4DnsCache.get(h);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.ip;
  }
  try {
    const ips = await Promise.race([
      _publicDnsResolver.resolve4(h).catch(() => dns.promises.resolve4(h)),
      new Promise((_, rej) => setTimeout(() => rej(new Error("dns-timeout")), 2500)),
    ]);
    if (Array.isArray(ips) && ips.length > 0 && net.isIPv4(ips[0])) {
      _ipv4DnsCache.set(h, { ip: ips[0], expiresAt: Date.now() + 5 * 60 * 1000 });
      return ips[0];
    }
  } catch (_err) {
    // fallback to domain name
  }
  return h;
}

function isDirectStaticCdnHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return (
    h.endsWith(".fbcdn.net") ||
    h.endsWith(".cdninstagram.com") ||
    h.endsWith(".gstatic.com") ||
    h === "fonts.googleapis.com" ||
    h.endsWith(".cloudfront.net") ||
    h.endsWith(".ecto1usercontent.com") ||
    h.endsWith(".metaaiusercontent.com")
  );
}

function isCriticalProxyCheckHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  return (
    h === "muse.ai" ||
    h.endsWith(".muse.ai") ||
    h.endsWith(".metaaivm.com") ||
    h.endsWith(".meta.ai") ||
    h.endsWith(".meta.com") ||
    h.includes("ipwho") ||
    h.includes("ipify") ||
    h.includes("ipinfo") ||
    h === "127.0.0.1"
  );
}

function countryCodeToFlag(cc) {
  const clean = String(cc || "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return "🌐";
  return String.fromCodePoint(
    0x1f1e6 + clean.charCodeAt(0) - 65,
    0x1f1e6 + clean.charCodeAt(1) - 65
  );
}

/**
 * Parses all common proxy formats used by residential/datacenter proxy providers:
 *   - ip:port
 *   - ip:port:user:pass
 *   - user:pass@ip:port
 *   - http://ip:port | http://user:pass@ip:port | http://ip:port:user:pass
 *   - https://ip:port | https://user:pass@ip:port
 *   - socks5://ip:port | socks5://user:pass@ip:port | socks5://ip:port:user:pass | socks5:ip:port:user:pass
 */
function parseProxyInput(rawInput) {
  let raw = String(rawInput || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
  if (!raw) return null;

  if (isXrayProtocolUri(raw)) {
    const xParsed = parseXrayUri(raw);
    if (!xParsed) {
      throw new Error("Cấu hình kênh mã hóa VLESS / Trojan / VMess không hợp lệ!");
    }
    return {
      raw: xParsed.rawUri,
      scheme: xParsed.proto,
      host: xParsed.host,
      port: xParsed.port,
      username: "",
      password: "",
      hasAuth: false,
      isXrayUri: true,
      xrayRawUri: xParsed.rawUri,
      display: `${xParsed.proto}://${xParsed.host}:${xParsed.port}`,
      signature: `xray:${xParsed.key}`,
    };
  }

  let scheme = "http";
  let body = raw;

  const schemeMatch = raw.match(/^(https?|socks5h?|socks4a?|socks):\/\/(.+)$/i);
  if (schemeMatch) {
    const s = schemeMatch[1].toLowerCase();
    scheme = s.startsWith("socks4")
      ? "socks4"
      : s.startsWith("socks")
      ? "socks5"
      : s === "https"
      ? "https"
      : "http";
    body = schemeMatch[2].trim();
  } else if (/^socks4a?:/i.test(raw)) {
    const sub = raw.replace(/^socks4a?:/i, "").trim();
    if (sub) {
      scheme = "socks4";
      body = sub;
    }
  } else if (/^socks5?:/i.test(raw)) {
    const sub = raw.replace(/^socks5?:/i, "").trim();
    if (sub) {
      scheme = "socks5";
      body = sub;
    }
  }

  // Strip accidental trailing slash
  body = body.replace(/\/+$/, "");

  let host = "";
  let port = 0;
  let username = "";
  let password = "";

  let parsedViaAtSign = false;
  if (body.includes("@")) {
    // Format A: user:pass@host:port (use lastIndexOf('@') in case password itself contains '@')
    const atIdx = body.lastIndexOf("@");
    const authPart = body.slice(0, atIdx);
    const hostPart = body.slice(atIdx + 1);
    const hp = splitHostPort(hostPart);
    if (hp && hp.host && Number.isInteger(hp.port) && hp.port >= 1 && hp.port <= 65535 && (net.isIP(hp.host) || hp.host.includes(".") || hp.host === "localhost")) {
      const colonAuth = authPart.indexOf(":");
      if (colonAuth >= 0) {
        username = safeDecode(authPart.slice(0, colonAuth));
        password = safeDecode(authPart.slice(colonAuth + 1));
      } else {
        username = safeDecode(authPart);
      }
      host = hp.host;
      port = hp.port;
      parsedViaAtSign = true;
    } else {
      // Format B (Vietnamese proxy providers like Tinsoft/ZingProxy/WWProxy): host:port@user:pass
      const firstAt = body.indexOf("@");
      const leftHp = splitHostPort(body.slice(0, firstAt));
      const rightAuth = body.slice(firstAt + 1);
      if (
        leftHp &&
        leftHp.host &&
        Number.isInteger(leftHp.port) &&
        leftHp.port >= 1 &&
        leftHp.port <= 65535 &&
        (net.isIP(leftHp.host) || leftHp.host.includes("."))
      ) {
        host = leftHp.host;
        port = leftHp.port;
        const colonAuth = rightAuth.indexOf(":");
        if (colonAuth >= 0) {
          username = safeDecode(rightAuth.slice(0, colonAuth));
          password = safeDecode(rightAuth.slice(colonAuth + 1));
        } else {
          username = safeDecode(rightAuth);
        }
        parsedViaAtSign = true;
      }
    }
  }

  if (!parsedViaAtSign) {
    // Either host:port OR host:port:user:pass OR user:pass:host:port (or [ipv6]:port[:user:pass])
    if (body.startsWith("[")) {
      const closeBracket = body.indexOf("]");
      if (closeBracket < 0) {
        throw new Error(`Địa chỉ IPv6 Proxy không hợp lệ: "${rawInput}"`);
      }
      host = body.slice(1, closeBracket);
      const rest = body.slice(closeBracket + 1).replace(/^:/, "");
      const parts = rest.split(":");
      port = Number(parts[0]);
      if (parts.length >= 3) {
        username = parts[1];
        password = parts.slice(2).join(":");
      }
    } else {
      const parts = body.split(":");
      if (parts.length === 2) {
        host = parts[0].trim();
        port = Number(parts[1].trim());
      } else if (
        parts.length === 4 &&
        !/^\d+$/.test(parts[1].trim()) &&
        /^\d+$/.test(parts[3].trim()) &&
        (net.isIP(parts[2].trim()) || parts[2].trim().includes("."))
      ) {
        // user:pass:host:port
        username = parts[0];
        password = parts[1];
        host = parts[2].trim();
        port = Number(parts[3].trim());
      } else if (parts.length >= 4) {
        host = parts[0].trim();
        port = Number(parts[1].trim());
        username = parts[2];
        password = parts.slice(3).join(":");
      } else if (parts.length === 3) {
        host = parts[0].trim();
        port = Number(parts[1].trim());
        username = parts[2];
      } else {
        throw new Error(
          `Định dạng Proxy chưa đúng! Hỗ trợ: ip:port, ip:port:user:pass, ip:port@user:pass, http://user:pass@ip:port hoặc socks5://...`
        );
      }
    }
  }

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `Host hoặc cổng Proxy không hợp lệ ("${host}:${port}"). Vui lòng kiểm tra lại!`
    );
  }

  const hasAuth = Boolean(username || password);
  const authMask = hasAuth ? ` (🔑 ${username.slice(0, 14)})` : "";
  const display = `${scheme}://${host}:${port}${authMask}`;
  const signature = `${scheme}://${username}:${password}@${host}:${port}`;

  return {
    raw,
    scheme,
    protocol: scheme,
    host,
    port,
    username,
    password,
    hasAuth,
    display,
    signature,
  };
}

function safeDecode(str) {
  try {
    return decodeURIComponent(str);
  } catch (_err) {
    return str;
  }
}

function splitHostPort(hostPort) {
  const s = String(hostPort || "").trim();
  if (!s) return null;
  if (s.startsWith("[")) {
    const close = s.indexOf("]");
    if (close < 0) return null;
    const h = s.slice(1, close);
    const p = Number(s.slice(close + 1).replace(/^:/, ""));
    return h && Number.isInteger(p) ? { host: h, port: p } : null;
  }
  const lastColon = s.lastIndexOf(":");
  if (lastColon <= 0) return null;
  const h = s.slice(0, lastColon).trim();
  const p = Number(s.slice(lastColon + 1).trim());
  return h && Number.isInteger(p) ? { host: h, port: p } : null;
}

/**
 * Opens an outbound TCP stream to `targetHost:targetPort` through an upstream HTTP/HTTPS or SOCKS5 proxy.
 */
async function openUpstreamTunnel(proxy, targetHost, targetPort, timeoutMs = 15000) {
  if (proxy.scheme === "socks5") {
    // When tunneling through a local 127.0.0.1 Xray VLESS/Trojan daemon, keep domain name (ATYP 0x03)
    // so DNS resolves directly at the US/CA exit node with zero local DNS leak!
    const connectHost =
      proxy.host === "127.0.0.1" || proxy.remoteDns
        ? targetHost
        : await resolveHostToIpv4ForSocks(targetHost);
    return openSocks5Tunnel(proxy, connectHost, targetPort, timeoutMs);
  }
  if (proxy.scheme === "socks4") {
    const connectHost = await resolveHostToIpv4ForSocks(targetHost);
    return openSocks4Tunnel(proxy, connectHost, targetPort, timeoutMs);
  }
  return openHttpConnectTunnel(proxy, targetHost, targetPort, timeoutMs);
}

function openSocks4Tunnel(proxy, targetHost, targetPort, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const sock = net.connect({ host: proxy.host, port: proxy.port });
    sock.setNoDelay(true);

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sock.destroy();
      } catch (_e) {
        // ignore
      }
      reject(err);
    };

    const timer = setTimeout(() => {
      fail(new Error(`Quá thời gian kết nối SOCKS4 Proxy ${proxy.host}:${proxy.port}`));
    }, timeoutMs);

    sock.once("error", fail);

    let buf = Buffer.alloc(0);
    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (buf.length < 8) return;
      const vn = buf[0];
      const cd = buf[1];
      if ((vn !== 0x00 && vn !== 0x04) || cd !== 0x5a) {
        sock.removeListener("data", onData);
        return fail(new Error(`SOCKS4 Proxy từ chối kết nối (mã 0x${cd.toString(16)})`));
      }
      const extraBytes = buf.subarray(8);
      sock.removeListener("data", onData);
      sock.removeListener("error", fail);
      settled = true;
      clearTimeout(timer);
      resolve({ socket: sock, extraBytes });
    };

    sock.on("data", onData);
    sock.once("connect", () => {
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(Number(targetPort), 0);
      const userBytes = Buffer.from(proxy.username || "", "utf-8");
      if (net.isIPv4(targetHost)) {
        const octets = targetHost.split(".").map((x) => Number(x));
        const pkt = Buffer.concat([
          Buffer.from([0x04, 0x01]),
          portBuf,
          Buffer.from(octets),
          userBytes,
          Buffer.from([0x00]),
        ]);
        sock.write(pkt);
      } else {
        // SOCKS4a remote DNS resolution (IP 0.0.0.1 + null-terminated userId + null-terminated domain)
        const hostBytes = Buffer.from(targetHost, "utf-8");
        const pkt = Buffer.concat([
          Buffer.from([0x04, 0x01]),
          portBuf,
          Buffer.from([0x00, 0x00, 0x00, 0x01]),
          userBytes,
          Buffer.from([0x00]),
          hostBytes,
          Buffer.from([0x00]),
        ]);
        sock.write(pkt);
      }
    });
  });
}

function openHttpConnectTunnel(proxy, targetHost, targetPort, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const sock =
      proxy.scheme === "https"
        ? tls.connect({
            host: proxy.host,
            port: proxy.port,
            servername: proxy.host,
            rejectUnauthorized: false,
          })
        : net.connect({ host: proxy.host, port: proxy.port });

    sock.setNoDelay(true);

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sock.destroy();
      } catch (_e) {
        // ignore
      }
      reject(err);
    };

    const timer = setTimeout(() => {
      fail(new Error(`Quá thời gian kết nối Proxy ${proxy.host}:${proxy.port} (${Math.round(timeoutMs / 1000)}s)`));
    }, timeoutMs);

    sock.once("error", fail);

    const onConnected = () => {
      const authHeader = proxy.hasAuth
        ? `Proxy-Authorization: Basic ${Buffer.from(`${proxy.username}:${proxy.password}`, "utf-8").toString("base64")}\r\n`
        : "";
      const reqStr =
        `CONNECT ${targetHost}:${targetPort} HTTP/1.1\r\n` +
        `Host: ${targetHost}:${targetPort}\r\n` +
        authHeader +
        `Proxy-Connection: Keep-Alive\r\n\r\n`;

      let headerBuf = Buffer.alloc(0);
      const onData = (chunk) => {
        headerBuf = Buffer.concat([headerBuf, chunk]);
        const endIdx = headerBuf.indexOf("\r\n\r\n");
        if (endIdx < 0) {
          if (headerBuf.length > 16384) {
            sock.removeListener("data", onData);
            fail(new Error("Phản hồi Proxy quá lớn hoặc không hợp lệ"));
          }
          return;
        }
        sock.removeListener("data", onData);
        const headText = headerBuf.subarray(0, endIdx).toString("latin1");
        const statusLine = headText.split("\r\n")[0] || "";
        const m = statusLine.match(/^HTTP\/\d\.\d\s+(\d{3})/i);
        const statusCode = m ? Number(m[1]) : 0;
        const extraBytes = headerBuf.subarray(endIdx + 4);

        if (statusCode === 200) {
          settled = true;
          clearTimeout(timer);
          sock.removeListener("error", fail);
          resolve({ socket: sock, extraBytes });
        } else if (statusCode === 407) {
          fail(new Error("Sai tài khoản/mật khẩu Proxy (HTTP 407 Proxy Authentication Required)"));
        } else {
          fail(new Error(`Proxy từ chối kết nối (HTTP ${statusCode || "?"}: ${statusLine.slice(0, 80)})`));
        }
      };

      sock.on("data", onData);
      sock.write(reqStr);
    };

    sock.once(proxy.scheme === "https" ? "secureConnect" : "connect", onConnected);
  });
}

function openSocks5Tunnel(proxy, targetHost, targetPort, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const sock = net.connect({ host: proxy.host, port: proxy.port });
    sock.setNoDelay(true);

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sock.destroy();
      } catch (_e) {
        // ignore
      }
      reject(err);
    };

    const timer = setTimeout(() => {
      fail(new Error(`Quá thời gian kết nối SOCKS5 Proxy ${proxy.host}:${proxy.port}`));
    }, timeoutMs);

    sock.once("error", fail);

    let buf = Buffer.alloc(0);
    let stage = "greeting"; // greeting -> auth -> connect

    const sendConnectCmd = () => {
      stage = "connect";
      const portBuf = Buffer.alloc(2);
      portBuf.writeUInt16BE(Number(targetPort), 0);

      let addrPart;
      if (net.isIPv4(targetHost)) {
        const octets = targetHost.split(".").map((x) => Number(x));
        addrPart = Buffer.from([0x01, ...octets]);
      } else {
        // Use domain-name ATYP 0x03 so remote SOCKS5 proxy resolves DNS (zero local DNS leak!)
        const hostBytes = Buffer.from(targetHost, "utf-8");
        addrPart = Buffer.concat([Buffer.from([0x03, hostBytes.length]), hostBytes]);
      }

      const req = Buffer.concat([Buffer.from([0x05, 0x01, 0x00]), addrPart, portBuf]);
      sock.write(req);
    };

    const processBuffer = () => {
      if (stage === "greeting") {
        if (buf.length < 2) return;
        const ver = buf[0];
        const method = buf[1];
        buf = buf.subarray(2);
        if (ver !== 0x05) {
          return fail(new Error("Proxy không phải chuẩn SOCKS5 hợp lệ"));
        }
        if (method === 0xff) {
          return fail(new Error("SOCKS5 Proxy từ chối phương thức xác thực"));
        }
        if (method === 0x02) {
          stage = "auth";
          const u = Buffer.from(proxy.username || "", "utf-8");
          const p = Buffer.from(proxy.password || "", "utf-8");
          if (u.length > 255 || p.length > 255) {
            return fail(new Error("User/Pass SOCKS5 vượt quá 255 ký tự"));
          }
          sock.write(Buffer.concat([Buffer.from([0x01, u.length]), u, Buffer.from([p.length]), p]));
          return;
        }
        if (method === 0x00) {
          sendConnectCmd();
          return;
        }
        return fail(new Error(`Phương thức xác thực SOCKS5 không hỗ trợ (0x${method.toString(16)})`));
      }

      if (stage === "auth") {
        if (buf.length < 2) return;
        const status = buf[1];
        buf = buf.subarray(2);
        if (status !== 0x00) {
          return fail(new Error("Sai tài khoản hoặc mật khẩu SOCKS5 Proxy"));
        }
        sendConnectCmd();
        return;
      }

      if (stage === "connect") {
        if (buf.length < 4) return;
        const rep = buf[1];
        const atyp = buf[3];
        if (rep !== 0x00) {
          return fail(new Error(`SOCKS5 Proxy không mở được kênh tới đích (mã lỗi 0x${rep.toString(16)})`));
        }
        let needed = 4;
        if (atyp === 0x01) needed += 4 + 2;
        else if (atyp === 0x04) needed += 16 + 2;
        else if (atyp === 0x03) {
          if (buf.length < 5) return;
          needed += 1 + buf[4] + 2;
        } else {
          return fail(new Error(`Địa chỉ phản hồi SOCKS5 không hợp lệ (atyp=${atyp})`));
        }
        if (buf.length < needed) return;
        const extraBytes = buf.subarray(needed);
        sock.removeListener("data", onData);
        sock.removeListener("error", fail);
        settled = true;
        clearTimeout(timer);
        resolve({ socket: sock, extraBytes });
      }
    };

    const onData = (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      processBuffer();
    };

    sock.on("data", onData);
    sock.once("connect", () => {
      const methods = proxy.hasAuth ? Buffer.from([0x05, 0x02, 0x00, 0x02]) : Buffer.from([0x05, 0x01, 0x00]);
      sock.write(methods);
    });
  });
}

/**
 * Manages lightweight local `127.0.0.1:<port>` HTTP proxy relays for Chrome instances
 * so Chrome handles authenticated HTTP, HTTPS, and SOCKS5 proxies seamlessly without auth popups.
 */
class LocalProxyManager {
  constructor(options = {}) {
    this._bridges = new Map(); // signature -> Promise<{ port, proxyUrl, proxy, server }>
    this.xrayTunnel = options.xrayTunnel || null;
    this._ownedXrayTunnel = null;
    this._tcpAliveCache = new Map(); // "host:port" -> timestampMs
  }

  setXrayTunnel(xrayTunnel) {
    this.xrayTunnel = xrayTunnel;
  }

  _verifyRemoteTcpAlive(host, port, timeoutMs = 2600) {
    const key = `${host}:${port}`;
    const cachedAt = this._tcpAliveCache.get(key) || 0;
    if (Date.now() - cachedAt < 10000) {
      return Promise.resolve(true);
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const sock = net.connect({ host, port: Number(port) });
      sock.setNoDelay(true);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this._tcpAliveCache.delete(key);
        try {
          sock.destroy();
        } catch (_e) {}
        reject(new Error(`Kênh từ xa ${key} không phản hồi TCP (${timeoutMs}ms)`));
      }, timeoutMs);
      sock.once("connect", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._tcpAliveCache.set(key, Date.now());
        try {
          sock.destroy();
        } catch (_e) {}
        resolve(true);
      });
      sock.once("error", (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._tcpAliveCache.delete(key);
        try {
          sock.destroy();
        } catch (_e) {}
        reject(err);
      });
    });
  }

  async _resolveRuntimeProxy(parsed) {
    if (!parsed || !parsed.isXrayUri) return parsed;
    let xMgr = this.xrayTunnel || this._ownedXrayTunnel;
    if (!xMgr) {
      this._ownedXrayTunnel = new XrayTunnelManager();
      xMgr = this._ownedXrayTunnel;
    }
    const localSocks = await xMgr.ensureSingleUri(parsed.xrayRawUri);
    if (!localSocks) {
      throw new Error("Không khởi chạy được kênh mã hóa VLESS/Trojan cục bộ");
    }
    const localParsed = parseProxyInput(localSocks);
    localParsed.remoteDns = true;
    localParsed._originalXrayUri = parsed.xrayRawUri;
    localParsed._remoteHost = parsed.host;
    localParsed._remotePort = parsed.port;
    return localParsed;
  }

  async ensureBridgeForProxy(rawProxy) {
    const parsed = typeof rawProxy === "string" ? parseProxyInput(rawProxy) : rawProxy;
    if (!parsed) return null;

    const existing = this._bridges.get(parsed.signature);
    if (existing) {
      try {
        const b = await existing;
        if (b && b.server && b.server.listening) return b;
      } catch (_err) {
        this._bridges.delete(parsed.signature);
      }
    }

    // Pre-validate Xray URI once, then resolve dynamically per connection so local shard port stays always fresh
    await this._resolveRuntimeProxy(parsed);
    const getFreshRuntimeProxy = () => this._resolveRuntimeProxy(parsed);

    const createPromise = new Promise((resolve, reject) => {
      const sockets = new Set();
      const server = http.createServer((req, res) => {
        // Handle plain HTTP proxy requests (`GET http://example.com/...`)
        let targetUrl;
        try {
          targetUrl = new URL(req.url);
        } catch (_err) {
          res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Bad proxy request URL");
          return;
        }
        const targetHost = targetUrl.hostname;
        const targetPort = Number(targetUrl.port) || (targetUrl.protocol === "https:" ? 443 : 80);

        getFreshRuntimeProxy()
          .then((runtimeParsed) => openUpstreamTunnel(runtimeParsed, targetHost, targetPort, 15000))
          .then(({ socket: upSock }) => {
            sockets.add(upSock);
            upSock.once("close", () => sockets.delete(upSock));
            const transport = targetUrl.protocol === "https:" ? https : http;
            const agent = new transport.Agent({ keepAlive: false });
            agent.createConnection = (_opts, cb) => {
              if (targetUrl.protocol === "https:") {
                const tlsSock = tls.connect(
                  { socket: upSock, servername: targetHost, rejectUnauthorized: false },
                  () => cb(null, tlsSock)
                );
                tlsSock.once("error", (e) => cb(e));
                return tlsSock;
              }
              if (cb) cb(null, upSock);
              return upSock;
            };
            const skipHeaders = new Set(["proxy-authorization", "proxy-connection"]);
            const cleanHeaders = {};
            for (const [k, v] of Object.entries(req.headers || {})) {
              if (!skipHeaders.has(k.toLowerCase()) && v !== undefined) {
                cleanHeaders[k] = v;
              }
            }
            cleanHeaders.connection = "close";
            const proxyReq = transport.request(
              {
                protocol: targetUrl.protocol,
                hostname: targetHost,
                port: targetPort,
                path: `${targetUrl.pathname || "/"}${targetUrl.search || ""}`,
                method: req.method,
                headers: cleanHeaders,
                agent,
              },
              (upRes) => {
                res.writeHead(upRes.statusCode || 502, upRes.headers);
                upRes.pipe(res);
              }
            );
            proxyReq.on("error", (err) => {
              try {
                upSock.destroy();
              } catch (_e) {
                // ignore
              }
              if (!res.headersSent) {
                res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
                res.end(`Proxy Error: ${err.message}`);
              } else {
                res.destroy();
              }
            });
            req.pipe(proxyReq);
          })
          .catch((err) => {
            if (!res.headersSent) {
              res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
              res.end(`Proxy Error: ${err.message}`);
            } else {
              res.destroy();
            }
          });
      });

      server.on("connection", (sock) => {
        sockets.add(sock);
        sock.once("close", () => sockets.delete(sock));
      });

      server.on("connect", (req, clientSocket, head) => {
        clientSocket.setNoDelay(true);
        clientSocket.on("error", () => {});

        const hp = splitHostPort(req.url || "");
        if (!hp) {
          try {
            clientSocket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
          } catch (_e) {
            // ignore
          }
          return;
        }

        getFreshRuntimeProxy()
          .then((runtimeParsed) => openUpstreamTunnel(runtimeParsed, hp.host, hp.port, 16000))
          .then(({ socket: upSock, extraBytes }) => {
            upSock.on("error", () => {
              try {
                clientSocket.destroy();
              } catch (_e) {
                // ignore
              }
            });
            clientSocket.on("error", () => {
              try {
                upSock.destroy();
              } catch (_e) {
                // ignore
              }
            });
            clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
            if (head && head.length > 0) {
              upSock.write(head);
            }
            if (extraBytes && extraBytes.length > 0) {
              clientSocket.write(extraBytes);
            }
            upSock.pipe(clientSocket);
            clientSocket.pipe(upSock);
          })
          .catch((err) => {
            try {
              const status = /407|mật khẩu|xác thực/i.test(err.message) ? 407 : 502;
              clientSocket.end(
                `HTTP/1.1 ${status} Proxy Error\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\n${err.message}`
              );
            } catch (_e) {
              try {
                clientSocket.destroy();
              } catch (_e2) {
                // ignore
              }
            }
          });
      });

      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        const localPort = addr && typeof addr === "object" ? addr.port : 0;
        resolve({
          port: localPort,
          localPort,
          proxyUrl: `http://127.0.0.1:${localPort}`,
          proxy: parsed,
          server,
          sockets,
        });
      });
    });

    this._bridges.set(parsed.signature, createPromise);
    return createPromise;
  }

  /**
   * Creates a self-healing dynamic local HTTP/CONNECT proxy bridge for a Chrome port
   * backed by a rotating pool of US/Canada proxies. If the current upstream proxy dies or times out,
   * it transparently fails over to the next live candidate on the SAME Chrome request without dropping!
   */
  async ensureDynamicBridge(slotKey, getCandidatesFn, onCandidateResultFn = null) {
    const bridgeKey = `dynamic:${slotKey}`;
    const existing = this._bridges.get(bridgeKey);
    if (existing) {
      try {
        const b = await existing;
        if (b && b.server && b.server.listening) {
          b.getCandidatesFn = getCandidatesFn;
          b.onCandidateResultFn = onCandidateResultFn;
          return b;
        }
      } catch (_err) {
        this._bridges.delete(bridgeKey);
      }
    }

    const holder = {
      getCandidatesFn,
      onCandidateResultFn,
    };

    const openWithFailover = async (targetHost, targetPort) => {
      // Offload heavy unauthenticated static CDNs (fonts/icons/bundles) directly so free proxies stay fast & unclogged
      if (isDirectStaticCdnHost(targetHost)) {
        try {
          const directSock = await new Promise((res, rej) => {
            const s = net.connect({ host: targetHost, port: Number(targetPort) });
            s.setNoDelay(true);
            const t = setTimeout(() => {
              s.destroy();
              rej(new Error("direct-cdn-timeout"));
            }, 6000);
            s.once("connect", () => {
              clearTimeout(t);
              res(s);
            });
            s.once("error", (e) => {
              clearTimeout(t);
              rej(e);
            });
          });
          return { socket: directSock, extraBytes: null };
        } catch (_cdnErr) {
          // fallback to proxy below
        }
      }

      const shouldReportOutcome = isCriticalProxyCheckHost(targetHost);
      const maxRounds = shouldReportOutcome ? 3 : 2;
      let lastErr = new Error("Chưa tìm thấy Proxy US/Canada khả dụng");
      for (let round = 0; round < maxRounds; round += 1) {
        const candidates =
          (await holder.getCandidatesFn(slotKey, { forceFreshProbe: round > 0 })) || [];
        for (const cand of candidates) {
          const rawStr =
            typeof cand === "string"
              ? cand
              : cand?.localProxyUrl || cand?.proxyUrl || cand?.raw || "";
          if (!rawStr) continue;
          let parsed;
          try {
            parsed = await this._resolveRuntimeProxy(parseProxyInput(rawStr));
          } catch (_e) {
            continue;
          }
          try {
            // Local Xray SOCKS5 inbound accepts 127.0.0.1 immediately even if remote server died.
            // Pre-verify remote server TCP reachability (cached 10s when healthy) so dead nodes fail over immediately!
            if (parsed._remoteHost && parsed._remotePort) {
              await this._verifyRemoteTcpAlive(parsed._remoteHost, parsed._remotePort, 1500);
            }
            const tunnel = await openUpstreamTunnel(parsed, targetHost, targetPort, 4500);
            if (tunnel && tunnel.socket) {
              try {
                tunnel.socket.setNoDelay(true);
                tunnel.socket.setKeepAlive(true, 15000);
              } catch (_skErr) {}
            }
            const isLocalXrayLoopback = Boolean(parsed._remoteHost && parsed._remotePort);
            if (!isLocalXrayLoopback && shouldReportOutcome && typeof holder.onCandidateResultFn === "function") {
              try {
                holder.onCandidateResultFn(cand, true, null);
              } catch (_cbErr) {
                // ignore
              }
            }
            return {
              ...tunnel,
              chosenCand: cand,
              isLocalXrayLoopback,
              remoteKey: isLocalXrayLoopback ? `${parsed._remoteHost}:${parsed._remotePort}` : "",
              shouldReportOutcome,
            };
          } catch (err) {
            lastErr = err;
            if (parsed._remoteHost && parsed._remotePort) {
              this._tcpAliveCache.delete(`${parsed._remoteHost}:${parsed._remotePort}`);
            }
            if (shouldReportOutcome && typeof holder.onCandidateResultFn === "function") {
              try {
                holder.onCandidateResultFn(cand, false, err);
              } catch (_cbErr) {
                // ignore
              }
            }
          }
        }
      }
      throw lastErr;
    };

    const createPromise = new Promise((resolve, reject) => {
      const sockets = new Set();
      const server = http.createServer((req, res) => {
        let targetUrl;
        try {
          targetUrl = new URL(req.url);
        } catch (_err) {
          res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Bad proxy request URL");
          return;
        }
        const targetHost = targetUrl.hostname;
        const targetPort = Number(targetUrl.port) || (targetUrl.protocol === "https:" ? 443 : 80);

        openWithFailover(targetHost, targetPort)
          .then(({ socket: upSock }) => {
            sockets.add(upSock);
            upSock.once("close", () => sockets.delete(upSock));
            const transport = targetUrl.protocol === "https:" ? https : http;
            const agent = new transport.Agent({ keepAlive: false });
            agent.createConnection = (_opts, cb) => {
              if (targetUrl.protocol === "https:") {
                const tlsSock = tls.connect(
                  { socket: upSock, servername: targetHost, rejectUnauthorized: false },
                  () => cb(null, tlsSock)
                );
                tlsSock.once("error", (e) => cb(e));
                return tlsSock;
              }
              if (cb) cb(null, upSock);
              return upSock;
            };
            const skipHeaders = new Set(["proxy-authorization", "proxy-connection"]);
            const cleanHeaders = {};
            for (const [k, v] of Object.entries(req.headers || {})) {
              if (!skipHeaders.has(k.toLowerCase()) && v !== undefined) {
                cleanHeaders[k] = v;
              }
            }
            cleanHeaders.connection = "close";
            const proxyReq = transport.request(
              {
                protocol: targetUrl.protocol,
                hostname: targetHost,
                port: targetPort,
                path: `${targetUrl.pathname || "/"}${targetUrl.search || ""}`,
                method: req.method,
                headers: cleanHeaders,
                agent,
              },
              (upRes) => {
                res.writeHead(upRes.statusCode || 502, upRes.headers);
                upRes.pipe(res);
              }
            );
            proxyReq.on("error", (err) => {
              try {
                upSock.destroy();
              } catch (_e) {
                // ignore
              }
              if (!res.headersSent) {
                res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
                res.end(`Rotating Proxy Error: ${err.message}`);
              } else {
                res.destroy();
              }
            });
            req.pipe(proxyReq);
          })
          .catch((err) => {
            if (!res.headersSent) {
              res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
              res.end(`Rotating Proxy Error: ${err.message}`);
            } else {
              res.destroy();
            }
          });
      });

      server.on("connection", (sock) => {
        sockets.add(sock);
        sock.once("close", () => sockets.delete(sock));
      });

      server.on("connect", (req, clientSocket, head) => {
        clientSocket.setNoDelay(true);
        try {
          clientSocket.setKeepAlive(true, 15000);
        } catch (_ckErr) {}
        clientSocket.on("error", () => {});

        const hp = splitHostPort(req.url || "");
        if (!hp) {
          try {
            clientSocket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
          } catch (_e) {
            // ignore
          }
          return;
        }

        openWithFailover(hp.host, hp.port)
          .then(({ socket: upSock, extraBytes, chosenCand, isLocalXrayLoopback, remoteKey, shouldReportOutcome }) => {
            sockets.add(upSock);
            let remoteBytesReceived = extraBytes ? extraBytes.length : 0;
            let clientBytesSent = head ? head.length : 0;
            let outcomeReported = !isLocalXrayLoopback;
            let resetReported = false;
            const openedAt = Date.now();

            upSock.on("data", (chunk) => {
              remoteBytesReceived += chunk.length;
              if (!outcomeReported && remoteBytesReceived > 0) {
                outcomeReported = true;
                if (shouldReportOutcome && typeof holder.onCandidateResultFn === "function") {
                  try {
                    holder.onCandidateResultFn(chosenCand, true, null);
                  } catch (_e) {}
                }
              }
            });
            clientSocket.on("data", (chunk) => {
              clientBytesSent += chunk.length;
            });

            upSock.once("close", () => {
              sockets.delete(upSock);
              if (
                !resetReported &&
                isLocalXrayLoopback &&
                !outcomeReported &&
                clientBytesSent > 0 &&
                remoteBytesReceived === 0 &&
                Date.now() - openedAt < 10000
              ) {
                outcomeReported = true;
                resetReported = true;
                if (remoteKey) this._tcpAliveCache.delete(remoteKey);
                if (typeof holder.onCandidateResultFn === "function") {
                  try {
                    holder.onCandidateResultFn(
                      chosenCand,
                      false,
                      new Error("Kênh từ xa đóng kết nối TLS sớm (0 bytes / ECONNRESET)")
                    );
                  } catch (_e) {}
                }
              }
            });
            upSock.on("error", (upErr) => {
              if (!resetReported && remoteBytesReceived === 0 && Date.now() - openedAt < 12000) {
                resetReported = true;
                outcomeReported = true;
                if (remoteKey) this._tcpAliveCache.delete(remoteKey);
                if (typeof holder.onCandidateResultFn === "function") {
                  try {
                    holder.onCandidateResultFn(
                      chosenCand,
                      false,
                      upErr || new Error("ECONNRESET trên kênh upstream")
                    );
                  } catch (_e) {}
                }
              }
              try {
                clientSocket.destroy();
              } catch (_e) {
                // ignore
              }
            });
            clientSocket.on("error", () => {
              try {
                upSock.destroy();
              } catch (_e) {
                // ignore
              }
            });
            clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
            if (head && head.length > 0) {
              upSock.write(head);
            }
            if (extraBytes && extraBytes.length > 0) {
              clientSocket.write(extraBytes);
            }
            upSock.pipe(clientSocket);
            clientSocket.pipe(upSock);
          })
          .catch((err) => {
            try {
              clientSocket.end(
                `HTTP/1.1 502 Rotating Proxy Error\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\n${err.message}`
              );
            } catch (_e) {
              try {
                clientSocket.destroy();
              } catch (_e2) {
                // ignore
              }
            }
          });
      });

      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address();
        const localPort = addr && typeof addr === "object" ? addr.port : 0;
        Object.assign(holder, {
          port: localPort,
          localPort,
          proxyUrl: `http://127.0.0.1:${localPort}`,
          slotKey,
          server,
          sockets,
        });
        resolve(holder);
      });
    });

    this._bridges.set(bridgeKey, createPromise);
    return createPromise;
  }

  /**
   * Immediately closes any pooled/multiplexed HTTP/2 sockets on a dynamic bridge slot
   * so Chrome establishes a fresh CONNECT tunnel through the newly rotated IP!
   */
  async resetDynamicBridgeSockets(slotKey) {
    const bridgeKey = `dynamic:${slotKey}`;
    const existing = this._bridges.get(bridgeKey);
    if (!existing) return false;
    try {
      const b = await existing;
      if (b?.sockets) {
        for (const s of Array.from(b.sockets)) {
          try {
            s.destroy();
          } catch (_e) {
            // ignore
          }
        }
        b.sockets.clear();
      }
      return true;
    } catch (_err) {
      return false;
    }
  }

  /**
   * Performs an HTTPS GET request tunneled directly through the given proxy
   * (used for fast Proxy IP/Country verification and proxied Node fallback downloads).
   */
  async fetchViaProxy(rawProxy, targetUrl, options = {}) {
    const baseParsed = typeof rawProxy === "string" ? parseProxyInput(rawProxy) : rawProxy;
    if (!baseParsed) throw new Error("Chưa cấu hình Proxy");
    const parsed = await this._resolveRuntimeProxy(baseParsed);

    const urlObj = new URL(targetUrl);
    const isHttps = urlObj.protocol === "https:";
    const targetPort = Number(urlObj.port) || (isHttps ? 443 : 80);
    const timeoutMs = Number(options.timeoutMs) || 12000;

    const { socket: rawTunnel } = await openUpstreamTunnel(
      parsed,
      urlObj.hostname,
      targetPort,
      timeoutMs
    );
    rawTunnel.on("error", () => {});

    const transport = isHttps ? https : http;
    const agent = new transport.Agent({ keepAlive: false });
    agent.createConnection = (_opts, cb) => {
      if (isHttps) {
        const tlsSock = tls.connect(
          {
            socket: rawTunnel,
            servername: urlObj.hostname,
            rejectUnauthorized: options.rejectUnauthorized !== false,
          },
          () => cb(null, tlsSock)
        );
        tlsSock.once("error", (err) => cb(err));
        return tlsSock;
      }
      cb(null, rawTunnel);
      return rawTunnel;
    };

    return new Promise((resolve, reject) => {
      const req = transport.request(
        {
          protocol: urlObj.protocol,
          hostname: urlObj.hostname,
          port: targetPort,
          path: `${urlObj.pathname || "/"}${urlObj.search || ""}`,
          method: options.method || "GET",
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            Accept: "application/json,text/plain,*/*",
            Connection: "close",
            ...(options.headers || {}),
          },
          agent,
          timeout: timeoutMs,
        },
        (res) => {
          const chunks = [];
          let total = 0;
          const maxBytes = Number(options.maxBytes) || 200 * 1024 * 1024;
          res.on("data", (d) => {
            total += d.length;
            if (total <= maxBytes) chunks.push(d);
          });
          res.on("end", () => {
            try {
              rawTunnel.destroy();
            } catch (_e) {
              // ignore
            }
            const buffer = Buffer.concat(chunks);
            const statusCode = res.statusCode || 0;
            resolve({
              status: statusCode,
              statusCode,
              headers: res.headers,
              buffer,
              body: buffer,
              text: () => buffer.toString("utf-8"),
            });
          });
          res.on("error", reject);
        }
      );

      req.on("timeout", () => {
        req.destroy(new Error(`Quá thời gian phản hồi qua Proxy (${Math.round(timeoutMs / 1000)}s)`));
      });
      req.on("error", reject);
      if (options.body) {
        req.write(options.body);
      }
      req.end();
    });
  }

  /**
   * Verifies that a proxy connects cleanly and detects its external IP & Country!
   */
  async testProxyConnection(rawProxy, timeoutMs = 12000) {
    let parsed;
    try {
      parsed = parseProxyInput(rawProxy);
    } catch (err) {
      return { ok: false, error: err.message };
    }
    if (!parsed) {
      return { ok: false, error: "Chưa nhập địa chỉ Proxy" };
    }

    const t0 = Date.now();
    const endpoints = [
      {
        url: "https://ipinfo.io/json",
        parse: (j) =>
          j && j.ip
            ? {
                ip: j.ip,
                country: j.country || "",
                countryCode: j.country || "",
                isp: String(j.org || "").replace(/^AS\d+\s+/i, ""),
              }
            : null,
      },
      {
        url: "http://ip-api.com/json/?fields=status,query,country,countryCode,isp,org",
        parse: (j) =>
          j && j.status === "success" && j.query
            ? {
                ip: j.query,
                country: j.country || "",
                countryCode: j.countryCode || "",
                isp: j.isp || j.org || "",
              }
            : null,
      },
      {
        url: "https://ipwho.is/",
        parse: (j) =>
          j && j.ip && j.success !== false
            ? {
                ip: j.ip,
                country: j.country || "",
                countryCode: j.country_code || "",
                isp: j.connection?.isp || j.connection?.org || "",
              }
            : null,
      },
      {
        url: "https://api.ipify.org?format=json",
        parse: (j) => (j && j.ip ? { ip: j.ip, country: "", countryCode: "", isp: "" } : null),
      },
    ];

    let lastErr = "";
    for (const ep of endpoints) {
      try {
        const res = await this.fetchViaProxy(parsed, ep.url, { timeoutMs });
        if (res.status >= 200 && res.status < 300) {
          const data = JSON.parse(res.text());
          const info = ep.parse(data);
          if (info && info.ip) {
            const latencyMs = Date.now() - t0;
            const flag = countryCodeToFlag(info.countryCode);
            return {
              ok: true,
              ip: info.ip,
              country: info.country || info.countryCode || "OK",
              countryCode: String(info.countryCode || "").toUpperCase(),
              flag,
              isp: info.isp || "",
              latencyMs,
              proxyDisplay: parsed.display,
              checkedAt: Math.floor(Date.now() / 1000),
            };
          }
        }
        lastErr = `HTTP ${res.status}`;
      } catch (err) {
        lastErr = err.message || "Lỗi kết nối Proxy";
        // If auth/connection error directly from proxy, fail fast without trying 3 geo-IP endpoints!
        if (/407|mật khẩu|SOCKS5|từ chối|Quá thời gian kết nối Proxy|ECONNREFUSED|ENOTFOUND/i.test(lastErr)) {
          break;
        }
      }
    }

    return {
      ok: false,
      error: lastErr || "Không kết nối được qua Proxy này",
      proxyDisplay: parsed.display,
      checkedAt: Math.floor(Date.now() / 1000),
    };
  }

  async closeAll() {
    const entries = Array.from(this._bridges.values());
    this._bridges.clear();
    for (const p of entries) {
      try {
        const b = await p;
        if (b?.sockets) {
          for (const s of b.sockets) {
            try {
              s.destroy();
            } catch (_e) {
              // ignore
            }
          }
        }
        if (b?.server) {
          await new Promise((resolve) => b.server.close(() => resolve()));
        }
      } catch (_err) {
        // ignore
      }
    }
    if (this._ownedXrayTunnel) {
      this._ownedXrayTunnel.closeAll();
      this._ownedXrayTunnel = null;
    }
    if (this._xrayTunnel && typeof this._xrayTunnel.closeAll === "function") {
      this._xrayTunnel.closeAll();
    }
  }
}

module.exports = {
  LocalProxyManager,
  parseProxyInput,
  openUpstreamTunnel,
  countryCodeToFlag,
};
