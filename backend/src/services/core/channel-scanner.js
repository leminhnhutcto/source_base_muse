"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { CDPClient, getTargets } = require("./cdp");

const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function detectChannelPlatform(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return "unknown";
  const lower = s.toLowerCase();
  if (/tiktok\.com/i.test(lower)) return "tiktok";
  if (/youtube\.com|youtu\.be/i.test(lower)) return "youtube";
  if (/facebook\.com|fb\.com|fb\.watch/i.test(lower)) return "facebook";
  if (/instagram\.com|instagr\.am/i.test(lower)) return "instagram";
  // Bare @handle defaults to tiktok if specified? Better require platform or detect youtube/tiktok hints
  if (/^@[a-zA-Z0-9._-]{2,}$/.test(s)) return "tiktok";
  return "unknown";
}

function parseHumanViewCount(raw) {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const s = String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/\u00a0/g, " ");
  if (!s) return 0;

  // Match shorthand like "1.2M", "2,5M views", "450K", "1,2 tr", "850 nghìn", "85 N", "1.4B", "1,2 tỷ"
  const shortMatch = s.match(
    /(\d+(?:[.,]\d+)?)\s*(b|bn|billion|tỷ|ty|m|mn|million|triệu|trieu|tr|k|thousand|nghìn|nghin|ngàn|ngan|n)(?![a-zà-ỹ])/i
  );
  if (shortMatch) {
    const numStr = shortMatch[1].replace(",", ".");
    const val = parseFloat(numStr);
    const unit = shortMatch[2].toLowerCase();
    if (Number.isFinite(val)) {
      if (["b", "bn", "billion", "tỷ", "ty"].includes(unit)) return Math.round(val * 1_000_000_000);
      if (["m", "mn", "million", "triệu", "trieu", "tr"].includes(unit)) {
        return Math.round(val * 1_000_000);
      }
      if (["k", "thousand", "nghìn", "nghin", "ngàn", "ngan", "n"].includes(unit)) {
        return Math.round(val * 1_000);
      }
    }
  }

  // Match plain grouped integer like "1,234,567 views" or "1.234.567 lượt xem"
  const numMatch = s.match(/(\d{1,3}(?:[.,]\d{3})+|\d+)/);
  if (numMatch) {
    const digits = numMatch[1].replace(/[.,]/g, "");
    const n = parseInt(digits, 10);
    if (Number.isFinite(n)) return Math.max(0, n);
  }
  return 0;
}

function formatCompactViews(count) {
  const n = Number(count || 0);
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2).replace(/\.00$/, "")}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(n));
}

function findYtDlpBinary() {
  const isWin = process.platform === "win32";
  const exeExt = isWin ? ".exe" : "";

  const searchDir = (dir, name) => {
    try {
      if (!dir) return "";
      const full = path.join(dir, name + exeExt);
      if (fs.existsSync(full)) return full;
    } catch (_e) {
      // ignore
    }
    return "";
  };

  const pathDirs = String(process.env.PATH || "")
    .split(path.delimiter)
    .map((s) => s.trim())
    .filter(Boolean);

  const extraDirs = [];
  if (isWin) {
    const localApp = process.env.LOCALAPPDATA || "";
    const pyRoot = path.join(localApp, "Programs", "Python");
    try {
      if (fs.existsSync(pyRoot)) {
        for (const sub of fs.readdirSync(pyRoot)) {
          extraDirs.push(path.join(pyRoot, sub, "Scripts"));
        }
      }
    } catch (_e) {
      // ignore
    }
    extraDirs.push(
      path.join(localApp, "Microsoft", "WinGet", "Links"),
      path.join(process.env.USERPROFILE || "", "scoop", "shims"),
      "C:\\yt-dlp"
    );
  } else {
    const home = process.env.HOME || "";
    extraDirs.push(
      "/opt/homebrew/bin",
      "/usr/local/bin",
      "/usr/bin",
      home ? path.join(home, ".local", "bin") : ""
    );
  }

  for (const d of [...pathDirs, ...extraDirs]) {
    const hit = searchDir(d, "yt-dlp");
    if (hit) return hit;
  }
  return "";
}

function normalizeChannelTargets(rawUrl, contentType = "all") {
  let u = String(rawUrl || "").trim();
  if (!u) throw new Error("Vui lòng nhập link kênh TikTok, Facebook, YouTube hoặc Instagram!");
  if (/^@[a-zA-Z0-9._-]{2,}$/.test(u)) {
    u = `https://www.tiktok.com/${u}`;
  } else if (!/^https?:\/\//i.test(u)) {
    u = `https://${u}`;
  }

  const platform = detectChannelPlatform(u);
  if (platform === "unknown") {
    throw new Error(
      "Link không thuộc TikTok, Facebook, YouTube hoặc Instagram. Vui lòng dán link trang kênh hợp lệ!"
    );
  }

  let parsed;
  try {
    parsed = new URL(u);
  } catch (_e) {
    throw new Error("Định dạng link kênh không hợp lệ.");
  }

  const ct = String(contentType || "all").toLowerCase();

  if (platform === "tiktok") {
    const m = parsed.pathname.match(/\/@([a-zA-Z0-9._-]+)/);
    const username = m ? m[1] : "";
    const cleanBase = username
      ? `https://www.tiktok.com/@${username}`
      : `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
    return {
      platform: "tiktok",
      handle: username,
      baseUrl: cleanBase,
      targets: [cleanBase],
    };
  }

  if (platform === "youtube") {
    let basePath = parsed.pathname.replace(/\/+$/, "");
    basePath = basePath.replace(/\/(videos|shorts|streams|featured|playlists|community|about)$/i, "");
    const cleanBase = `https://www.youtube.com${basePath || ""}`;
    const handleMatch = basePath.match(/\/(@[^/]+|channel\/[^/]+|c\/[^/]+|user\/[^/]+)/i);
    const handle = handleMatch ? handleMatch[1] : basePath.replace(/^\//, "");

    if (ct === "shorts") {
      return { platform: "youtube", handle, baseUrl: cleanBase, targets: [`${cleanBase}/shorts`] };
    }
    if (ct === "videos") {
      return {
        platform: "youtube",
        handle,
        baseUrl: cleanBase,
        targets: [`${cleanBase}/videos`, `${cleanBase}/streams`],
      };
    }
    return {
      platform: "youtube",
      handle,
      baseUrl: cleanBase,
      targets: [`${cleanBase}/shorts`, `${cleanBase}/videos`, `${cleanBase}/streams`],
    };
  }

  if (platform === "instagram") {
    let igPath = parsed.pathname.replace(/\/+$/, "");
    igPath = igPath.replace(/\/(reels|tagged|channel|saved|feed)$/i, "");
    const segs = igPath.split("/").filter(Boolean);
    const handle = segs[0] && !/^(reel|reels|p|tv|explore|stories)$/i.test(segs[0]) ? segs[0] : "";
    const cleanBase = handle
      ? `https://www.instagram.com/${handle}`
      : `https://www.instagram.com${igPath || ""}`;
    if (ct === "shorts") {
      return {
        platform: "instagram",
        handle: handle || "instagram",
        baseUrl: cleanBase,
        targets: [`${cleanBase}/reels/`],
      };
    }
    return {
      platform: "instagram",
      handle: handle || "instagram",
      baseUrl: cleanBase,
      targets: [`${cleanBase}/reels/`, `${cleanBase}/`],
    };
  }

  // Facebook
  const peopleIdMatch = parsed.pathname.match(/^\/people\/[^/]+\/(\d{8,22})/i);
  const isProfileId =
    (/\/profile\.php/i.test(parsed.pathname) && parsed.searchParams.get("id")) ||
    (peopleIdMatch && peopleIdMatch[1]);
  if (isProfileId) {
    const pid = parsed.searchParams.get("id") || (peopleIdMatch && peopleIdMatch[1]);
    const cleanBase = `https://www.facebook.com/profile.php?id=${encodeURIComponent(pid)}`;
    if (ct === "shorts" || ct === "reels") {
      return {
        platform: "facebook",
        handle: pid,
        baseUrl: cleanBase,
        targets: [`${cleanBase}&sk=reels_tab`],
      };
    }
    if (ct === "videos") {
      return {
        platform: "facebook",
        handle: pid,
        baseUrl: cleanBase,
        targets: [`${cleanBase}&sk=videos`],
      };
    }
    return {
      platform: "facebook",
      handle: pid,
      baseUrl: cleanBase,
      targets: [`${cleanBase}&sk=reels_tab`, `${cleanBase}&sk=videos`],
    };
  }

  let fbPath = parsed.pathname.replace(/\/+$/, "");
  // Strip /PageName/videos/123456 or /PageName/posts/123456 back to /PageName
  fbPath = fbPath.replace(/^\/([^/]+)\/(?:videos|posts)\/.+$/i, (_all, seg1) => {
    if (/^(reel|reels|watch|share|groups|events|photo|video\.php|story\.php|permalink\.php)$/i.test(seg1)) {
      return _all;
    }
    return `/${seg1}`;
  });
  fbPath = fbPath.replace(/\/(reels|videos|photos|about|posts|mentions|live_videos)$/i, "");
  const cleanBase = `https://www.facebook.com${fbPath || ""}`;
  const handle = fbPath.replace(/^\//, "");
  if (ct === "shorts" || ct === "reels") {
    return { platform: "facebook", handle, baseUrl: cleanBase, targets: [`${cleanBase}/reels`] };
  }
  if (ct === "videos") {
    return { platform: "facebook", handle, baseUrl: cleanBase, targets: [`${cleanBase}/videos`] };
  }
  return {
    platform: "facebook",
    handle,
    baseUrl: cleanBase,
    targets: [`${cleanBase}/reels`, `${cleanBase}/videos`],
  };
}

function buildCanonicalVideoUrl(platform, item, handle = "") {
  const rawUrl = String(item.webpage_url || item.url || "").trim();
  const id = String(item.id || "").trim();
  if (platform === "youtube") {
    if (rawUrl && /^https?:\/\/(www\.)?youtube\.com\/(shorts|watch)/i.test(rawUrl)) {
      return rawUrl;
    }
    if (id && /^[a-zA-Z0-9_-]{11}$/.test(id)) {
      return item.isShorts
        ? `https://www.youtube.com/shorts/${id}`
        : `https://www.youtube.com/watch?v=${id}`;
    }
  }
  if (platform === "tiktok") {
    if (rawUrl && /tiktok\.com\/@[^/]+\/video\/\d+/i.test(rawUrl)) {
      return rawUrl.split("?")[0];
    }
    const user = item.uploader_id || item.uploader || handle || "user";
    if (id && /^\d{10,}$/.test(id)) {
      return `https://www.tiktok.com/@${String(user).replace(/^@/, "")}/video/${id}`;
    }
  }
  if (platform === "facebook") {
    if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
      return rawUrl.split("&__cft__")[0];
    }
    if (id && /^\d{6,}$/.test(id)) {
      return `https://www.facebook.com/reel/${id}`;
    }
  }
  if (platform === "instagram") {
    if (rawUrl && /instagram\.com\/(?:[^/]+\/)?(?:reel|reels|p|tv)\/[A-Za-z0-9_-]+/i.test(rawUrl)) {
      return rawUrl.split("?")[0];
    }
    if (id && /^[A-Za-z0-9_-]{5,32}$/.test(id)) {
      return `https://www.instagram.com/reel/${id}/`;
    }
  }
  return rawUrl;
}

function scanWithYtDlp(targetUrls, platform, handle, maxItems = 10000) {
  const ytDlpBin = findYtDlpBinary();
  if (!ytDlpBin) return [];

  const collected = [];
  const perTargetLimit = Math.max(20, Math.min(10000, maxItems));

  for (const tUrl of targetUrls) {
    const isShortsTarget = /\/shorts(\/|$|\?)/i.test(tUrl);
    const args = [
      "--flat-playlist",
      "--dump-json",
      "--no-warnings",
      "--ignore-errors",
      "--playlist-end",
      String(perTargetLimit),
      "--user-agent",
      DESKTOP_UA,
      tUrl,
    ];
    try {
      const res = spawnSync(ytDlpBin, args, {
        encoding: "utf-8",
        timeout: perTargetLimit > 600 ? 120000 : 45000,
        maxBuffer: 96 * 1024 * 1024,
        windowsHide: true,
      });
      const lines = String(res.stdout || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith("{"));
      for (const line of lines) {
        try {
          const obj = JSON.parse(line);
          const url = buildCanonicalVideoUrl(
            platform,
            { ...obj, isShorts: isShortsTarget || /\/shorts\//i.test(String(obj.url || "")) },
            handle
          );
          if (!url || !/^https?:\/\//i.test(url)) continue;
          const views = parseHumanViewCount(obj.view_count ?? obj.views ?? 0);
          const likes = parseHumanViewCount(obj.like_count ?? obj.likes ?? 0);
          const comments = parseHumanViewCount(obj.comment_count ?? 0);
          const dur = Number(obj.duration || 0);
          let thumb = String(obj.thumbnail || "");
          if (!thumb && Array.isArray(obj.thumbnails) && obj.thumbnails.length > 0) {
            thumb = String(obj.thumbnails[obj.thumbnails.length - 1].url || obj.thumbnails[0].url || "");
          }
          collected.push({
            id: String(obj.id || url),
            platform,
            url,
            title: String(obj.title || obj.description || obj.id || "Video").replace(/\s+/g, " ").trim(),
            views,
            likes,
            comments,
            durationSec: Number.isFinite(dur) ? Math.round(dur) : 0,
            thumbnail: thumb,
            timestamp: Number(obj.timestamp || 0),
            channel: String(obj.channel || obj.uploader || handle || ""),
            source: "yt-dlp",
          });
        } catch (_parseErr) {
          // ignore bad JSON line
        }
      }
    } catch (_err) {
      // ignore timeout/spawn err
    }
  }
  return collected;
}

async function scanYouTubeChannelNative(targetUrls, handle, maxItems = 10000, fetchFn = fetch) {
  const collected = [];
  const seenIds = new Set();

  const parseYtDurationText = (durTxt) => {
    if (!durTxt) return 0;
    const parts = String(durTxt)
      .trim()
      .split(":")
      .map((x) => parseInt(x, 10) || 0);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    return 0;
  };

  const extractYtNodesAndTokens = (root, isShortsTab = false) => {
    const tokens = [];
    const seenTok = new Set();
    const walk = (node, inContItem = false) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item, inContItem);
        return;
      }
      const nowInCont = inContItem || Boolean(node.continuationItemRenderer);
      // Capture both direct continuationEndpoint.continuationCommand.token AND Polymer commandExecutorCommand.commands[*].continuationCommand.token
      const contTok =
        (nowInCont ? node.continuationCommand?.token : "") ||
        node.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token ||
        node.nextContinuationData?.continuation ||
        "";
      if (contTok && typeof contTok === "string" && !seenTok.has(contTok)) {
        seenTok.add(contTok);
        tokens.push(contTok);
      }

      if (node.shortsLockupViewModel) {
        const vm = node.shortsLockupViewModel;
        const vid =
          vm.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId ||
          vm.entityId?.replace(/^shorts-shelf-item-/, "") ||
          "";
        if (vid && /^[a-zA-Z0-9_-]{11}$/.test(vid) && !seenIds.has(vid)) {
          seenIds.add(vid);
          const title =
            vm.overlayMetadata?.primaryText?.content || vm.accessibilityText || `Shorts ${vid}`;
          const viewTxt =
            vm.overlayMetadata?.secondaryText?.content || vm.accessibilityText || "";
          const thumb =
            vm.thumbnail?.sources?.[0]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          collected.push({
            id: vid,
            platform: "youtube",
            url: `https://www.youtube.com/shorts/${vid}`,
            title: String(title).replace(/\s+/g, " ").trim(),
            views: parseHumanViewCount(viewTxt),
            likes: 0,
            comments: 0,
            durationSec: 0,
            thumbnail: thumb,
            timestamp: 0,
            channel: handle,
            isShort: true,
            source: "youtube-native",
          });
        }
      }
      if (node.reelItemRenderer && node.reelItemRenderer.videoId) {
        const r = node.reelItemRenderer;
        const vid = r.videoId;
        if (!seenIds.has(vid)) {
          seenIds.add(vid);
          const title = r.headline?.simpleText || `Shorts ${vid}`;
          const viewTxt =
            r.viewCountText?.simpleText ||
            (r.viewCountText?.runs || []).map((x) => x.text).join("") ||
            "";
          const thumb =
            r.thumbnail?.thumbnails?.[0]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          collected.push({
            id: vid,
            platform: "youtube",
            url: `https://www.youtube.com/shorts/${vid}`,
            title: String(title).replace(/\s+/g, " ").trim(),
            views: parseHumanViewCount(viewTxt),
            likes: 0,
            comments: 0,
            durationSec: 0,
            thumbnail: thumb,
            timestamp: 0,
            channel: handle,
            isShort: true,
            source: "youtube-native",
          });
        }
      }
      const v =
        node.videoRenderer ||
        node.gridVideoRenderer ||
        node.playlistVideoRenderer ||
        node.compactVideoRenderer ||
        null;
      if (v && v.videoId && /^[a-zA-Z0-9_-]{11}$/.test(String(v.videoId))) {
        const vid = String(v.videoId);
        if (!seenIds.has(vid)) {
          seenIds.add(vid);
          const title =
            v.title?.simpleText ||
            (v.title?.runs || []).map((x) => x.text).join("") ||
            `Video ${vid}`;
          const viewTxt =
            v.viewCountText?.simpleText ||
            (v.viewCountText?.runs || []).map((x) => x.text).join("") ||
            v.shortViewCountText?.simpleText ||
            (v.shortViewCountText?.runs || []).map((x) => x.text).join("") ||
            "";
          const durTxt =
            v.lengthText?.simpleText ||
            (v.lengthText?.runs || []).map((x) => x.text).join("") ||
            "";
          const durSec = parseYtDurationText(durTxt);
          const navUrl = v.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || "";
          const isShortItem = Boolean(isShortsTab || /\/shorts\//i.test(navUrl));
          const thumb =
            v.thumbnail?.thumbnails?.[v.thumbnail.thumbnails.length - 1]?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
          collected.push({
            id: vid,
            platform: "youtube",
            url: isShortItem
              ? `https://www.youtube.com/shorts/${vid}`
              : `https://www.youtube.com/watch?v=${vid}`,
            title: String(title).replace(/\s+/g, " ").trim(),
            views: parseHumanViewCount(viewTxt),
            likes: 0,
            comments: 0,
            durationSec: durSec,
            thumbnail: thumb,
            timestamp: 0,
            channel: handle,
            isShort: isShortItem,
            source: "youtube-native",
          });
        }
      }
      if (
        node.lockupViewModel &&
        (node.lockupViewModel.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" ||
          /^[a-zA-Z0-9_-]{11}$/.test(String(node.lockupViewModel.contentId || "")))
      ) {
        const lvm = node.lockupViewModel;
        const vid = String(lvm.contentId || "").trim();
        if (vid && /^[a-zA-Z0-9_-]{11}$/.test(vid) && !seenIds.has(vid)) {
          seenIds.add(vid);
          const metaRows =
            lvm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
          const metaText = JSON.stringify(metaRows);
          const viewMatch = metaText.match(
            /(\d+(?:[.,]\d+)?\s*(?:[KMB]|tr|triệu|nghìn|ngàn)?\s*(?:views?|lượt xem))/i
          );
          const title =
            lvm.metadata?.lockupMetadataViewModel?.title?.content || `Video ${vid}`;
          collected.push({
            id: vid,
            platform: "youtube",
            url: isShortsTab
              ? `https://www.youtube.com/shorts/${vid}`
              : `https://www.youtube.com/watch?v=${vid}`,
            title: String(title).replace(/\s+/g, " ").trim(),
            views: viewMatch ? parseHumanViewCount(viewMatch[1]) : 0,
            likes: 0,
            comments: 0,
            durationSec: 0,
            thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            timestamp: 0,
            channel: handle,
            isShort: Boolean(isShortsTab),
            source: "youtube-native",
          });
        }
      }
      for (const key of Object.keys(node)) {
        walk(node[key], nowInCont);
      }
    };
    walk(root, false);
    return tokens;
  };

  for (const tUrl of targetUrls) {
    const isShortsTab = /\/shorts(\/|$|\?)/i.test(tUrl);
    const startCountForTab = collected.length;
    try {
      const res = await fetchFn(tUrl, {
        headers: {
          "User-Agent": DESKTOP_UA,
          "Accept-Language": "en-US,en;q=0.9",
          Cookie: "CONSENT=YES+cb.20210328-17-p0.en+FX+667;",
        },
        signal: AbortSignal.timeout(24000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      const m =
        html.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/) ||
        html.match(/window\["ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/);
      if (!m) continue;
      const data = JSON.parse(m[1]);
      const apiKeyMatch = html.match(/"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/);
      const clientVerMatch = html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/);
      const visitorDataMatch = html.match(/"VISITOR_DATA"\s*:\s*"([^"]+)"/);
      const apiKey = apiKeyMatch ? apiKeyMatch[1] : "";
      const clientVersion = clientVerMatch ? clientVerMatch[1] : "2.20250101.00.00";
      const visitorData = visitorDataMatch ? visitorDataMatch[1] : "";

      const usedTokens = new Set();
      let nextTokens = extractYtNodesAndTokens(data, isShortsTab);

      // Follow all YouTube Innertube continuation pages (up to 10,000+ videos/Shorts/Streams per tab)
      let page = 0;
      const maxContPages = Math.min(360, Math.ceil(maxItems / 24) + 8);
      while (
        apiKey &&
        nextTokens.length > 0 &&
        page < maxContPages &&
        collected.length - startCountForTab < maxItems
      ) {
        const token = nextTokens.shift();
        if (!token || usedTokens.has(token)) continue;
        usedTokens.add(token);
        page += 1;

        let contJson = null;
        for (let retry = 0; retry < 3; retry += 1) {
          const contRes = await fetchFn(
            `https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}&prettyPrint=false`,
            {
              method: "POST",
              headers: {
                "User-Agent": DESKTOP_UA,
                "Content-Type": "application/json",
                Origin: "https://www.youtube.com",
                Referer: tUrl,
                ...(visitorData ? { "X-Goog-Visitor-Id": visitorData } : {}),
              },
              body: JSON.stringify({
                context: {
                  client: {
                    clientName: "WEB",
                    clientVersion,
                    hl: "en",
                    gl: "US",
                    ...(visitorData ? { visitorData } : {}),
                  },
                },
                continuation: token,
              }),
              signal: AbortSignal.timeout(18000),
            }
          ).catch(() => null);
          if (contRes && contRes.ok) {
            contJson = await contRes.json().catch(() => null);
            if (contJson) break;
          }
          if (retry < 2) await new Promise((r) => setTimeout(r, 600 * (retry + 1)));
        }
        if (!contJson) continue;
        const moreTokens = extractYtNodesAndTokens(contJson, isShortsTab).filter(
          (tk) => tk && !usedTokens.has(tk)
        );
        if (moreTokens.length > 0) {
          nextTokens = [...moreTokens, ...nextTokens];
        }
      }
    } catch (_err) {
      // ignore target error
    }
  }
  return collected;
}

async function scanTikTokChannelNative(handle, maxItems = 10000, fetchFn = fetch, delayMs = 1120) {
  if (!handle) return [];
  const cleanHandle = String(handle).replace(/^@/, "").trim();
  if (!cleanHandle) return [];
  const collected = [];
  const seenIds = new Set();
  let expectedTotal = 0;

  try {
    const infoRes = await fetchFn(
      `https://www.tikwm.com/api/user/info?unique_id=${encodeURIComponent(cleanHandle)}`,
      {
        headers: { "User-Agent": DESKTOP_UA, Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      }
    ).catch(() => null);
    if (infoRes && infoRes.ok) {
      const infoJson = await infoRes.json().catch(() => null);
      expectedTotal = Number(infoJson?.data?.stats?.videoCount || 0) || 0;
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
    }
  } catch (_e) {}

  let cursor = "0";
  let pages = 0;
  let reachedEnd = false;
  const maxPages = Math.min(360, Math.ceil(maxItems / 12) + 8);

  while (collected.length < maxItems && pages < maxPages) {
    pages += 1;
    let pageJson = null;
    for (let retry = 0; retry < 6; retry += 1) {
      try {
        const apiUrl = `https://www.tikwm.com/api/user/posts?unique_id=${encodeURIComponent(
          cleanHandle
        )}&count=35&cursor=${encodeURIComponent(cursor)}`;
        const res = await fetchFn(apiUrl, {
          headers: {
            "User-Agent": DESKTOP_UA,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(18000),
        });
        if (res.status === 429 || res.status >= 500) {
          if (delayMs > 0) await new Promise((r) => setTimeout(r, Math.max(200, delayMs) * (retry + 1)));
          continue;
        }
        if (!res.ok) break;
        const json = await res.json().catch(() => null);
        if (json && Number(json.code) !== 0) {
          if (/not found|invalid|empty|private/i.test(String(json.msg || "")) && retry >= 1) {
            pageJson = json;
            break;
          }
          if (delayMs > 0) await new Promise((r) => setTimeout(r, Math.max(200, delayMs) * (retry + 1)));
          continue;
        }
        pageJson = json;
        break;
      } catch (_e) {
        if (delayMs > 0) await new Promise((r) => setTimeout(r, Math.max(200, delayMs)));
      }
    }

    const list = pageJson?.data?.videos;
    if (!Array.isArray(list) || list.length === 0) {
      if (pageJson?.data && !pageJson.data.hasMore) reachedEnd = true;
      break;
    }

    for (const item of list) {
      const vid = String(item.video_id || item.aweme_id || item.id || "").trim();
      if (!vid || seenIds.has(vid)) continue;
      seenIds.add(vid);
      const uname = String(item.author?.unique_id || cleanHandle).replace(/^@/, "");
      collected.push({
        id: vid,
        platform: "tiktok",
        url: `https://www.tiktok.com/@${uname}/video/${vid}`,
        title: String(item.title || `TikTok #${vid}`).replace(/\s+/g, " ").trim(),
        views: parseHumanViewCount(item.play_count ?? 0),
        likes: parseHumanViewCount(item.digg_count ?? 0),
        comments: parseHumanViewCount(item.comment_count ?? 0),
        durationSec: Math.round(Number(item.duration || 0)),
        thumbnail: String(item.cover || item.origin_cover || ""),
        timestamp: Number(item.create_time || 0),
        channel: `@${uname}`,
        isShort: true,
        source: "tikwm-api",
      });
    }

    const nextCursor = pageJson?.data?.cursor;
    const hasMore =
      Boolean(pageJson?.data?.hasMore) &&
      nextCursor !== undefined &&
      nextCursor !== null &&
      String(nextCursor) !== "" &&
      String(nextCursor) !== "0" &&
      String(nextCursor) !== String(cursor);
    if (!hasMore) {
      reachedEnd = !pageJson?.data?.hasMore;
      break;
    }
    cursor = String(nextCursor);
    if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
  }

  Object.defineProperty(collected, "_reachedEnd", { value: reachedEnd, enumerable: false });
  Object.defineProperty(collected, "_expectedTotal", { value: expectedTotal, enumerable: false });
  return collected;
}

function extractFacebookVideosFromJson(root, handle = "") {
  const found = [];
  const walk = (node, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 52) return;
    if (Array.isArray(node)) {
      for (const x of node) walk(x, depth + 1);
      return;
    }

    // Pattern 1: Reels node (short_form_video_context inside Story / profile_reel_node / GraphQL)
    if (node.short_form_video_context && typeof node.short_form_video_context === "object") {
      const ctx = node.short_form_video_context;
      const vidObj = ctx.video || ctx.playback_video || {};
      const pbObj = ctx.playback_video || ctx.video || {};
      const id = String(vidObj.id || pbObj.id || "").trim();
      if (id && /^\d{8,22}$/.test(id)) {
        const shareUrl = String(
          ctx.shareable_url ||
            ctx.if_should_change_url_for_reels?.shareable_url ||
            `https://www.facebook.com/reel/${id}`
        )
          .split("?")[0]
          .trim();
        let publishTime = Number(node.creation_time || 0);
        if (!publishTime && typeof node.tracking === "string") {
          const pm = node.tracking.match(/"publish_time":(\d{9,12})/);
          if (pm) publishTime = Number(pm[1]);
        }
        const rawViews =
          ctx.play_count ??
          ctx.play_count_reduced ??
          ctx.video_view_count ??
          node.play_count ??
          node.play_count_reduced ??
          0;
        const rawTitle =
          node.message?.text ||
          node.comet_sections?.message?.story?.message?.text ||
          ctx.track_title ||
          "";
        const thumb = String(
          pbObj.thumbnailImage?.uri ||
            vidObj.first_frame_thumbnail ||
            vidObj.preferred_thumbnail?.image?.uri ||
            ""
        );
        const durSec = Math.round(
          Number(pbObj.length_in_second || 0) ||
            Number(vidObj.playable_duration_in_ms || 0) / 1000 ||
            0
        );
        const likes = Number(
          node.feedback?.reaction_count?.count ||
            node.feedback?.likers?.count ||
            ctx.feedback?.reaction_count?.count ||
            0
        );
        found.push({
          id,
          platform: "facebook",
          url: shareUrl || `https://www.facebook.com/reel/${id}`,
          title: String(rawTitle || "").replace(/\s+/g, " ").trim(),
          views: parseHumanViewCount(rawViews),
          likes: parseHumanViewCount(likes),
          comments: 0,
          durationSec: Number.isFinite(durSec) ? durSec : 0,
          thumbnail: thumb,
          timestamp: publishTime,
          channel: handle,
          isShort: true,
          source: "facebook-native",
        });
      }
    }

    // Pattern 2: Facebook /videos tab Video object (exact integer play_count + full caption)
    const matchedPattern2 = Boolean(
      node.id &&
        /^\d{8,22}$/.test(String(node.id)) &&
        (node.play_count !== undefined || node.canonical_uri_with_fallback)
    );
    if (matchedPattern2) {
      const id = String(node.id);
      const rawCanon = String(
        node.shareable_url || node.canonical_uri_with_fallback || node.permalink_url || ""
      )
        .split("?")[0]
        .trim();
      const canon = rawCanon
        ? /^https?:\/\//i.test(rawCanon)
          ? rawCanon
          : `https://www.facebook.com${rawCanon.startsWith("/") ? "" : "/"}${rawCanon}`
        : "";
      const rawTitle =
        node.savable_title?.text ||
        node.creation_story?.message?.text ||
        node.message?.text ||
        node.video_title?.text ||
        node.title?.text ||
        "";
      const thumb = String(
        node.image?.uri ||
          node.preferred_thumbnail?.image?.uri ||
          node.thumbnailImage?.uri ||
          node.first_frame_thumbnail ||
          ""
      );
      const durSec = Math.round(
        Number(node.video_thumbnail_overlays_renderer?.video?.playable_duration || 0) ||
          Number(node.video_thumbnail_overlays_renderer?.video?.playable_duration_in_ms || 0) /
            1000 ||
          Number(node.length_in_second || 0) ||
          Number(node.playable_duration_in_ms || 0) / 1000 ||
          Number(node.playable_duration || 0) ||
          0
      );
      const likes = Number(
        node.feedback?.reaction_count?.count ||
          node.feedback?.likers?.count ||
          node.feedback?.top_reactions?.summary?.total_count ||
          0
      );
      const isVertical =
        Number(node.height || 0) > 0 &&
        Number(node.width || 0) > 0 &&
        Number(node.height) >= Number(node.width);
      found.push({
        id,
        platform: "facebook",
        url: canon || `https://www.facebook.com/reel/${id}`,
        title: String(rawTitle || "").replace(/\s+/g, " ").trim(),
        views: parseHumanViewCount(
          node.play_count ?? node.post_play_count ?? node.play_count_reduced ?? node.video_view_count ?? 0
        ),
        likes: parseHumanViewCount(likes),
        comments: 0,
        durationSec: Number.isFinite(durSec) ? durSec : 0,
        thumbnail: thumb,
        timestamp: Number(node.publish_time || node.creation_time || 0),
        channel: handle,
        isShort: Boolean(/\/reel\//i.test(canon) || isVertical),
        source: "facebook-native",
      });
    }

    // Pattern 3: Unified Facebook Video node (FBUnifiedVideo / deprecated short_form_video_context)
    if (
      !matchedPattern2 &&
      (node.__typename === "Video" || node.__isNode === "Video" || node.__isMedia === "Video") &&
      node.id &&
      /^\d{8,22}$/.test(String(node.id)) &&
      (node.shareable_url ||
        node.permalink_url ||
        node.playable_url ||
        node.first_frame_thumbnail ||
        node.playable_duration_in_ms ||
        node.length_in_second ||
        node.channel_tab_thumbnail_renderer)
    ) {
      const id = String(node.id);
      const rawUrl = String(node.shareable_url || node.permalink_url || node.url || "")
        .split("?")[0]
        .trim();
      const fullUrl = rawUrl
        ? /^https?:\/\//i.test(rawUrl)
          ? rawUrl
          : `https://www.facebook.com${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`
        : `https://www.facebook.com/reel/${id}`;
      const thumb = String(
        node.first_frame_thumbnail ||
          node.preferred_thumbnail?.image?.uri ||
          node.image?.uri ||
          node.thumbnailImage?.uri ||
          node.channel_tab_thumbnail_renderer?.video?.image?.uri ||
          ""
      );
      const durSec = Math.round(
        Number(node.length_in_second || 0) ||
          Number(node.playable_duration_in_ms || 0) / 1000 ||
          Number(node.playable_duration || 0) ||
          0
      );
      const isVertical =
        Number(node.height || 0) > 0 &&
        Number(node.width || 0) > 0 &&
        Number(node.height) >= Number(node.width);
      found.push({
        id,
        platform: "facebook",
        url: fullUrl,
        title: String(
          node.savable_title?.text ||
            node.message?.text ||
            node.video_title?.text ||
            node.title?.text ||
            ""
        )
          .replace(/\s+/g, " ")
          .trim(),
        views: parseHumanViewCount(
          node.play_count ?? node.play_count_reduced ?? node.video_view_count ?? 0
        ),
        likes: parseHumanViewCount(node.feedback?.reaction_count?.count ?? 0),
        comments: 0,
        durationSec: Number.isFinite(durSec) ? durSec : 0,
        thumbnail: thumb,
        timestamp: Number(node.publish_time || node.creation_time || 0),
        channel: handle,
        isShort: Boolean(/\/reel\//i.test(fullUrl) || isVertical),
        source: "facebook-native",
      });
    }

    // Pattern 4: Personal Profile TimelineAppCollectionItem (app_item:...:<videoId> or url)
    if (node.__typename === "TimelineAppCollectionItem") {
      let itemVid = "";
      let itemUrl = String(node.url || "").split("?")[0].trim();
      if (itemUrl) {
        const m =
          itemUrl.match(/\/reel\/(\d{8,22})/i) ||
          itemUrl.match(/\/videos\/(?:[^/?#]+\/)*(\d{8,22})/i) ||
          itemUrl.match(/[?&]v=(\d{8,22})/i);
        if (m) itemVid = m[1];
      }
      if (!itemVid && typeof node.id === "string" && /^[A-Za-z0-9+/=]{20,}$/.test(node.id)) {
        try {
          const decoded = Buffer.from(node.id, "base64").toString("utf8");
          const dm = decoded.match(/^app_item:[^:]+:[^:]+:(?:260|179|84|56)::(\d{8,22})$/);
          if (dm) itemVid = dm[1];
        } catch (_e) {}
      }
      if (itemVid && /^\d{8,22}$/.test(itemVid)) {
        const cleanUrl =
          itemUrl && /^https?:\/\//i.test(itemUrl)
            ? itemUrl
            : `https://www.facebook.com/reel/${itemVid}`;
        found.push({
          id: itemVid,
          platform: "facebook",
          url: cleanUrl,
          title: String(node.title?.text || node.subtitle_text?.text || "")
            .replace(/\s+/g, " ")
            .trim(),
          views: parseHumanViewCount(node.subtitle_text?.text || 0),
          likes: 0,
          comments: 0,
          durationSec: 0,
          thumbnail: String(node.image?.uri || ""),
          timestamp: 0,
          channel: handle,
          isShort: /\/reel\//i.test(cleanUrl),
          source: "facebook-native",
        });
      }
    }

    for (const k of Object.keys(node)) {
      walk(node[k], depth + 1);
    }
  };
  walk(root, 0);
  return found;
}

function hasPotentialFacebookVideoMarkers(str) {
  return (
    Boolean(str) &&
    (str.includes("short_form_video_context") ||
      str.includes("play_count") ||
      str.includes("canonical_uri_with_fallback") ||
      str.includes('"__typename":"Video"') ||
      str.includes("TimelineAppCollectionItem") ||
      str.includes("shareable_url") ||
      str.includes("playable_duration") ||
      str.includes("all_videos"))
  );
}

function parseFacebookPayloadText(rawText, handle = "", sourceTag = "facebook-native") {
  const out = [];
  if (!rawText) return out;
  // Support both HTML with <script type="application/json"> AND newline-delimited GraphQL JSON responses
  if (rawText.includes("<script")) {
    const scripts = rawText.matchAll(
      /<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi
    );
    for (const m of scripts) {
      const body = m[1];
      if (!hasPotentialFacebookVideoMarkers(body)) {
        continue;
      }
      try {
        const json = JSON.parse(body);
        for (const it of extractFacebookVideosFromJson(json, handle)) {
          out.push({ ...it, source: sourceTag });
        }
      } catch (_e) {
        // ignore malformed script JSON
      }
    }
  } else {
    const cleaned = String(rawText).replace(/^for\s*\(\s*;\s*;\s*\)\s*;/, "");
    for (const line of cleaned.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) continue;
      if (!hasPotentialFacebookVideoMarkers(trimmed)) {
        continue;
      }
      try {
        const json = JSON.parse(trimmed);
        for (const it of extractFacebookVideosFromJson(json, handle)) {
          out.push({ ...it, source: sourceTag });
        }
      } catch (_e) {
        // ignore non-json line
      }
    }
  }
  return out;
}

const DEFAULT_FB_RELAY_DOC_IDS = {
  PagesCometChannelTabAllVideosCardImplPaginationQuery: "29643863005208862",
  CometChannelTabLatestVideosCardPaginationQuery: "28893630133641002",
  ProfileCometAppCollectionReelsRendererPaginationQuery: "29836772065947384",
};

const _fbBundleOpsCache = new Map();

function parseFacebookRelayPageContext(html, setCookieHeaders = []) {
  const lsd =
    (html.match(/"LSD",\[\],\{"token":"([^"]+)"\}/) ||
      html.match(/\["LSD",\[\],\{"token":"([^"]+)"\}/) ||
      [])[1] || "";
  const hsi = (html.match(/"hsi"\s*:\s*"([^"]+)"/) || [])[1] || "";
  const rev =
    (html.match(/"client_revision"\s*:\s*(\d+)/) ||
      html.match(/"server_revision"\s*:\s*(\d+)/) ||
      [])[1] || "";
  const spinT = (html.match(/"__spin_t"\s*:\s*(\d+)/) || [])[1] || "";
  const spinB = (html.match(/"__spin_b"\s*:\s*"([^"]+)"/) || [])[1] || "trunk";
  const hs = (html.match(/"haste_session"\s*:\s*"([^"]+)"/) || [])[1] || "";
  const jazoest = lsd
    ? "2" + Array.from(lsd).reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
    : "";
  const pageId = (html.match(/"pageID"\s*:\s*"(\d+)"/) || [])[1] || "";
  const userId =
    (html.match(/"userID"\s*:\s*"(\d+)"/) ||
      html.match(/"profile_id"\s*:\s*(\d+)/) ||
      [])[1] || "";

  const pvMap = {};
  for (const m of html.matchAll(/"(__relay_internal__pv__[^"]+)"\s*:\s*([^,}]+)/g)) {
    try {
      pvMap[m[1]] = JSON.parse(m[2].trim());
    } catch (_e) {
      pvMap[m[1]] = false;
    }
  }

  const cookies = (Array.isArray(setCookieHeaders) ? setCookieHeaders : [])
    .map((c) => String(c || "").split(";")[0].trim())
    .filter(Boolean)
    .join("; ");

  const cursors = {
    allVideosCursor: "",
    allVideosHasNext: false,
    latestVideosCursor: "",
    latestVideosHasNext: false,
    reelsCollectionId: "",
    reelsCursor: "",
    reelsHasNext: false,
    collectionItemsId: "",
    collectionItemsCursor: "",
    collectionItemsHasNext: false,
  };

  for (const m of html.matchAll(/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    const b = m[1];
    if (!b || !b.includes("page_info")) continue;
    try {
      const parsed = JSON.parse(b);
      const walk = (o) => {
        if (!o || typeof o !== "object") return;
        if (Array.isArray(o)) {
          for (const x of o) walk(x);
          return;
        }
        if (o.all_videos?.page_info?.has_next_page && o.all_videos.page_info.end_cursor) {
          cursors.allVideosHasNext = true;
          cursors.allVideosCursor = String(o.all_videos.page_info.end_cursor);
        }
        if (o.latest_videos?.page_info?.has_next_page && o.latest_videos.page_info.end_cursor) {
          cursors.latestVideosHasNext = true;
          cursors.latestVideosCursor = String(o.latest_videos.page_info.end_cursor);
        }
        const shortsConn =
          o.style_renderer?.collection?.aggregated_fb_shorts || o.aggregated_fb_shorts;
        if (shortsConn?.page_info?.has_next_page && shortsConn.page_info.end_cursor) {
          const cid = o.style_renderer?.collection?.id || o.id || "";
          if (cid) cursors.reelsCollectionId = String(cid);
          cursors.reelsHasNext = true;
          cursors.reelsCursor = String(shortsConn.page_info.end_cursor);
        }
        const itemsConn =
          o.style_renderer?.collection?.pageItems ||
          o.style_renderer?.collection?.page_items ||
          o.pageItems ||
          o.page_items;
        if (itemsConn?.page_info?.has_next_page && itemsConn.page_info.end_cursor) {
          const cid = o.style_renderer?.collection?.id || o.id || "";
          if (cid) cursors.collectionItemsId = String(cid);
          cursors.collectionItemsHasNext = true;
          cursors.collectionItemsCursor = String(itemsConn.page_info.end_cursor);
        }
        for (const v of Object.values(o)) walk(v);
      };
      walk(parsed);
    } catch (_e) {}
  }

  return {
    lsd,
    hsi,
    rev,
    spinT,
    spinB,
    hs,
    jazoest,
    pageId,
    userId,
    pvMap,
    cookies,
    cursors,
  };
}

async function discoverFacebookRelayDocIds(html, fetchFn = fetch) {
  const docIds = { ...DEFAULT_FB_RELAY_DOC_IDS };
  if (!html) return docIds;

  const jsUrls = [];
  const seenJs = new Set();
  for (const m of html.matchAll(
    /https:(?:\/\/|\\\/\\\/)static\.xx\.fbcdn\.net(?:\/|\\\/)rsrc\.php(?:\/|\\\/)[^"'\\\s<>]+\.js[^"'\\\s<>]*/g
  )) {
    const clean = m[0].replace(/\\\//g, "/").replace(/&amp;/g, "&");
    if (!seenJs.has(clean)) {
      seenJs.add(clean);
      jsUrls.push(clean);
    }
  }
  if (!jsUrls.length) return docIds;

  let idx = 0;
  const concurrency = Math.min(8, jsUrls.length);
  const worker = async () => {
    while (idx < jsUrls.length) {
      const jUrl = jsUrls[idx++];
      if (_fbBundleOpsCache.has(jUrl)) {
        Object.assign(docIds, _fbBundleOpsCache.get(jUrl));
        continue;
      }
      try {
        const res = await fetchFn(jUrl, {
          headers: { "User-Agent": DESKTOP_UA },
          signal: AbortSignal.timeout(12000),
        });
        if (!res || !res.ok) continue;
        const jTxt = await res.text();
        const foundInBundle = {};
        for (const om of jTxt.matchAll(
          /__d\("([A-Za-z0-9_]*(?:Reels|Video|Videos|Collection|ChannelTab|ProfilePlus)[A-Za-z0-9_]*PaginationQuery)_facebookRelayOperation",\[\],\(function\([^)]*\)\{[a-z]\.exports="(\d+)"\}\)/g
        )) {
          foundInBundle[om[1]] = om[2];
        }
        if (_fbBundleOpsCache.size > 200) _fbBundleOpsCache.clear();
        _fbBundleOpsCache.set(jUrl, foundInBundle);
        Object.assign(docIds, foundInBundle);
      } catch (_e) {}
    }
  };
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return docIds;
}

async function postFacebookRelayGraphql({
  ctx,
  refererUrl,
  friendlyName,
  docId,
  variables,
  reqSeq = 3,
  fetchFn = fetch,
}) {
  if (!ctx?.lsd || !docId) return "";
  const body = new URLSearchParams({
    av: "0",
    __aaid: "0",
    __user: "0",
    __a: "1",
    __req: reqSeq.toString(36),
    ...(ctx.hs ? { __hs: ctx.hs } : {}),
    dpr: "1",
    __ccg: "EXCELLENT",
    ...(ctx.rev ? { __rev: ctx.rev } : {}),
    ...(ctx.hsi ? { __hsi: ctx.hsi } : {}),
    __comet_req: "15",
    lsd: ctx.lsd,
    ...(ctx.jazoest ? { jazoest: ctx.jazoest } : {}),
    ...(ctx.rev ? { __spin_r: ctx.rev } : {}),
    ...(ctx.spinB ? { __spin_b: ctx.spinB } : {}),
    ...(ctx.spinT ? { __spin_t: ctx.spinT } : {}),
    fb_api_caller_class: "RelayModern",
    fb_api_req_friendly_name: friendlyName,
    variables: JSON.stringify(variables),
    server_timestamps: "true",
    doc_id: String(docId),
  });

  for (let retry = 0; retry < 3; retry += 1) {
    try {
      const gr = await fetchFn("https://www.facebook.com/api/graphql/", {
        method: "POST",
        headers: {
          "User-Agent": DESKTOP_UA,
          Accept: "*/*",
          "Accept-Language": "en-US,en;q=0.9,vi;q=0.8",
          "Content-Type": "application/x-www-form-urlencoded",
          "X-FB-LSD": ctx.lsd,
          "X-ASBD-ID": "129477",
          "X-FB-Friendly-Name": friendlyName,
          "Sec-Fetch-Dest": "empty",
          "Sec-Fetch-Mode": "cors",
          "Sec-Fetch-Site": "same-origin",
          Origin: "https://www.facebook.com",
          Referer: refererUrl,
          ...(ctx.cookies ? { Cookie: ctx.cookies } : {}),
        },
        body: body.toString(),
        signal: AbortSignal.timeout(38000),
      });
      if (gr && gr.ok) {
        return await gr.text();
      }
    } catch (_e) {}
    if (retry < 2) await new Promise((r) => setTimeout(r, 650 * (retry + 1)));
  }
  return "";
}

function extractNextFbConnectionPageInfo(rawGraphqlText, connectionKey) {
  let hasNext = false;
  let endCursor = "";
  let foundConnection = false;
  if (!rawGraphqlText) return { foundConnection, hasNext, endCursor };
  const cleaned = String(rawGraphqlText).replace(/^for\s*\(\s*;\s*;\s*\)\s*;/, "");
  for (const line of cleaned.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{") || !trimmed.includes("page_info")) continue;
    try {
      const j = JSON.parse(trimmed);
      const walk = (o) => {
        if (!o || typeof o !== "object") return;
        if (Array.isArray(o)) {
          for (const x of o) walk(x);
          return;
        }
        const conn =
          connectionKey === "pageItems"
            ? o.pageItems || o.page_items
            : o[connectionKey];
        if (conn && conn.page_info && typeof conn.page_info === "object") {
          foundConnection = true;
          hasNext = Boolean(conn.page_info.has_next_page);
          endCursor = String(conn.page_info.end_cursor || "");
        }
        for (const v of Object.values(o)) walk(v);
      };
      walk(j);
    } catch (_e) {}
  }
  return { foundConnection, hasNext, endCursor };
}

async function scanFacebookChannelNative(
  targetUrls,
  baseUrl,
  handle,
  maxItems = 10000,
  fetchFn = fetch
) {
  const collected = [];
  const uniqueIds = new Set();
  const pushItems = (items) => {
    let brandNew = 0;
    for (const it of items) {
      if (!it || !it.id) continue;
      if (!uniqueIds.has(it.id)) {
        uniqueIds.add(it.id);
        brandNew += 1;
      }
      collected.push(it);
    }
    return brandNew;
  };

  // Build ordered fetch list: ALWAYS place /videos/ (&sk=videos) BEFORE /reels/ (&sk=reels_tab)
  // because Facebook Pages' /videos/ all_videos connection streams at ~240 KB/page (90x lighter than /reels/)
  // with exact integer play_count & full captions for all Page videos + Reels!
  const normalizeFbFetchUrl = (rawU) => {
    const s = String(rawU || "").trim();
    if (!s || /\?/.test(s)) return s;
    return s.replace(/\/(reels|videos)$/i, "/$1/");
  };
  const candidateSet = new Set(targetUrls.filter(Boolean).map(normalizeFbFetchUrl));
  if (baseUrl) {
    const isProfilePhp = /\/profile\.php\?id=/i.test(baseUrl);
    if (isProfilePhp) {
      candidateSet.add(`${baseUrl}&sk=videos`);
      candidateSet.add(`${baseUrl}&sk=reels_tab`);
    } else {
      const cleanB = baseUrl.replace(/\/+$/, "");
      candidateSet.add(`${cleanB}/videos/`);
      candidateSet.add(`${cleanB}/reels/`);
    }
  }

  const fetchList = Array.from(candidateSet).sort((a, b) => {
    const score = (u) => (/videos/i.test(u) ? 0 : /reels/i.test(u) ? 1 : 2);
    return score(a) - score(b);
  });

  const maxGraphqlPages = Math.min(500, Math.ceil(maxItems / 5) + 12);
  let allVideosReachedEnd = false;
  let anyConnectionReachedEnd = false;

  for (const tUrl of fetchList) {
    if (uniqueIds.size >= maxItems) break;
    let html = "";
    let setCookies = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await fetchFn(tUrl, {
          headers: {
            "User-Agent": DESKTOP_UA,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,vi;q=0.8",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
            "Sec-Fetch-Dest": "document",
            "Upgrade-Insecure-Requests": "1",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(45000),
        });
        if (res && res.ok) {
          html = await res.text();
          setCookies = typeof res.headers?.getSetCookie === "function" ? res.headers.getSetCookie() : [];
          break;
        }
      } catch (_err) {
        if (attempt === 0) await new Promise((r) => setTimeout(r, 700));
      }
    }
    if (!html) continue;

    const ssrItems = parseFacebookPayloadText(html, handle, "facebook-native");
    const ssrBrandNew = pushItems(ssrItems);
    const ctx = parseFacebookRelayPageContext(html, setCookies);
    if (!ctx.lsd) continue;

    const hasPendingPagination =
      (ctx.cursors.allVideosHasNext && ctx.pageId) ||
      (ctx.cursors.latestVideosHasNext && ctx.pageId) ||
      (ctx.cursors.reelsHasNext && ctx.cursors.reelsCollectionId) ||
      (ctx.cursors.collectionItemsHasNext && ctx.cursors.collectionItemsId);
    if (!hasPendingPagination) {
      if (ssrItems.length > 0) anyConnectionReachedEnd = true;
      continue;
    }

    const docIds = await discoverFacebookRelayDocIds(html, fetchFn);
    let reqSeq = 3;

    // 1) Facebook Page All Videos multi-page Relay cursor pagination
    if (
      ctx.cursors.allVideosHasNext &&
      ctx.cursors.allVideosCursor &&
      ctx.pageId &&
      docIds.PagesCometChannelTabAllVideosCardImplPaginationQuery
    ) {
      let cur = ctx.cursors.allVideosCursor;
      for (let page = 1; page <= maxGraphqlPages && cur && uniqueIds.size < maxItems; page += 1) {
        const rawGql = await postFacebookRelayGraphql({
          ctx,
          refererUrl: tUrl,
          friendlyName: "PagesCometChannelTabAllVideosCardImplPaginationQuery",
          docId: docIds.PagesCometChannelTabAllVideosCardImplPaginationQuery,
          variables: {
            ...ctx.pvMap,
            alwaysIncludeAudioRooms: false,
            count: 24,
            cursor: cur,
            id: ctx.pageId,
            pageID: ctx.pageId,
            scale: 1,
            showReactions: true,
            useDefaultActor: false,
          },
          reqSeq: reqSeq++,
          fetchFn,
        });
        if (!rawGql) break;
        pushItems(parseFacebookPayloadText(rawGql, handle, "facebook-graphql"));
        const pi = extractNextFbConnectionPageInfo(rawGql, "all_videos");
        if (!pi.foundConnection) break;
        if (!pi.hasNext || !pi.endCursor || pi.endCursor === cur) {
          if (!pi.hasNext) {
            allVideosReachedEnd = true;
            anyConnectionReachedEnd = true;
          }
          break;
        }
        cur = pi.endCursor;
      }
    }

    // 2) Facebook Page Latest Videos fallback pagination (when all_videos was absent or incomplete)
    if (
      !allVideosReachedEnd &&
      ctx.cursors.latestVideosHasNext &&
      ctx.cursors.latestVideosCursor &&
      ctx.pageId &&
      docIds.CometChannelTabLatestVideosCardPaginationQuery
    ) {
      let cur = ctx.cursors.latestVideosCursor;
      for (let page = 1; page <= maxGraphqlPages && cur && uniqueIds.size < maxItems; page += 1) {
        const rawGql = await postFacebookRelayGraphql({
          ctx,
          refererUrl: tUrl,
          friendlyName: "CometChannelTabLatestVideosCardPaginationQuery",
          docId: docIds.CometChannelTabLatestVideosCardPaginationQuery,
          variables: {
            ...ctx.pvMap,
            count: 24,
            cursor: cur,
            id: ctx.pageId,
            scale: 1,
            useDefaultActor: false,
          },
          reqSeq: reqSeq++,
          fetchFn,
        });
        if (!rawGql) break;
        pushItems(parseFacebookPayloadText(rawGql, handle, "facebook-graphql"));
        const pi = extractNextFbConnectionPageInfo(rawGql, "latest_videos");
        if (!pi.foundConnection) break;
        if (!pi.hasNext || !pi.endCursor || pi.endCursor === cur) {
          if (!pi.hasNext) anyConnectionReachedEnd = true;
          break;
        }
        cur = pi.endCursor;
      }
    }

    // 3) Personal Profile Videos AppCollection pagination (pageItems)
    const profileVideosQueryName = Object.keys(docIds).find((k) =>
      /AppCollection(?:Videos|Grid)?RendererPaginationQuery$/i.test(k) && !/Reels/i.test(k)
    );
    if (
      ctx.cursors.collectionItemsHasNext &&
      ctx.cursors.collectionItemsCursor &&
      ctx.cursors.collectionItemsId &&
      profileVideosQueryName
    ) {
      let cur = ctx.cursors.collectionItemsCursor;
      for (let page = 1; page <= maxGraphqlPages && cur && uniqueIds.size < maxItems; page += 1) {
        const rawGql = await postFacebookRelayGraphql({
          ctx,
          refererUrl: tUrl,
          friendlyName: profileVideosQueryName,
          docId: docIds[profileVideosQueryName],
          variables: {
            ...ctx.pvMap,
            count: 24,
            cursor: cur,
            id: ctx.cursors.collectionItemsId,
            scale: 1,
            useDefaultActor: false,
          },
          reqSeq: reqSeq++,
          fetchFn,
        });
        if (!rawGql) break;
        pushItems(parseFacebookPayloadText(rawGql, handle, "facebook-graphql"));
        const pi = extractNextFbConnectionPageInfo(rawGql, "pageItems");
        if (!pi.foundConnection) break;
        if (!pi.hasNext || !pi.endCursor || pi.endCursor === cur) {
          if (!pi.hasNext) anyConnectionReachedEnd = true;
          break;
        }
        cur = pi.endCursor;
      }
    }

    // 4) Facebook Reels AppCollection pagination (aggregated_fb_shorts)
    if (
      ctx.cursors.reelsHasNext &&
      ctx.cursors.reelsCursor &&
      ctx.cursors.reelsCollectionId &&
      docIds.ProfileCometAppCollectionReelsRendererPaginationQuery
    ) {
      let cur = ctx.cursors.reelsCursor;
      let consecutiveDuplicatePages = allVideosReachedEnd && ssrBrandNew === 0 ? 1 : 0;
      for (let page = 1; page <= maxGraphqlPages && cur && uniqueIds.size < maxItems; page += 1) {
        // When all_videos already reached end and 20+ consecutive Reels (SSR + GraphQL page 1) are 100% already in uniqueIds, skip redundant 20MB DASH pages
        if (allVideosReachedEnd && consecutiveDuplicatePages >= 2) {
          break;
        }
        const rawGql = await postFacebookRelayGraphql({
          ctx,
          refererUrl: tUrl,
          friendlyName: "ProfileCometAppCollectionReelsRendererPaginationQuery",
          docId: docIds.ProfileCometAppCollectionReelsRendererPaginationQuery,
          variables: {
            ...ctx.pvMap,
            count: 24,
            cursor: cur,
            id: ctx.cursors.reelsCollectionId,
            renderLocation: "TIMELINE",
            scale: 1,
            useDefaultActor: false,
          },
          reqSeq: reqSeq++,
          fetchFn,
        });
        if (!rawGql) break;
        const addedNew = pushItems(parseFacebookPayloadText(rawGql, handle, "facebook-graphql"));
        if (addedNew === 0) {
          consecutiveDuplicatePages += 1;
        } else {
          consecutiveDuplicatePages = 0;
        }
        const pi = extractNextFbConnectionPageInfo(rawGql, "aggregated_fb_shorts");
        if (!pi.foundConnection) break;
        if (!pi.hasNext || !pi.endCursor || pi.endCursor === cur) {
          if (!pi.hasNext) anyConnectionReachedEnd = true;
          break;
        }
        cur = pi.endCursor;
      }
    }
  }

  Object.defineProperty(collected, "_reachedEnd", {
    value: Boolean(allVideosReachedEnd || anyConnectionReachedEnd),
    enumerable: false,
  });
  return collected;
}

async function scanInstagramChannelNative(handle, maxItems = 10000, fetchFn = fetch) {
  if (!handle || handle === "instagram") return [];
  const collected = [];
  const seenCodes = new Set();

  const pushIgEdgeNodes = (edges) => {
    let added = 0;
    for (const edge of Array.isArray(edges) ? edges : []) {
      const node = edge?.node || edge;
      if (!node || !node.shortcode) continue;
      const code = String(node.shortcode).trim();
      if (!code || seenCodes.has(code)) continue;
      const sidecarHasVid =
        Array.isArray(node.edge_sidecar_to_children?.edges) &&
        node.edge_sidecar_to_children.edges.some(
          (c) => Boolean(c?.node?.is_video) || c?.node?.__typename === "GraphVideo"
        );
      const isVid =
        Boolean(node.is_video) ||
        node.__typename === "GraphVideo" ||
        Number(node.video_view_count || node.video_play_count || 0) > 0 ||
        sidecarHasVid;
      if (!isVid) continue;
      seenCodes.add(code);
      added += 1;
      const cap = node.edge_media_to_caption?.edges?.[0]?.node?.text || "";
      collected.push({
        id: code,
        platform: "instagram",
        url: `https://www.instagram.com/reel/${code}/`,
        title: String(cap || `Instagram Reel #${code}`).replace(/\s+/g, " ").trim().slice(0, 160),
        views: Number(node.video_view_count || node.video_play_count || 0),
        likes: Number(node.edge_liked_by?.count || node.edge_media_preview_like?.count || 0),
        comments: Number(node.edge_media_to_comment?.count || 0),
        durationSec: Math.round(Number(node.video_duration || 0)),
        thumbnail: String(node.display_url || node.thumbnail_src || ""),
        timestamp: Number(node.taken_at_timestamp || 0),
        channel: handle,
        isShort: true,
        source: "instagram-native",
      });
    }
    return added;
  };

  let reachedEnd = false;
  try {
    const res = await fetchFn(
      `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(handle)}`,
      {
        headers: {
          "User-Agent": DESKTOP_UA,
          Accept: "*/*",
          "X-IG-App-ID": "936619743392459",
          "X-ASBD-ID": "129477",
          Referer: `https://www.instagram.com/${handle}/`,
        },
        signal: AbortSignal.timeout(18000),
      }
    );
    if (res && res.ok) {
      const setCookies = typeof res.headers?.getSetCookie === "function" ? res.headers.getSetCookie() : [];
      const cookieHeader = setCookies
        .map((c) => String(c || "").split(";")[0].trim())
        .filter(Boolean)
        .join("; ");
      const csrfMatch = cookieHeader.match(/csrftoken=([^;]+)/);
      const csrfToken = csrfMatch ? csrfMatch[1] : "";

      const json = await res.json().catch(() => null);
      const user = json?.data?.user || {};
      const userId = String(user.id || "").trim();

      pushIgEdgeNodes(user.edge_felix_video_timeline?.edges || []);
      pushIgEdgeNodes(user.edge_owner_to_timeline_media?.edges || []);

      const timelinePageInfo = user.edge_owner_to_timeline_media?.page_info || {};
      if (timelinePageInfo.has_next_page === false) {
        reachedEnd = true;
      }

      // 1) Paginate Instagram Clips / Reels endpoint (/api/v1/clips/user/)
      if (userId && collected.length < maxItems) {
        let maxId = "";
        const maxClipsPages = Math.min(180, Math.ceil(maxItems / 12) + 4);
        for (let page = 1; page <= maxClipsPages && collected.length < maxItems; page += 1) {
          const form = new URLSearchParams({
            target_user_id: userId,
            page_size: "24",
            include_feed_video: "true",
            ...(maxId ? { max_id: maxId } : {}),
          });
          const clipsRes = await fetchFn("https://www.instagram.com/api/v1/clips/user/", {
            method: "POST",
            headers: {
              "User-Agent": DESKTOP_UA,
              Accept: "*/*",
              "Content-Type": "application/x-www-form-urlencoded",
              "X-IG-App-ID": "936619743392459",
              "X-ASBD-ID": "129477",
              ...(csrfToken ? { "X-CSRFToken": csrfToken } : {}),
              ...(cookieHeader ? { Cookie: cookieHeader } : {}),
              Origin: "https://www.instagram.com",
              Referer: `https://www.instagram.com/${handle}/reels/`,
            },
            body: form.toString(),
            signal: AbortSignal.timeout(16000),
          }).catch(() => null);
          if (!clipsRes || !clipsRes.ok) break;
          const clipsJson = await clipsRes.json().catch(() => null);
          if (!clipsJson) break;
          for (const it of extractInstagramItemsFromApiJson(clipsJson, handle)) {
            if (!seenCodes.has(it.id)) {
              seenCodes.add(it.id);
              collected.push({ ...it, source: "instagram-clips-api" });
            }
          }
          const paging = clipsJson.paging_info || {};
          if (!paging.more_available || !paging.max_id || paging.max_id === maxId) {
            if (paging.more_available === false) reachedEnd = true;
            break;
          }
          maxId = String(paging.max_id);
        }
      }

      // 2) Paginate Instagram GraphQL owner timeline media cursor
      if (userId && timelinePageInfo.has_next_page && timelinePageInfo.end_cursor && collected.length < maxItems) {
        let afterCursor = String(timelinePageInfo.end_cursor);
        const maxGqlPages = Math.min(180, Math.ceil(maxItems / 24) + 4);
        for (let page = 1; page <= maxGqlPages && afterCursor && collected.length < maxItems; page += 1) {
          const vars = JSON.stringify({ id: userId, first: 50, after: afterCursor });
          const gqlRes = await fetchFn(
            `https://www.instagram.com/graphql/query/?query_hash=69cba40317214236af40e7efa697781d&variables=${encodeURIComponent(
              vars
            )}`,
            {
              headers: {
                "User-Agent": DESKTOP_UA,
                Accept: "*/*",
                "X-IG-App-ID": "936619743392459",
                "X-ASBD-ID": "129477",
                ...(csrfToken ? { "X-CSRFToken": csrfToken } : {}),
                ...(cookieHeader ? { Cookie: cookieHeader } : {}),
                Referer: `https://www.instagram.com/${handle}/`,
              },
              signal: AbortSignal.timeout(16000),
            }
          ).catch(() => null);
          if (!gqlRes || !gqlRes.ok) break;
          const gqlJson = await gqlRes.json().catch(() => null);
          const conn = gqlJson?.data?.user?.edge_owner_to_timeline_media;
          if (!conn) break;
          pushIgEdgeNodes(conn.edges || []);
          if (!conn.page_info?.has_next_page || !conn.page_info?.end_cursor || conn.page_info.end_cursor === afterCursor) {
            if (conn.page_info?.has_next_page === false) reachedEnd = true;
            break;
          }
          afterCursor = String(conn.page_info.end_cursor);
        }
      }
    }
  } catch (_err) {
    // fallback to Chrome CDP / yt-dlp
  }

  Object.defineProperty(collected, "_reachedEnd", { value: reachedEnd, enumerable: false });
  return collected;
}

const DIRECT_SCANNER_PORT = 9395;

async function resolveSingleVideoToChannelIfNeeded(rawUrl, engine = null, fetchFn = fetch) {
  let u = String(rawUrl || "").trim();
  if (!u || /^@[a-zA-Z0-9._-]{2,}$/.test(u)) return { resolvedUrl: u, seedItems: [] };
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;

  const lower = u.toLowerCase();
  const seedItems = [];

  // 1. TikTok short links (vt.tiktok.com / vm.tiktok.com / tiktok.com/t/...)
  if (/tiktok\.com/i.test(lower) && !/\/@[a-zA-Z0-9._-]+/i.test(u)) {
    try {
      const r = await fetchFn(u, {
        headers: { "User-Agent": DESKTOP_UA },
        redirect: "follow",
        signal: AbortSignal.timeout(10000),
      });
      const finalU = String(r.url || u);
      const m = finalU.match(/\/@([a-zA-Z0-9._-]+)/);
      if (m && m[1]) {
        return { resolvedUrl: `https://www.tiktok.com/@${m[1]}`, seedItems };
      }
    } catch (_e) {}
    try {
      const apiRes = await fetchFn(
        `https://www.tikwm.com/api/?url=${encodeURIComponent(u)}`,
        { headers: { "User-Agent": DESKTOP_UA }, signal: AbortSignal.timeout(10000) }
      );
      if (apiRes.ok) {
        const j = await apiRes.json().catch(() => null);
        const uid = j?.data?.author?.unique_id;
        if (uid) {
          return { resolvedUrl: `https://www.tiktok.com/@${uid}`, seedItems };
        }
      }
    } catch (_e) {}
  }

  // 2. YouTube single video / Shorts / youtu.be link -> resolve owner channel
  if (
    /youtu\.be\//i.test(lower) ||
    (/youtube\.com/i.test(lower) && /\/(watch|shorts\/[^/?#]+|live\/[^/?#]+)/i.test(u))
  ) {
    try {
      const r = await fetchFn(u, {
        headers: {
          "User-Agent": DESKTOP_UA,
          "Accept-Language": "en-US,en;q=0.9",
          Cookie: "CONSENT=YES+cb.20210328-17-p0.en+FX+667;",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const html = await r.text();
        const handleM =
          html.match(/"canonicalBaseUrl"\s*:\s*"(\/@[^"\\]+)"/) ||
          html.match(/"ownerProfileUrl"\s*:\s*"https?:\\?\/\\?\/(?:www\.)?youtube\.com\\?(\/@[^"\\]+)"/) ||
          html.match(/href="(\/@[a-zA-Z0-9._-]+)"/);
        if (handleM && handleM[1]) {
          return {
            resolvedUrl: `https://www.youtube.com${handleM[1].replace(/\\/g, "")}`,
            seedItems,
          };
        }
        const chIdM = html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{20,28})"/);
        if (chIdM && chIdM[1]) {
          return {
            resolvedUrl: `https://www.youtube.com/channel/${chIdM[1]}`,
            seedItems,
          };
        }
      }
    } catch (_e) {}
  }

  // 3. Instagram single Reel / Post link -> resolve owner @username
  if (
    /instagram\.com|instagr\.am/i.test(lower) &&
    /instagram\.com\/(?:reel|reels|p|tv)\/[A-Za-z0-9_-]+/i.test(u)
  ) {
    try {
      const r = await fetchFn(u, {
        headers: { "User-Agent": DESKTOP_UA, "Accept-Language": "en-US,en;q=0.9" },
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
      });
      if (r.ok) {
        const html = await r.text();
        const userM =
          html.match(/"owner"\s*:\s*\{[^{}]*"username"\s*:\s*"([a-zA-Z0-9._]{2,35})"/) ||
          html.match(/"username"\s*:\s*"([a-zA-Z0-9._]{2,35})"/) ||
          html.match(/\(@([a-zA-Z0-9._]{2,35})\)\s*•\s*Instagram/i);
        if (userM && userM[1] && !/^(instagram|reel|reels|explore)$/i.test(userM[1])) {
          return {
            resolvedUrl: `https://www.instagram.com/${userM[1]}/`,
            seedItems,
          };
        }
      }
    } catch (_e) {}
  }

  // 4. Facebook single Reel / Watch / Share / fb.watch link -> resolve owner Page or Profile!
  // Note: /<PageName>/reels/ is a channel tab, NOT a single video; single videos live at root /reel/<id>, /reels/<id>, /watch, /share/..., /video.php
  let fbPathname = "";
  try {
    fbPathname = new URL(u).pathname || "";
  } catch (_e) {}
  const isSingleFbVideo =
    /fb\.watch\//i.test(lower) ||
    (/facebook\.com|fb\.com/i.test(lower) &&
      (/^\/(?:reel|reels)\/[^/?#]+/i.test(fbPathname) ||
        /^\/(?:watch|share)(?:\/|$)/i.test(fbPathname) ||
        /^\/video\.php/i.test(fbPathname)));
  if (isSingleFbVideo) {
    const isForbiddenFbOwnerSeg = (seg) =>
      /^(reel|reels|watch|share|login|recover|help|policies|privacy|hashtag|groups|events|gaming|marketplace|photo|video\.php|story\.php|permalink\.php|plugins|sharer|dialog)$/i.test(
        String(seg || "").trim()
      );
    const extractFbOwnerFromHtml = (html, finalUrl = "") => {
      if (finalUrl) {
        try {
          const fp = new URL(finalUrl);
          if (/\/profile\.php/i.test(fp.pathname) && fp.searchParams.get("id")) {
            return `https://www.facebook.com/profile.php?id=${fp.searchParams.get("id")}`;
          }
          const mPageVid = fp.pathname.match(/^\/([^/]+)\/(?:videos|posts)\//i);
          if (mPageVid && mPageVid[1] && !isForbiddenFbOwnerSeg(mPageVid[1])) {
            return `https://www.facebook.com/${mPageVid[1]}`;
          }
        } catch (_e) {}
      }
      if (!html) return "";
      const ownerPatterns = [
        /"video_owner"\s*:\s*\{[^{}]*"url"\s*:\s*"(https?:\\?\/\\?\/(?:www\.|m\.)?facebook\.com\\?\/[^"]+)"/i,
        /"owner"\s*:\s*\{[^{}]*"__typename"\s*:\s*"(?:User|Page)"[^{}]*"url"\s*:\s*"(https?:\\?\/\\?\/(?:www\.|m\.)?facebook\.com\\?\/[^"]+)"/i,
        /"actors"\s*:\s*\[\s*\{[^{}]*"url"\s*:\s*"(https?:\\?\/\\?\/(?:www\.|m\.)?facebook\.com\\?\/[^"]+)"/i,
        /"profile_url"\s*:\s*"(https?:\\?\/\\?\/(?:www\.|m\.)?facebook\.com\\?\/[^"]+)"/i,
        /"video_owner"\s*:\s*\{[^{}]*"id"\s*:\s*"(\d{8,22})"/i,
        /"owner"\s*:\s*\{[^{}]*"__typename"\s*:\s*"(?:User|Page)"[^{}]*"id"\s*:\s*"(\d{8,22})"/i,
        /"delegate_page"\s*:\s*\{[^{}]*"uri_token"\s*:\s*"([a-zA-Z0-9._-]{3,80})"/i,
        /"owner_as_page"\s*:\s*\{[^{}]*"id"\s*:\s*"(\d{8,22})"/i,
      ];
      for (const rx of ownerPatterns) {
        const m = html.match(rx);
        if (!m || !m[1]) continue;
        if (/^\d{8,22}$/.test(m[1])) {
          return `https://www.facebook.com/profile.php?id=${m[1]}`;
        }
        if (!/^https?:/i.test(m[1]) && !m[1].includes("/")) {
          if (!isForbiddenFbOwnerSeg(m[1])) {
            return `https://www.facebook.com/${m[1]}`;
          }
          continue;
        }
        const unescaped = m[1].replace(/\\\//g, "/").replace(/\\u0025/g, "%").replace(/\\u0026/g, "&");
        try {
          const op = new URL(unescaped);
          if (/\/profile\.php/i.test(op.pathname) && op.searchParams.get("id")) {
            return `https://www.facebook.com/profile.php?id=${op.searchParams.get("id")}`;
          }
          const seg = op.pathname.split("/").filter(Boolean)[0] || "";
          if (seg && !isForbiddenFbOwnerSeg(seg)) {
            return `https://www.facebook.com/${seg}`;
          }
        } catch (_e) {}
      }
      return "";
    };

    try {
      const r = await fetchFn(u, {
        headers: {
          "User-Agent": DESKTOP_UA,
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9,vi;q=0.8",
          "Sec-Fetch-Mode": "navigate",
          "Sec-Fetch-Site": "none",
          "Sec-Fetch-Dest": "document",
          "Upgrade-Insecure-Requests": "1",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(14000),
      });
      if (r.ok) {
        const html = await r.text();
        seedItems.push(...parseFacebookPayloadText(html, "", "facebook-native"));
        const ownerUrl = extractFbOwnerFromHtml(html, r.url);
        if (ownerUrl) {
          return { resolvedUrl: ownerUrl, seedItems };
        }
      }
    } catch (_e) {}

    // Fallback: open the Reel briefly in Direct Scanner Chrome (:9395) to read owner link from live DOM
    if (engine && typeof engine.ensureChrome === "function") {
      const host = engine.cdpHost || "127.0.0.1";
      let cdp = null;
      let tabId = "";
      try {
        await engine.ensureChrome(false, DIRECT_SCANNER_PORT, 0);
        const createRes = await fetch(`http://${host}:${DIRECT_SCANNER_PORT}/json/new?about:blank`, {
          method: "PUT",
          signal: AbortSignal.timeout(4000),
        }).catch(() => null);
        const tab = createRes && createRes.ok ? await createRes.json().catch(() => null) : null;
        tabId = tab?.id || "";
        if (tab?.webSocketDebuggerUrl) {
          cdp = new CDPClient(tab.webSocketDebuggerUrl);
          await cdp.connect(8000);
          await cdp.send("Page.enable").catch(() => {});
          await cdp.send("Page.navigate", { url: u });
          await new Promise((r) => setTimeout(r, 3200));
          const domHtmlAndLinks = await cdp
            .evaluate(`
              (() => {
                const anchors = Array.from(document.querySelectorAll('a[href]')).map(a => a.href || '');
                return { href: location.href, html: document.documentElement.innerHTML.slice(0, 450000), anchors };
              })()
            `)
            .catch(() => null);
          if (domHtmlAndLinks) {
            const byHtml = extractFbOwnerFromHtml(domHtmlAndLinks.html, domHtmlAndLinks.href);
            if (byHtml) return { resolvedUrl: byHtml, seedItems };
            for (const href of domHtmlAndLinks.anchors || []) {
              try {
                const ap = new URL(href);
                if (!/facebook\.com$/i.test(ap.hostname)) continue;
                if (/\/profile\.php/i.test(ap.pathname) && ap.searchParams.get("id")) {
                  return {
                    resolvedUrl: `https://www.facebook.com/profile.php?id=${ap.searchParams.get("id")}`,
                    seedItems,
                  };
                }
                const parts = ap.pathname.split("/").filter(Boolean);
                if (parts.length === 1 && !isForbiddenFbOwnerSeg(parts[0])) {
                  return { resolvedUrl: `https://www.facebook.com/${parts[0]}`, seedItems };
                }
              } catch (_e) {}
            }
          }
        }
      } catch (_e) {
      } finally {
        if (cdp) await cdp.close().catch(() => {});
        if (tabId) {
          await fetch(`http://${host}:${DIRECT_SCANNER_PORT}/json/close/${tabId}`, {
            signal: AbortSignal.timeout(2500),
          }).catch(() => {});
        }
      }
    }
  }

  return { resolvedUrl: u, seedItems };
}

function extractTikTokItemsFromApiJson(json, fallbackHandle = "") {
  const out = [];
  const list = json?.itemList || json?.data?.videos || json?.aweme_list || [];
  if (!Array.isArray(list)) return out;
  for (const it of list) {
    const id = String(it?.id || it?.video_id || it?.aweme_id || "").trim();
    if (!id || !/^\d{10,}$/.test(id)) continue;
    const uname = String(
      it?.author?.uniqueId || it?.author?.unique_id || fallbackHandle || "user"
    ).replace(/^@/, "");
    const stats = it?.stats || it?.statistics || {};
    out.push({
      id,
      platform: "tiktok",
      url: `https://www.tiktok.com/@${uname}/video/${id}`,
      title: String(it?.desc || it?.title || `TikTok #${id}`).replace(/\s+/g, " ").trim().slice(0, 160),
      views: parseHumanViewCount(stats.playCount ?? stats.play_count ?? it?.play_count ?? 0),
      likes: parseHumanViewCount(stats.diggCount ?? stats.digg_count ?? it?.digg_count ?? 0),
      comments: parseHumanViewCount(stats.commentCount ?? stats.comment_count ?? 0),
      durationSec: Math.round(Number(it?.video?.duration || it?.duration || 0)),
      thumbnail: String(it?.video?.cover || it?.cover || ""),
      timestamp: Number(it?.createTime || it?.create_time || 0),
      channel: `@${uname}`,
      isShort: true,
      source: "chrome-cdp-api",
    });
  }
  return out;
}

function extractInstagramItemsFromApiJson(root, fallbackHandle = "") {
  const out = [];
  const walk = (node, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 35) return;
    if (Array.isArray(node)) {
      for (const x of node) walk(x, depth + 1);
      return;
    }
    const media = node.media && typeof node.media === "object" ? node.media : node;
    const code = String(media.code || media.shortcode || "").trim();
    const carouselHasVid =
      (Array.isArray(media.carousel_media) &&
        media.carousel_media.some(
          (c) => c?.media_type === 2 || Array.isArray(c?.video_versions)
        )) ||
      (Array.isArray(media.edge_sidecar_to_children?.edges) &&
        media.edge_sidecar_to_children.edges.some(
          (c) => Boolean(c?.node?.is_video) || c?.node?.__typename === "GraphVideo"
        ));
    const isVid =
      Boolean(media.is_video) ||
      media.media_type === 2 ||
      media.__typename === "GraphVideo" ||
      media.product_type === "clips" ||
      Number(media.play_count || media.view_count || media.video_view_count || 0) > 0 ||
      carouselHasVid;
    if (code && /^[A-Za-z0-9_-]{6,28}$/.test(code) && isVid) {
      const cap =
        media.caption?.text ||
        media.edge_media_to_caption?.edges?.[0]?.node?.text ||
        "";
      const thumb =
        media.image_versions2?.candidates?.[0]?.url ||
        media.display_url ||
        media.thumbnail_src ||
        "";
      out.push({
        id: code,
        platform: "instagram",
        url: `https://www.instagram.com/reel/${code}/`,
        title: String(cap || `Instagram Reel #${code}`).replace(/\s+/g, " ").trim().slice(0, 160),
        views: parseHumanViewCount(
          media.play_count ?? media.ig_play_count ?? media.view_count ?? media.video_view_count ?? 0
        ),
        likes: parseHumanViewCount(
          media.like_count ?? media.edge_liked_by?.count ?? media.edge_media_preview_like?.count ?? 0
        ),
        comments: parseHumanViewCount(
          media.comment_count ?? media.edge_media_to_comment?.count ?? 0
        ),
        durationSec: Math.round(Number(media.video_duration || 0)),
        thumbnail: String(thumb || ""),
        timestamp: Number(media.taken_at || media.taken_at_timestamp || 0),
        channel: fallbackHandle,
        isShort: true,
        source: "chrome-cdp-api",
      });
    }
    for (const k of Object.keys(node)) walk(node[k], depth + 1);
  };
  walk(root, 0);
  return out;
}

function extractCanonicalVideoId(platform, item) {
  const rawId = String(item?.id || "").trim();
  const rawUrl = String(item?.url || "").trim();
  if (platform === "facebook") {
    if (/^\d{6,25}$/.test(rawId)) return rawId;
    const m =
      rawUrl.match(/\/reel\/(\d{6,25})/i) ||
      rawUrl.match(/\/videos\/(?:[^/?#]+\/)*(\d{6,25})/i) ||
      rawUrl.match(/[?&]v=(\d{6,25})/i);
    if (m) return m[1];
  } else if (platform === "tiktok") {
    if (/^\d{10,25}$/.test(rawId)) return rawId;
    const m = rawUrl.match(/\/video\/(\d{10,25})/i);
    if (m) return m[1];
  } else if (platform === "youtube") {
    if (/^[a-zA-Z0-9_-]{11}$/.test(rawId)) return rawId;
    const m = rawUrl.match(/(?:shorts\/|watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/i);
    if (m) return m[1];
  } else if (platform === "instagram") {
    if (/^[A-Za-z0-9_-]{5,32}$/.test(rawId)) return rawId;
    const m = rawUrl.match(/\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{5,32})/i);
    if (m) return m[1];
  }
  return (rawId || rawUrl).toLowerCase();
}

function buildCdpDomHarvestScript(platform, doBounce = false) {
  return `
    (() => {
      const plat = ${JSON.stringify(platform)};
      const doBounce = ${Boolean(doBounce)};
      window.__embongScanMap = window.__embongScanMap || {};
      const store = window.__embongScanMap;

      // Stop immediately if a security checkpoint or bot challenge page is displayed (never interact with challenges)
      const pageTitle = String(document.title || '');
      const bodySample = String(document.body?.innerText || '').slice(0, 1200);
      if (
        /security check|captcha|verify you are human|challenge/i.test(pageTitle) ||
        (/\\/checkpoint\\//i.test(location.pathname))
      ) {
        return {
          height: 0,
          count: Object.keys(store).length,
          spinner: false,
          checkpoint: true,
        };
      }

      // Dismiss public "Log in to see more" modal scroll-locks & restore page scrollability
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      const closeBtns = Array.from(document.querySelectorAll(
        '[aria-label="Close"], [aria-label="Đóng"], div[role="button"][aria-label*="Close" i], div[role="button"][aria-label*="Đóng" i], [data-e2e="modal-close-inner-button"]'
      ));
      closeBtns.forEach(b => { try { b.click(); } catch {} });

      if (plat === 'facebook' || plat === 'instagram') {
        const dialogs = Array.from(document.querySelectorAll('div[role="dialog"]'));
        for (const dlg of dialogs) {
          const hasVideoAnchor = dlg.querySelector('a[href*="/reel/"], a[href*="/videos/"], video');
          const hasLoginInput = dlg.querySelector('input[name="email"], input[name="pass"], input[name="username"], input[type="password"], form[action*="login"]');
          if (!hasVideoAnchor && (hasLoginInput || /log in|đăng nhập|sign up|xem thêm trên/i.test((dlg.innerText || '').slice(0, 500)))) {
            const fixedRoot = dlg.closest('div[style*="position: fixed"], div.__fb-light-mode, div.__fb-dark-mode') || dlg;
            try { fixedRoot.style.setProperty('display', 'none', 'important'); } catch {}
          }
        }
        try {
          document.documentElement.style.setProperty('overflow', 'auto', 'important');
          document.documentElement.style.setProperty('overflow-y', 'auto', 'important');
          if (document.body) {
            document.body.style.setProperty('overflow', 'auto', 'important');
            document.body.style.setProperty('overflow-y', 'auto', 'important');
            if (getComputedStyle(document.body).position === 'fixed') {
              document.body.style.setProperty('position', 'static', 'important');
            }
          }
        } catch {}
      }

      const anchors = Array.from(document.querySelectorAll('a[href]'));
      let lastMatchedAnchor = null;
      for (const a of anchors) {
        const href = a.href || '';
        let ok = false;
        let id = '';
        let isReel = false;
        if (plat === 'facebook') {
          const mReel = href.match(/\\/reel\\/(\\d{6,})/i);
          const mVid = href.match(/\\/videos\\/(?:[^/?#]+\\/)*(\\d{6,})/i);
          const mWatch = href.match(/[?&]v=(\\d{6,})/i);
          if (mReel) { ok = true; id = mReel[1]; isReel = true; }
          else if (mVid) { ok = true; id = mVid[1]; }
          else if (mWatch) { ok = true; id = mWatch[1]; }
        } else if (plat === 'tiktok') {
          const m = href.match(/\\/@[^/]+\\/video\\/(\\d{10,})/i);
          if (m) { ok = true; id = m[1]; isReel = true; }
        } else if (plat === 'youtube') {
          const m = href.match(/\\/(?:shorts\\/|watch\\?v=)([a-zA-Z0-9_-]{11})/i);
          if (m) { ok = true; id = m[1]; isReel = /\\/shorts\\//i.test(href); }
        } else if (plat === 'instagram') {
          const m = href.match(/\\/(?:[^/]+\\/)?(reel|reels|p|tv)\\/([A-Za-z0-9_-]{5,32})/i);
          if (m) { ok = true; id = m[2]; isReel = /reel/i.test(m[1]); }
        }
        if (!ok || !id) continue;
        lastMatchedAnchor = a;

        const card = a.closest('div[role="article"], ytd-rich-item-renderer, ytd-grid-video-renderer, [data-e2e="user-post-item"]') || a.parentElement?.parentElement || a;
        const anchorText = (a.innerText || '').replace(/\\s+/g, ' ').trim();
        const cardText = (card ? card.innerText || '' : '').replace(/\\s+/g, ' ').trim();
        const ariaText = (a.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim();
        const combined = (anchorText + ' ' + cardText + ' ' + ariaText).replace(/\\s+/g, ' ').trim();
        const img = a.querySelector('img') || (card && card.querySelector('img'));
        const thumb = img ? (img.currentSrc || img.src || '') : '';

        let viewsRaw = '0';
        const exactTileNum = anchorText.match(/^(\\d+(?:[.,]\\d+)?\\s*(?:[KMB]|tr|triệu|nghìn|ngàn|n)?)$/i);
        if (exactTileNum) {
          viewsRaw = exactTileNum[1];
        } else {
          const viewMatch = combined.match(/(\\d+(?:[.,]\\d+)?\\s*(?:[KMB]|tr|triệu|nghìn|ngàn|views?|lượt xem))/i);
          if (viewMatch) viewsRaw = viewMatch[1];
        }

        let cleanTitle = '';
        if (cardText && !/^\\d+(?:[.,]\\d+)?\\s*[KMB]?$/i.test(cardText) && !/^(reel tile preview|reels?)$/i.test(cardText)) {
          cleanTitle = cardText.slice(0, 140);
        } else if (ariaText && !/^(reel tile preview|reels?)$/i.test(ariaText)) {
          cleanTitle = ariaText.slice(0, 140);
        }

        const cleanHref = isReel && plat === 'facebook'
          ? ('https://www.facebook.com/reel/' + id)
          : plat === 'instagram'
          ? ('https://www.instagram.com/reel/' + id + '/')
          : href.split('&__cft__')[0].split('?s=fb_shorts')[0].split('?is_from_webapp')[0];

        const prev = store[id];
        if (!prev || (!prev.title && cleanTitle) || (prev.viewsRaw === '0' && viewsRaw !== '0')) {
          store[id] = {
            id,
            url: cleanHref,
            title: cleanTitle || (prev && prev.title) || '',
            viewsRaw: viewsRaw !== '0' ? viewsRaw : ((prev && prev.viewsRaw) || '0'),
            thumbnail: thumb || (prev && prev.thumbnail) || '',
            isShort: Boolean(isReel || (prev && prev.isShort)),
          };
        }
      }

      const scroller = document.scrollingElement || document.documentElement || document.body;
      if (doBounce) {
        window.scrollBy(0, -Math.max(500, window.innerHeight * 0.8));
      }
      if (lastMatchedAnchor && typeof lastMatchedAnchor.scrollIntoView === 'function') {
        try { lastMatchedAnchor.scrollIntoView({ behavior: 'instant', block: 'end' }); } catch {}
      }
      const spinners = Array.from(document.querySelectorAll('[role="progressbar"], ytd-continuation-item-renderer'));
      const visibleSpinner = spinners.find(el => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
      if (visibleSpinner && typeof visibleSpinner.scrollIntoView === 'function') {
        try { visibleSpinner.scrollIntoView({ behavior: 'instant', block: 'end' }); } catch {}
      }

      window.scrollBy(0, Math.max(1200, window.innerHeight * 2.5));
      if (scroller) {
        scroller.scrollTop = Math.min(scroller.scrollHeight, scroller.scrollTop + 1800);
      }
      // Also scroll any inner overflow-y scrollable container (e.g. YouTube/Facebook sub-containers)
      let maxInnerHeight = 0;
      for (const div of Array.from(document.querySelectorAll('div, ytd-app'))) {
        if (div.scrollHeight > div.clientHeight + 250 && div.clientHeight > 300) {
          const oy = getComputedStyle(div).overflowY;
          if (oy === 'auto' || oy === 'scroll') {
            div.scrollTop = Math.min(div.scrollHeight, div.scrollTop + 1800);
            if (div.scrollHeight > maxInnerHeight) maxInnerHeight = div.scrollHeight;
          }
        }
      }

      return {
        height: Math.max(scroller ? scroller.scrollHeight : 0, maxInnerHeight),
        count: Object.keys(store).length,
        spinner: Boolean(visibleSpinner),
        checkpoint: false,
      };
    })()
  `;
}

async function scanChannelViaChromeCdp(
  targetUrls,
  platform,
  handle,
  maxItems = 10000,
  engine = null,
  cdpOpts = {}
) {
  if (!engine || typeof engine.ensureChrome !== "function") return [];
  const collected = [];
  let cdp = null;
  let createdTargetId = "";
  const port = DIRECT_SCANNER_PORT;
  const host = engine.cdpHost || "127.0.0.1";
  const wasAlreadyAlive =
    typeof engine.isChromeAlive === "function" ? await engine.isChromeAlive(port).catch(() => false) : false;

  if (cdpOpts.onlyIfAlreadyAlive && !wasAlreadyAlive) {
    return [];
  }

  try {
    await engine.ensureChrome(false, port, 0);
    const targets = await getTargets(host, port);
    const basePage = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (!basePage) return [];

    // Open a clean temporary about:blank tab on Direct Scanner Chrome (:9395, local unproxied ISP)
    const createRes = await fetch(`http://${host}:${port}/json/new?about:blank`, {
      method: "PUT",
      signal: AbortSignal.timeout(5000),
    }).catch(async () =>
      fetch(`http://${host}:${port}/json/new?about:blank`, { signal: AbortSignal.timeout(5000) })
    );
    const tabInfo = createRes && createRes.ok ? await createRes.json().catch(() => null) : null;
    const wsUrl = tabInfo?.webSocketDebuggerUrl || basePage.webSocketDebuggerUrl;
    createdTargetId = tabInfo?.id || "";

    cdp = new CDPClient(wsUrl);
    await cdp.connect(12000);
    await cdp.send("Page.enable").catch(() => {});
    await cdp.send("Network.enable").catch(() => {});

    // When onlyIfAuthenticatedCookie is specified (e.g. Facebook native GraphQL already reached end),
    // check whether the user logged into Facebook on Chrome :9395 before running a deep authenticated scroll.
    if (cdpOpts.onlyIfAuthenticatedCookie) {
      const ckRes = await cdp
        .send("Network.getCookies", {
          urls:
            platform === "facebook"
              ? ["https://www.facebook.com/"]
              : platform === "instagram"
              ? ["https://www.instagram.com/"]
              : ["https://www.tiktok.com/"],
        })
        .catch(() => null);
      const cookies = Array.isArray(ckRes?.cookies) ? ckRes.cookies : [];
      const hasLogin = cookies.some((c) => c?.name === cdpOpts.onlyIfAuthenticatedCookie && c?.value);
      if (!hasLogin) {
        return [];
      }
    }

    // Harvest pagination XHR / GraphQL response bodies LIVE inside Network.loadingFinished
    // so response buffers are NEVER evicted by Chromium or wiped across multi-tab Page.navigate!
    const trackedApiReqIds = new Set();
    const pendingApiReqIds = new Set();
    const liveXhrVideoIds = new Set();
    const pendingBodyReads = [];

    const parseCapturedApiPayload = (rawBody) => {
      if (!rawBody) return;
      let items = [];
      if (platform === "facebook") {
        items = parseFacebookPayloadText(rawBody, handle, "chrome-cdp-graphql");
      } else if (platform === "tiktok") {
        try {
          items = extractTikTokItemsFromApiJson(JSON.parse(rawBody), handle);
        } catch (_e) {}
      } else if (platform === "instagram") {
        try {
          items = extractInstagramItemsFromApiJson(JSON.parse(rawBody), handle);
        } catch (_e) {}
      }
      for (const it of items) {
        if (it && it.id) liveXhrVideoIds.add(String(it.id));
        collected.push(it);
      }
    };

    cdp.on("Network.requestWillBeSent", (p) => {
      const reqUrl = String(p.request?.url || "");
      if (
        (platform === "facebook" && reqUrl.includes("/api/graphql")) ||
        (platform === "tiktok" && /\/api\/post\/item_list|\/api\/repost\/item_list/i.test(reqUrl)) ||
        (platform === "instagram" && /\/api\/v1\/clips\/user|\/graphql\/query|web_profile_info/i.test(reqUrl))
      ) {
        trackedApiReqIds.add(p.requestId);
        pendingApiReqIds.add(p.requestId);
      }
    });

    cdp.on("Network.loadingFailed", (p) => {
      pendingApiReqIds.delete(p.requestId);
    });

    cdp.on("Network.loadingFinished", (p) => {
      if (!trackedApiReqIds.has(p.requestId)) return;
      pendingApiReqIds.delete(p.requestId);
      const readTask = cdp
        .send("Network.getResponseBody", { requestId: p.requestId }, 5000)
        .then((bodyObj) => {
          if (!bodyObj || !bodyObj.body) return;
          const rawBody = bodyObj.base64Encoded
            ? Buffer.from(bodyObj.body, "base64").toString("utf-8")
            : String(bodyObj.body);
          parseCapturedApiPayload(rawBody);
        })
        .catch(() => {});
      pendingBodyReads.push(readTask);
    });

    const normalStepJs = buildCdpDomHarvestScript(platform, false);
    const bounceStepJs = buildCdpDomHarvestScript(platform, true);

    for (let uIdx = 0; uIdx < targetUrls.length; uIdx += 1) {
      const tUrl = targetUrls[uIdx];
      await cdp.send("Page.navigate", { url: tUrl });
      await new Promise((r) => setTimeout(r, 3400));

      // Also parse initial SSR HTML of the tab for embedded Relay / JSON data
      if (platform === "facebook") {
        const initHtml = await cdp
          .evaluate(`document.documentElement ? document.documentElement.outerHTML : ""`)
          .catch(() => "");
        if (initHtml) {
          for (const it of parseFacebookPayloadText(initHtml, handle, "chrome-cdp-ssr")) {
            if (it && it.id) liveXhrVideoIds.add(String(it.id));
            collected.push(it);
          }
        }
      }

      const scrollRounds = Math.min(260, Math.max(12, Math.ceil(maxItems / 5) + 10));
      let prevHeight = 0;
      let prevCombinedCount = 0;
      let stagnantRounds = 0;

      for (let s = 0; s < scrollRounds; s += 1) {
        const scriptToRun = stagnantRounds >= 2 ? bounceStepJs : normalStepJs;
        const stepRes = await cdp
          .evaluate(scriptToRun)
          .catch(() => ({ height: 0, count: 0, spinner: false, checkpoint: false }));
        if (stepRes?.checkpoint) break;

        const curHeight = Number(stepRes?.height || 0);
        const curDomCount = Number(stepRes?.count || 0);
        const curCombinedCount = Math.max(curDomCount, liveXhrVideoIds.size);
        if (curCombinedCount >= maxItems) break;

        await new Promise((r) => setTimeout(r, pendingApiReqIds.size > 0 ? 1550 : 1200));

        const afterWaitCombined = Math.max(curDomCount, liveXhrVideoIds.size);
        const isLoadingMore = pendingApiReqIds.size > 0 || Boolean(stepRes?.spinner);

        if (
          curHeight > 0 &&
          curHeight === prevHeight &&
          afterWaitCombined === prevCombinedCount
        ) {
          stagnantRounds += isLoadingMore ? 0.5 : 1;
          if (stagnantRounds >= 8) break;
        } else {
          stagnantRounds = 0;
        }
        prevHeight = curHeight;
        prevCombinedCount = afterWaitCombined;
      }

      const domItems = await cdp
        .evaluate(`Object.values(window.__embongScanMap || {})`)
        .catch(() => []);

      if (Array.isArray(domItems)) {
        for (const item of domItems) {
          const cleanUrl = buildCanonicalVideoUrl(platform, item, handle);
          if (!cleanUrl) continue;
          collected.push({
            id: String(item.id),
            platform,
            url: cleanUrl,
            title: String(item.title || "").slice(0, 140),
            views: parseHumanViewCount(item.viewsRaw || 0),
            likes: 0,
            comments: 0,
            durationSec: 0,
            thumbnail: String(item.thumbnail || ""),
            timestamp: 0,
            channel: handle,
            isShort: Boolean(item.isShort),
            source: "chrome-cdp",
          });
        }
      }

      if (pendingBodyReads.length > 0) {
        await Promise.allSettled(pendingBodyReads.splice(0));
      }
    }
  } catch (_err) {
    // ignore CDP scan fallback error
  } finally {
    if (cdp) await cdp.close().catch(() => {});
    if (createdTargetId) {
      await fetch(`http://${host}:${port}/json/close/${createdTargetId}`, {
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    }
    const isManualOpen = Number(engine._manualInspectUntilByPort?.get(port) || 0) > Date.now();
    if (!wasAlreadyAlive && !isManualOpen && engine._activeChromeHeadlessByPort?.get(port) === true) {
      engine.closeAllChromeBrowsers?.({ targetPort: port, skipCookieFlush: true }).catch(() => {});
    }
  }

  return collected;
}

function isGenericPlaceholderTitle(title) {
  const t = String(title || "").trim();
  if (!t) return true;
  return /^(reel tile preview|video|facebook\s*#?\d+|reel\s*#?\d+|tiktok\s*#?\d+|shorts?\s*#?\d+|\d+(?:[.,]\d+)?\s*[kmb]?)$/i.test(
    t
  );
}

function mergeVideoEntries(prev, next) {
  if (!prev) return next;
  const prevTitleGeneric = isGenericPlaceholderTitle(prev.title);
  const nextTitleGeneric = isGenericPlaceholderTitle(next.title);
  let bestTitle = prev.title;
  if (prevTitleGeneric && !nextTitleGeneric) {
    bestTitle = next.title;
  } else if (!prevTitleGeneric && !nextTitleGeneric && next.title.length > prev.title.length) {
    bestTitle = next.title;
  }

  let bestUrl = prev.url;
  if (prev.platform === "facebook" && /\/reel\//i.test(next.url) && !/\/reel\//i.test(prev.url)) {
    bestUrl = next.url;
  }

  return {
    ...prev,
    id: extractCanonicalVideoId(prev.platform || next.platform, prev) || prev.id,
    url: bestUrl,
    title: bestTitle,
    views: Math.max(Number(prev.views || 0), Number(next.views || 0)),
    likes: Math.max(Number(prev.likes || 0), Number(next.likes || 0)),
    comments: Math.max(Number(prev.comments || 0), Number(next.comments || 0)),
    durationSec: Number(prev.durationSec || 0) || Number(next.durationSec || 0),
    thumbnail: prev.thumbnail || next.thumbnail || "",
    timestamp: Math.max(Number(prev.timestamp || 0), Number(next.timestamp || 0)),
    isShort: Boolean(prev.isShort || next.isShort),
  };
}

const FULL_CHANNEL_MAX_LIMIT = 10000;

/**
 * Scans a TikTok, Facebook, YouTube, or Instagram channel URL and returns all discovered videos
 * sorted from largest to smallest (most viral first), plus 1-link-per-line text ready for Clone Video.
 */
async function scanChannelViralVideos(channelUrl, options = {}) {
  const isFullChannel =
    Boolean(options.fullChannel) ||
    String(options.limit || "").trim().toLowerCase() === "all_channel" ||
    String(options.limit || "").trim().toLowerCase() === "all" ||
    Number(options.limit) >= 2000;
  const limit = isFullChannel
    ? FULL_CHANNEL_MAX_LIMIT
    : Math.max(5, Math.min(FULL_CHANNEL_MAX_LIMIT, Number(options.limit || FULL_CHANNEL_MAX_LIMIT)));
  const contentType = String(options.contentType || "all").toLowerCase();
  const minViews = Math.max(0, Number(options.minViews || 0));
  const sortBy = String(options.sortBy || "views").toLowerCase();
  const engine = options.engine || null;
  const fetchFn = typeof options.fetchFn === "function" ? options.fetchFn : fetch;

  // Automatically resolve single video / Reel / Short / share links to their owner channel!
  const preResolved = await resolveSingleVideoToChannelIfNeeded(channelUrl, engine, fetchFn);
  const effectiveChannelUrl = preResolved.resolvedUrl || channelUrl;
  const norm = normalizeChannelTargets(effectiveChannelUrl, contentType);
  // Always scan the full channel pool when ranking by views/likes so viral older videos are NEVER missed!
  const fetchPool = isFullChannel
    ? FULL_CHANNEL_MAX_LIMIT
    : sortBy === "newest"
      ? Math.max(limit * 2, 120)
      : Math.min(FULL_CHANNEL_MAX_LIMIT, Math.max(limit * 4, 500));
  let rawItems = Array.isArray(preResolved.seedItems) ? [...preResolved.seedItems] : [];
  const methodsUsed = [];

  if (norm.platform === "tiktok") {
    // Strategy 1: TikWM multi-page user posts API with user/info total cross-check & 6x rate-limit retries
    const tikwmItems = await scanTikTokChannelNative(norm.handle, fetchPool, fetchFn);
    if (tikwmItems.length > 0) {
      rawItems.push(...tikwmItems);
      methodsUsed.push("tikwm-api");
    }
    const expectedTikTokTotal = Number(tikwmItems._expectedTotal || 0);
    const tikwmIncomplete =
      !tikwmItems._reachedEnd &&
      rawItems.length < fetchPool &&
      (expectedTikTokTotal === 0 || rawItems.length < Math.floor(expectedTikTokTotal * 0.95));
    const missingKnownVideos =
      expectedTikTokTotal > 0 &&
      rawItems.length < Math.min(fetchPool, Math.floor(expectedTikTokTotal * 0.95));

    // Strategy 2: yt-dlp supplement whenever native stopped early or missed known channel videos
    if (rawItems.length === 0 || tikwmIncomplete || missingKnownVideos) {
      const ytItems = scanWithYtDlp(norm.targets, "tiktok", norm.handle, fetchPool);
      if (ytItems.length > 0) {
        rawItems.push(...ytItems);
        methodsUsed.push("yt-dlp");
      }
    }
    // Strategy 3: Direct Scanner Chrome (:9395) live DOM + XHR scroll supplement
    const stillMissingTikTok =
      rawItems.length === 0 ||
      (expectedTikTokTotal > 0 &&
        rawItems.length < Math.min(fetchPool, Math.floor(expectedTikTokTotal * 0.95))) ||
      (tikwmIncomplete && rawItems.length < Math.min(limit, 60));
    if (stillMissingTikTok && engine) {
      const cdpItems = await scanChannelViaChromeCdp(
        norm.targets,
        "tiktok",
        norm.handle,
        fetchPool,
        engine
      );
      if (cdpItems.length > 0) {
        rawItems.push(...cdpItems);
        methodsUsed.push("chrome-cdp");
      }
    }
  } else if (norm.platform === "youtube") {
    // Strategy 1: Native YouTube HTML + Innertube multi-page continuation across /shorts, /videos & /streams
    const ytNativeItems = await scanYouTubeChannelNative(norm.targets, norm.handle, fetchPool, fetchFn);
    if (ytNativeItems.length > 0) {
      rawItems.push(...ytNativeItems);
      methodsUsed.push("youtube-native");
    }
    // Strategy 2: yt-dlp --flat-playlist supplement if installed and native returned few items
    if (rawItems.length < Math.min(limit, 40)) {
      const ytDlpItems = scanWithYtDlp(norm.targets, "youtube", norm.handle, fetchPool);
      if (ytDlpItems.length > 0) {
        rawItems.push(...ytDlpItems);
        methodsUsed.push("yt-dlp");
      }
    }
    // Strategy 3: Direct Scanner Chrome (:9395) scroll fallback
    if (rawItems.length < Math.min(limit, 25) && engine) {
      const cdpItems = await scanChannelViaChromeCdp(
        norm.targets,
        "youtube",
        norm.handle,
        fetchPool,
        engine
      );
      if (cdpItems.length > 0) {
        rawItems.push(...cdpItems);
        methodsUsed.push("chrome-cdp");
      }
    }
  } else if (norm.platform === "facebook") {
    // Strategy 1: Native Facebook Relay SSR + Multi-Page GraphQL Cursor Pagination (/videos/ + /reels/)
    const nativeItems = await scanFacebookChannelNative(
      norm.targets,
      norm.baseUrl,
      norm.handle,
      fetchPool,
      fetchFn
    );
    if (nativeItems.length > 0) {
      rawItems.push(...nativeItems);
      methodsUsed.push("facebook-native");
    }
    const fbNativeComplete = Boolean(nativeItems._reachedEnd) && nativeItems.length > 0;

    // Strategy 2: Direct Scanner Chrome (:9395) live GraphQL + DOM scroll harvester
    // - Always runs when native didn't reach has_next_page=false or found 0 videos
    // - Also runs when Chrome :9395 is already open with a logged-in Facebook `c_user` session (to capture login-only videos)
    if (engine && rawItems.length < fetchPool) {
      const cdpItems = await scanChannelViaChromeCdp(
        norm.targets,
        "facebook",
        norm.handle,
        fetchPool,
        engine,
        fbNativeComplete
          ? { onlyIfAlreadyAlive: true, onlyIfAuthenticatedCookie: "c_user" }
          : {}
      );
      if (cdpItems.length > 0) {
        rawItems.push(...cdpItems);
        methodsUsed.push("chrome-cdp");
      }
    }
    // Strategy 3: yt-dlp fallback
    if (rawItems.length < Math.min(limit, 15)) {
      const ytItems = scanWithYtDlp(norm.targets, "facebook", norm.handle, fetchPool);
      if (ytItems.length > 0) {
        rawItems.push(...ytItems);
        methodsUsed.push("yt-dlp");
      }
    }
  } else if (norm.platform === "instagram") {
    const igNative = await scanInstagramChannelNative(norm.handle, fetchPool, fetchFn);
    if (igNative.length > 0) {
      rawItems.push(...igNative);
      methodsUsed.push("instagram-native");
    }
    const igComplete = Boolean(igNative._reachedEnd) && igNative.length > 0;
    if (engine && !igComplete && rawItems.length < fetchPool) {
      const cdpItems = await scanChannelViaChromeCdp(
        norm.targets,
        "instagram",
        norm.handle,
        fetchPool,
        engine
      );
      if (cdpItems.length > 0) {
        rawItems.push(...cdpItems);
        methodsUsed.push("chrome-cdp");
      }
    }
    if (rawItems.length < Math.min(limit, 15)) {
      const ytItems = scanWithYtDlp(norm.targets, "instagram", norm.handle, fetchPool);
      if (ytItems.length > 0) {
        rawItems.push(...ytItems);
        methodsUsed.push("yt-dlp");
      }
    }
  }

  const methodUsed = methodsUsed.join(" + ") || "auto";

  // Deduplicate & intelligently merge by canonical video ID (merges /videos/slug/<id>/ & /reel/<id> cleanly!)
  const dedupMap = new Map();
  for (const item of rawItems) {
    if (!item || !item.url) continue;
    const canonId = extractCanonicalVideoId(norm.platform, item);
    const key = String(canonId || item.id || item.url).toLowerCase();
    const normalizedItem = canonId ? { ...item, id: canonId } : item;
    const prev = dedupMap.get(key);
    dedupMap.set(key, mergeVideoEntries(prev, normalizedItem));
  }

  let videos = Array.from(dedupMap.values());

  // Apply contentType filter cleanly when explicitly requested (while never returning 0 if a FB/IG channel is 100% vertical/horizontal)
  if (contentType === "shorts" || contentType === "reels") {
    const shortsOnly = videos.filter(
      (v) =>
        Boolean(v.isShort) ||
        v.platform === "tiktok" ||
        v.platform === "instagram" ||
        /\/(shorts|reel)\//i.test(String(v.url || ""))
    );
    if (shortsOnly.length > 0 || norm.platform === "youtube") {
      videos = shortsOnly;
    }
  } else if (contentType === "videos" && norm.platform === "youtube") {
    videos = videos.filter((v) => !v.isShort && !/\/shorts\//i.test(String(v.url || "")));
  }

  if (minViews > 0) {
    videos = videos.filter((v) => Number(v.views || 0) >= minViews);
  }

  // Sort strictly largest -> smallest (viral first!)
  if (sortBy === "likes") {
    videos.sort((a, b) => Number(b.likes || 0) - Number(a.likes || 0) || Number(b.views || 0) - Number(a.views || 0));
  } else if (sortBy === "newest") {
    videos.sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0) || Number(b.views || 0) - Number(a.views || 0));
  } else {
    videos.sort((a, b) => Number(b.views || 0) - Number(a.views || 0) || Number(b.likes || 0) - Number(a.likes || 0));
  }

  videos = videos.slice(0, limit).map((v, idx) => {
    const viewsFormatted = formatCompactViews(v.views);
    const likesFormatted = formatCompactViews(v.likes);
    const isShort =
      Boolean(v.isShort) ||
      v.platform === "tiktok" ||
      /\/(shorts|reel)\//i.test(String(v.url || ""));
    // Strip leading "0:17 " or "Most popular 0:00 / 0:16 " prefixes from DOM card snippets
    const cleanedTitle = String(v.title || "")
      .replace(/^(?:Most popular\s+)?\d{1,2}:\d{2}(?:\s*\/\s*\d{1,2}:\d{2})?\s+/i, "")
      .trim();
    const finalTitle = isGenericPlaceholderTitle(cleanedTitle)
      ? `${v.platform === "facebook" ? "Facebook Reel" : "Video"} #${v.id || idx + 1}`
      : cleanedTitle;
    return {
      ...v,
      title: finalTitle,
      rank: idx + 1,
      isShort,
      viewsText: viewsFormatted,
      viewsFormatted,
      likesText: likesFormatted,
      likesFormatted,
    };
  });

  if (!videos.length) {
    throw new Error(
      `Không tìm thấy video công khai nào trên kênh ${norm.platform.toUpperCase()} này${
        minViews > 0 ? ` (với lọc ≥ ${formatCompactViews(minViews)} view)` : ""
      }. Vui lòng kiểm tra lại link kênh công khai (hoặc thử hạ mức lọc view / mở Chrome đăng nhập nếu là Page Facebook riêng tư)!`
    );
  }

  return {
    ok: true,
    platform: norm.platform,
    handle: norm.handle,
    channelUrl: norm.baseUrl,
    method: methodUsed,
    fullChannel: isFullChannel,
    total: videos.length,
    videos,
    linksText: videos.map((v) => v.url).join("\n"),
  };
}

module.exports = {
  DIRECT_SCANNER_PORT,
  FULL_CHANNEL_MAX_LIMIT,
  detectChannelPlatform,
  normalizeChannelTargets,
  resolveSingleVideoToChannelIfNeeded,
  buildCanonicalVideoUrl,
  extractCanonicalVideoId,
  parseHumanViewCount,
  formatCompactViews,
  findYtDlpBinary,
  extractFacebookVideosFromJson,
  parseFacebookPayloadText,
  parseFacebookRelayPageContext,
  discoverFacebookRelayDocIds,
  scanYouTubeChannelNative,
  scanTikTokChannelNative,
  scanFacebookChannelNative,
  scanInstagramChannelNative,
  scanChannelViaChromeCdp,
  scanChannelViralVideos,
};
