"use strict";

const fs = require("fs");
const os = require("os");
const net = require("net");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");

function runProcAsync(cmd, args, options = {}) {
  const timeoutMs = Math.max(1000, Number(options.timeout || options.timeoutMs || 30000));
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    let proc = null;

    const finish = (status) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status, stdout, stderr, timedOut });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        if (proc && !proc.killed) proc.kill("SIGKILL");
      } catch (_e) {
        // ignore
      }
      finish(124);
    }, timeoutMs);

    try {
      proc = spawn(cmd, args, {
        env: options.env || process.env,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
      if (proc.stdout) {
        proc.stdout.on("data", (chunk) => {
          if (stdout.length < 4 * 1024 * 1024) stdout += chunk.toString("utf-8");
        });
      }
      if (proc.stderr) {
        proc.stderr.on("data", (chunk) => {
          if (stderr.length < 2 * 1024 * 1024) stderr += chunk.toString("utf-8");
        });
      }
      proc.on("error", (err) => {
        stderr += `\n${err.message || String(err)}`;
        finish(1);
      });
      proc.on("close", (code) => {
        finish(typeof code === "number" ? code : 1);
      });
    } catch (err) {
      stderr += `\n${err.message || String(err)}`;
      finish(1);
    }
  });
}

function resolveUnpackedPath(p) {
  if (!p) return p;
  if (p.includes("app.asar") && !p.includes("app.asar.unpacked")) {
    const unpacked = p.replace("app.asar", "app.asar.unpacked");
    if (fs.existsSync(unpacked)) return unpacked;
  }
  return p;
}

const CLONE_SKILL_DIR = resolveUnpackedPath(
  path.resolve(__dirname, "..", "tools", "clone-video-skill")
);
const CLONE_SKILL_NEGATIVE_BLOCK =
  "extra fingers, deformed hands, warped face, face morph between frames, identity drift, flicker, jitter, text artifacts, gibberish text, watermark, logo, subtitles burned wrong, extra limbs, crowd duplicates, oversaturated skin, plastic skin, wrong camera direction, sudden zoom without cue, frame stutter, duplicate subject, melting background, low resolution, blurry, noise, no glow, no lens flare, no color shift, no stylization";
const CLONE_PRO_MAX_NEGATIVE_BLOCK =
  "No identity drift, no face morphing, no facial inconsistency, no body deformation, no clothing mutation, no hairstyle changes, no product redesign, no product distortion, no color drift, no texture replacement, no object duplication, no random objects, no missing objects, no extra characters, no extra fingers, no missing fingers, no broken anatomy, no unnatural movement, no temporal flickering, no frame warping, no unintended camera motion, no random zoom, no background mutation, no lighting drift, no unexpected scene changes, no continuity errors, no incorrect lip sync, no random speech, no gibberish text, no misspelled text, no unwanted subtitles, no added application logos, no added editing software branding, no unauthorized changes, no creative reinterpretation";

let _cachedCloneSkillBundle = null;
function loadCloneSkillBundle() {
  if (_cachedCloneSkillBundle) return _cachedCloneSkillBundle;
  const readOpt = (fname) => {
    try {
      const fp = path.join(CLONE_SKILL_DIR, fname);
      if (fs.existsSync(fp)) return fs.readFileSync(fp, "utf-8");
    } catch (_err) {
      // ignore
    }
    return "";
  };
  _cachedCloneSkillBundle = {
    version: "1.0",
    proMaxName: "muse-ai-video-clone-pro-max",
    proMaxVersion: "1.0.0",
    dir: CLONE_SKILL_DIR,
    skillMd: readOpt("CLONE-VIDEO-SKILL.md"),
    proMaxSkillMd: readOpt("MUSE-AI-VIDEO-CLONE-PRO-MAX.md"),
    scanPy: readOpt("clone_scan.py"),
    shotlistTemplateCsv: readOpt("shotlist_template.csv"),
    readmeTxt: readOpt("README-30s.txt"),
  };
  return _cachedCloneSkillBundle;
}

let _cachedFfmpegBins = null;
let _cachedFfmpegBinsAt = 0;

function clearFfmpegBinariesCache() {
  _cachedFfmpegBins = null;
  _cachedFfmpegBinsAt = 0;
}

function findFfmpegBinaries(forceRefresh = false) {
  if (forceRefresh) {
    clearFfmpegBinariesCache();
  }
  const now = Date.now();
  if (
    _cachedFfmpegBins &&
    ((_cachedFfmpegBins.ffmpeg && _cachedFfmpegBins.ffprobe) || now - _cachedFfmpegBinsAt < 1500)
  ) {
    return _cachedFfmpegBins;
  }
  const isWin = process.platform === "win32";
  const exeExt = isWin ? ".exe" : "";

  const searchInDir = (dir, name) => {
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
  if (process.env.EMBONG_DATA_DIR) {
    extraDirs.push(path.join(process.env.EMBONG_DATA_DIR, "bin"));
  }
  if (isWin) {
    const appData = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
    extraDirs.push(path.join(appData, "EmBongMuseStudioData", "bin"));
    const localApp = process.env.LOCALAPPDATA || "";
    const wingetPkgs = path.join(localApp, "Microsoft", "WinGet", "Packages");
    try {
      if (fs.existsSync(wingetPkgs)) {
        for (const entry of fs.readdirSync(wingetPkgs)) {
          if (/ffmpeg/i.test(entry)) {
            const pkgDir = path.join(wingetPkgs, entry);
            extraDirs.push(path.join(pkgDir, "bin"));
            try {
              for (const sub of fs.readdirSync(pkgDir)) {
                extraDirs.push(path.join(pkgDir, sub, "bin"));
              }
            } catch (_e2) {
              // ignore
            }
          }
        }
      }
    } catch (_e) {
      // ignore
    }
    extraDirs.push("C:\\ffmpeg\\bin", "C:\\Program Files\\ffmpeg\\bin");
  } else {
    extraDirs.push(
      path.join(os.homedir(), "Library", "Application Support", "EmBongMuseStudioData", "bin"),
      "/opt/homebrew/bin",
      "/usr/local/bin",
      "/usr/bin",
      "/opt/local/bin"
    );
  }

  const allDirs = [...extraDirs, ...pathDirs];
  let ffmpeg = "";
  let ffprobe = "";
  let python = "";

  for (const d of allDirs) {
    if (!ffmpeg) ffmpeg = searchInDir(d, "ffmpeg");
    if (!ffprobe) ffprobe = searchInDir(d, "ffprobe");
    if (!python) {
      const py3 = searchInDir(d, "python3");
      const py = searchInDir(d, "python");
      const cand = py3 || py;
      // Avoid Windows Store dummy python alias if possible
      if (cand && !/WindowsApps[\\/]python/i.test(cand)) {
        python = cand;
      }
    }
  }

  _cachedFfmpegBins = {
    ffmpeg,
    ffprobe,
    python,
    ffmpegDir: ffmpeg ? path.dirname(ffmpeg) : "",
  };
  _cachedFfmpegBinsAt = Date.now();
  return _cachedFfmpegBins;
}

function formatCloneScanForPrompt(cloneScan) {
  if (!cloneScan || !cloneScan.scanned || !cloneScan.dna) return "";
  const meta = cloneScan.meta || {};
  const d = cloneScan.dna || {};
  const shots = Array.isArray(cloneScan.shots) ? cloneScan.shots : [];
  const shotLines = shots
    .slice(0, 40)
    .map(
      (s) =>
        `  - SHOT ${String(s.shot).padStart(2, "0")}: ${Number(s.in).toFixed(2)}s -> ${Number(
          s.out
        ).toFixed(2)}s (dur=${Number(s.dur).toFixed(2)}s / ${s.frames} frames, mid=${Number(
          s.mid
        ).toFixed(2)}s${s.frame ? `, ref=${s.frame}` : ""})`
    )
    .join("\n");

  return [
    `=== [TẦNG 0 + TẦNG 1: DỮ LIỆU ĐO ĐẠC THẬT TỪ CLONE_SCAN.PY — CẤM ĐOÁN, PHẢI TUÂN THỦ 100%] ===`,
    `- Metadata gốc: ${meta.width || "?"}x${meta.height || "?"} | FPS gốc=${meta.fps || d.fps || 30}fps (TIMEBASE BẮT BUỘC) | Thời lượng thật=${Number(meta.duration || d.dur || 0).toFixed(2)}s | Codec=${meta.vcodec || "h264"} | Audio=${meta.audio?.codec || "none"}`,
    `- DNA nhịp cắt đo được: shot_count=${d.shot_count} cảnh | cuts_per_10s=${d.cuts_per_10s} (${d.pace_class || ""}) | avg_shot_dur=${d.avg_shot_dur}s | hook_dur=${d.hook_dur}s | aspect=${d.aspect || "9:16"}`,
    `- BẢNG SHOTLIST GỐC BẮT BUỘC (LUẬT L1 & L2 — SỐ CẢNH PHẢI ĐÚNG BẰNG ${d.shot_count}, THỜI LƯỢNG TỪNG CẢNH LỆCH ≤ 1 FRAME):`,
    shotLines,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * TẦNG 0 + TẦNG 1 Scanner (CLONE-VIDEO-SKILL v1):
 * Runs bundled `clone_scan.py` (or native Node.js ffprobe+ffmpeg fallback when Python is absent)
 * to detect exact scene cuts, compute video DNA, and extract per-shot midpoint keyframes.
 */
function scanVideoWithCloneSkill(videoPath, outDir, options = {}) {
  const threshold = Number(options.threshold || 0.3);
  const maxFramesToReturn = Math.max(4, Math.min(16, Number(options.maxFrames || 12)));
  if (!videoPath || !fs.existsSync(videoPath)) {
    return { scanned: false, reason: "video_not_found", serverFrames: [] };
  }

  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg || !bins.ffprobe) {
    return { scanned: false, reason: "ffmpeg_not_found", serverFrames: [] };
  }

  fs.mkdirSync(outDir, { recursive: true });
  const envWithFfmpeg = {
    ...process.env,
    PATH: bins.ffmpegDir
      ? `${bins.ffmpegDir}${path.delimiter}${process.env.PATH || ""}`
      : process.env.PATH || "",
  };

  let scannerUsed = "";
  let dnaPayload = null;
  let reportText = "";

  // Attempt 1: Run user's official `clone_scan.py` (extracted to real disk path so it works inside Electron app.asar!)
  const bundle = loadCloneSkillBundle();
  if (bins.python && bundle.scanPy) {
    try {
      const diskScriptPath = path.join(outDir, "_clone_scan_runner.py");
      fs.writeFileSync(diskScriptPath, bundle.scanPy, "utf-8");
      const pyRes = spawnSync(
        bins.python,
        [diskScriptPath, videoPath, "--out", outDir, "--threshold", String(threshold), "--frames"],
        {
          env: envWithFfmpeg,
          encoding: "utf-8",
          timeout: 45000,
          windowsHide: true,
        }
      );
      const dnaFile = path.join(outDir, "dna.json");
      if (pyRes.status === 0 && fs.existsSync(dnaFile)) {
        dnaPayload = JSON.parse(fs.readFileSync(dnaFile, "utf-8"));
        const repFile = path.join(outDir, "report.txt");
        reportText = fs.existsSync(repFile) ? fs.readFileSync(repFile, "utf-8") : pyRes.stdout || "";
        scannerUsed = "clone_scan.py";
      }
    } catch (_pyErr) {
      // Fallback to native Node + ffmpeg below
    }
  }

  // Attempt 2 (Zero-Python fallback): Exact equivalent of clone_scan.py natively via ffprobe + ffmpeg
  if (!dnaPayload) {
    try {
      const probeRes = spawnSync(
        bins.ffprobe,
        ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", videoPath],
        { env: envWithFfmpeg, encoding: "utf-8", timeout: 15000, windowsHide: true }
      );
      if (probeRes.status !== 0) {
        return { scanned: false, reason: "ffprobe_failed", serverFrames: [] };
      }
      const d = JSON.parse(probeRes.stdout || "{}");
      const v = (d.streams || []).find((s) => s.codec_type === "video");
      const a = (d.streams || []).find((s) => s.codec_type === "audio");
      if (!v) return { scanned: false, reason: "no_video_stream", serverFrames: [] };

      const [numStr, denStr] = String(v.r_frame_rate || "30/1").split("/");
      const fps = Math.round((Number(numStr || 30) / Number(denStr || 1)) * 1000) / 1000;
      const dur = Number(d.format?.duration || v.duration || 0);
      const info = {
        file: path.basename(videoPath),
        duration: dur,
        width: Number(v.width || 720),
        height: Number(v.height || 1280),
        fps,
        vcodec: v.codec_name || "h264",
        pix_fmt: v.pix_fmt || "yuv420p",
        vbitrate: Number(v.bit_rate || 0),
        audio: a
          ? {
              codec: a.codec_name,
              channels: a.channels,
              sample_rate: a.sample_rate,
              bitrate: Number(a.bit_rate || 0),
            }
          : null,
        container_bitrate: Number(d.format?.bit_rate || 0),
        size_bytes: Number(d.format?.size || 0),
      };

      const cutRes = spawnSync(
        bins.ffmpeg,
        [
          "-hide_banner",
          "-nostats",
          "-i",
          videoPath,
          "-filter:v",
          `select='gt(scene,${threshold.toFixed(4)})',showinfo`,
          "-an",
          "-f",
          "null",
          "-",
        ],
        { env: envWithFfmpeg, encoding: "utf-8", timeout: 35000, windowsHide: true }
      );
      const cuts = [];
      const rx = /pts_time:([0-9]+\.?[0-9]*)/g;
      let m;
      while ((m = rx.exec(cutRes.stderr || "")) !== null) {
        const t = Number(m[1]);
        if (!cuts.length || t - cuts[cuts.length - 1] > 0.04) {
          cuts.push(Math.round(t * 1000) / 1000);
        }
      }

      const bounds = [0.0, ...cuts.filter((c) => c > 0.05 && c < dur - 0.05), dur];
      const shots = [];
      for (let i = 0; i < bounds.length - 1; i += 1) {
        const aSec = bounds[i];
        const bSec = bounds[i + 1];
        const dSec = Math.round((bSec - aSec) * 1000) / 1000;
        if (dSec <= 0.02) continue;
        shots.push({
          shot: shots.length + 1,
          in: Math.round(aSec * 1000) / 1000,
          out: Math.round(bSec * 1000) / 1000,
          dur: dSec,
          frames: Math.round(dSec * (fps || 30)),
          mid: Math.round(((aSec + bSec) / 2) * 1000) / 1000,
          frame: "",
        });
      }

      const fdir = path.join(outDir, "frames");
      fs.mkdirSync(fdir, { recursive: true });
      for (const s of shots) {
        const name = `shot_${String(s.shot).padStart(3, "0")}.jpg`;
        const fp = path.join(fdir, name);
        const frRes = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-ss",
            s.mid.toFixed(3),
            "-i",
            videoPath,
            "-frames:v",
            "1",
            "-vf",
            "scale='min(640,iw)':-2",
            "-q:v",
            "4",
            fp,
          ],
          { env: envWithFfmpeg, encoding: "utf-8", timeout: 10000, windowsHide: true }
        );
        if (frRes.status === 0 && fs.existsSync(fp)) {
          s.frame = name;
        }
      }

      const durs = shots.length ? shots.map((s) => s.dur) : [dur || 1];
      const cutsPer10s = dur ? Math.round((shots.length / dur) * 10 * 100) / 100 : 0;
      const dnaObj = {
        shot_count: shots.length,
        cuts_per_10s: cutsPer10s,
        avg_shot_dur: Math.round((durs.reduce((acc, x) => acc + x, 0) / durs.length) * 1000) / 1000,
        min_shot_dur: Math.min(...durs),
        max_shot_dur: Math.max(...durs),
        hook_dur: durs[0] || 0,
        hook_ok: (durs[0] || 0) <= 1.5,
        pace_class:
          cutsPer10s >= 8
            ? "rat_nhanh"
            : cutsPer10s >= 5
            ? "nhanh"
            : cutsPer10s >= 2.5
            ? "trung_binh"
            : "cham",
        aspect: info.height > info.width ? "9:16" : info.height === info.width ? "1:1" : "16:9",
        dur: Math.round(dur * 1000) / 1000,
        fps: info.fps,
      };

      const csvLines = [
        "shot,in,out,dur,frames,mid,frame",
        ...shots.map((s) => `${s.shot},${s.in},${s.out},${s.dur},${s.frames},${s.mid},${s.frame}`),
      ];
      fs.writeFileSync(path.join(outDir, "shotlist.csv"), csvLines.join("\n") + "\n", "utf-8");
      dnaPayload = { meta: info, dna: dnaObj, shots };
      fs.writeFileSync(path.join(outDir, "dna.json"), JSON.stringify(dnaPayload, null, 2), "utf-8");
      reportText = `META: ${info.width}x${info.height} ${info.fps}fps ${dur.toFixed(2)}s | SHOTS: ${shots.length} | cuts/10s=${cutsPer10s}`;
      fs.writeFileSync(path.join(outDir, "report.txt"), reportText + "\n", "utf-8");
      scannerUsed = "node_ffmpeg";
    } catch (err) {
      return { scanned: false, reason: err.message, serverFrames: [] };
    }
  }

  // Collect representative per-shot midpoint JPEGs (downscaled to <=640px JPEG so transfer & upload to Muse is ultra-fast)
  const shots = Array.isArray(dnaPayload.shots) ? dnaPayload.shots : [];
  const fdir = path.join(outDir, "frames");
  const serverFrames = [];
  const shotsWithFiles = shots.filter((s) => s.frame && fs.existsSync(path.join(fdir, s.frame)));
  let pickedShots = shotsWithFiles;
  if (shotsWithFiles.length > maxFramesToReturn) {
    pickedShots = [];
    for (let i = 0; i < maxFramesToReturn; i += 1) {
      const idx = Math.round((i / Math.max(1, maxFramesToReturn - 1)) * (shotsWithFiles.length - 1));
      pickedShots.push(shotsWithFiles[idx]);
    }
  }

  for (const s of pickedShots) {
    const rawFp = path.join(fdir, s.frame);
    let finalFp = rawFp;
    try {
      const st = fs.statSync(rawFp);
      // Downscale large full-res frames from clone_scan.py to crisp 512px JPEG (~25-45KB) for fast, zero-timeout proxy upload
      if (st.size > 58 * 1024) {
        const smallFp = path.join(fdir, `sm_${s.frame}`);
        const scRes = spawnSync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            rawFp,
            "-vf",
            "scale='min(512,iw)':-2",
            "-q:v",
            "5",
            smallFp,
          ],
          { env: envWithFfmpeg, timeout: 8000, windowsHide: true }
        );
        if (scRes.status === 0 && fs.existsSync(smallFp)) {
          finalFp = smallFp;
        }
      }
      const buf = fs.readFileSync(finalFp);
      if (buf && buf.length > 500) {
        const b64 = buf.toString("base64");
        serverFrames.push({
          shot: s.shot,
          inSec: s.in,
          outSec: s.out,
          durSec: s.dur,
          frames: s.frames,
          timeSec: Math.round(Number(s.mid || 0) * 10) / 10,
          mime: "image/jpeg",
          b64,
          dataUrl: `data:image/jpeg;base64,${b64}`,
          name: `shot_${String(s.shot).padStart(3, "0")}_at_${Number(s.mid || 0).toFixed(1)}s.jpg`,
        });
      }
    } catch (_err) {
      // ignore single frame read error
    }
  }

  // PRO MAX Section 3 Dense Keyframe Sampling:
  // Continuous / single-shot videos (e.g. 10-15s handheld TikTok with 0 hard cuts) only yield 1 shot midpoint above.
  // Always supplement up to 8-12 evenly-spaced chronological keyframes (start -> motion -> product interaction -> end)
  // so Step 1 AI analysis AND Step 2 Muse.ai reconstruction observe the ENTIRE motion arc!
  const totalVideoDur = Number(dnaPayload.meta?.duration || dnaPayload.dna?.dur || 0);
  const desiredDenseFrames = Math.min(
    maxFramesToReturn,
    Math.max(8, Math.min(12, Math.ceil(totalVideoDur)))
  );
  if (totalVideoDur > 1.2 && serverFrames.length < desiredDenseFrames) {
    fs.mkdirSync(fdir, { recursive: true });
    const startT = Math.min(0.15, totalVideoDur * 0.05);
    const endT = Math.max(startT + 0.1, totalVideoDur - Math.min(0.18, totalVideoDur * 0.05));
    const step = desiredDenseFrames > 1 ? (endT - startT) / (desiredDenseFrames - 1) : 0;

    for (let k = 0; k < desiredDenseFrames && serverFrames.length < maxFramesToReturn; k += 1) {
      const tSec = Math.round((startT + step * k) * 100) / 100;
      // Avoid duplicating an already extracted shot midpoint within 0.28s
      if (serverFrames.some((f) => Math.abs(Number(f.timeSec || 0) - tSec) < 0.28)) {
        continue;
      }
      const denseName = `dense_${String(k + 1).padStart(2, "0")}_at_${tSec.toFixed(1)}s.jpg`;
      const denseFp = path.join(fdir, denseName);
      const frRes = spawnSync(
        bins.ffmpeg,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-ss",
          tSec.toFixed(3),
          "-i",
          videoPath,
          "-frames:v",
          "1",
          "-vf",
          "scale='min(512,iw)':-2",
          "-q:v",
          "5",
          denseFp,
        ],
        { env: envWithFfmpeg, encoding: "utf-8", timeout: 8000, windowsHide: true }
      );
      if (frRes.status === 0 && fs.existsSync(denseFp)) {
        try {
          const buf = fs.readFileSync(denseFp);
          if (buf && buf.length > 500) {
            const b64 = buf.toString("base64");
            const ownerShot = shots.find((s) => tSec >= Number(s.in || 0) && tSec <= Number(s.out || totalVideoDur));
            serverFrames.push({
              shot: ownerShot ? ownerShot.shot : 1,
              inSec: ownerShot ? ownerShot.in : 0,
              outSec: ownerShot ? ownerShot.out : Math.round(totalVideoDur * 100) / 100,
              durSec: ownerShot ? ownerShot.dur : Math.round(totalVideoDur * 100) / 100,
              frames: ownerShot ? ownerShot.frames : Math.round(totalVideoDur * (dnaPayload.meta?.fps || 30)),
              timeSec: Math.round(tSec * 10) / 10,
              mime: "image/jpeg",
              b64,
              dataUrl: `data:image/jpeg;base64,${b64}`,
              name: denseName,
              denseSample: true,
            });
          }
        } catch (_e) {
          // ignore
        }
      }
    }
    serverFrames.sort((a, b) => Number(a.timeSec || 0) - Number(b.timeSec || 0));
  }

  return {
    scanned: true,
    scanner: scannerUsed,
    meta: dnaPayload.meta || {},
    dna: dnaPayload.dna || {},
    shots,
    reportText,
    outDir,
    shotlistCsvPath: path.join(outDir, "shotlist.csv"),
    dnaJsonPath: path.join(outDir, "dna.json"),
    serverFrames,
  };
}

/**
 * Replaces 100% of the AI-generated video's audio track with the original sample video's
 * full music + spoken voice/dialogue track using FFmpeg (`-map 0:v:0 -map 1:a:0`),
 * completely muting/removing the AI clip's own audio.
 */
function replaceVideoAudioWithSource(aiVideoPath, sourceVideoPath) {
  if (!aiVideoPath || !fs.existsSync(aiVideoPath)) {
    return { ok: false, error: "Không tìm thấy file video AI vừa tạo để ghép âm thanh gốc." };
  }
  if (!sourceVideoPath || !fs.existsSync(sourceVideoPath)) {
    return { ok: false, error: "Không tìm thấy file video mẫu gốc để lấy nhạc & lời thoại." };
  }

  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg || !bins.ffprobe) {
    return {
      ok: false,
      error:
        "Máy chưa cài đặt FFmpeg/FFprobe nên chưa thể tự ghép âm thanh video mẫu gốc. Vui lòng cài FFmpeg (Windows: winget install Gyan.FFmpeg | MacBook: brew install ffmpeg).",
    };
  }

  const envWithFfmpeg = {
    ...process.env,
    PATH: bins.ffmpegDir
      ? `${bins.ffmpegDir}${path.delimiter}${process.env.PATH || ""}`
      : process.env.PATH || "",
  };

  const probeFile = (fp) => {
    const pr = spawnSync(
      bins.ffprobe,
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", fp],
      { env: envWithFfmpeg, encoding: "utf-8", timeout: 15000, windowsHide: true }
    );
    if (pr.status !== 0) return null;
    try {
      const d = JSON.parse(pr.stdout || "{}");
      const vStream = (d.streams || []).find((s) => s.codec_type === "video");
      const aStream = (d.streams || []).find((s) => s.codec_type === "audio");
      const dur = Number(d.format?.duration || vStream?.duration || aStream?.duration || 0);
      return {
        duration: Number.isFinite(dur) ? dur : 0,
        hasVideo: Boolean(vStream),
        hasAudio: Boolean(aStream),
        audioCodec: aStream?.codec_name || "",
      };
    } catch (_err) {
      return null;
    }
  };

  const aiMeta = probeFile(aiVideoPath);
  const srcMeta = probeFile(sourceVideoPath);
  if (!aiMeta || !aiMeta.hasVideo) {
    return { ok: false, error: "File video AI đầu vào không hợp lệ (không có luồng hình ảnh)." };
  }
  if (!srcMeta || !srcMeta.hasAudio) {
    return {
      ok: false,
      error: "Video mẫu gốc không có luồng âm thanh (nhạc/lời) để ghép.",
    };
  }

  const aiDur = aiMeta.duration || 0;
  const srcDur = srcMeta.duration || 0;
  const tmpOutPath = `${aiVideoPath}.mux_${Date.now()}.mp4`;

  // Map ONLY video from AI clip (0:v:0 -> 100% mutes AI audio!) and ONLY audio from original sample video (1:a:0 -> 100% original music & voice!)
  let args = [];
  let method = "stream_copy_exact";

  if (aiDur > 0 && srcDur > 0 && aiDur < srcDur - 0.35 && srcDur / aiDur <= 1.32) {
    // Gently time-sync AI video duration to match 100% of original sample audio without cutting off ending dialogue
    const ptsScale = (srcDur / aiDur).toFixed(5);
    method = "time_synced_video_with_source_audio";
    args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      aiVideoPath,
      "-i",
      sourceVideoPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-filter:v",
      `setpts=${ptsScale}*PTS`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-t",
      srcDur.toFixed(3),
      "-movflags",
      "+faststart",
      tmpOutPath,
    ];
  } else if (aiDur > 0 && srcDur > 0 && aiDur >= srcDur - 0.35) {
    // Instant lossless video stream copy trimmed cleanly to exact source audio duration (no silent dead tail)
    method = "lossless_video_copy_exact_source_audio";
    args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      aiVideoPath,
      "-i",
      sourceVideoPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-t",
      srcDur.toFixed(3),
      "-movflags",
      "+faststart",
      tmpOutPath,
    ];
  } else {
    // General lossless copy trimmed to shortest stream
    method = "lossless_video_copy_shortest";
    args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      aiVideoPath,
      "-i",
      sourceVideoPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-shortest",
      "-movflags",
      "+faststart",
      tmpOutPath,
    ];
  }

  try {
    const res = spawnSync(bins.ffmpeg, args, {
      env: envWithFfmpeg,
      encoding: "utf-8",
      timeout: 120000,
      windowsHide: true,
    });
    if (res.status !== 0 || !fs.existsSync(tmpOutPath)) {
      throw new Error((res.stderr || "FFmpeg mux failed").trim().slice(0, 260));
    }
    const st = fs.statSync(tmpOutPath);
    if (!st || st.size < 4096) {
      throw new Error("File video sau khi ghép âm thanh gốc bị rỗng.");
    }
    const verifyMeta = probeFile(tmpOutPath);
    if (!verifyMeta || !verifyMeta.hasVideo || !verifyMeta.hasAudio) {
      throw new Error("Kiểm tra sau ghép thất bại: thiếu luồng hình hoặc luồng âm thanh.");
    }

    // Atomically replace AI video with muxed original-audio video
    try {
      fs.renameSync(tmpOutPath, aiVideoPath);
    } catch (_renameErr) {
      fs.copyFileSync(tmpOutPath, aiVideoPath);
      try {
        fs.unlinkSync(tmpOutPath);
      } catch (_e2) {
        // ignore
      }
    }

    return {
      ok: true,
      method,
      aiDurationSec: Math.round(aiDur * 100) / 100,
      sourceDurationSec: Math.round(srcDur * 100) / 100,
      outputDurationSec: Math.round((verifyMeta.duration || 0) * 100) / 100,
      size: fs.statSync(aiVideoPath).size,
    };
  } catch (err) {
    try {
      if (fs.existsSync(tmpOutPath)) fs.unlinkSync(tmpOutPath);
    } catch (_e) {
      // ignore
    }
    return { ok: false, error: err.message };
  }
}

/**
 * Non-blocking async version of `scanVideoWithCloneSkill` used by the live server
 * so FFmpeg/Python video scanning NEVER blocks the Node/Electron event loop or local proxy bridge!
 */
async function scanVideoWithCloneSkillAsync(videoPath, outDir, options = {}) {
  const threshold = Number(options.threshold || 0.3);
  const maxFramesToReturn = Math.max(4, Math.min(16, Number(options.maxFrames || 12)));
  if (!videoPath || !fs.existsSync(videoPath)) {
    return { scanned: false, reason: "video_not_found", serverFrames: [] };
  }

  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg || !bins.ffprobe) {
    return { scanned: false, reason: "ffmpeg_not_found", serverFrames: [] };
  }

  await fs.promises.mkdir(outDir, { recursive: true });
  const envWithFfmpeg = {
    ...process.env,
    PATH: bins.ffmpegDir
      ? `${bins.ffmpegDir}${path.delimiter}${process.env.PATH || ""}`
      : process.env.PATH || "",
  };

  let scannerUsed = "";
  let dnaPayload = null;
  let reportText = "";

  const bundle = loadCloneSkillBundle();
  if (bins.python && bundle.scanPy) {
    try {
      const diskScriptPath = path.join(outDir, "_clone_scan_runner.py");
      await fs.promises.writeFile(diskScriptPath, bundle.scanPy, "utf-8");
      const pyRes = await runProcAsync(
        bins.python,
        [diskScriptPath, videoPath, "--out", outDir, "--threshold", String(threshold), "--frames"],
        { env: envWithFfmpeg, timeout: 45000 }
      );
      const dnaFile = path.join(outDir, "dna.json");
      if (pyRes.status === 0 && fs.existsSync(dnaFile)) {
        dnaPayload = JSON.parse(await fs.promises.readFile(dnaFile, "utf-8"));
        const repFile = path.join(outDir, "report.txt");
        reportText = fs.existsSync(repFile)
          ? await fs.promises.readFile(repFile, "utf-8")
          : pyRes.stdout || "";
        scannerUsed = "clone_scan.py";
      }
    } catch (_pyErr) {
      // Fallback to native async ffprobe + ffmpeg below
    }
  }

  if (!dnaPayload) {
    try {
      const probeRes = await runProcAsync(
        bins.ffprobe,
        ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", videoPath],
        { env: envWithFfmpeg, timeout: 15000 }
      );
      if (probeRes.status !== 0) {
        return { scanned: false, reason: "ffprobe_failed", serverFrames: [] };
      }
      const d = JSON.parse(probeRes.stdout || "{}");
      const v = (d.streams || []).find((s) => s.codec_type === "video");
      const a = (d.streams || []).find((s) => s.codec_type === "audio");
      if (!v) return { scanned: false, reason: "no_video_stream", serverFrames: [] };

      const [numStr, denStr] = String(v.r_frame_rate || "30/1").split("/");
      const fps = Math.round((Number(numStr || 30) / Number(denStr || 1)) * 1000) / 1000;
      const dur = Number(d.format?.duration || v.duration || 0);
      const info = {
        file: path.basename(videoPath),
        duration: dur,
        width: Number(v.width || 720),
        height: Number(v.height || 1280),
        fps,
        vcodec: v.codec_name || "h264",
        pix_fmt: v.pix_fmt || "yuv420p",
        vbitrate: Number(v.bit_rate || 0),
        audio: a
          ? {
              codec: a.codec_name,
              channels: a.channels,
              sample_rate: a.sample_rate,
              bitrate: Number(a.bit_rate || 0),
            }
          : null,
        container_bitrate: Number(d.format?.bit_rate || 0),
        size_bytes: Number(d.format?.size || 0),
      };

      const cutRes = await runProcAsync(
        bins.ffmpeg,
        [
          "-hide_banner",
          "-nostats",
          "-i",
          videoPath,
          "-filter:v",
          `select='gt(scene,${threshold.toFixed(4)})',showinfo`,
          "-an",
          "-f",
          "null",
          "-",
        ],
        { env: envWithFfmpeg, timeout: 35000 }
      );
      const cuts = [];
      const rx = /pts_time:([0-9]+\.?[0-9]*)/g;
      let m;
      while ((m = rx.exec(cutRes.stderr || "")) !== null) {
        const t = Number(m[1]);
        if (!cuts.length || t - cuts[cuts.length - 1] > 0.04) {
          cuts.push(Math.round(t * 1000) / 1000);
        }
      }

      const bounds = [0.0, ...cuts.filter((c) => c > 0.05 && c < dur - 0.05), dur];
      const shots = [];
      for (let i = 0; i < bounds.length - 1; i += 1) {
        const aSec = bounds[i];
        const bSec = bounds[i + 1];
        const dSec = Math.round((bSec - aSec) * 1000) / 1000;
        if (dSec <= 0.02) continue;
        shots.push({
          shot: shots.length + 1,
          in: Math.round(aSec * 1000) / 1000,
          out: Math.round(bSec * 1000) / 1000,
          dur: dSec,
          frames: Math.round(dSec * (fps || 30)),
          mid: Math.round(((aSec + bSec) / 2) * 1000) / 1000,
          frame: "",
        });
      }

      const fdir = path.join(outDir, "frames");
      await fs.promises.mkdir(fdir, { recursive: true });
      // Extract shot midpoint frames in bounded async batches of 3 (non-blocking & ~2.5x faster)
      for (let idx = 0; idx < shots.length; idx += 3) {
        const batch = shots.slice(idx, idx + 3);
        await Promise.all(
          batch.map(async (s) => {
            const name = `shot_${String(s.shot).padStart(3, "0")}.jpg`;
            const fp = path.join(fdir, name);
            const frRes = await runProcAsync(
              bins.ffmpeg,
              [
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-ss",
                s.mid.toFixed(3),
                "-i",
                videoPath,
                "-frames:v",
                "1",
                "-vf",
                "scale='min(512,iw)':-2",
                "-q:v",
                "5",
                fp,
              ],
              { env: envWithFfmpeg, timeout: 10000 }
            );
            if (frRes.status === 0 && fs.existsSync(fp)) {
              s.frame = name;
            }
          })
        );
      }

      const durs = shots.length ? shots.map((s) => s.dur) : [dur || 1];
      const cutsPer10s = dur ? Math.round((shots.length / dur) * 10 * 100) / 100 : 0;
      const dnaObj = {
        shot_count: shots.length,
        cuts_per_10s: cutsPer10s,
        avg_shot_dur: Math.round((durs.reduce((acc, x) => acc + x, 0) / durs.length) * 1000) / 1000,
        min_shot_dur: Math.min(...durs),
        max_shot_dur: Math.max(...durs),
        hook_dur: durs[0] || 0,
        hook_ok: (durs[0] || 0) <= 1.5,
        pace_class:
          cutsPer10s >= 8
            ? "rat_nhanh"
            : cutsPer10s >= 5
            ? "nhanh"
            : cutsPer10s >= 2.5
            ? "trung_binh"
            : "cham",
        aspect: info.height > info.width ? "9:16" : info.height === info.width ? "1:1" : "16:9",
        dur: Math.round(dur * 1000) / 1000,
        fps: info.fps,
      };

      const csvLines = [
        "shot,in,out,dur,frames,mid,frame",
        ...shots.map((s) => `${s.shot},${s.in},${s.out},${s.dur},${s.frames},${s.mid},${s.frame}`),
      ];
      dnaPayload = { meta: info, dna: dnaObj, shots };
      reportText = `META: ${info.width}x${info.height} ${info.fps}fps ${dur.toFixed(2)}s | SHOTS: ${shots.length} | cuts/10s=${cutsPer10s}`;
      await Promise.all([
        fs.promises.writeFile(path.join(outDir, "shotlist.csv"), csvLines.join("\n") + "\n", "utf-8"),
        fs.promises.writeFile(path.join(outDir, "dna.json"), JSON.stringify(dnaPayload, null, 2), "utf-8"),
        fs.promises.writeFile(path.join(outDir, "report.txt"), reportText + "\n", "utf-8"),
      ]);
      scannerUsed = "node_ffmpeg_async";
    } catch (err) {
      return { scanned: false, reason: err.message, serverFrames: [] };
    }
  }

  const shots = Array.isArray(dnaPayload.shots) ? dnaPayload.shots : [];
  const fdir = path.join(outDir, "frames");
  const serverFrames = [];
  const shotsWithFiles = shots.filter((s) => s.frame && fs.existsSync(path.join(fdir, s.frame)));
  let pickedShots = shotsWithFiles;
  if (shotsWithFiles.length > maxFramesToReturn) {
    pickedShots = [];
    for (let i = 0; i < maxFramesToReturn; i += 1) {
      const idx = Math.round((i / Math.max(1, maxFramesToReturn - 1)) * (shotsWithFiles.length - 1));
      pickedShots.push(shotsWithFiles[idx]);
    }
  }

  for (const s of pickedShots) {
    const rawFp = path.join(fdir, s.frame);
    let finalFp = rawFp;
    try {
      const st = await fs.promises.stat(rawFp);
      if (st.size > 58 * 1024) {
        const smallFp = path.join(fdir, `sm_${s.frame}`);
        const scRes = await runProcAsync(
          bins.ffmpeg,
          [
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            rawFp,
            "-vf",
            "scale='min(512,iw)':-2",
            "-q:v",
            "5",
            smallFp,
          ],
          { env: envWithFfmpeg, timeout: 8000 }
        );
        if (scRes.status === 0 && fs.existsSync(smallFp)) {
          finalFp = smallFp;
        }
      }
      const buf = await fs.promises.readFile(finalFp);
      if (buf && buf.length > 120) {
        const b64 = buf.toString("base64");
        serverFrames.push({
          shot: s.shot,
          inSec: s.in,
          outSec: s.out,
          durSec: s.dur,
          frames: s.frames,
          timeSec: Math.round(Number(s.mid || 0) * 10) / 10,
          mime: "image/jpeg",
          b64,
          dataUrl: `data:image/jpeg;base64,${b64}`,
          name: `shot_${String(s.shot).padStart(3, "0")}_at_${Number(s.mid || 0).toFixed(1)}s.jpg`,
        });
      }
    } catch (_err) {
      // ignore single frame read error
    }
  }

  const totalVideoDur = Number(dnaPayload.meta?.duration || dnaPayload.dna?.dur || 0);
  const desiredDenseFrames = Math.min(
    maxFramesToReturn,
    Math.max(8, Math.min(12, Math.ceil(totalVideoDur)))
  );
  if (totalVideoDur > 1.2 && serverFrames.length < desiredDenseFrames) {
    await fs.promises.mkdir(fdir, { recursive: true });
    const startT = Math.min(0.15, totalVideoDur * 0.05);
    const endT = Math.max(startT + 0.1, totalVideoDur - Math.min(0.18, totalVideoDur * 0.05));
    const step = desiredDenseFrames > 1 ? (endT - startT) / (desiredDenseFrames - 1) : 0;

    const denseTasks = [];
    for (let k = 0; k < desiredDenseFrames && serverFrames.length + denseTasks.length < maxFramesToReturn; k += 1) {
      const tSec = Math.round((startT + step * k) * 100) / 100;
      if (serverFrames.some((f) => Math.abs(Number(f.timeSec || 0) - tSec) < 0.28)) {
        continue;
      }
      denseTasks.push({ k, tSec });
    }

    for (let idx = 0; idx < denseTasks.length; idx += 3) {
      const batch = denseTasks.slice(idx, idx + 3);
      const extracted = await Promise.all(
        batch.map(async ({ k, tSec }) => {
          const denseName = `dense_${String(k + 1).padStart(2, "0")}_at_${tSec.toFixed(1)}s.jpg`;
          const denseFp = path.join(fdir, denseName);
          const frRes = await runProcAsync(
            bins.ffmpeg,
            [
              "-hide_banner",
              "-loglevel",
              "error",
              "-y",
              "-ss",
              tSec.toFixed(3),
              "-i",
              videoPath,
              "-frames:v",
              "1",
              "-vf",
              "scale='min(512,iw)':-2",
              "-q:v",
              "5",
              denseFp,
            ],
            { env: envWithFfmpeg, timeout: 8000 }
          );
          if (frRes.status === 0 && fs.existsSync(denseFp)) {
            try {
              const buf = await fs.promises.readFile(denseFp);
              if (buf && buf.length > 120) {
                const b64 = buf.toString("base64");
                const ownerShot = shots.find(
                  (s) => tSec >= Number(s.in || 0) && tSec <= Number(s.out || totalVideoDur)
                );
                return {
                  shot: ownerShot ? ownerShot.shot : 1,
                  inSec: ownerShot ? ownerShot.in : 0,
                  outSec: ownerShot ? ownerShot.out : Math.round(totalVideoDur * 100) / 100,
                  durSec: ownerShot ? ownerShot.dur : Math.round(totalVideoDur * 100) / 100,
                  frames: ownerShot
                    ? ownerShot.frames
                    : Math.round(totalVideoDur * (dnaPayload.meta?.fps || 30)),
                  timeSec: Math.round(tSec * 10) / 10,
                  mime: "image/jpeg",
                  b64,
                  dataUrl: `data:image/jpeg;base64,${b64}`,
                  name: denseName,
                  denseSample: true,
                };
              }
            } catch (_e) {
              // ignore
            }
          }
          return null;
        })
      );
      for (const item of extracted) {
        if (item && serverFrames.length < maxFramesToReturn) {
          serverFrames.push(item);
        }
      }
    }
    serverFrames.sort((a, b) => Number(a.timeSec || 0) - Number(b.timeSec || 0));
  }

  return {
    scanned: true,
    scanner: scannerUsed,
    meta: dnaPayload.meta || {},
    dna: dnaPayload.dna || {},
    shots,
    reportText,
    outDir,
    shotlistCsvPath: path.join(outDir, "shotlist.csv"),
    dnaJsonPath: path.join(outDir, "dna.json"),
    serverFrames,
  };
}

/**
 * Non-blocking async version of `replaceVideoAudioWithSource` so FFmpeg audio muxing
 * NEVER freezes the Node/Electron event loop or active proxy tunnels.
 */
async function replaceVideoAudioWithSourceAsync(aiVideoPath, sourceVideoPath) {
  if (!aiVideoPath || !fs.existsSync(aiVideoPath)) {
    return { ok: false, error: "Không tìm thấy file video AI vừa tạo để ghép âm thanh gốc." };
  }
  if (!sourceVideoPath || !fs.existsSync(sourceVideoPath)) {
    return { ok: false, error: "Không tìm thấy file video mẫu gốc để lấy nhạc & lời thoại." };
  }

  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg || !bins.ffprobe) {
    return {
      ok: false,
      error:
        "Máy chưa cài đặt FFmpeg/FFprobe nên chưa thể tự ghép âm thanh video mẫu gốc. Vui lòng cài FFmpeg (Windows: winget install Gyan.FFmpeg | MacBook: brew install ffmpeg).",
    };
  }

  const envWithFfmpeg = {
    ...process.env,
    PATH: bins.ffmpegDir
      ? `${bins.ffmpegDir}${path.delimiter}${process.env.PATH || ""}`
      : process.env.PATH || "",
  };

  const probeFileAsync = async (fp) => {
    const pr = await runProcAsync(
      bins.ffprobe,
      ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", fp],
      { env: envWithFfmpeg, timeout: 15000 }
    );
    if (pr.status !== 0) return null;
    try {
      const d = JSON.parse(pr.stdout || "{}");
      const vStream = (d.streams || []).find((s) => s.codec_type === "video");
      const aStream = (d.streams || []).find((s) => s.codec_type === "audio");
      const dur = Number(d.format?.duration || vStream?.duration || aStream?.duration || 0);
      return {
        duration: Number.isFinite(dur) ? dur : 0,
        hasVideo: Boolean(vStream),
        hasAudio: Boolean(aStream),
        audioCodec: aStream?.codec_name || "",
      };
    } catch (_err) {
      return null;
    }
  };

  const [aiMeta, srcMeta] = await Promise.all([
    probeFileAsync(aiVideoPath),
    probeFileAsync(sourceVideoPath),
  ]);
  if (!aiMeta || !aiMeta.hasVideo) {
    return { ok: false, error: "File video AI đầu vào không hợp lệ (không có luồng hình ảnh)." };
  }
  if (!srcMeta || !srcMeta.hasAudio) {
    return {
      ok: false,
      error: "Video mẫu gốc không có luồng âm thanh (nhạc/lời) để ghép.",
    };
  }

  const aiDur = aiMeta.duration || 0;
  const srcDur = srcMeta.duration || 0;
  const tmpOutPath = `${aiVideoPath}.mux_${Date.now()}.mp4`;

  let args = [];
  let method = "stream_copy_exact";

  if (aiDur > 0 && srcDur > 0 && aiDur < srcDur - 0.35 && srcDur / aiDur <= 1.32) {
    const ptsScale = (srcDur / aiDur).toFixed(5);
    method = "time_synced_video_with_source_audio";
    args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      aiVideoPath,
      "-i",
      sourceVideoPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-filter:v",
      `setpts=${ptsScale}*PTS`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-t",
      srcDur.toFixed(3),
      "-movflags",
      "+faststart",
      tmpOutPath,
    ];
  } else if (aiDur > 0 && srcDur > 0 && aiDur >= srcDur - 0.35) {
    method = "lossless_video_copy_exact_source_audio";
    args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      aiVideoPath,
      "-i",
      sourceVideoPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-t",
      srcDur.toFixed(3),
      "-movflags",
      "+faststart",
      tmpOutPath,
    ];
  } else {
    method = "lossless_video_copy_shortest";
    args = [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      aiVideoPath,
      "-i",
      sourceVideoPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-shortest",
      "-movflags",
      "+faststart",
      tmpOutPath,
    ];
  }

  try {
    const res = await runProcAsync(bins.ffmpeg, args, {
      env: envWithFfmpeg,
      timeout: 120000,
    });
    if (res.status !== 0 || !fs.existsSync(tmpOutPath)) {
      throw new Error((res.stderr || "FFmpeg mux failed").trim().slice(0, 260));
    }
    const st = await fs.promises.stat(tmpOutPath);
    if (!st || st.size < 4096) {
      throw new Error("File video sau khi ghép âm thanh gốc bị rỗng.");
    }
    const verifyMeta = await probeFileAsync(tmpOutPath);
    if (!verifyMeta || !verifyMeta.hasVideo || !verifyMeta.hasAudio) {
      throw new Error("Kiểm tra sau ghép thất bại: thiếu luồng hình hoặc luồng âm thanh.");
    }

    try {
      await fs.promises.rename(tmpOutPath, aiVideoPath);
    } catch (_renameErr) {
      await fs.promises.copyFile(tmpOutPath, aiVideoPath);
      try {
        await fs.promises.unlink(tmpOutPath);
      } catch (_e2) {
        // ignore
      }
    }

    const finalStat = await fs.promises.stat(aiVideoPath);
    return {
      ok: true,
      method,
      aiDurationSec: Math.round(aiDur * 100) / 100,
      sourceDurationSec: Math.round(srcDur * 100) / 100,
      outputDurationSec: Math.round((verifyMeta.duration || 0) * 100) / 100,
      size: finalStat.size,
    };
  } catch (err) {
    try {
      if (fs.existsSync(tmpOutPath)) await fs.promises.unlink(tmpOutPath);
    } catch (_e) {
      // ignore
    }
    return { ok: false, error: err.message };
  }
}

const DESKTOP_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MOBILE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const FB_CRAWLER_UA =
  "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)";

function detectSocialPlatform(rawUrl) {
  const u = String(rawUrl || "").trim().toLowerCase();
  if (/tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com/i.test(u)) return "tiktok";
  if (/facebook\.com|fb\.watch|fb\.com|fb\.gg/i.test(u)) return "facebook";
  if (/youtube\.com|youtu\.be|youtube-nocookie\.com/i.test(u)) return "youtube";
  if (/instagram\.com|instagr\.am/i.test(u)) return "instagram";
  if (
    /(?:^|\/\/|\.)(?:shopee\.(?:vn|com|sg|com\.my|co\.th|co\.id|ph|tw|com\.br|cl|com\.mx|com\.co)|shp\.ee)\b/i.test(
      u
    )
  ) {
    return "shopee";
  }
  return "direct";
}

function extractYouTubeVideoId(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return { videoId: "", isShorts: false };
  const isShorts = /\/shorts\//i.test(s);

  const patterns = [
    /youtu\.be\/([a-zA-Z0-9_-]{11})/i,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/i,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/i,
    /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/i,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/i,
    /[?&]v=([a-zA-Z0-9_-]{11})/i,
  ];
  for (const reg of patterns) {
    const m = s.match(reg);
    if (m && m[1]) {
      return { videoId: m[1], isShorts };
    }
  }
  return { videoId: "", isShorts };
}

function extractInstagramShortcode(rawUrl) {
  const s = String(rawUrl || "").trim();
  if (!s) return { shortcode: "", kind: "reel", isShareLink: false };
  if (/(?:instagram\.com|instagr\.am)\/share\//i.test(s)) {
    return { shortcode: "", kind: "reel", isShareLink: true };
  }
  const m = s.match(
    /(?:instagram\.com|instagr\.am)\/(?:(?!(?:share|stories|explore|accounts)\b)[A-Za-z0-9_.]+\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]{5,32})/i
  );
  if (m && m[2]) {
    const rawKind = String(m[1] || "reel").toLowerCase();
    return {
      shortcode: m[2],
      kind: rawKind === "reels" ? "reel" : rawKind,
      isShareLink: false,
    };
  }
  return { shortcode: "", kind: "reel", isShareLink: false };
}

function decodeEscapedUrl(raw) {
  if (!raw) return "";
  let s = String(raw).trim();
  try {
    s = s
      .replace(/\\\//g, "/")
      .replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&amp;/g, "&");
  } catch (_err) {
    // ignore
  }
  return s;
}

function decodeHtmlEntities(raw) {
  if (!raw) return "";
  return String(raw)
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function snapToSupportedDuration(durationSec) {
  const sec = Number(durationSec) || 0;
  if (sec <= 0) return "30s";
  const supported = [
    5, 6, 8, 10, 15, 20, 30, 40, 45, 50, 60, 90, 120, 180, 240, 300, 360, 420, 480, 540, 600, 720,
    900, 1200, 1500, 1800,
  ];
  let best = 30;
  let minDiff = Infinity;
  for (const s of supported) {
    const diff = Math.abs(s - sec);
    if (diff < minDiff) {
      minDiff = diff;
      best = s;
    }
  }
  return `${best}s`;
}

async function fetchVideoBuffer(videoUrl, extraHeaders = {}, timeoutMs = 45000) {
  const res = await fetch(videoUrl, {
    method: "GET",
    headers: {
      "User-Agent": DESKTOP_UA,
      Accept: "video/webm,video/ogg,video/*;q=0.9,application/ogg;q=0.7,audio/*;q=0.6,*/*;q=0.5",
      ...extraHeaders,
    },
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} khi tải stream video`);
  }
  const ctype = String(res.headers.get("content-type") || "").toLowerCase();
  if (ctype.includes("text/html")) {
    throw new Error("URL trả về trang HTML thay vì stream video MP4");
  }
  const ab = await res.arrayBuffer();
  const buf = Buffer.from(ab);
  if (buf.length < 15 * 1024) {
    throw new Error(`Dữ liệu video tải về quá nhỏ (${buf.length} bytes)`);
  }
  return buf;
}

async function fetchImageAsBase64Obj(imgUrl, timeSec = 0) {
  try {
    const res = await fetch(imgUrl, {
      method: "GET",
      headers: { "User-Agent": DESKTOP_UA },
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    const ctype = String(res.headers.get("content-type") || "image/jpeg").split(";")[0].trim();
    if (!ctype.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 2500) return null; // Skip tiny 120x90 grey placeholder thumbnails
    const b64 = buf.toString("base64");
    return {
      timeSec,
      mime: ctype,
      b64,
      dataUrl: `data:${ctype};base64,${b64}`,
    };
  } catch (_err) {
    return null;
  }
}

/**
 * Fetches YouTube caption / subtitle track (JSON3 or XML) and formats a timestamped transcript
 */
async function fetchYouTubeTranscriptFromTracks(captionTracks) {
  if (!Array.isArray(captionTracks) || !captionTracks.length) return "";
  // Prefer Vietnamese ('vi'), then English ('en'), then first available track
  const track =
    captionTracks.find((t) => /^vi/i.test(String(t.languageCode || ""))) ||
    captionTracks.find((t) => /^en/i.test(String(t.languageCode || ""))) ||
    captionTracks[0];
  if (!track || !track.baseUrl) return "";

  try {
    const json3Url = track.baseUrl.includes("fmt=")
      ? track.baseUrl.replace(/fmt=[^&]+/, "fmt=json3")
      : `${track.baseUrl}&fmt=json3`;
    const res = await fetch(json3Url, {
      headers: { "User-Agent": DESKTOP_UA },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return "";
    const text = await res.text();
    try {
      const data = JSON.parse(text);
      if (Array.isArray(data.events)) {
        const lines = [];
        for (const ev of data.events) {
          if (!Array.isArray(ev.segs)) continue;
          const phrase = ev.segs
            .map((s) => String(s.utf8 || ""))
            .join("")
            .replace(/\s+/g, " ")
            .trim();
          if (!phrase) continue;
          const sec = Math.floor(Number(ev.tStartMs || 0) / 1000);
          lines.push(`[${sec}s] ${phrase}`);
        }
        return lines.slice(0, 120).join(" | ");
      }
    } catch (_jsonErr) {
      // Fallback XML parse
      const matches = text.matchAll(/<text[^>]*start="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/gi);
      const lines = [];
      for (const m of matches) {
        const sec = Math.floor(Number(m[1] || 0));
        const phrase = decodeHtmlEntities(m[2]).replace(/\s+/g, " ").trim();
        if (phrase) lines.push(`[${sec}s] ${phrase}`);
      }
      return lines.slice(0, 120).join(" | ");
    }
  } catch (_err) {
    // ignore
  }
  return "";
}

/**
 * Fetches the 4 official scene keyframes hosted by YouTube (`maxresdefault`/`hqdefault`, `hq1`, `hq2`, `hq3`)
 */
async function fetchYouTubeServerKeyframes(videoId, durationSec = 30) {
  if (!videoId) return [];
  const dur = Math.max(4, Number(durationSec) || 30);
  const urls = [
    { url: `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`, fallback: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, t: 0.5 },
    { url: `https://i.ytimg.com/vi/${videoId}/hq1.jpg`, fallback: `https://i.ytimg.com/vi/${videoId}/1.jpg`, t: Number((dur * 0.25).toFixed(1)) },
    { url: `https://i.ytimg.com/vi/${videoId}/hq2.jpg`, fallback: `https://i.ytimg.com/vi/${videoId}/2.jpg`, t: Number((dur * 0.5).toFixed(1)) },
    { url: `https://i.ytimg.com/vi/${videoId}/hq3.jpg`, fallback: `https://i.ytimg.com/vi/${videoId}/3.jpg`, t: Number((dur * 0.75).toFixed(1)) },
  ];

  const results = await Promise.all(
    urls.map(async (item) => {
      let frame = await fetchImageAsBase64Obj(item.url, item.t);
      if (!frame && item.fallback) {
        frame = await fetchImageAsBase64Obj(item.fallback, item.t);
      }
      return frame;
    })
  );
  return results.filter(Boolean);
}

/**
 * Multi-Tier YouTube Video + Metadata + Transcript + Keyframes Downloader
 * Supports YouTube Watch, YouTube Shorts, and youtu.be links.
 */
async function resolveYouTubeVideo(targetUrl) {
  const { videoId, isShorts } = extractYouTubeVideoId(targetUrl);
  if (!videoId) {
    throw new Error("Không nhận diện được mã Video ID từ đường dẫn YouTube này");
  }

  let title = "";
  let author = "";
  let description = "";
  let durationSec = 0;
  let aspectRatio = isShorts ? "9:16" : "16:9";
  let transcript = "";
  const streamCandidates = [];

  // 1. Try YouTube Innertube Player API across ANDROID_VR, IOS, and WEB_EMBEDDED_PLAYER clients
  const innertubeClients = [
    {
      name: "ANDROID_VR",
      ua: "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip",
      clientId: "28",
      clientVersion: "1.60.19",
      clientPayload: {
        clientName: "ANDROID_VR",
        clientVersion: "1.60.19",
        deviceMake: "Oculus",
        deviceModel: "Quest 3",
        osName: "Android",
        osVersion: "12L",
        androidSdkVersion: 32,
        hl: "vi",
        gl: "VN",
      },
    },
    {
      name: "IOS",
      ua: "com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X;)",
      clientId: "5",
      clientVersion: "19.45.4",
      clientPayload: {
        clientName: "IOS",
        clientVersion: "19.45.4",
        deviceMake: "Apple",
        deviceModel: "iPhone16,2",
        osName: "iPhone",
        osVersion: "18.1.0.22B83",
        hl: "vi",
        gl: "VN",
      },
    },
    {
      name: "ANDROID",
      ua: "com.google.android.youtube/19.44.38 (Linux; U; Android 14; en_US) gzip",
      clientId: "3",
      clientVersion: "19.44.38",
      clientPayload: {
        clientName: "ANDROID",
        clientVersion: "19.44.38",
        osName: "Android",
        osVersion: "14",
        androidSdkVersion: 34,
        hl: "vi",
        gl: "VN",
      },
    },
  ];

  for (const client of innertubeClients) {
    try {
      const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": client.ua,
          "X-YouTube-Client-Name": client.clientId,
          "X-YouTube-Client-Version": client.clientVersion,
          Origin: "https://www.youtube.com",
        },
        body: JSON.stringify({
          context: { client: client.clientPayload },
          videoId,
          contentCheckOk: true,
          racyCheckOk: true,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      if (!data) continue;

      const vd = data.videoDetails || {};
      if (vd.title && !title) title = String(vd.title).trim();
      if (vd.author && !author) author = String(vd.author).trim();
      if (vd.shortDescription && !description) description = String(vd.shortDescription).trim();
      if (Number(vd.lengthSeconds) > 0 && !durationSec) {
        durationSec = Number(vd.lengthSeconds);
      }

      if (!transcript) {
        const tracks =
          data.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
        if (tracks.length > 0) {
          transcript = await fetchYouTubeTranscriptFromTracks(tracks);
        }
      }

      const sd = data.streamingData || {};
      const formats = [...(Array.isArray(sd.formats) ? sd.formats : [])];
      const adaptive = [...(Array.isArray(sd.adaptiveFormats) ? sd.adaptiveFormats : [])];

      // Check dimensions for aspectRatio
      const firstVidFmt = formats[0] || adaptive.find((f) => f.width && f.height);
      if (firstVidFmt && firstVidFmt.width && firstVidFmt.height) {
        if (firstVidFmt.height > firstVidFmt.width) {
          aspectRatio = "9:16";
        } else if (firstVidFmt.width > firstVidFmt.height) {
          aspectRatio = "16:9";
        }
      }

      // Prefer muxed MP4 formats (itag 22 = 720p, itag 18 = 360p) first
      const muxedMp4 = formats
        .filter((f) => f && f.url && /video\/mp4/i.test(String(f.mimeType || "")))
        .sort((a, b) => Number(b.height || 0) - Number(a.height || 0));

      // Then adaptive MP4 video streams (<= 720p so download is fast and under 15MB)
      const adaptiveMp4 = adaptive
        .filter(
          (f) =>
            f &&
            f.url &&
            /video\/mp4/i.test(String(f.mimeType || "")) &&
            Number(f.height || 0) <= 1080
        )
        .sort((a, b) => {
          const ha = Number(a.height || 0);
          const hb = Number(b.height || 0);
          // Prefer 720p or 480p
          const score = (h) => (h === 720 ? 100 : h === 480 ? 90 : h === 360 ? 80 : h);
          return score(hb) - score(ha);
        });

      for (const f of [...muxedMp4, ...adaptiveMp4]) {
        if (f.url && !streamCandidates.some((c) => c.url === f.url)) {
          streamCandidates.push({ url: f.url, ua: client.ua });
        }
      }

      if (streamCandidates.length > 0) break;
    } catch (_err) {
      // try next client
    }
  }

  // 2. If Innertube didn't yield metadata or streams, scrape Watch Page + oEmbed + Piped API
  if (!title || streamCandidates.length === 0) {
    try {
      const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=vi`, {
        headers: {
          "User-Agent": DESKTOP_UA,
          "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        },
        signal: AbortSignal.timeout(15000),
      });
      if (watchRes.ok) {
        const html = await watchRes.text();
        const prMatch = html.match(/ytInitialPlayerResponse\s*=\s*(\{[\s\S]*?\});\s*(?:var\s|<\/script>)/);
        if (prMatch && prMatch[1]) {
          try {
            const pr = JSON.parse(prMatch[1]);
            const vd = pr.videoDetails || {};
            if (vd.title && !title) title = String(vd.title).trim();
            if (vd.author && !author) author = String(vd.author).trim();
            if (vd.shortDescription && !description) description = String(vd.shortDescription).trim();
            if (Number(vd.lengthSeconds) > 0 && !durationSec) durationSec = Number(vd.lengthSeconds);
            if (!transcript) {
              const tracks = pr.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
              if (tracks.length > 0) {
                transcript = await fetchYouTubeTranscriptFromTracks(tracks);
              }
            }
            const sd = pr.streamingData || {};
            for (const f of [...(sd.formats || []), ...(sd.adaptiveFormats || [])]) {
              if (f && f.url && /video\/mp4/i.test(String(f.mimeType || ""))) {
                streamCandidates.push({ url: f.url, ua: DESKTOP_UA });
              }
            }
          } catch (_e) {
            // ignore
          }
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  // 3. Try Piped public instances if we still need an MP4 stream
  if (streamCandidates.length === 0) {
    const pipedInstances = [
      "https://pipedapi.kavin.rocks",
      "https://api.piped.private.coffee",
      "https://pipedapi.adminforge.de",
    ];
    for (const host of pipedInstances) {
      try {
        const res = await fetch(`${host}/streams/${videoId}`, {
          headers: { "User-Agent": DESKTOP_UA },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) continue;
        const data = await res.json().catch(() => null);
        if (!data) continue;
        if (data.title && !title) title = String(data.title).trim();
        if (data.uploader && !author) author = String(data.uploader).trim();
        if (data.description && !description) description = String(data.description).trim();
        if (Number(data.duration) > 0 && !durationSec) durationSec = Number(data.duration);
        const vStreams = Array.isArray(data.videoStreams) ? data.videoStreams : [];
        for (const vs of vStreams) {
          if (vs && vs.url && (vs.format === "MPEG_4" || /mp4/i.test(String(vs.mimeType || "")))) {
            if (!vs.videoOnly) {
              streamCandidates.unshift({ url: vs.url, ua: DESKTOP_UA });
            } else {
              streamCandidates.push({ url: vs.url, ua: DESKTOP_UA });
            }
          }
        }
        if (streamCandidates.length > 0) break;
      } catch (_err) {
        // try next
      }
    }
  }

  // 4. oEmbed fallback for title & author
  if (!title) {
    try {
      const oemRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(
          `https://www.youtube.com/watch?v=${videoId}`
        )}&format=json`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (oemRes.ok) {
        const oem = await oemRes.json().catch(() => ({}));
        if (oem.title) title = String(oem.title).trim();
        if (oem.author_name && !author) author = String(oem.author_name).trim();
      }
    } catch (_err) {
      // ignore
    }
  }

  // Try downloading the MP4 buffer from streamCandidates
  let buffer = null;
  for (const cand of streamCandidates.slice(0, 5)) {
    try {
      buffer = await fetchVideoBuffer(
        cand.url,
        {
          "User-Agent": cand.ua || DESKTOP_UA,
          Referer: "https://www.youtube.com/",
          Origin: "https://www.youtube.com",
        },
        35000
      );
      if (buffer) break;
    } catch (_err) {
      // try next candidate
    }
  }

  // Always fetch the 4 official YouTube multi-point scene keyframes as serverFrames
  // so we have guaranteed keyframes even if the video is very long or stream download is skipped
  const serverFrames = await fetchYouTubeServerKeyframes(videoId, durationSec || 30);

  if (!buffer && serverFrames.length === 0) {
    throw new Error(
      "Không thể tải video hoặc trích xuất khung hình từ link YouTube này. Vui lòng kiểm tra link YouTube công khai."
    );
  }

  return {
    buffer,
    serverFrames,
    videoId,
    title: title || `YouTube Video (${videoId})`,
    author: author || "YouTube",
    description: description ? description.slice(0, 1200) : "",
    transcript: transcript ? transcript.slice(0, 3500) : "",
    durationSec: durationSec || (isShorts ? 30 : 30),
    aspectRatio,
    platform: "youtube",
  };
}

let _tikwmPaceChain = Promise.resolve();
let _lastTikwmCallAt = 0;
const TIKWM_MIN_INTERVAL_MS = 1280;

/**
 * Serializes ONLY the lightweight metadata POST to tikwm.com/api/ (>= 1.28s apart)
 * so 16+ parallel bulk Clone workers NEVER trigger TikWM's "Free Api Limit: 1 request/second."
 * while keeping actual MP4 file downloads & scene scanning 100% parallel!
 */
function scheduleTikwmRequest(fn) {
  const run = _tikwmPaceChain.then(async () => {
    const elapsed = Date.now() - _lastTikwmCallAt;
    const waitMs = Math.max(0, TIKWM_MIN_INTERVAL_MS - elapsed);
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    _lastTikwmCallAt = Date.now();
    return fn();
  });
  _tikwmPaceChain = run.catch(() => {});
  return run;
}

/**
 * Tier 1 TikTok Downloader: TikWM public API (returns HD play URL, duration, title, cover, author)
 * Automatically paces requests (>= 1.28s) and retries rate-limit / transient errors up to 3 times.
 */
async function resolveTikTokViaTikwm(targetUrl) {
  const form = new URLSearchParams();
  form.set("url", targetUrl);
  form.set("hd", "1");

  let data = null;
  let lastApiErr = "";
  const maxAttempts = 4;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const resp = await scheduleTikwmRequest(async () => {
        const res = await fetch("https://www.tikwm.com/api/", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "User-Agent": DESKTOP_UA,
            Accept: "application/json, text/javascript, */*; q=0.01",
            Referer: "https://www.tikwm.com/",
          },
          body: form.toString(),
          signal: AbortSignal.timeout(20000),
        });
        const json = await res.json().catch(() => null);
        return { status: res.status, json };
      });

      if (resp.json && resp.json.code === 0 && resp.json.data) {
        data = resp.json;
        break;
      }
      const msg = String(resp.json?.msg || `HTTP ${resp.status}`);
      lastApiErr = msg;
      const isRateLimit =
        resp.status === 429 ||
        /1\s*request|rate\s*limit|too\s*many|frequently|busy|limit/i.test(msg);
      if (isRateLimit && attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      if (attempt < maxAttempts - 1 && (resp.status >= 500 || !resp.json)) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
      break;
    } catch (fetchErr) {
      lastApiErr = fetchErr.message || "TikWM network error";
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
        continue;
      }
    }
  }

  if (!data || data.code !== 0 || !data.data) {
    throw new Error(lastApiErr || "TikWM không phân giải được link TikTok");
  }
  const d = data.data;
  const pickUrl = (u) => {
    if (!u) return "";
    if (u.startsWith("http://") || u.startsWith("https://")) return u;
    return `https://www.tikwm.com${u.startsWith("/") ? "" : "/"}${u}`;
  };
  const candidates = [pickUrl(d.hdplay), pickUrl(d.play), pickUrl(d.wmplay)].filter(Boolean);
  if (!candidates.length) {
    throw new Error("TikWM không trả về stream MP4");
  }

  let buf = null;
  let lastErr = null;
  for (const candidate of candidates) {
    try {
      buf = await fetchVideoBuffer(candidate, { Referer: "https://www.tikwm.com/" });
      if (buf) break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!buf) {
    throw lastErr || new Error("Không tải được file MP4 từ TikWM");
  }

  const coverUrl = pickUrl(d.cover || d.origin_cover || "");
  const coverFrame = coverUrl ? await fetchImageAsBase64Obj(coverUrl, 0.5) : null;

  return {
    buffer: buf,
    serverFrames: coverFrame ? [coverFrame] : [],
    title: String(d.title || "").trim(),
    author: String(d.author?.nickname || d.author?.unique_id || "").trim(),
    description: String(d.music_info?.title ? `Nhạc nền: ${d.music_info.title}` : "").trim(),
    durationSec: Number(d.duration) || 0,
    aspectRatio: "9:16",
    coverUrl,
    platform: "tiktok",
  };
}

/**
 * Tier 3 Fallback Downloader via local yt-dlp (if installed) — zero TikWM rate limit!
 */
async function resolveVideoViaYtDlp(targetUrl, platform = "tiktok") {
  let ytDlpBin = "";
  try {
    const { findYtDlpBinary } = require("./channel-scanner");
    ytDlpBin = findYtDlpBinary();
  } catch (_e) {
    ytDlpBin = "";
  }
  if (!ytDlpBin) {
    throw new Error("Không tìm thấy yt-dlp trên máy");
  }
  const os = require("os");
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "embong-ytdlp-"));
  try {
    const outTpl = path.join(tmpDir, "video.%(ext)s");
    const res = await runProcAsync(
      ytDlpBin,
      [
        "--no-playlist",
        "--no-warnings",
        "--write-info-json",
        "-f",
        "mp4/best[ext=mp4]/best",
        "-o",
        outTpl,
        "--user-agent",
        DESKTOP_UA,
        targetUrl,
      ],
      { timeout: 45000 }
    );
    const files = await fs.promises.readdir(tmpDir);
    const vidFile = files.find((f) => /\.(mp4|mov|webm|mkv)$/i.test(f));
    if (!vidFile) {
      throw new Error((res.stderr || "yt-dlp không tải được video").trim().slice(0, 180));
    }
    const buf = await fs.promises.readFile(path.join(tmpDir, vidFile));
    if (!buf || buf.length < 15 * 1024) {
      throw new Error("File video yt-dlp tải về quá nhỏ");
    }
    let meta = {};
    const infoFile = files.find((f) => f.endsWith(".info.json"));
    if (infoFile) {
      try {
        meta = JSON.parse(fs.readFileSync(path.join(tmpDir, infoFile), "utf-8"));
      } catch (_e) {
        meta = {};
      }
    }
    const w = Number(meta.width || 0);
    const h = Number(meta.height || 0);
    const aspectRatio = w > 0 && h > 0 ? (h > w ? "9:16" : w > h ? "16:9" : "1:1") : "9:16";
    return {
      buffer: buf,
      serverFrames: [],
      title: String(meta.title || meta.description || "").replace(/\s+/g, " ").trim().slice(0, 180),
      author: String(meta.uploader || meta.channel || "").trim(),
      description: String(meta.description || "").slice(0, 500),
      durationSec: Math.round(Number(meta.duration || 0)),
      aspectRatio,
      platform,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_e) {
      // ignore cleanup error
    }
  }
}

/**
 * Tier 2 TikTok Downloader: Direct page fetch & __UNIVERSAL_DATA_FOR_REHYDRATION__ / SIGI_STATE extraction
 */
async function resolveTikTokDirectPage(targetUrl) {
  const pageRes = await fetch(targetUrl, {
    method: "GET",
    headers: {
      "User-Agent": DESKTOP_UA,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(20000),
  });
  const setCookieList =
    typeof pageRes.headers.getSetCookie === "function"
      ? pageRes.headers.getSetCookie()
      : [pageRes.headers.get("set-cookie")].filter(Boolean);
  const cookieHeader = setCookieList
    .map((c) => String(c || "").split(";")[0])
    .filter(Boolean)
    .join("; ");

  const html = await pageRes.text();
  let videoUrls = [];
  let title = "";
  let author = "";
  let durationSec = 0;

  const rehydMatch = html.match(
    /<script[^>]*id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i
  );
  if (rehydMatch && rehydMatch[1]) {
    try {
      const json = JSON.parse(rehydMatch[1]);
      const scope = json?.__DEFAULT_SCOPE__ || {};
      const detail =
        scope["webapp.video-detail"]?.itemInfo?.itemStruct ||
        scope["webapp.reflow.video.detail"]?.itemInfo?.itemStruct;
      if (detail) {
        title = String(detail.desc || "").trim();
        author = String(detail.author?.nickname || detail.author?.uniqueId || "").trim();
        durationSec = Number(detail.video?.duration) || 0;
        const v = detail.video || {};
        if (v.playAddr) videoUrls.push(v.playAddr);
        if (v.downloadAddr) videoUrls.push(v.downloadAddr);
        if (Array.isArray(v.PlayAddrStruct?.UrlList)) {
          videoUrls.push(...v.PlayAddrStruct.UrlList);
        }
        if (Array.isArray(v.bitrateInfo)) {
          for (const bi of v.bitrateInfo) {
            if (Array.isArray(bi?.PlayAddr?.UrlList)) {
              videoUrls.push(...bi.PlayAddr.UrlList);
            }
          }
        }
      }
    } catch (_err) {
      // ignore
    }
  }

  if (!videoUrls.length) {
    const playMatches = html.matchAll(/"(?:playAddr|downloadAddr)"\s*:\s*"([^"]+)"/g);
    for (const m of playMatches) {
      const decoded = decodeEscapedUrl(m[1]);
      if (decoded.startsWith("http")) videoUrls.push(decoded);
    }
  }

  if (!title) {
    const ogDesc = html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i);
    const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
    title = decodeHtmlEntities((ogDesc && ogDesc[1]) || (ogTitle && ogTitle[1]) || "");
  }

  videoUrls = Array.from(new Set(videoUrls.map(decodeEscapedUrl).filter((u) => u.startsWith("http"))));
  if (!videoUrls.length) {
    throw new Error("Không tìm thấy đường dẫn stream video trong trang TikTok");
  }

  let buf = null;
  let lastErr = null;
  for (const vUrl of videoUrls.slice(0, 4)) {
    try {
      buf = await fetchVideoBuffer(vUrl, {
        Referer: "https://www.tiktok.com/",
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      });
      if (buf) break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!buf) {
    throw lastErr || new Error("Không tải được stream MP4 trực tiếp từ TikTok");
  }

  return {
    buffer: buf,
    title,
    author,
    durationSec,
    aspectRatio: "9:16",
    platform: "tiktok",
  };
}

/**
 * Extract Facebook video stream URLs and metadata from Facebook HTML (Desktop, Mobile, or Crawler)
 */
function parseFacebookVideoFromHtml(html) {
  const candidates = [];
  const patterns = [
    /"playable_url_quality_hd"\s*:\s*"([^"]+)"/g,
    /"browser_native_hd_url"\s*:\s*"([^"]+)"/g,
    /"hd_src_no_ratelimit"\s*:\s*"([^"]+)"/g,
    /"hd_src"\s*:\s*"([^"]+)"/g,
    /"playable_url"\s*:\s*"([^"]+)"/g,
    /"browser_native_sd_url"\s*:\s*"([^"]+)"/g,
    /"sd_src_no_ratelimit"\s*:\s*"([^"]+)"/g,
    /"sd_src"\s*:\s*"([^"]+)"/g,
    /"video_url"\s*:\s*"([^"]+)"/g,
    /<meta[^>]+property="og:video:secure_url"[^>]+content="([^"]+)"/gi,
    /<meta[^>]+property="og:video:url"[^>]+content="([^"]+)"/gi,
    /<meta[^>]+property="og:video"[^>]+content="([^"]+)"/gi,
    /\/video_redirect\/\?src=([^"&']+)/gi,
  ];

  for (const regex of patterns) {
    for (const match of html.matchAll(regex)) {
      let raw = match[1] || "";
      if (!raw || raw === "null") continue;
      if (regex.source.includes("video_redirect")) {
        try {
          raw = decodeURIComponent(raw.replace(/&amp;/g, "&"));
        } catch (_err) {
          // ignore
        }
      }
      const url = decodeEscapedUrl(decodeHtmlEntities(raw));
      if (url.startsWith("http") && !candidates.includes(url)) {
        candidates.push(url);
      }
    }
  }

  for (const match of html.matchAll(/"progressive_url"\s*:\s*"([^"]+)"/g)) {
    const url = decodeEscapedUrl(match[1]);
    if (url.startsWith("http") && !candidates.includes(url)) {
      candidates.push(url);
    }
  }

  let title = "";
  const ogDesc =
    html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i) ||
    html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);
  const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
  if (ogDesc && ogDesc[1]) {
    title = decodeHtmlEntities(ogDesc[1]).trim();
  } else if (ogTitle && ogTitle[1]) {
    title = decodeHtmlEntities(ogTitle[1]).trim();
  }
  if (!title) {
    const textMatch = html.match(/"message"\s*:\s*\{\s*"text"\s*:\s*"([^"]+)"/);
    if (textMatch && textMatch[1]) {
      title = decodeEscapedUrl(textMatch[1]).trim();
    }
  }

  let durationSec = 0;
  const durMsMatch = html.match(/"playable_duration_in_ms"\s*:\s*(\d+)/);
  const durSecMatch = html.match(/"duration_in_sec"\s*:\s*(\d+)/);
  if (durMsMatch && durMsMatch[1]) {
    durationSec = Math.round(Number(durMsMatch[1]) / 1000);
  } else if (durSecMatch && durSecMatch[1]) {
    durationSec = Number(durSecMatch[1]);
  }

  return { candidates, title, durationSec };
}

/**
 * Facebook Video / Reels / Watch Downloader (Multi-User-Agent HTML + Mobile + Fallback)
 */
async function resolveFacebookVideo(targetUrl) {
  const userAgentsToTry = [
    {
      ua: DESKTOP_UA,
      urlTransform: (u) => u,
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Upgrade-Insecure-Requests": "1",
      },
    },
    {
      ua: FB_CRAWLER_UA,
      urlTransform: (u) => u,
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    },
    {
      ua: MOBILE_UA,
      urlTransform: (u) =>
        u.replace(/^https?:\/\/(?:www\.|web\.)?facebook\.com/i, "https://m.facebook.com"),
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    },
    {
      ua: MOBILE_UA,
      urlTransform: (u) =>
        u.replace(/^https?:\/\/(?:www\.|web\.|m\.)?facebook\.com/i, "https://mbasic.facebook.com"),
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    },
  ];

  let allCandidates = [];
  let bestTitle = "";
  let bestDurationSec = 0;
  let resolvedCanonicalUrl = targetUrl;

  for (const attempt of userAgentsToTry) {
    try {
      const fetchUrl = attempt.urlTransform(resolvedCanonicalUrl);
      const res = await fetch(fetchUrl, {
        method: "GET",
        headers: {
          "User-Agent": attempt.ua,
          ...attempt.headers,
        },
        redirect: "follow",
        signal: AbortSignal.timeout(18000),
      });
      if (res.url && /facebook\.com/i.test(res.url)) {
        resolvedCanonicalUrl = res.url;
      }
      const html = await res.text();
      const parsed = parseFacebookVideoFromHtml(html);
      if (parsed.title && !bestTitle) bestTitle = parsed.title;
      if (parsed.durationSec > 0 && !bestDurationSec) bestDurationSec = parsed.durationSec;
      for (const c of parsed.candidates) {
        if (!allCandidates.includes(c)) allCandidates.push(c);
      }
      if (allCandidates.length > 0) break;
    } catch (_err) {
      // try next UA
    }
  }

  if (allCandidates.length > 0) {
    for (const vUrl of allCandidates.slice(0, 5)) {
      try {
        const buf = await fetchVideoBuffer(vUrl, { Referer: "https://www.facebook.com/" });
        if (buf) {
          return {
            buffer: buf,
            title: bestTitle,
            author: "Facebook Video",
            durationSec: bestDurationSec,
            aspectRatio: /\/reel\/|\/share\/r\//i.test(targetUrl) ? "9:16" : "9:16",
            platform: "facebook",
          };
        }
      } catch (_err) {
        // try next candidate
      }
    }
  }

  throw new Error(
    "Không trích xuất được stream MP4 trực tiếp từ link Facebook này (Video có thể ở chế độ riêng tư hoặc yêu cầu đăng nhập)."
  );
}

/**
 * Extracts Instagram media streams, cover images, caption, author, duration & aspect ratio
 * from Instagram Embed HTML (`contextJSON` / `EmbeddedMediaVideo`), Web Relay JSON, or OpenGraph tags.
 */
function parseInstagramMediaNode(media, out) {
  if (!media || typeof media !== "object") return;
  const pushVideo = (raw) => {
    const u = decodeEscapedUrl(decodeHtmlEntities(String(raw || "").trim()));
    if (u.startsWith("http") && !out.candidates.includes(u)) {
      out.candidates.push(u);
    }
  };
  const pushImage = (raw) => {
    const u = decodeEscapedUrl(decodeHtmlEntities(String(raw || "").trim()));
    if (u.startsWith("http") && !out.imageUrls.includes(u)) {
      out.imageUrls.push(u);
    }
  };

  if (media.video_url) pushVideo(media.video_url);
  if (Array.isArray(media.video_versions)) {
    const sorted = [...media.video_versions].sort(
      (a, b) => Number(b?.width || 0) * Number(b?.height || 0) - Number(a?.width || 0) * Number(a?.height || 0)
    );
    for (const v of sorted) {
      if (v && v.url) pushVideo(v.url);
    }
  }
  if (media.display_url) pushImage(media.display_url);
  if (media.thumbnail_src) pushImage(media.thumbnail_src);
  if (Array.isArray(media.image_versions2?.candidates)) {
    const topImg = media.image_versions2.candidates[0];
    if (topImg && topImg.url) pushImage(topImg.url);
  }
  if (Number(media.video_duration) > 0 && !out.durationSec) {
    out.durationSec = Math.round(Number(media.video_duration));
  }
  const w = Number(media.dimensions?.width || media.original_width || 0);
  const h = Number(media.dimensions?.height || media.original_height || 0);
  if (w > 0 && h > 0 && !out.hasExactAspect) {
    out.aspectRatio = h > w ? "9:16" : w > h ? "16:9" : "1:1";
    out.hasExactAspect = true;
  }
  const ownerUser =
    media.owner?.username ||
    media.user?.username ||
    media.owner?.full_name ||
    media.user?.full_name ||
    "";
  if (ownerUser && !out.author) {
    out.author = String(ownerUser).trim();
  }
  const edgeCaption = media.edge_media_to_caption?.edges?.[0]?.node?.text;
  const directCaption = typeof media.caption === "string" ? media.caption : media.caption?.text;
  const captionTxt = String(edgeCaption || directCaption || "").trim();
  if (captionTxt && !out.title) {
    out.title = captionTxt.replace(/\s+/g, " ").trim().slice(0, 220);
    out.description = captionTxt.slice(0, 900);
  }

  // Sidecar / Carousel children
  const sidecarEdges = media.edge_sidecar_to_children?.edges;
  if (Array.isArray(sidecarEdges)) {
    for (const edge of sidecarEdges) {
      if (edge && edge.node) parseInstagramMediaNode(edge.node, out);
    }
  }
  if (Array.isArray(media.carousel_media)) {
    for (const item of media.carousel_media) {
      parseInstagramMediaNode(item, out);
    }
  }
}

function parseInstagramMediaFromHtml(html) {
  const out = {
    candidates: [],
    imageUrls: [],
    title: "",
    description: "",
    author: "",
    durationSec: 0,
    aspectRatio: "9:16",
    hasExactAspect: false,
    lsdToken: "",
  };
  if (!html) return out;

  const lsdMatch =
    html.match(/"LSD"\s*,\s*\[\]\s*,\s*\{\s*"token"\s*:\s*"([^"]+)"/) ||
    html.match(/\["LSD",\[\],\{"token":"([^"]+)"\}/) ||
    html.match(/"lsd"\s*:\s*"([^"]+)"/);
  if (lsdMatch && lsdMatch[1]) {
    out.lsdToken = lsdMatch[1];
  }

  // 1. Parse embed contextJSON ("contextJSON":"{\"context\":...}")
  for (const ctxMatch of html.matchAll(/"contextJSON"\s*:\s*("(?:\\.|[^"\\])*")/g)) {
    try {
      const innerStr = JSON.parse(ctxMatch[1]);
      const ctxObj = typeof innerStr === "string" ? JSON.parse(innerStr) : innerStr;
      const media =
        ctxObj?.gql_data?.shortcode_media ||
        ctxObj?.gql_data?.xdt_shortcode_media ||
        ctxObj?.shortcode_media ||
        ctxObj?.media ||
        null;
      if (media) parseInstagramMediaNode(media, out);
    } catch (_e) {
      // ignore malformed contextJSON block
    }
  }

  // 2. Parse Relay web_info items ("xdt_api__v1__media__shortcode__web_info":{"items":[...]})
  for (const webInfoMatch of html.matchAll(
    /"xdt_api__v1__media__shortcode__web_info"\s*:\s*\{\s*"items"\s*:\s*(\[[\s\S]*?\])\s*\}/g
  )) {
    try {
      const items = JSON.parse(webInfoMatch[1]);
      if (Array.isArray(items)) {
        for (const it of items) parseInstagramMediaNode(it, out);
      }
    } catch (_e) {
      // ignore
    }
  }

  // 3. Direct regex extraction for video URLs (embed <video>, JSON video_url, video_versions, OpenGraph)
  const videoPatterns = [
    /<video[^>]+class="[^"]*EmbeddedMediaVideo[^"]*"[^>]+src="([^"]+)"/gi,
    /<video[^>]+src="([^"]+)"/gi,
    /"video_url"\s*:\s*"([^"]+)"/g,
    /<meta[^>]+property="og:video:secure_url"[^>]+content="([^"]+)"/gi,
    /<meta[^>]+property="og:video:url"[^>]+content="([^"]+)"/gi,
    /<meta[^>]+property="og:video"[^>]+content="([^"]+)"/gi,
    /"playable_url_quality_hd"\s*:\s*"([^"]+)"/g,
    /"playable_url"\s*:\s*"([^"]+)"/g,
  ];
  for (const reg of videoPatterns) {
    for (const m of html.matchAll(reg)) {
      const raw = m[1] || "";
      if (!raw || raw === "null") continue;
      const u = decodeEscapedUrl(decodeHtmlEntities(raw));
      if (u.startsWith("http") && !out.candidates.includes(u)) {
        out.candidates.push(u);
      }
    }
  }
  for (const block of html.matchAll(/"video_versions"\s*:\s*\[([\s\S]*?)\]/g)) {
    for (const um of (block[1] || "").matchAll(/"url"\s*:\s*"([^"]+)"/g)) {
      const u = decodeEscapedUrl(decodeHtmlEntities(um[1]));
      if (u.startsWith("http") && !out.candidates.includes(u)) {
        out.candidates.push(u);
      }
    }
  }

  // 4. Direct regex extraction for cover / post images
  const imgPatterns = [
    /<img[^>]+class="[^"]*EmbeddedMediaImage[^"]*"[^>]+src="([^"]+)"/gi,
    /"display_url"\s*:\s*"([^"]+)"/g,
    /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/gi,
  ];
  for (const reg of imgPatterns) {
    for (const m of html.matchAll(reg)) {
      const u = decodeEscapedUrl(decodeHtmlEntities(m[1] || ""));
      if (u.startsWith("http") && !/static\.cdninstagram\.com\/rsrc\.php/i.test(u) && !out.imageUrls.includes(u)) {
        out.imageUrls.push(u);
      }
    }
  }

  // 5. Metadata fallbacks (duration, author, caption)
  if (!out.durationSec) {
    const durMatch = html.match(/"video_duration"\s*:\s*([\d.]+)/);
    if (durMatch && Number(durMatch[1]) > 0) {
      out.durationSec = Math.round(Number(durMatch[1]));
    }
  }
  if (!out.author) {
    const userMatch =
      html.match(/class="UsernameText"[^>]*>([^<]+)</i) ||
      html.match(/"username"\s*:\s*"([A-Za-z0-9._]{2,40})"/);
    if (userMatch && userMatch[1]) {
      out.author = decodeHtmlEntities(userMatch[1]).trim();
    }
  }
  if (!out.title) {
    const embedCap = html.match(/<div[^>]+class="Caption"[^>]*>([\s\S]*?)<\/div>/i);
    if (embedCap && embedCap[1]) {
      const stripped = decodeHtmlEntities(
        embedCap[1]
          .replace(/<a[^>]+class="CaptionUsername"[^>]*>[\s\S]*?<\/a>/gi, "")
          .replace(/<div[^>]+class="CaptionComments"[\s\S]*$/i, "")
          .replace(/<br\s*\/?>/gi, " ")
          .replace(/<[^>]+>/g, " ")
      )
        .replace(/\s+/g, " ")
        .trim();
      if (stripped) {
        out.title = stripped.slice(0, 220);
        out.description = stripped.slice(0, 900);
      }
    }
  }
  if (!out.title) {
    const ogDesc =
      html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i) ||
      html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);
    const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
    const rawMeta = decodeHtmlEntities((ogDesc && ogDesc[1]) || (ogTitle && ogTitle[1]) || "").trim();
    if (rawMeta) {
      const quoteExtract = rawMeta.match(/:\s*"([\s\S]+)"\s*\.?$/);
      const cleaned = (quoteExtract ? quoteExtract[1] : rawMeta).replace(/\s+/g, " ").trim();
      out.title = cleaned.slice(0, 220);
      if (!out.description) out.description = cleaned.slice(0, 900);
    }
  }

  return out;
}

async function queryInstagramPublicGraphql(shortcode, cookieHeader = "", lsdToken = "", csrfToken = "") {
  const out = {
    candidates: [],
    imageUrls: [],
    title: "",
    description: "",
    author: "",
    durationSec: 0,
    aspectRatio: "9:16",
    hasExactAspect: false,
  };
  if (!shortcode) return out;

  const lsd = lsdToken || "AVqbxe3J_YA";
  const docConfigs = [
    { endpoint: "https://www.instagram.com/graphql/query", docId: "8845758582119845" },
    { endpoint: "https://www.instagram.com/api/graphql", docId: "10015901848480474" },
  ];

  for (const cfg of docConfigs) {
    try {
      const form = new URLSearchParams();
      form.set("av", "0");
      form.set("__d", "www");
      form.set("__user", "0");
      form.set("__a", "1");
      form.set("__req", "3");
      form.set("lsd", lsd);
      form.set("fb_api_caller_class", "RelayModern");
      form.set("fb_api_req_friendly_name", "PolarisPostActionLoadPostQueryQuery");
      form.set(
        "variables",
        JSON.stringify({
          shortcode,
          fetch_tagged_user_count: null,
          hoisted_comment_id: null,
          hoisted_reply_id: null,
        })
      );
      form.set("server_timestamps", "true");
      form.set("doc_id", cfg.docId);

      const headers = {
        "User-Agent": DESKTOP_UA,
        Accept: "*/*",
        "Accept-Language": "en-US,en;q=0.9,vi;q=0.8",
        "Content-Type": "application/x-www-form-urlencoded",
        "X-IG-App-ID": "936619743392459",
        "X-FB-LSD": lsd,
        "X-ASBD-ID": "129477",
        "Sec-Fetch-Dest": "empty",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Site": "same-origin",
        Origin: "https://www.instagram.com",
        Referer: `https://www.instagram.com/reel/${shortcode}/`,
      };
      if (csrfToken) headers["X-CSRFToken"] = csrfToken;
      if (cookieHeader) headers.Cookie = cookieHeader;

      const res = await fetch(cfg.endpoint, {
        method: "POST",
        headers,
        body: form.toString(),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) continue;
      const rawTxt = await res.text();
      const cleanedTxt = rawTxt.replace(/^for\s*\(\s*;;\s*\)\s*;/, "").trim();
      const json = JSON.parse(cleanedTxt);
      const media =
        json?.data?.xdt_shortcode_media ||
        json?.data?.shortcode_media ||
        json?.data?.xdt_api__v1__media__shortcode__web_info?.items?.[0] ||
        null;
      if (media) {
        parseInstagramMediaNode(media, out);
        if (out.candidates.length > 0) break;
      }
    } catch (_err) {
      // try next docId
    }
  }
  return out;
}

/**
 * Instagram Reels / Video / Post / Share Downloader
 * Multi-tier public resolver:
 *   0. Share-link redirect unwrap (/share/reel/... -> /reel/<shortcode>/)
 *   1. Official public Embed Captioned endpoint (/p/<shortcode>/embed/captioned/)
 *   2. Direct Reel/Post HTML + Public Web GraphQL (PolarisPostActionLoadPostQueryQuery) + Crawler OpenGraph
 *   3. High-resolution cover/carousel serverFrames fallback when raw MP4 is IP-restricted
 */
async function resolveInstagramVideo(targetUrl) {
  let canonicalUrl = String(targetUrl || "").trim();
  let { shortcode, kind, isShareLink } = extractInstagramShortcode(canonicalUrl);
  const cookieJar = new Map();
  let lsdToken = "";

  const harvestCookies = (res) => {
    if (!res || !res.headers) return;
    const list =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : [res.headers.get("set-cookie")].filter(Boolean);
    for (const c of list) {
      const kv = String(c || "").split(";")[0];
      const eq = kv.indexOf("=");
      if (eq > 0) {
        cookieJar.set(kv.slice(0, eq).trim(), kv.slice(eq + 1).trim());
      }
    }
  };
  const buildCookieHeader = () =>
    Array.from(cookieJar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");

  // Step 0: Resolve /share/reel/... or short redirects if shortcode isn't visible in the initial URL
  if (!shortcode || isShareLink) {
    try {
      const redirRes = await fetch(canonicalUrl, {
        method: "GET",
        headers: {
          "User-Agent": FB_CRAWLER_UA,
          Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(12000),
      });
      harvestCookies(redirRes);
      if (redirRes.url) {
        canonicalUrl = redirRes.url;
        const ext = extractInstagramShortcode(canonicalUrl);
        if (ext.shortcode) {
          shortcode = ext.shortcode;
          kind = ext.kind;
        }
      }
      if (!shortcode) {
        const html0 = await redirRes.text().catch(() => "");
        const ogUrlMatch = html0.match(/<meta[^>]+property="og:url"[^>]+content="([^"]+)"/i);
        if (ogUrlMatch && ogUrlMatch[1]) {
          const ext2 = extractInstagramShortcode(ogUrlMatch[1]);
          if (ext2.shortcode) {
            shortcode = ext2.shortcode;
            kind = ext2.kind;
          }
        }
      }
    } catch (_err) {
      // continue
    }
  }

  const allCandidates = [];
  const allImageUrls = [];
  let bestTitle = "";
  let bestDesc = "";
  let bestAuthor = "";
  let bestDurationSec = 0;
  let bestAspect = "9:16";
  let hasExactAspect = false;

  const absorbParsed = (parsed) => {
    if (!parsed) return;
    if (parsed.lsdToken && !lsdToken) lsdToken = parsed.lsdToken;
    if (parsed.title && !bestTitle) bestTitle = parsed.title;
    if (parsed.description && !bestDesc) bestDesc = parsed.description;
    if (parsed.author && !bestAuthor) bestAuthor = parsed.author;
    if (parsed.durationSec > 0 && !bestDurationSec) bestDurationSec = parsed.durationSec;
    if (parsed.hasExactAspect && !hasExactAspect) {
      bestAspect = parsed.aspectRatio;
      hasExactAspect = true;
    }
    for (const u of parsed.candidates || []) {
      if (u && !allCandidates.includes(u)) allCandidates.push(u);
    }
    for (const img of parsed.imageUrls || []) {
      if (img && !allImageUrls.includes(img)) allImageUrls.push(img);
    }
  };

  // Tier 1: Official Instagram Public Embed Pages (/p/<shortcode>/embed/captioned/ & /reel/<shortcode>/embed/captioned/)
  if (shortcode) {
    const embedUrls = [
      `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
      `https://www.instagram.com/reel/${shortcode}/embed/captioned/`,
    ];
    for (const embUrl of embedUrls) {
      try {
        const res = await fetch(embUrl, {
          method: "GET",
          headers: {
            "User-Agent": DESKTOP_UA,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,vi;q=0.8",
            Referer: "https://www.instagram.com/",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(16000),
        });
        harvestCookies(res);
        const html = await res.text();
        absorbParsed(parseInstagramMediaFromHtml(html));
        if (allCandidates.length > 0) break;
      } catch (_err) {
        // try next embed URL
      }
    }
  }

  // Tier 2: Direct page fetch (Desktop + Crawler OpenGraph) & Public GraphQL query
  if (allCandidates.length === 0) {
    const directPageUrl = shortcode
      ? `https://www.instagram.com/${kind || "reel"}/${shortcode}/`
      : canonicalUrl;
    for (const ua of [DESKTOP_UA, FB_CRAWLER_UA]) {
      try {
        const res = await fetch(directPageUrl, {
          method: "GET",
          headers: {
            "User-Agent": ua,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,vi;q=0.8",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(16000),
        });
        harvestCookies(res);
        const html = await res.text();
        absorbParsed(parseInstagramMediaFromHtml(html));
        if (allCandidates.length > 0) break;
      } catch (_err) {
        // try next UA
      }
    }

    if (allCandidates.length === 0 && shortcode) {
      const gqlParsed = await queryInstagramPublicGraphql(
        shortcode,
        buildCookieHeader(),
        lsdToken,
        cookieJar.get("csrftoken") || ""
      );
      absorbParsed(gqlParsed);
    }
  }

  // Download MP4 buffer from candidate stream URLs
  let buffer = null;
  for (const vUrl of allCandidates.slice(0, 5)) {
    try {
      buffer = await fetchVideoBuffer(vUrl, {
        Referer: "https://www.instagram.com/",
        Origin: "https://www.instagram.com",
      });
      if (buffer) break;
    } catch (_err) {
      // try next candidate
    }
  }

  // Fetch cover / carousel images as serverFrames (used immediately if raw MP4 is restricted, or as backup cover)
  const serverFrames = [];
  const maxFallbackImgs = buffer ? 1 : 6;
  for (let i = 0; i < Math.min(maxFallbackImgs, allImageUrls.length); i += 1) {
    const frameObj = await fetchImageAsBase64Obj(allImageUrls[i], i * 3);
    if (frameObj) serverFrames.push(frameObj);
  }

  if (!buffer && serverFrames.length === 0) {
    throw new Error(
      "Không trích xuất được stream MP4 trực tiếp từ link Instagram này (Reel/Bài viết có thể ở chế độ riêng tư hoặc bị giới hạn IP)."
    );
  }

  return {
    buffer,
    serverFrames,
    shortcode,
    title: bestTitle || (shortcode ? `Instagram Reel (${shortcode})` : "Instagram Reel"),
    author: bestAuthor || "Instagram",
    description: bestDesc || "",
    durationSec: bestDurationSec || 20,
    aspectRatio: bestAspect || "9:16",
    platform: "instagram",
  };
}

/**
 * Unwraps Shopee `universal-link?redir=...` or nested deep-link redirect query parameters
 * to reveal the direct Shopee Video (`sv.shopee.vn/share-video/...`) or Product (`...-i.shop.item`) URL.
 */
function unwrapShopeeUrl(rawUrl) {
  let cur = String(rawUrl || "").trim();
  for (let depth = 0; depth < 4; depth += 1) {
    try {
      const parsed = new URL(cur);
      const redir =
        parsed.searchParams.get("redir") ||
        parsed.searchParams.get("redirect") ||
        parsed.searchParams.get("url") ||
        parsed.searchParams.get("target") ||
        parsed.searchParams.get("af_web_dp") ||
        parsed.searchParams.get("af_dp") ||
        "";
      if (!redir) break;
      let next = String(redir).trim();
      if (/^shopee[a-z]*:\/\//i.test(next)) {
        // Convert app scheme e.g. shopeevn://reactPath?...&path=... if embedded http url exists
        const innerHttp = next.match(/https?%3A%2F%2F[^\s&]+/i);
        if (innerHttp) {
          next = decodeURIComponent(innerHttp[0]);
        } else {
          break;
        }
      }
      if (/^https?:\/\//i.test(next) && next !== cur) {
        cur = next;
        continue;
      }
      break;
    } catch (_err) {
      break;
    }
  }
  return cur;
}

/**
 * Shopee Video CDN watermarked files carry a transcode suffix `.1600<digits>.mp4`
 * (e.g. `.../vn-11110103-6ke16-lvxyz.16000051715000000.mp4`).
 * Stripping `.1600<digits>` yields the clean, unwatermarked original MP4 on Shopee VOD CDN.
 */
function stripShopeeWatermarkUrl(videoUrl) {
  const originalUrl = String(videoUrl || "").trim();
  if (!originalUrl) {
    return { cleanUrl: "", originalUrl: "", changed: false };
  }
  const cleanUrl = originalUrl.replace(/\.1600\d{3,24}(?=\.mp4(?:[?#]|$))/i, "");
  return {
    cleanUrl,
    originalUrl,
    changed: cleanUrl !== originalUrl,
  };
}

function extractShopeeProductIds(rawUrl) {
  const s = unwrapShopeeUrl(rawUrl);
  if (!s) return { shopId: "", itemId: "", origin: "https://shopee.vn" };
  let origin = "https://shopee.vn";
  try {
    const u = new URL(s);
    if (/shopee\.[a-z.]+$/i.test(u.hostname)) {
      origin = `${u.protocol}//${u.hostname.replace(/^(?:sv|video|live|s|m)\./i, "")}`;
    }
  } catch (_e) {
    // default shopee.vn
  }

  const patterns = [
    /-i\.(\d{4,20})\.(\d{5,24})(?:[/?#]|$)/i,
    /\/product\/(\d{4,20})\/(\d{5,24})(?:[/?#]|$)/i,
    /\/opaanlp\/(\d{4,20})\/(\d{5,24})(?:[/?#]|$)/i,
  ];
  for (const reg of patterns) {
    const m = s.match(reg);
    if (m && m[1] && m[2]) {
      return { shopId: m[1], itemId: m[2], origin };
    }
  }
  try {
    const u = new URL(s);
    const shopId = u.searchParams.get("shopid") || u.searchParams.get("shop_id") || "";
    const itemId = u.searchParams.get("itemid") || u.searchParams.get("item_id") || "";
    if (/^\d{4,20}$/.test(shopId) && /^\d{5,24}$/.test(itemId)) {
      return { shopId, itemId, origin };
    }
  } catch (_e) {
    // ignore
  }
  return { shopId: "", itemId: "", origin };
}

function normalizeShopeeImageUrl(rawImg) {
  const s = decodeEscapedUrl(decodeHtmlEntities(String(rawImg || "").trim()));
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) {
    if (/\.(?:svg|ico|gif)(?:[?#]|$)/i.test(s) || /shopee-pcmall-live|deo\.shopeemobile\.com/i.test(s)) {
      return "";
    }
    return s;
  }
  if (/^(?:[a-z]{2}-)?[0-9a-zA-Z_-]{18,80}$/.test(s) && !s.includes(".")) {
    return `https://down-vn.img.susercontent.com/file/${s}`;
  }
  return "";
}

/**
 * Extracts Shopee Video / Shopee Product Video MP4 streams (prioritizing clean no-watermark VOD URLs),
 * cover/product images, caption/title, shop/author, duration, and aspect ratio from HTML or JSON text.
 */
function parseShopeeMediaFromHtml(html) {
  const out = {
    candidates: [],
    imageUrls: [],
    title: "",
    description: "",
    author: "",
    durationSec: 0,
    aspectRatio: "9:16",
    hasExactAspect: false,
  };
  if (!html) return out;

  const rawVideos = [];
  const pushVideoCandidate = (raw) => {
    let u = decodeEscapedUrl(decodeHtmlEntities(String(raw || "").trim()));
    if (!u || u === "null" || u === "undefined") return;
    if (u.startsWith("//")) u = `https:${u}`;
    if (!/^https?:\/\//i.test(u)) return;
    if (/\.(?:js|css|json|png|jpg|jpeg|webp|svg|ico)(?:[?#]|$)/i.test(u)) return;
    if (!rawVideos.includes(u)) rawVideos.push(u);
  };
  const pushImageCandidate = (raw) => {
    const u = normalizeShopeeImageUrl(raw);
    if (u && !out.imageUrls.includes(u)) {
      out.imageUrls.push(u);
    }
  };
  const considerDuration = (val) => {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0 || out.durationSec > 0) return;
    // Shopee Video APIs often report duration in milliseconds (e.g. 15420 = 15.4s)
    const sec = n > 600 ? Math.round(n / 1000) : Math.round(n);
    if (sec >= 2 && sec <= 1800) {
      out.durationSec = sec;
    }
  };

  const walkNode = (node, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 14) return;
    if (Array.isArray(node)) {
      for (let i = 0; i < Math.min(node.length, 40); i += 1) {
        walkNode(node[i], depth + 1);
      }
      return;
    }

    for (const key of [
      "default_format",
      "video",
      "videoInfo",
      "video_info",
      "post",
      "shareVideo",
      "item",
      "data",
    ]) {
      if (node[key] && typeof node[key] === "object") {
        walkNode(node[key], depth + 1);
      }
    }

    for (const vKey of [
      "video_url",
      "videoUrl",
      "play_url",
      "playUrl",
      "mp4_url",
      "mp4Url",
      "no_watermark_url",
      "watermark_video_url",
      "watermarkVideoUrl",
      "defn_url",
    ]) {
      if (typeof node[vKey] === "string") {
        pushVideoCandidate(node[vKey]);
      }
    }
    if (typeof node.url === "string" && /\.mp4(?:[?#]|$)|vod\.susercontent\.com|cvf\.shopee/i.test(node.url)) {
      pushVideoCandidate(node.url);
    }

    if (Array.isArray(node.formats)) {
      const sorted = [...node.formats].sort(
        (a, b) =>
          Number(b?.width || 0) * Number(b?.height || 0) -
          Number(a?.width || 0) * Number(a?.height || 0)
      );
      for (const fmt of sorted) {
        if (fmt && fmt.url) pushVideoCandidate(fmt.url);
      }
    }
    if (Array.isArray(node.video_info_list)) {
      for (const vi of node.video_info_list) {
        if (vi?.default_format?.url) pushVideoCandidate(vi.default_format.url);
        walkNode(vi, depth + 1);
      }
    }

    for (const imgKey of ["cover", "cover_url", "coverUrl", "cover_image", "thumb_url", "thumbUrl", "image"]) {
      if (typeof node[imgKey] === "string") {
        pushImageCandidate(node[imgKey]);
      }
    }
    if (Array.isArray(node.images)) {
      for (const img of node.images.slice(0, 10)) {
        if (typeof img === "string") pushImageCandidate(img);
      }
    }

    considerDuration(node.duration ?? node.duration_ms ?? node.durationMs ?? node.video_duration);

    const w = Number(node.width || node.video_width || 0);
    const h = Number(node.height || node.video_height || 0);
    if (w > 80 && h > 80 && !out.hasExactAspect) {
      out.aspectRatio = h > w ? "9:16" : w > h ? "16:9" : "1:1";
      out.hasExactAspect = true;
    }

    if (!out.title) {
      const candTitle = node.caption || node.title || node.name || "";
      if (typeof candTitle === "string" && candTitle.trim().length >= 3) {
        const cleaned = candTitle.replace(/\s+/g, " ").trim();
        if (!/^shopee\b/i.test(cleaned) || cleaned.length > 18) {
          out.title = cleaned.slice(0, 220);
          if (!out.description) out.description = cleaned.slice(0, 900);
        }
      }
    }
    if (!out.author) {
      const candAuthor =
        node.shop_name ||
        node.shopName ||
        node.nickname ||
        node.username ||
        node.author_name ||
        node.user?.nickname ||
        node.user?.username ||
        "";
      if (typeof candAuthor === "string" && candAuthor.trim().length >= 2) {
        out.author = candAuthor.trim().slice(0, 80);
      }
    }

    for (const [k, v] of Object.entries(node)) {
      if (
        v &&
        typeof v === "object" &&
        ![
          "default_format",
          "video",
          "videoInfo",
          "video_info",
          "post",
          "shareVideo",
          "item",
          "data",
          "formats",
          "video_info_list",
          "images",
        ].includes(k)
      ) {
        walkNode(v, depth + 1);
      }
    }
  };

  // 1. If input itself is raw JSON (e.g. from Shopee API response), parse directly
  const trimmed = String(html).trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      walkNode(JSON.parse(trimmed));
    } catch (_e) {
      // fall through to regex parsing
    }
  }

  // 2. Parse <script id="__NEXT_DATA__"> and <script type="application/ld+json">
  for (const m of html.matchAll(
    /<script[^>]+(?:id="__NEXT_DATA__"|type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/gi
  )) {
    try {
      walkNode(JSON.parse(m[1].trim()));
    } catch (_e) {
      // ignore malformed script JSON
    }
  }

  // 3. Parse window.__INITIAL_STATE__ / __PRELOADED_STATE__
  for (const m of html.matchAll(
    /window\.__(?:INITIAL_STATE|PRELOADED_STATE|SSR_DATA)__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/gi
  )) {
    try {
      walkNode(JSON.parse(m[1]));
    } catch (_e) {
      // ignore
    }
  }

  // 4. Direct regex scan for Shopee VOD / CDN MP4 streams & OpenGraph video tags
  const directMp4Patterns = [
    /https?:(?:\/\/|\\\/\\\/)[a-z0-9.-]*vod\.susercontent\.com(?:\/|\\\/)[^\s"'<>\\]+?\.mp4(?:\?[^\s"'<>\\]*)?/gi,
    /https?:(?:\/\/|\\\/\\\/)[a-z0-9.-]*susercontent\.com(?:\/|\\\/)[^\s"'<>\\]+?\.mp4(?:\?[^\s"'<>\\]*)?/gi,
    /https?:(?:\/\/|\\\/\\\/)cvf\.shopee\.[a-z.]+(?:\/|\\\/)file(?:\/|\\\/)[^\s"'<>\\]+/gi,
  ];
  for (const reg of directMp4Patterns) {
    for (const m of html.matchAll(reg)) {
      pushVideoCandidate(m[0]);
    }
  }
  const attrVideoPatterns = [
    /<video[^>]+src="([^"]+)"/gi,
    /<source[^>]+src="([^"]+\.mp4[^"]*)"/gi,
    /<meta[^>]+property="og:video:secure_url"[^>]+content="([^"]+)"/gi,
    /<meta[^>]+property="og:video:url"[^>]+content="([^"]+)"/gi,
    /<meta[^>]+property="og:video"[^>]+content="([^"]+)"/gi,
    /"(?:video_url|play_url|watermark_video_url|mp4_url)"\s*:\s*"([^"]+)"/gi,
  ];
  for (const reg of attrVideoPatterns) {
    for (const m of html.matchAll(reg)) {
      pushVideoCandidate(m[1]);
    }
  }

  // 5. Direct regex scan for OpenGraph & Shopee CDN images + metadata fallbacks
  for (const m of html.matchAll(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/gi)) {
    pushImageCandidate(m[1]);
  }
  for (const m of html.matchAll(
    /https?:(?:\/\/|\\\/\\\/)(?:down-[a-z0-9-]+\.img\.susercontent\.com|cf\.shopee\.[a-z.]+)(?:\/|\\\/)file(?:\/|\\\/)[a-zA-Z0-9_-]{18,90}/gi
  )) {
    pushImageCandidate(m[0]);
  }

  if (!out.durationSec) {
    const durM = html.match(/"(?:duration|duration_ms|video_duration)"\s*:\s*(\d+)/i);
    if (durM && durM[1]) considerDuration(durM[1]);
  }

  if (!out.title) {
    const ogTitle = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
    const ogDesc =
      html.match(/<meta[^>]+property="og:description"[^>]+content="([^"]+)"/i) ||
      html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);
    const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const rawMeta = decodeHtmlEntities(
      (ogTitle && ogTitle[1]) || (ogDesc && ogDesc[1]) || (titleTag && titleTag[1]) || ""
    )
      .replace(/\s*\|\s*Shopee[^|]*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    if (rawMeta) {
      out.title = rawMeta.slice(0, 220);
      if (!out.description) out.description = rawMeta.slice(0, 900);
    }
  }

  // Build final prioritized candidate list: clean NO-WATERMARK MP4 first, original URL second!
  for (const rawVid of rawVideos) {
    const { cleanUrl, originalUrl, changed } = stripShopeeWatermarkUrl(rawVid);
    if (changed && cleanUrl && !out.candidates.includes(cleanUrl)) {
      out.candidates.push(cleanUrl);
    }
    if (originalUrl && !out.candidates.includes(originalUrl)) {
      out.candidates.push(originalUrl);
    }
  }

  return out;
}

function findLocalChromeForSniffer(customBin = "") {
  if (customBin && fs.existsSync(customBin)) return customBin;
  const homeDir = process.env.HOME || process.env.USERPROFILE || "";
  const candidates = [
    process.env.CHROME_BIN,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    homeDir ? path.join(homeDir, "Applications/Google Chrome.app/Contents/MacOS/Google Chrome") : "",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch (_e) {
      // ignore
    }
  }
  return "";
}

function allocateEphemeralPort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = addr && typeof addr === "object" ? addr.port : 0;
      srv.close(() => (port ? resolve(port) : reject(new Error("No free port"))));
    });
    srv.on("error", reject);
  });
}

/**
 * Ephemeral headless Chrome sniffer for SPA-rendered Shopee Video / Product pages.
 * Passively captures public `.mp4` / `vod.susercontent.com` network URLs and rendered `<video>` tags,
 * never interacts with any CAPTCHA/verification gate, and immediately terminates & deletes its temp profile in `finally`.
 */
async function resolveShopeeViaHeadlessChrome(targetUrl, chromeBinaryHint = "") {
  const chromeBin = findLocalChromeForSniffer(chromeBinaryHint);
  if (!chromeBin) return null;

  let CDPClient = null;
  let getTargets = null;
  try {
    ({ CDPClient, getTargets } = require("./cdp"));
  } catch (_e) {
    return null;
  }

  const port = await allocateEphemeralPort().catch(() => 0);
  if (!port) return null;

  const tmpProfile = await fs.promises
    .mkdtemp(path.join(os.tmpdir(), "embong-shp-"))
    .catch(() => "");
  if (!tmpProfile) return null;

  let proc = null;
  let client = null;
  const combinedOut = {
    candidates: [],
    imageUrls: [],
    title: "",
    description: "",
    author: "",
    durationSec: 0,
    aspectRatio: "9:16",
    hasExactAspect: false,
  };

  const mergeParsed = (parsed) => {
    if (!parsed) return;
    if (parsed.title && !combinedOut.title) combinedOut.title = parsed.title;
    if (parsed.description && !combinedOut.description) combinedOut.description = parsed.description;
    if (parsed.author && !combinedOut.author) combinedOut.author = parsed.author;
    if (parsed.durationSec > 0 && !combinedOut.durationSec) combinedOut.durationSec = parsed.durationSec;
    if (parsed.hasExactAspect && !combinedOut.hasExactAspect) {
      combinedOut.aspectRatio = parsed.aspectRatio;
      combinedOut.hasExactAspect = true;
    }
    for (const c of parsed.candidates || []) {
      if (c && !combinedOut.candidates.includes(c)) combinedOut.candidates.push(c);
    }
    for (const img of parsed.imageUrls || []) {
      if (img && !combinedOut.imageUrls.includes(img)) combinedOut.imageUrls.push(img);
    }
  };

  try {
    proc = spawn(
      chromeBin,
      [
        "--headless=new",
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${tmpProfile}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--mute-audio",
        "--disable-extensions",
        "--disable-sync",
        "--disable-background-networking",
        "--renderer-process-limit=1",
        `--user-agent=${MOBILE_UA}`,
        "about:blank",
      ],
      { windowsHide: true, stdio: "ignore" }
    );

    let pageWs = "";
    for (let i = 0; i < 20; i += 1) {
      await new Promise((r) => setTimeout(r, 200));
      const targets = await getTargets("127.0.0.1", port).catch(() => []);
      const page = (targets || []).find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) {
        pageWs = page.webSocketDebuggerUrl;
        break;
      }
    }
    if (!pageWs) return null;

    client = new CDPClient(pageWs);
    await client.connect(5000);
    await client.send("Network.enable", {}, 4000).catch(() => {});
    await client.send("Page.enable", {}, 4000).catch(() => {});

    const jsonReqIds = [];
    const considerNetUrl = (u) => {
      if (!u || typeof u !== "string") return;
      if (/\.mp4(?:[?#]|$)|vod\.susercontent\.com\/.*mms|cvf\.shopee/i.test(u)) {
        mergeParsed(parseShopeeMediaFromHtml(u));
      }
    };

    client.on("Network.requestWillBeSent", (params) => {
      considerNetUrl(params?.request?.url || "");
    });
    client.on("Network.responseReceived", (params) => {
      const u = String(params?.response?.url || "");
      const mime = String(params?.response?.mimeType || "").toLowerCase();
      considerNetUrl(u);
      if (
        (mime.includes("json") || /share-video|video|item\/get|get_ratings|feed/i.test(u)) &&
        params?.requestId &&
        jsonReqIds.length < 18
      ) {
        jsonReqIds.push(params.requestId);
      }
    });

    await client.send("Page.navigate", { url: targetUrl }, 8000).catch(() => {});

    const started = Date.now();
    while (Date.now() - started < 8500) {
      await new Promise((r) => setTimeout(r, 650));
      while (jsonReqIds.length > 0) {
        const rid = jsonReqIds.shift();
        const bodyObj = await client
          .send("Network.getResponseBody", { requestId: rid }, 1800)
          .catch(() => null);
        if (bodyObj && bodyObj.body) {
          const text = bodyObj.base64Encoded
            ? Buffer.from(bodyObj.body, "base64").toString("utf-8")
            : String(bodyObj.body);
          mergeParsed(parseShopeeMediaFromHtml(text));
        }
      }
      const domHtml = await client
        .evaluate(
          `(() => {
            const vids = Array.from(document.querySelectorAll('video, video source')).map(e => e.currentSrc || e.src || '').filter(Boolean);
            return JSON.stringify({ vids, title: document.title || '', html: document.documentElement ? document.documentElement.innerHTML.slice(0, 260000) : '' });
          })()`,
          false,
          2500
        )
        .catch(() => "");
      if (domHtml) {
        try {
          const snap = JSON.parse(domHtml);
          for (const v of snap.vids || []) considerNetUrl(v);
          if (snap.html) mergeParsed(parseShopeeMediaFromHtml(snap.html));
        } catch (_e) {
          // ignore
        }
      }
      if (combinedOut.candidates.length > 0) break;
    }
  } catch (_err) {
    // ignore sniffer error
  } finally {
    if (client) {
      await client.close().catch(() => {});
    }
    if (proc) {
      try {
        proc.kill("SIGKILL");
      } catch (_e) {
        // ignore
      }
    }
    setTimeout(() => {
      fs.promises.rm(tmpProfile, { recursive: true, force: true }).catch(() => {});
    }, 600);
  }

  return combinedOut;
}

/**
 * Multi-tier Shopee Video & Shopee Product Video Resolver:
 *   0. Unwrap `universal-link?redir=...` & follow short links (`vn.shp.ee`, `shp.ee`, `s.shopee.vn`, `sv.shopee.vn`)
 *   1. Direct HTML / `__NEXT_DATA__` / OpenGraph extraction across Mobile, Crawler & Desktop UAs (no-watermark VOD MP4 first)
 *   2. Shopee public item & video-review API lookup when product IDs (`shopId`, `itemId`) are present
 *   3. Ephemeral `--headless=new` Chrome network & DOM sniffer fallback for SPA-rendered Shopee Video pages
 */
async function resolveShopeeVideo(targetUrl, options = {}) {
  let canonicalUrl = unwrapShopeeUrl(targetUrl);
  const allCandidates = [];
  const allImageUrls = [];
  let bestTitle = "";
  let bestDesc = "";
  let bestAuthor = "";
  let bestDurationSec = 0;
  let bestAspect = "9:16";
  let hasExactAspect = false;

  const absorbParsed = (parsed) => {
    if (!parsed) return;
    if (parsed.title && !bestTitle) bestTitle = parsed.title;
    if (parsed.description && !bestDesc) bestDesc = parsed.description;
    if (parsed.author && !bestAuthor) bestAuthor = parsed.author;
    if (parsed.durationSec > 0 && !bestDurationSec) bestDurationSec = parsed.durationSec;
    if (parsed.hasExactAspect && !hasExactAspect) {
      bestAspect = parsed.aspectRatio;
      hasExactAspect = true;
    }
    for (const u of parsed.candidates || []) {
      if (u && !allCandidates.includes(u)) allCandidates.push(u);
    }
    for (const img of parsed.imageUrls || []) {
      if (img && !allImageUrls.includes(img)) allImageUrls.push(img);
    }
  };

  // Tier 1: Follow redirects & parse HTML across Crawler (OpenGraph), Mobile, and Desktop User-Agents
  const uaProfiles = [
    {
      ua: FB_CRAWLER_UA,
      headers: {
        Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8",
      },
    },
    {
      ua: MOBILE_UA,
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8",
      },
    },
    {
      ua: DESKTOP_UA,
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8",
      },
    },
  ];

  for (const prof of uaProfiles) {
    try {
      const res = await fetch(canonicalUrl, {
        method: "GET",
        headers: {
          "User-Agent": prof.ua,
          ...prof.headers,
        },
        redirect: "follow",
        signal: AbortSignal.timeout(14000),
      });
      if (res.url) {
        const unwrapped = unwrapShopeeUrl(res.url);
        if (unwrapped && /^https?:\/\//i.test(unwrapped) && unwrapped !== canonicalUrl) {
          const prevUrl = canonicalUrl;
          canonicalUrl = unwrapped;
          // If res.url was a universal-link wrapper, immediately fetch the unwrapped real target too!
          if (/universal-link/i.test(res.url) && unwrapped !== prevUrl) {
            const innerRes = await fetch(canonicalUrl, {
              method: "GET",
              headers: { "User-Agent": prof.ua, ...prof.headers },
              redirect: "follow",
              signal: AbortSignal.timeout(14000),
            }).catch(() => null);
            if (innerRes) {
              if (innerRes.url) canonicalUrl = unwrapShopeeUrl(innerRes.url) || canonicalUrl;
              const innerHtml = await innerRes.text().catch(() => "");
              absorbParsed(parseShopeeMediaFromHtml(innerHtml));
            }
          }
        }
      }
      const html = await res.text().catch(() => "");
      absorbParsed(parseShopeeMediaFromHtml(html));
      const ogUrl = html.match(/<meta[^>]+property="og:url"[^>]+content="([^"]+)"/i);
      if (ogUrl && ogUrl[1]) {
        const candUrl = unwrapShopeeUrl(decodeHtmlEntities(ogUrl[1]));
        if (/^https?:\/\//i.test(candUrl) && /shopee|shp\.ee/i.test(candUrl)) {
          canonicalUrl = candUrl;
        }
      }
      if (allCandidates.length > 0) break;
    } catch (_err) {
      // try next UA
    }
  }

  // Tier 2: Product Video & Buyer Video-Reviews API when URL contains Shopee shopId + itemId
  const { shopId, itemId, origin } = extractShopeeProductIds(canonicalUrl);
  if (allCandidates.length === 0 && shopId && itemId) {
    const apiUrls = [
      `${origin}/api/v4/item/get?itemid=${itemId}&shopid=${shopId}`,
      `${origin}/api/v2/item/get_ratings?itemid=${itemId}&shopid=${shopId}&filter=3&flag=1&limit=6&offset=0&type=0`,
    ];
    for (const apiUrl of apiUrls) {
      try {
        const res = await fetch(apiUrl, {
          method: "GET",
          headers: {
            "User-Agent": MOBILE_UA,
            Accept: "application/json, text/plain, */*",
            "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8",
            Referer: canonicalUrl,
            "X-Requested-With": "XMLHttpRequest",
            "X-API-SOURCE": "rweb",
          },
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) continue;
        const txt = await res.text();
        absorbParsed(parseShopeeMediaFromHtml(txt));
        if (allCandidates.length > 0) break;
      } catch (_err) {
        // try next API
      }
    }
  }

  // Tier 3: Ephemeral headless Chrome network/DOM sniffer when Shopee serves a client-rendered SPA shell
  if (allCandidates.length === 0 && options.allowHeadlessFallback !== false) {
    const chromeHint = options.engine?.chromeBinary || "";
    const sniffed = await resolveShopeeViaHeadlessChrome(canonicalUrl, chromeHint);
    absorbParsed(sniffed);
  }

  // Download MP4 buffer (no-watermark VOD URL is already placed ahead of watermarked URL!)
  let buffer = null;
  for (const vUrl of allCandidates.slice(0, 6)) {
    try {
      buffer = await fetchVideoBuffer(
        vUrl,
        {
          Referer: `${origin || "https://shopee.vn"}/`,
          Origin: origin || "https://shopee.vn",
        },
        35000
      );
      if (buffer) break;
    } catch (_err) {
      // try next candidate (e.g. fallback from stripped no-watermark URL to original URL)
    }
  }

  // Fetch cover / product gallery images as serverFrames
  const serverFrames = [];
  const maxFallbackImgs = buffer ? 2 : 8;
  for (let i = 0; i < Math.min(maxFallbackImgs, allImageUrls.length); i += 1) {
    const frameObj = await fetchImageAsBase64Obj(allImageUrls[i], i * 2.5);
    if (frameObj) serverFrames.push(frameObj);
  }

  if (!buffer && serverFrames.length === 0) {
    throw new Error(
      "Không trích xuất được video hoặc ảnh sản phẩm từ link Shopee này (Link có thể đã hết hạn hoặc yêu cầu xác minh đăng nhập)."
    );
  }

  return {
    buffer,
    serverFrames,
    shopId,
    itemId,
    title: bestTitle || (itemId ? `Shopee Video (${itemId})` : "Shopee Video"),
    author: bestAuthor || "Shopee Video",
    description: bestDesc || "",
    durationSec: bestDurationSec || 20,
    aspectRatio: bestAspect || "9:16",
    platform: "shopee",
  };
}

/**
 * Downloads a TikTok, Facebook, YouTube (Shorts / Watch / youtu.be), Instagram (Reel / Post / TV), Shopee (Shopee Video / Sản phẩm), or direct video URL
 * in the background and saves it to `destDir` (temporary clone cache — NEVER the user's media library).
 */
async function downloadSocialVideo(rawUrl, destDir, options = {}) {
  const cleanUrl = String(rawUrl || "").trim();
  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
    throw new Error(
      "Vui lòng nhập đường dẫn (URL) video TikTok, Facebook, YouTube, Instagram hoặc Shopee hợp lệ (bắt đầu bằng http:// hoặc https://)"
    );
  }

  await fs.promises.mkdir(destDir, { recursive: true });
  const platform = detectSocialPlatform(cleanUrl);
  let resolved = null;
  const errors = [];

  if (platform === "tiktok") {
    try {
      resolved = await resolveTikTokViaTikwm(cleanUrl);
    } catch (err1) {
      errors.push(`TikWM: ${err1.message}`);
      try {
        resolved = await resolveTikTokDirectPage(cleanUrl);
      } catch (err2) {
        errors.push(`TikTokDirect: ${err2.message}`);
        try {
          resolved = await resolveVideoViaYtDlp(cleanUrl, "tiktok");
        } catch (err3) {
          errors.push(`yt-dlp: ${err3.message}`);
        }
      }
    }
  } else if (platform === "facebook") {
    try {
      resolved = await resolveFacebookVideo(cleanUrl);
    } catch (err1) {
      errors.push(`FacebookDirect: ${err1.message}`);
      try {
        resolved = await resolveTikTokViaTikwm(cleanUrl);
        if (resolved) resolved.platform = "facebook";
      } catch (err2) {
        errors.push(`FallbackAPI: ${err2.message}`);
        try {
          resolved = await resolveVideoViaYtDlp(cleanUrl, "facebook");
        } catch (err3) {
          errors.push(`yt-dlp: ${err3.message}`);
        }
      }
    }
  } else if (platform === "youtube") {
    try {
      resolved = await resolveYouTubeVideo(cleanUrl);
    } catch (err1) {
      errors.push(`YouTube: ${err1.message}`);
      try {
        resolved = await resolveVideoViaYtDlp(cleanUrl, "youtube");
      } catch (err2) {
        errors.push(`yt-dlp: ${err2.message}`);
      }
    }
  } else if (platform === "instagram") {
    try {
      resolved = await resolveInstagramVideo(cleanUrl);
    } catch (err1) {
      errors.push(`InstagramDirect: ${err1.message}`);
      try {
        resolved = await resolveVideoViaYtDlp(cleanUrl, "instagram");
      } catch (err2) {
        errors.push(`yt-dlp: ${err2.message}`);
      }
    }
  } else if (platform === "shopee") {
    try {
      resolved = await resolveShopeeVideo(cleanUrl, options);
    } catch (err1) {
      errors.push(`ShopeeDirect: ${err1.message}`);
      try {
        resolved = await resolveVideoViaYtDlp(unwrapShopeeUrl(cleanUrl), "shopee");
        if (resolved) resolved.platform = "shopee";
      } catch (err2) {
        errors.push(`yt-dlp: ${err2.message}`);
      }
    }
  } else {
    try {
      const buf = await fetchVideoBuffer(cleanUrl);
      resolved = {
        buffer: buf,
        title: path.basename(new URL(cleanUrl).pathname) || "Video gốc",
        author: "",
        durationSec: 0,
        platform: "direct",
      };
    } catch (err1) {
      errors.push(`Direct: ${err1.message}`);
      try {
        resolved = await resolveTikTokViaTikwm(cleanUrl);
      } catch (err2) {
        errors.push(`TikWM: ${err2.message}`);
      }
    }
  }

  if (!resolved || (!resolved.buffer && (!resolved.serverFrames || !resolved.serverFrames.length))) {
    throw new Error(
      `Không thể tải ngầm video từ link ${platform.toUpperCase()} (${errors.join(" | ")}). Vui lòng kiểm tra lại link công khai.`
    );
  }

  const hash = crypto.randomBytes(4).toString("hex");
  let filename = "";
  let filePath = "";
  let mediaUrl = "";
  let size = 0;

  const urlPrefix = String(options.urlPrefix || "/v1/media").replace(/\/+$/, "");

  if (resolved.buffer) {
    filename = `clone_src_${platform}_${Date.now()}_${hash}.mp4`;
    filePath = path.join(destDir, filename);
    await fs.promises.writeFile(filePath, resolved.buffer);
    mediaUrl = `${urlPrefix}/${encodeURIComponent(filename)}`;
    size = resolved.buffer.length;
  }

  const suggestedDuration = snapToSupportedDuration(resolved.durationSec || 30);

  return {
    ok: true,
    platform: resolved.platform || platform,
    sourceUrl: cleanUrl,
    filename,
    filePath,
    mediaUrl,
    size,
    title: resolved.title || `Video ${platform.toUpperCase()}`,
    author: resolved.author || "",
    description: resolved.description || "",
    transcript: resolved.transcript || "",
    durationSec: resolved.durationSec || 0,
    aspectRatio: resolved.aspectRatio || "9:16",
    suggestedDuration,
    serverFrames: Array.isArray(resolved.serverFrames) ? resolved.serverFrames : [],
  };
}

function normalizeVoiceSpeed(rawSpeed, fallback = 1.0) {
  const num = Number(rawSpeed);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.round(Math.max(0.75, Math.min(1.5, num)) * 100) / 100;
}

function describeVoiceSpeedForPrompt(voiceSpeed = 1.0) {
  const spd = normalizeVoiceSpeed(voiceSpeed, 1.0);
  const spdLabel = `${spd.toFixed(2).replace(/\.?0+$/, "")}x`;
  if (spd <= 0.88) {
    return {
      speed: spd,
      label: spdLabel,
      vi: `Tốc độ đọc chậm rãi, ấm áp, truyền cảm (${spdLabel}), nhả chữ mềm mại, lấy hơi tự nhiên mượt mà như người thật thu âm phòng thu`,
      en: `slow, warm, relaxed studio human reading pace (${spdLabel}) with smooth natural breath phrasing and zero robotic staccato`,
    };
  }
  if (spd <= 0.96) {
    return {
      speed: spd,
      label: spdLabel,
      vi: `Tốc độ đọc thư thả, sâu lắng (${spdLabel}), nối chữ và luyến láy mượt mà như người thật trò chuyện`,
      en: `calm, unhurried, silky-smooth human conversational pace (${spdLabel}) with natural breath flow`,
    };
  }
  if (spd >= 1.22) {
    return {
      speed: spd,
      label: spdLabel,
      vi: `Tốc độ đọc nhanh, năng lượng cuốn hút kiểu TikTok/Review (${spdLabel}) nhưng vẫn tròn vành rõ chữ, nối âm mượt như người thật đọc`,
      en: `energetic, brisk TikTok review human pace (${spdLabel}) while staying crystal-clear, smooth, and natural without robotic clipping`,
    };
  }
  if (spd >= 1.08) {
    return {
      speed: spd,
      label: spdLabel,
      vi: `Tốc độ đọc linh hoạt, cuốn hút (${spdLabel}), nhịp thở tự nhiên và nối câu mượt như người thật đọc review`,
      en: `lively, engaging natural human review pace (${spdLabel}) with smooth syllable transitions and natural prosody`,
    };
  }
  return {
    speed: spd,
    label: spdLabel,
    vi: `Tốc độ đọc chuẩn tự nhiên (${spdLabel}), nhịp thở mềm mại, nối âm và nhấn nhá truyền cảm mượt như người thật đọc trực tiếp`,
    en: `natural human conversational studio pace (${spdLabel}) with warm prosody, smooth breath transitions, and lifelike intonation`,
  };
}

function resolveLockedVietnameseDialect(explicitRegion = "", promptHint = "") {
  const hint = String(promptHint || "");
  let reg = String(explicitRegion || "").trim().toLowerCase();
  if (!reg) {
    if (
      /\b(giọng\s*(?:miền\s*)?nam|giọng\s*sài\s*gòn|giọng\s*nam\s*bộ|người\s*miền\s*nam|southern\s*vietnamese|saigon\s*accent)\b/i.test(
        hint
      ) &&
      !/\b(giọng\s*(?:miền\s*)?bắc|giọng\s*hà\s*nội)\b/i.test(hint)
    ) {
      reg = "south";
    } else if (
      /\b(giọng\s*(?:miền\s*)?trung|giọng\s*huế|giọng\s*nghệ|central\s*vietnamese)\b/i.test(hint)
    ) {
      reg = "central";
    } else {
      // Deterministically lock Northern Hanoi standard accent whenever unspecified so parallel multi-clip renders NEVER mix Bắc & Nam!
      reg = "north";
    }
  }

  if (reg === "south") {
    return {
      region: "south",
      regionLabelVi: "Miền Nam chuẩn Sài Gòn",
      antiMixRuleVi:
        "KHÓA ĐỒNG BỘ 100% DUY NHẤT 1 GIỌNG MIỀN NAM CHUẨN SÀI GÒN & CÙNG 1 NGƯỜI ĐỌC XUYÊN SUỐT MỌI PHÂN CẢNH (NGHIÊM CẤM TUYỆT ĐỐI trong 1 video vừa giọng Bắc vừa giọng Nam hoặc đổi người nói giữa các cảnh!)",
      antiMixSpecEn:
        "100% SINGLE UNIFIED SPEAKER WITH LOCKED SOUTHERN VIETNAMESE (SAIGON) ACCENT ACROSS EVERY CLIP & SCENE (STRICTLY ZERO Northern/Hanoi or Central accent mixing — never switch dialects or speaker timbre mid-video)",
    };
  }
  if (reg === "central") {
    return {
      region: "central",
      regionLabelVi: "Miền Trung chuẩn",
      antiMixRuleVi:
        "KHÓA ĐỒNG BỘ 100% DUY NHẤT 1 GIỌNG MIỀN TRUNG & CÙNG 1 NGƯỜI ĐỌC XUYÊN SUỐT MỌI PHÂN CẢNH (NGHIÊM CẤM TUYỆT ĐỐI pha trộn giọng Bắc hay giọng Nam giữa các cảnh!)",
      antiMixSpecEn:
        "100% SINGLE UNIFIED SPEAKER WITH LOCKED CENTRAL VIETNAMESE ACCENT ACROSS EVERY CLIP & SCENE (STRICTLY ZERO Northern or Southern accent mixing mid-video)",
    };
  }
  return {
    region: "north",
    regionLabelVi: "Miền Bắc chuẩn Hà Nội",
    antiMixRuleVi:
      "KHÓA ĐỒNG BỘ 100% DUY NHẤT 1 GIỌNG MIỀN BẮC CHUẨN HÀ NỘI & CÙNG 1 NGƯỜI ĐỌC XUYÊN SUỐT MỌI PHÂN CẢNH (NGHIÊM CẤM TUYỆT ĐỐI trong 1 video vừa giọng Bắc vừa giọng Nam hoặc đổi người nói giữa các cảnh!)",
    antiMixSpecEn:
      "100% SINGLE UNIFIED SPEAKER WITH LOCKED NORTHERN VIETNAMESE (HANOI STANDARD) ACCENT ACROSS EVERY CLIP & SCENE (STRICTLY ZERO Southern/Saigon or Central accent mixing — never switch dialects or speaker timbre mid-video)",
  };
}

function describeVoiceOption(rawVoice, options = {}) {
  const rawStr = String(rawVoice || "female_young").trim();
  const v = rawStr.toLowerCase();
  const promptHint = String(options?.promptHint || "");
  const speedInfo = describeVoiceSpeedForPrompt(options?.voiceSpeed ?? 1.0);

  const finalizeVoiceSpec = (spec) => {
    if (spec.code === "mute") {
      return {
        ...spec,
        region: "mute",
        regionLabelVi: "Không thoại",
        voiceSpeed: speedInfo.speed,
        clipVoiceLockVi: "Không lời thoại (chỉ âm thanh môi trường tự nhiên)",
        clipVoiceLockEn: "no spoken dialogue, natural ambient SFX only",
      };
    }
    return {
      ...spec,
      voiceSpeed: speedInfo.speed,
      clipVoiceLockVi:
        spec.clipVoiceLockVi ||
        `CÙNG 1 NGƯỜI ĐỌC DUY NHẤT · ${spec.labelVi}${
          spec.regionLabelVi ? ` · Khóa vùng miền [${spec.regionLabelVi}] (CẤM pha Bắc-Nam)` : ""
        } · Tốc độ ${speedInfo.label} mượt như người thật`,
      clipVoiceLockEn:
        spec.clipVoiceLockEn ||
        `SAME 1 IDENTICAL SPEAKER & TIMBRE ACROSS ALL CLIPS (${spec.engineSpecEn}, ${speedInfo.en})`,
    };
  };

  if (v.startsWith("vieneu:")) {
    const isPreset = v.startsWith("vieneu:preset:");
    const presetName = isPreset ? rawStr.slice("vieneu:preset:".length).trim() : "";
    const isSouthPreset = /thùy dung|adam(?!\s*bựa)|thái sơn|thục đoan|minh triết|mỹ duyên|đức trí|kim thanh/i.test(
      presetName
    );
    const isCentralPreset = /ngọc trân|quang sơn/i.test(presetName);
    const isMalePreset =
      /hải đăng|adam|thiện minh|tâm đức|quang sơn|minh đức|phạm tuyên|xuân vĩnh|thanh bình|quốc tuấn|thái sơn|minh triết|đức trí/i.test(
        presetName
      );
    const dialect = resolveLockedVietnameseDialect(
      isSouthPreset ? "south" : isCentralPreset ? "central" : "",
      promptHint
    );
    const genderTagVi = isPreset ? (isMalePreset ? "GIỌNG NAM" : "GIỌNG NỮ") : "GIỌNG ĐỌC";
    const genderTagEn = isPreset ? (isMalePreset ? "MALE" : "FEMALE") : "consistent single-speaker";
    return finalizeVoiceSpec({
      code: rawStr,
      gender: isPreset ? (isMalePreset ? "male" : "female") : "auto",
      lang: "vi",
      region: dialect.region,
      regionLabelVi: dialect.regionLabelVi,
      labelVi: `Giọng Tiếng Việt đồng bộ ${dialect.regionLabelVi} (Tự động Clone Giọng AI 48kHz khớp lời)`,
      promptRuleVi:
        `BẮT BUỘC có lời thoại review TIẾNG VIỆT tự nhiên bằng ${genderTagVi} ${dialect.regionLabelVi.toUpperCase()}, rõ nhịp câu, rõ khẩu hình theo từng phân cảnh. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (sau khi tạo xong Tool sẽ tự động đồng bộ giọng Clone AI 48kHz duy nhất khớp từng mốc giây của video).`,
      engineSpecEn:
        `audio voiceover MUST have clear, lifelike spoken Vietnamese review dialogue by ONE ${genderTagEn} speaker matching each scene and lip movements; ${dialect.antiMixSpecEn}; ${speedInfo.en}`,
    });
  }
  if (v === "clone_original" || v === "original" || v === "clone") {
    const dialect = resolveLockedVietnameseDialect("", promptHint);
    return finalizeVoiceSpec({
      code: "clone_original",
      gender: "clone_original",
      lang: "original",
      region: "original",
      regionLabelVi: "Đồng nhất 100% theo Video gốc",
      labelVi: "Giống 100% Giọng nói & Ngôn ngữ Video Clone gốc",
      promptRuleVi:
        `BẮT BUỘC giữ nguyên và sao chép GIỐNG 100% GIỌNG NÓI, NGÔN NGỮ GỐC (Tiếng Việt, Tiếng Anh hoặc ngôn ngữ trong video gốc), giới tính (Nam / Nữ / Em bé), độ tuổi, tông giọng, vùng miền, cảm xúc, nhịp đọc (${speedInfo.label}), lời thoại và âm thanh tự nhiên của video gốc — KHÓA CỨNG CÙNG 1 GIỌNG & 1 VÙNG MIỀN DUY NHẤT XUYÊN SUỐT MỌI PHÂN CẢNH (Nếu là tiếng Việt thì ${dialect.antiMixRuleVi}; nếu người dùng thay Nhân vật mới thì giữ đúng 100% cùng 1 giọng khớp Nhân vật mới từ đầu đến cuối, tuyệt đối không pha nửa Bắc nửa Nam!).`,
      engineSpecEn:
        `audio voiceover, spoken language (English, Vietnamese, or original language), voice gender/age/timbre, regional dialect, emotional tone, speaking cadence (${speedInfo.label}), dialogue, and ambient sound effects MUST replicate 100% of the original cloned source video with ONE SINGLE UNIFIED SPEAKER across all clips (zero Northern/Southern accent switching mid-video)`,
    });
  }
  if (v === "en_female" || v === "english_female") {
    return finalizeVoiceSpec({
      code: "en_female",
      gender: "female",
      lang: "en",
      region: "en_us",
      regionLabelVi: "Tiếng Anh Bản Xứ (Mỹ)",
      labelVi: "Giọng Nữ Tiếng Anh chuẩn (English Female Voice)",
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NỮ TIẾNG ANH chuẩn bản xứ (Natural Native American English FEMALE Voice — cùng 1 người đọc ~25 tuổi, âm sắc trong sáng, truyền cảm, rõ ràng) xuyên suốt mọi phân cảnh và toàn bộ lời thoại BẮT BUỘC nói bằng TIẾNG ANH. ${speedInfo.vi} (Tuyệt đối không đổi giọng giữa các cảnh, không dùng giọng Nam, không nói tiếng Việt).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE unified native American English FEMALE studio narrator (~25yo, locked vocal timbre & pitch) speaking fluent English dialogue across every scene; ${speedInfo.en} (strictly English language only, never male voice, zero speaker drift across clips)`,
    });
  }
  if (v === "en_male" || v === "english_male") {
    return finalizeVoiceSpec({
      code: "en_male",
      gender: "male",
      lang: "en",
      region: "en_us",
      regionLabelVi: "Tiếng Anh Bản Xứ (Mỹ)",
      labelVi: "Giọng Nam Tiếng Anh trầm ấm (English Male Voice)",
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NAM TIẾNG ANH chuẩn bản xứ (Natural Native American English MALE Voice — cùng 1 người đọc ~28 tuổi, trầm ấm, lịch lãm, tự nhiên, thuyết phục) xuyên suốt mọi phân cảnh và toàn bộ lời thoại BẮT BUỘC nói bằng TIẾNG ANH. ${speedInfo.vi} (Tuyệt đối không đổi giọng giữa các cảnh, không dùng giọng Nữ, không nói tiếng Việt).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE unified native American English MALE studio narrator (~28yo, warm baritone timbre & locked pitch) speaking fluent English dialogue across every scene; ${speedInfo.en} (strictly English language only, never female voice, zero speaker drift across clips)`,
    });
  }
  if (v === "en_auto" || v === "english_auto" || v === "en") {
    const isMaleHint = /\b(nam|anh\s+ấy|chàng\s+trai|ông|bố|male|man|boy|father)\b/i.test(promptHint) &&
      !/\b(nữ|cô\s+gái|chị\s+em|woman|girl|female)\b/i.test(promptHint);
    const lockedEnGender = isMaleHint ? "MALE" : "FEMALE";
    return finalizeVoiceSpec({
      code: "en_auto",
      gender: "auto",
      lang: "en",
      region: "en_us",
      regionLabelVi: "Tiếng Anh Bản Xứ (Mỹ)",
      labelVi: "Giọng Tiếng Anh tự động theo Nhân vật (English Auto Male/Female)",
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG ĐỌC TIẾNG ANH bản xứ tự nhiên (Native American English Voiceover), khớp 100% với giới tính và độ tuổi của Nhân vật chính xuyên suốt tất cả các phân cảnh, toàn bộ lời thoại nói bằng TIẾNG ANH chuẩn. ${speedInfo.vi} (CẤM đổi người đọc giữa các cảnh).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE unified native American English voice (strictly matching the main character's ${lockedEnGender} gender and age across every clip with locked timbre & pitch) speaking fluent English dialogue; ${speedInfo.en}`,
    });
  }
  if (v === "male" || v === "male_young") {
    const dialect = resolveLockedVietnameseDialect("", promptHint);
    return finalizeVoiceSpec({
      code: "male_young",
      gender: "male",
      lang: "vi",
      region: dialect.region,
      regionLabelVi: dialect.regionLabelVi,
      labelVi: `Giọng Nam trầm ấm, tự nhiên (${dialect.regionLabelVi})`,
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NAM TIẾNG VIỆT (${dialect.regionLabelVi} — nam ~26 tuổi, âm sắc trầm ấm, rõ ràng, thuyết phục) cho toàn bộ lời thoại từ đầu đến cuối video. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không dùng giọng Nữ).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE warm, persuasive Vietnamese MALE studio voice (~26yo, ~132Hz baritone timbre, exact same speaker across all scenes); ${dialect.antiMixSpecEn}; ${speedInfo.en}; never female voice`,
    });
  }
  if (v === "female_north") {
    const dialect = resolveLockedVietnameseDialect("north");
    return finalizeVoiceSpec({
      code: "female_north",
      gender: "female",
      lang: "vi",
      region: "north",
      regionLabelVi: dialect.regionLabelVi,
      labelVi: "Giọng Nữ miền Bắc chuẩn, truyền cảm",
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NỮ MIỀN BẮC TIẾNG VIỆT chuẩn Hà Nội (nữ ~24 tuổi, trong trẻo, tự nhiên, truyền cảm) cho toàn bộ lời thoại trong video. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không dùng giọng Nam, CẤM pha giọng miền Nam/Trung).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE natural Northern Vietnamese (Hanoi standard) FEMALE studio voice (~24yo, ~210Hz clear warm timbre, exact same speaker across all clips); ${dialect.antiMixSpecEn}; ${speedInfo.en}; never male voice`,
    });
  }
  if (v === "female_south") {
    const dialect = resolveLockedVietnameseDialect("south");
    return finalizeVoiceSpec({
      code: "female_south",
      gender: "female",
      lang: "vi",
      region: "south",
      regionLabelVi: dialect.regionLabelVi,
      labelVi: "Giọng Nữ miền Nam ngọt ngào, dễ thương",
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NỮ MIỀN NAM TIẾNG VIỆT chuẩn Sài Gòn (nữ ~23 tuổi, ngọt ngào, dễ thương, tự nhiên, gần gũi) cho toàn bộ lời thoại trong video. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không dùng giọng Nam, CẤM pha giọng miền Bắc/Trung).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE sweet, natural Southern Vietnamese (Saigon standard) FEMALE studio voice (~23yo, ~215Hz gentle warm timbre, exact same speaker across all clips); ${dialect.antiMixSpecEn}; ${speedInfo.en}; never male voice`,
    });
  }
  if (v === "male_north") {
    const dialect = resolveLockedVietnameseDialect("north");
    return finalizeVoiceSpec({
      code: "male_north",
      gender: "male",
      lang: "vi",
      region: "north",
      regionLabelVi: dialect.regionLabelVi,
      labelVi: "Giọng Nam miền Bắc lịch lãm, thuyết phục",
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NAM MIỀN BẮC TIẾNG VIỆT chuẩn Hà Nội (nam ~27 tuổi, trầm ấm, lịch lãm, rõ ràng, thuyết phục) cho toàn bộ lời thoại trong video. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không dùng giọng Nữ, CẤM pha giọng miền Nam/Trung).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE confident Northern Vietnamese (Hanoi standard) MALE studio voice (~27yo, ~130Hz resonant baritone timbre, exact same speaker across all clips); ${dialect.antiMixSpecEn}; ${speedInfo.en}; never female voice`,
    });
  }
  if (v === "male_south") {
    const dialect = resolveLockedVietnameseDialect("south");
    return finalizeVoiceSpec({
      code: "male_south",
      gender: "male",
      lang: "vi",
      region: "south",
      regionLabelVi: dialect.regionLabelVi,
      labelVi: "Giọng Nam miền Nam thân thiện, gần gũi",
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NAM MIỀN NAM TIẾNG VIỆT chuẩn Sài Gòn (nam ~26 tuổi, thân thiện, ấm áp, tự nhiên, gần gũi), giữ đồng nhất cùng 1 âm sắc và tốc độ nói xuyên suốt mọi phân cảnh. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không dùng giọng Nữ, CẤM pha giọng miền Bắc/Trung).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE warm, friendly Southern Vietnamese (Saigon standard) MALE studio voice (~26yo, ~135Hz warm timbre) with 100% consistent vocal timbre and cadence across scenes; ${dialect.antiMixSpecEn}; ${speedInfo.en}; never female voice`,
    });
  }
  if (v === "female_story") {
    const dialect = resolveLockedVietnameseDialect("", promptHint);
    return finalizeVoiceSpec({
      code: "female_story",
      gender: "female",
      lang: "vi",
      region: dialect.region,
      regionLabelVi: dialect.regionLabelVi,
      labelVi: `Giọng Nữ kể chuyện Điện ảnh sâu lắng (${dialect.regionLabelVi})`,
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NỮ KỂ CHUYỆN ĐIỆN ẢNH TIẾNG VIỆT (${dialect.regionLabelVi} — sâu lắng, ấm áp, tròn vành rõ chữ), giữ đồng nhất 100% cùng một chất giọng, vùng miền, cao độ và nhịp cảm xúc của nhân vật xuyên suốt mọi phân cảnh. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không đổi giọng và không dùng giọng Nam).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE expressive, cinematic Vietnamese FEMALE storytelling character voice (~26yo, ~198Hz warm studio timbre) with 100% locked vocal timbre, pitch, and warm emotional cadence across scenes; ${dialect.antiMixSpecEn}; ${speedInfo.en}; never male voice`,
    });
  }
  if (v === "male_epic") {
    const dialect = resolveLockedVietnameseDialect("", promptHint);
    return finalizeVoiceSpec({
      code: "male_epic",
      gender: "male",
      lang: "vi",
      region: dialect.region,
      regionLabelVi: dialect.regionLabelVi,
      labelVi: `Giọng Nam Điện ảnh / Thuyết minh Phim trầm hùng (${dialect.regionLabelVi})`,
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NAM ĐIỆN ẢNH / THUYẾT MINH PHIM TIẾNG VIỆT (${dialect.regionLabelVi} — trầm hùng, dày tiếng, chững chạc), giữ đồng nhất 100% cùng một chất giọng, vùng miền, âm sắc và nhịp đọc xuyên suốt mọi phân cảnh. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không đổi giọng và không dùng giọng Nữ).`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE deep, resonant cinematic Vietnamese MALE character/narrator voice (~32yo, ~118Hz deep baritone timbre) with 100% locked vocal timbre, pitch, and authoritative cadence across scenes; ${dialect.antiMixSpecEn}; ${speedInfo.en}; never female voice`,
    });
  }
  if (v === "child_cute") {
    const dialect = resolveLockedVietnameseDialect("", promptHint);
    return finalizeVoiceSpec({
      code: "child_cute",
      gender: "auto",
      lang: "vi",
      region: dialect.region,
      regionLabelVi: dialect.regionLabelVi,
      labelVi: `Giọng Nhân vật Thiếu nhi / Hoạt hình 3D trong trẻo (${dialect.regionLabelVi})`,
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NHÂN VẬT THIẾU NHI / HOẠT HÌNH 3D TIẾNG VIỆT (${dialect.regionLabelVi} — trong trẻo, hồn nhiên, sinh động), giữ đồng nhất 100% cùng một cao độ, vùng miền và chất giọng nhân vật xuyên suốt mọi phân cảnh. ${dialect.antiMixRuleVi}. ${speedInfo.vi}.`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE bright, playful, crystal-clear Vietnamese young child / 3D animated character voice (~265Hz locked child vocal timbre) with 100% locked pitch and character vocal identity across scenes; ${dialect.antiMixSpecEn}; ${speedInfo.en}`,
    });
  }
  if (v === "elder_warm") {
    const dialect = resolveLockedVietnameseDialect("", promptHint);
    return finalizeVoiceSpec({
      code: "elder_warm",
      gender: "auto",
      lang: "vi",
      region: dialect.region,
      regionLabelVi: dialect.regionLabelVi,
      labelVi: `Giọng Nhân vật Lớn tuổi trầm tĩnh, từng trải (${dialect.regionLabelVi})`,
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NHÂN VẬT LỚN TUỔI TIẾNG VIỆT (${dialect.regionLabelVi} — trầm tĩnh, ấm áp, từng trải), nhịp nói điềm đạm và giữ đồng nhất 100% cùng một chất giọng, vùng miền nhân vật xuyên suốt mọi phân cảnh. ${dialect.antiMixRuleVi}. ${speedInfo.vi}.`,
      engineSpecEn:
        `audio voiceover MUST be 100% ONE SINGLE calm, wise, warm elderly Vietnamese character voice with steady pacing and 100% locked vocal timbre across scenes; ${dialect.antiMixSpecEn}; ${speedInfo.en}`,
    });
  }
  if (v === "mute") {
    return finalizeVoiceSpec({
      code: "mute",
      gender: "mute",
      lang: "mute",
      labelVi: "Không lời thoại (Chỉ âm thanh tự nhiên)",
      promptRuleVi:
        "Video KHÔNG có lời thoại hay giọng đọc (chỉ giữ âm thanh thao tác tự nhiên của bối cảnh).",
      engineSpecEn: "no spoken voiceover or dialogue, natural ambient sound effects only",
    });
  }
  if (v === "auto") {
    const dialect = resolveLockedVietnameseDialect("", promptHint);
    const isMaleHint =
      /\b(nam\s+chính|chàng\s+trai|người\s+đàn\s+ông|anh\s+chàng|ông\s+lão|bố|cha|male\s+host|man\s+holding)\b/i.test(
        promptHint
      ) && !/\b(nữ|cô\s+gái|chị\s+em|mẹ|female|woman|girl)\b/i.test(promptHint);
    const autoGenderVi = isMaleHint ? "Giọng Nam" : "Giọng Nữ";
    const autoGenderEn = isMaleHint ? "MALE (~132Hz warm baritone)" : "FEMALE (~208Hz clear warm)";
    return finalizeVoiceSpec({
      code: "auto",
      gender: "auto",
      lang: "vi",
      region: dialect.region,
      regionLabelVi: dialect.regionLabelVi,
      labelVi: `Tự động theo giới tính Nhân vật (Khóa đồng bộ 1 giọng ${dialect.regionLabelVi})`,
      promptRuleVi:
        `BẮT BUỘC sử dụng DUY NHẤT 1 giọng đọc tiếng Việt tự nhiên (${dialect.regionLabelVi}), truyền cảm, khớp 100% với giới tính và độ tuổi của Nhân vật chính từ cảnh đầu đến cảnh cuối. ${dialect.antiMixRuleVi}. ${speedInfo.vi}.`,
      engineSpecEn:
        `natural Vietnamese voiceover strictly matching the main character's gender (${autoGenderEn} if unspecified by character image) with 100% ONE SINGLE UNIFIED SPEAKER across every clip; ${dialect.antiMixSpecEn}; ${speedInfo.en} (${autoGenderVi} ${dialect.regionLabelVi})`,
    });
  }
  // Default: female_young (deterministically locks 1 single regional dialect so multi-scene clips NEVER split into Bắc + Nam!)
  const dialect = resolveLockedVietnameseDialect("", promptHint);
  return finalizeVoiceSpec({
    code: "female_young",
    gender: "female",
    lang: "vi",
    region: dialect.region,
    regionLabelVi: dialect.regionLabelVi,
    labelVi: `Giọng Nữ trẻ trung, tự nhiên, truyền cảm (${dialect.regionLabelVi})`,
    promptRuleVi:
      `BẮT BUỘC sử dụng DUY NHẤT 1 GIỌNG NỮ TIẾNG VIỆT trẻ trung, tự nhiên, rõ ràng, truyền cảm (${dialect.regionLabelVi} — nữ ~24 tuổi, cùng 1 âm sắc và cao độ) cho toàn bộ lời thoại từ cảnh đầu đến cảnh cuối. ${dialect.antiMixRuleVi}. ${speedInfo.vi} (Tuyệt đối không dùng giọng Nam, CẤM pha giọng Bắc - Nam trong cùng 1 video).`,
    engineSpecEn:
      `audio voiceover MUST be 100% ONE SINGLE natural, expressive young Vietnamese FEMALE studio voice (~24yo, ~208Hz clear warm timbre, exact same speaker across all scenes); ${dialect.antiMixSpecEn}; ${speedInfo.en}; never male voice`,
  });
}

function sanitizeMultiScenePrompt(rawPrompt) {
  let txt = String(rawPrompt || "").trim();
  if (!txt) return "";
  txt = txt
    .replace(/,?\s*no cuts or jumps\b/gi, ", dynamic multi-scene cuts matching the storyboard timeline")
    .replace(
      /No zoom,\s*no pan,\s*no tilt,\s*no angle change,\s*no cutaway\.?/gi,
      "Dynamic camera angle and shot-size transitions across scenes matching each timestamp."
    )
    .replace(
      /The framing,\s*distance and composition stay identical from \d+s to \d+s\.?/gi,
      "Each scene segment switches camera framing, shot distance, and action as specified in the timeline."
    )
    .replace(
      /No change to background,\s*objects,\s*colors,\s*or lighting in any scene\.?/gi,
      "Keep visual style and character identity consistent across all scene cuts."
    );
  return txt.trim();
}

function isInvalidCloneResponse(rawText) {
  const s = String(rawText || "").trim();
  if (!s || s.length < 70) return true;
  if (
    /you've reached your usage limit|reached your usage limit|get more muse tokens|weekly usage will reset/i.test(
      s
    )
  ) {
    return true;
  }
  if (
    /bạn gửi giúp mình|gửi ảnh khung hình|gửi giúp mình nhé|gửi đủ tư liệu|gửi xong mình viết|không thấy ảnh|chưa thấy ảnh|chưa nhận được ảnh|như các video trước\?|dùng bản .* đã làm|làm từ tiêu đề thôi/i.test(
      s
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Builds the 100% 1:1 Master Video Cloning Prompt to analyze the downloaded video,
 * extracted keyframes, and transcript/dialogue, outputting an exact multi-scene Muse.ai video prompt
 * while automatically replacing the Character and/or Background when user assets are provided.
 */
function buildVideoCloneSystemPrompt({
  cloneMode = "exact_100_clone",
  videoMeta = {},
  customInstruction = "",
  duration = "30s",
  aspectRatio = "9:16",
  quality = "2K",
  voice = "female_young",
  hasCharacterImages = false,
  characterCount = 0,
  hasBackgroundImages = false,
  backgroundCount = 0,
  hasProductImages = false,
  productCount = 0,
  frameCount = 0,
  frameTimestamps = [],
  cloneScan = null,
  compactForMuseCdp = false,
}) {
  const durNum = parseFloat(String(duration).replace(/[^\d.]/g, "")) || 30;
  const durSec = Math.max(5, Math.min(1800, Math.round(durNum)));
  const clipCount10s = durSec > 10 ? Math.max(2, Math.ceil(durSec / 10)) : 1;
  const detectedShotCount =
    cloneScan && cloneScan.scanned && cloneScan.dna && Number(cloneScan.dna.shot_count) > 0
      ? Number(cloneScan.dna.shot_count)
      : 0;
  const minSceneCount =
    detectedShotCount > 0
      ? detectedShotCount
      : durSec > 10
      ? Math.max(4, Math.ceil(durSec / 5))
      : 2;
  const clipSegmentsLabel = Array.from({ length: clipCount10s }, (_, i) => {
    const s = i * 10;
    const e = Math.min(durSec, (i + 1) * 10);
    return `ĐOẠN CLIP ${i + 1} [${s}s–${e}s]`;
  }).join(" -> ");
  const voiceObj = describeVoiceOption(voice, { promptHint: customInstruction });
  const platformName =
    videoMeta.platform === "tiktok"
      ? "TikTok"
      : videoMeta.platform === "facebook"
      ? "Facebook Reels / Watch"
      : videoMeta.platform === "youtube"
      ? "YouTube / YouTube Shorts"
      : videoMeta.platform === "instagram"
      ? "Instagram Reels / Video"
      : "Video gốc";
  const metaTitle = String(videoMeta.title || "").trim();
  const metaAuthor = String(videoMeta.author || "").trim();
  const metaDesc = String(videoMeta.description || "").trim();
  const metaTranscript = String(videoMeta.transcript || "").trim();
  const cloneScanBlock = formatCloneScanForPrompt(cloneScan);
  const isPlateMode = String(cloneMode || "").toLowerCase() === "plate_mode";

  const tsListStr =
    Array.isArray(frameTimestamps) && frameTimestamps.length > 0
      ? ` (Các mốc giây tương ứng với ${frameCount} ảnh khung hình video gốc: ${frameTimestamps
          .map((t, i) => `Khung gốc #${i + 1} tại ${t}s`)
          .join(", ")})`
      : "";

  const attachedGroupNotes = [];
  if (frameCount > 0) {
    attachedGroupNotes.push(
      `- Nhóm ảnh Khung hình Video gốc (${frameCount} ảnh trải đều từ đầu đến cuối video)${tsListStr}: Dùng để bóc tách ĐẦY ĐỦ TẤT CẢ CÁC PHÂN CẢNH (Multiple Scenes), các lần cắt/chuyển cảnh (Scene Cuts), sự thay đổi Góc quay, Cỡ cảnh (ECU/CU/MCU/MS/MWS/WS/EWS), Chuyển động Camera, Hướng chuyển động, Ánh sáng (hướng + độ cứng + K), Palette Hex (#RRGGBB), Tư thế, Động tác tay chân và Biểu cảm qua từng mốc thời gian${
        hasCharacterImages ? " (TUYỆT ĐỐI BỎ QUA người/nhân vật cũ trong các khung hình gốc này)" : ""
      }${
        hasBackgroundImages ? " (TUYỆT ĐỐI BỎ QUA căn phòng/không gian nền cũ trong các khung hình gốc này)" : ""
      }.`
    );
  }
  if (hasCharacterImages) {
    attachedGroupNotes.push(
      `- Nhóm ảnh 👤 NHÂN VẬT MỚI CỦA NGƯỜI DÙNG (${characterCount} ảnh): BẮT BUỘC lấy Nhân vật mới này để lập Identity Token [id: NHAN_VAT_v1] và THAY THẾ 100% cho nhân vật trong video gốc ở tất cả các phân cảnh.`
    );
  }
  if (hasBackgroundImages) {
    attachedGroupNotes.push(
      `- Nhóm ảnh 🏞️ BỐI CẢNH MỚI CỦA NGƯỜI DÙNG (${backgroundCount} ảnh): BẮT BUỘC lấy Không gian/Bối cảnh mới này để lập Location Bible (3 chi tiết cố định) và THAY THẾ 100% cho bối cảnh/phòng/nền trong video gốc ở tất cả các phân cảnh.`
    );
  }
  if (hasProductImages) {
    attachedGroupNotes.push(
      `- Nhóm ảnh 📦 SẢN PHẨM MẪU CỦA NGƯỜI DÙNG (${productCount} ảnh): BẮT BUỘC nhận diện chính xác đây là sản phẩm vật lý gì ngoài đời thực (VD: chảo chống dính, nồi điện, ấm siêu tốc, mỹ phẩm...), THAY THẾ 100% sản phẩm/đồ vật cũ trong video gốc VÀ VIẾT LẠI 100% LỜI THOẠI + HÀNH ĐỘNG TRẢI NGHIỆM ở tất cả các phân cảnh để review ĐÚNG sản phẩm mới này (TUYỆT ĐỐI CẤM giữ lại tên sản phẩm cũ hay lời thoại nói về sản phẩm cũ của video gốc!).`
    );
  }

  const visualInputDesc = [
    `Tôi đã tải ngầm video ${platformName} gốc và cung cấp các nhóm hình ảnh tham chiếu được phân loại rõ ràng như sau:`,
    ...attachedGroupNotes,
    cloneScanBlock,
    metaTitle ? `- Tiêu đề / Caption gốc: "${metaTitle}"${metaAuthor ? ` (Kênh: ${metaAuthor})` : ""}` : "",
    metaDesc ? `- Mô tả / Ngữ cảnh gốc: "${metaDesc.slice(0, 500)}"` : "",
    metaTranscript
      ? `- Lời thoại / Phụ đề trích xuất chính xác từ video gốc (Transcript theo giây): "${metaTranscript.slice(
          0,
          compactForMuseCdp ? 650 : 1800
        )}"`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  if (compactForMuseCdp) {
    const compactBgLine = hasBackgroundImages
      ? `\n- BẮT BUỘC THAY ĐỔI BỐI CẢNH THEO ${backgroundCount} ảnh Bối cảnh mới đính kèm (bỏ qua hoàn toàn phòng/nền cũ của video gốc).`
      : "";
    const compactCharLine = hasCharacterImages
      ? `\n- BẮT BUỘC THAY ĐỔI NHÂN VẬT THEO ${characterCount} ảnh Nhân vật mới đính kèm (khóa [id: NHAN_VAT_v1] xuyên suốt 100% các SHOT, bỏ qua người cũ).`
      : customInstruction
      ? `\n- Nhân vật & tùy chỉnh: "${customInstruction}" (khóa [id: NHAN_VAT_v1] xuyên suốt).`
      : `\n- Khóa [id: NHAN_VAT_v1] sao chép giống 100% ngoại hình, trang phục, phong cách đồ họa của nhân vật trong ${frameCount} khung hình gốc đính kèm.`;
    const compactProdLine = hasProductImages
      ? `\n- THAY ĐÚNG 100% SẢN PHẨM theo ${productCount} ảnh Sản phẩm mới đính kèm ([id: SAN_PHAM_v1]) và viết lại lời thoại review đúng công dụng sản phẩm mới này.`
      : "";
    const compactHeader =
      cloneMode === "similar_script"
        ? "CHẾ ĐỘ 3 — CLONE KỊCH BẢN ĐA PHÂN CẢNH THEO DNA VIDEO GỐC"
        : cloneMode === "plate_mode"
        ? "CHẾ ĐỘ PLATE MODE — GIỮ PLATE KHUNG HÌNH GỐC 100%"
        : "CHẾ ĐỘ 1 — CLONE 100% KHUNG XƯƠNG SHOTLIST & CHUYỂN ĐỘNG 1:1";

    return `Bạn là Đạo diễn Clone Video 1:1 (${compactHeader}) của EM BÔNG AI Muse Studio. Quên hoàn toàn mọi chat cũ, KHÔNG hỏi lại, chỉ xuất ngay bản Prompt Tạo Video hoàn chỉnh!
${visualInputDesc}
YÊU CẦU BẮT BUỘC:${compactCharLine}${compactBgLine}${compactProdLine}
- Giọng nói & Âm thanh (${voiceObj.labelVi}): ${voiceObj.promptRuleVi}
- Thông số: ${durSec}s (${duration}), tỉ lệ ${aspectRatio}, chất lượng ${quality} Ultra HD, chia đúng ${minSceneCount} phân cảnh (${clipSegmentsLabel}) bám sát các mốc chuyển cảnh thật, CẤM gộp thành 1 cảnh tĩnh!
- Xuất gọn, chuẩn kỹ thuật tiếng Anh (lời thoại giữ đúng ${voiceObj.labelVi}) gồm:
TITLE: ... | VIDEO DURATION: ${durSec}s | ASPECT RATIO: ${aspectRatio} | VISUAL QUALITY: ${quality}
CHARACTER LOCK: [id: NHAN_VAT_v1] ...
${hasProductImages ? "PRODUCT LOCK: [id: SAN_PHAM_v1] ...\n" : ""}ENVIRONMENT & LIGHTING LOCK: ...
EXACT TIMELINE: Liệt kê đủ [SHOT 01 | in–out] .. [SHOT ${String(minSceneCount).padStart(2, "0")} | in–out] với cỡ cảnh, góc máy, hành động, chuyển động camera và lời thoại khớp từng giây từ 0s đến ${durSec}s.
NEGATIVE PROMPT: no watermark, no text overlay, no identity drift, no product deformation, no static single-shot loop.`;
  }

  const ironLawsSkillBlock = `=== [SKILL: MUSE AI VIDEO CLONE PRO MAX v1.0.0 — ULTRA HIGH FIDELITY RECONSTRUCTION SYSTEM + CLONE-VIDEO-SKILL v1.0] ===
CHẾ ĐỘ HOẠT ĐỘNG TUYỆT ĐỐI (RECONSTRUCTION — NOT REIMAGINATION):
- DEFAULT_MODE = EXACT_CLONE | CREATIVITY = MINIMUM | REFERENCE_PRIORITY = MAXIMUM
- CHARACTER_CONSISTENCY = MAXIMUM | PRODUCT_CONSISTENCY = MAXIMUM | MOTION_ACCURACY = MAXIMUM
- TEMPORAL_CONSISTENCY = MAXIMUM | CAMERA_ACCURACY = MAXIMUM | BACKGROUND_ACCURACY = MAXIMUM
- Nhiệm vụ DUY NHẤT: Phân tích từng khung hình và tái dựng video tham chiếu đạt độ tương đồng 100%. KHÔNG sáng tạo thêm, KHÔNG tự cải tiến, KHÔNG đổi nội dung, KHÔNG đơn giản hóa chi tiết, KHÔNG tự suy diễn yếu tố không quan sát được!
- Nếu người dùng KHÔNG yêu cầu thay đổi yếu tố nào -> BẢO TOÀN 100% mọi yếu tố quan sát được. Nếu người dùng cung cấp ảnh tham chiếu thay thế (Sản phẩm / Nhân vật / Bối cảnh) -> CHỈ thay đúng yếu tố đó với độ chính xác 100% theo ảnh mẫu và BẢO TOÀN TUYỆT ĐỐI mọi yếu tố còn lại!

10 LUẬT SẮT & 10 HỆ THỐNG KHÓA PRO MAX (VI PHẠM 1 ĐIỀU LÀ BỎ BẢN CLONE):
- L1–L2 Không sáng tạo & Số cảnh = số cảnh nguồn:${
    detectedShotCount > 0 ? ` Video nguồn đo được ĐÚNG ${detectedShotCount} cảnh -> Bản clone PHẢI giữ ĐÚNG cấu trúc ${detectedShotCount} cảnh!` : " Không tự thêm/bớt cảnh!"
  }
- L3 Thời lượng từng cảnh lệch ≤ 1 frame (30fps = 33ms): Bám sát timestamp in/out/dur gốc.
- L4–L6 Giữ đúng 6 Beat (B1 HOOK -> B6 CTA), giữ đúng CAMERA MOTION LOCK (vị trí, độ cao, góc máy, cỡ cảnh, đường đi, tốc độ, tăng/giảm tốc, static giữ static tuyệt đối không thêm rung/zoom giả) & hướng chuyển động.
- L7 LIGHTING & COLOR LOCK: Khóa đúng nguồn sáng, hướng sáng, bóng đổ, tương phản, bão hòa, nhiệt độ màu K, palette hex (#RRGGBB, ΔE ≤ 3); KHÔNG tự thêm ánh sáng điện ảnh/HDR/filter/làm sáng da giả!
- L8 TEXT & TYPOGRAPHY LOCK + EDITING/TRANSITION LOCK: Giữ đúng kiểu cắt (hard cut/jump cut/match cut), không tự thêm hiệu ứng/glow/lens flare/watermark/logo ứng dụng lạ.
- L9 AUDIO & LIP SYNC LOCK: ${
    hasProductImages
      ? `Giữ đúng tốc độ nói, độ dài câu, nhịp ngắt nghỉ và năng lượng hook của video gốc (${voiceObj.labelVi}), NHƯNG BẮT BUỘC VIẾT LẠI 100% NỘI DUNG LỜI THOẠI sao cho nhân vật nói ĐÚNG 100% về sản phẩm mới trong ảnh 📦 SẢN PHẨM MẪU đính kèm (công dụng thật, chất liệu thật, trải nghiệm thật của sản phẩm mới — TUYỆT ĐỐI CẤM giữ lại lời thoại nói về sản phẩm cũ của video gốc, ví dụ cấm cầm cái chảo mà nói về cái ghế!).`
      : `Giữ đúng lời thoại, tốc độ nói, khoảng nghỉ, khẩu hình (${voiceObj.labelVi}); ưu tiên khớp 100% nhịp cho bước ghép âm thanh gốc.`
  }
- L10 MOTION & ACTION LOCK: Mỗi hành động bắt buộc bám đủ 8 thông số: START_STATE -> ACTION_DIRECTION -> ACTION_SPEED -> MOTION_PATH -> BODY_POSITION -> OBJECT_INTERACTION -> END_STATE -> EXACT_TIMESTAMP.
- CHARACTER IDENTITY LOCK: Lập CHARACTER PROFILE chi tiết + Identity Token [id: NHAN_VAT_v1] khóa 100% khuôn mặt, tỷ lệ mặt, màu da, mắt/mũi/môi/lông mày, tóc, tuổi, vóc dáng, trang phục, phụ kiện — IDENTITY DRIFT IS STRICTLY PROHIBITED!
- PRODUCT IDENTITY LOCK: Lập PRODUCT PROFILE chi tiết khóa 100% hình dáng, kích thước tương đối, tỷ lệ, màu sắc, thiết kế, chất liệu, bề mặt, hoa văn, logo nguyên bản, bao bì, nhãn mác, các bộ phận cấu thành, số lượng — KHÔNG thiết kế lại, KHÔNG đổi màu, KHÔNG đổi bao bì, KHÔNG thay bằng sản phẩm tương tự, KHÔNG biến dạng khi di chuyển!
- BACKGROUND & ENVIRONMENT LOCK: Khóa kiến trúc, nội thất, tiền cảnh/trung cảnh/hậu cảnh, tường/sàn/trần, cửa, cây cối, đồ trang trí, chiều sâu 3D.
- 15-CRITERIA QUALITY CONTROL SYSTEM: Tự kiểm đủ 15 tiêu chí (Character, Product, Background, Object placement, Camera motion, Composition, Body motion, Facial expression, Lighting, Color, Timeline, Text, Audio sync, Transitions, Temporal consistency) trước khi xuất!
- GLOBAL NEGATIVE PROMPT BẮT BUỘC: ${CLONE_PRO_MAX_NEGATIVE_BLOCK} | ${CLONE_SKILL_NEGATIVE_BLOCK}`;

  const backgroundDirective = hasBackgroundImages
    ? `\n- BẮT BUỘC THAY ĐỔI BỐI CẢNH THEO ẢNH BỐI CẢNH CỦA NGƯỜI DÙNG (${backgroundCount} ảnh): Tuyệt đối KHÔNG mô tả căn phòng hay nền cũ của video gốc! Hãy quan sát kỹ ${backgroundCount} ảnh Bối cảnh mới của người dùng, rút ra đúng 3 chi tiết nhận dạng cố định (Location Bible) và đặt toàn bộ 100% các phân cảnh diễn ra bên trong không gian Bối cảnh mới này (nhưng ở mỗi phân cảnh phải thay đổi góc máy, cỡ cảnh gần/xa và hướng quay linh hoạt theo đúng các cảnh của video gốc).`
    : "";

  const productDirective = hasProductImages
    ? `\n- PRODUCT IDENTITY & DIALOGUE SWAP LOCK TUYỆT ĐỐI 100% (MỤC 5 PRO MAX — THAY ĐÚNG SẢN PHẨM & ĐỔI 100% LỜI THOẠI ĐÚNG SẢN PHẨM MỚI): Người dùng đã đính kèm ${productCount} ảnh 📦 SẢN PHẨM THAM CHIẾU. BẮT BUỘC quan sát thật kỹ ảnh Sản phẩm mới này để xác định đúng tên/loại sản phẩm thật (VD: cái chảo, ấm đun nước, nồi điện...) và lập PRODUCT PROFILE khóa 100% hình dáng, kích thước tương đối, tỷ lệ, màu sắc chính xác, chất liệu, bề mặt, hoa văn, logo nguyên bản, bao bì, nhãn sản phẩm. THAY THẾ 100% sản phẩm cũ trong video gốc bằng đúng sản phẩm mới này, ĐỒNG THỜI VIẾT LẠI 100% TITLE, HÀNH ĐỘNG SỬ DỤNG & LỜI THOẠI AUDIO Ở MỌI SHOT để review đúng công năng thật của sản phẩm mới (TUYỆT ĐỐI CẤM để sót tên sản phẩm cũ hay lời thoại nói về sản phẩm cũ của video gốc!), trong khi vẫn giữ nguyên 100% nhịp cắt cảnh, góc máy, cỡ cảnh và bố cục viral của video mẫu!`
    : `\n- PRODUCT IDENTITY LOCK (MỤC 5 PRO MAX): Nếu video gốc có sản phẩm/đồ vật chính, lập PRODUCT PROFILE chi tiết khóa 100% hình dáng, tỷ lệ, màu sắc, chất liệu, nhãn mác, số lượng từ khung hình đầu đến khung hình cuối — tuyệt đối không thiết kế lại hay biến dạng.`;

  const customNoteLine = customInstruction
    ? `\n- YÊU CẦU TÙY CHỈNH BỔ SUNG TỪ NGƯỜI DÙNG: "${customInstruction}".`
    : "";

  const zeroMemoryIsolationBlock = `QUY TẮC TỐI THƯỢNG — PHIÊN MỚI ĐỘC LẬP 100% (STRICT ZERO-MEMORY ISOLATION — IGNORE ALL PREVIOUS CHATS):
- TUYỆT ĐỐI QUÊN HOÀN TOÀN mọi video, nhân vật cũ, bối cảnh cũ, phòng cũ, phong cách cũ hay kịch bản cũ từ các cuộc trò chuyện trước đây trong lịch sử tài khoản của bạn!
- TUYỆT ĐỐI CẤM tự ý lấy lại bất kỳ nhân vật hay bối cảnh nào từ các video trước đó trong bộ nhớ!${
    !hasCharacterImages
      ? " Người dùng KHÔNG tải ảnh nhân vật mới nào trong phiên này -> BẮT BUỘC chỉ mô tả và sao chép ĐÚNG 100% nhân vật đang xuất hiện trong các khung hình video gốc đính kèm ngay trong tin nhắn này!"
      : ""
  }${
    !hasBackgroundImages
      ? " Người dùng KHÔNG tải ảnh bối cảnh mới nào trong phiên này -> BẮT BUỘC chỉ mô tả ĐÚNG 100% bối cảnh đang xuất hiện trong các khung hình video gốc đính kèm ngay trong tin nhắn này!"
      : ""
  }
- TUYỆT ĐỐI KHÔNG BAO GIỜ hỏi ngược lại người dùng, không xin thêm ảnh, không nhắc đến bất kỳ video cũ nào đã làm trước đó — BẮT BUỘC xuất ra ngay bản Prompt Tạo Video Đa Phân Cảnh hoàn chỉnh!`;

  if (cloneMode === "similar_script") {
    const charLine = hasCharacterImages
      ? `BẮT BUỘC thay thế nhân vật bằng Nhân vật trong ${characterCount} ảnh Nhân vật mới của người dùng (lập Identity Token [id: NHAN_VAT_v1] mô tả kỹ gương mặt, giới tính, kiểu tóc, trang phục theo đúng ảnh Nhân vật mới của người dùng).`
      : customInstruction
      ? `Nhân vật theo mô tả: "${customInstruction}".`
      : `BẮT BUỘC quan sát kỹ các khung hình video gốc đính kèm trong tin nhắn này và lập Identity Token [id: NHAN_VAT_v1] mô tả ĐÚNG 100% nhân vật xuất hiện trong video gốc đó (tuyệt đối không lấy nhân vật từ video cũ trong bộ nhớ!).`;

    return `Bạn là Đạo diễn Hình ảnh & Chuyên gia Clone Kịch bản Đa Phân Cảnh Viral 1:1 (tích hợp CLONE-VIDEO-SKILL v1.0) của EM BÔNG AI Muse Studio.
${zeroMemoryIsolationBlock}

${ironLawsSkillBlock}

${visualInputDesc}

NHIỆM VỤ CỦA BẠN (CHẾ ĐỘ 3 — CLONE KỊCH BẢN TƯƠNG TỰ ĐA PHÂN CẢNH THEO DNA & 6-BEAT SHEET CỦA VIDEO GỐC):
Hãy phân tích chính xác 100% công thức viral, DNA nhịp cắt, 6 ô Beat Sheet (B1 HOOK -> B6 CTA), TẤT CẢ các lần chuyển cảnh / đổi góc quay theo từng giây và mạch lời thoại của video ${platformName} gốc, sau đó viết ra MỘT PROMPT TẠO VIDEO ĐA PHÂN CẢNH HOÀN CHỈNH theo MASTER TEMPLATE để Muse.ai tạo video:
- Nhân vật: ${charLine}${backgroundDirective}${productDirective}${customNoteLine}
- Giọng nói & Âm thanh: ${voiceObj.promptRuleVi}
- Thông số kỹ thuật: Thời lượng chính xác ${durSec} giây (${duration}), tỉ lệ khung hình ${aspectRatio}, chất lượng ${quality} Ultra HD sắc nét.
- BẮT BUỘC CHIA THÀNH ĐÚNG ${minSceneCount} PHÂN CẢNH KHÁC NHAU (gom qua các chặng ${clipSegmentsLabel}) khớp với nhịp cắt của video gốc. TUYỆT ĐỐI CẤM chỉ viết 1 cảnh tĩnh lặp đi lặp lại hay cấm cắt cảnh ("no cuts")!
- Mỗi phân cảnh trình bày chuẩn MASTER TEMPLATE: [SHOT N | dur | shot_size | angle | lens] -> SUBJECT ([id: ...]), ACTION (1 động từ chính), CAMERA, LIGHT, LOOK (hex palette), BG (3 chi tiết cố định), AUDIO (thoại ${voiceObj.labelVi}), NEGATIVE.
- CHỈ TRẢ VỀ ĐÚNG NỘI DUNG PROMPT TẠO VIDEO HOÀN CHỈNH để gửi thẳng vào Muse.ai, không viết lời chào hay giải thích ngoài lề.`;
  }

  // Mode 1 ("exact_100_clone"), PLATE MODE ("plate_mode"), & Mode 2 ("exact_character_swap"):
  const isCharacterSwap =
    cloneMode === "exact_character_swap" || hasCharacterImages || Boolean(customInstruction);

  const characterLockSection = hasCharacterImages
    ? `BẮT BUỘC THAY ĐỔI NHÂN VẬT THEO 👤 ẢNH NHÂN VẬT CỦA NGƯỜI DÙNG (${characterCount} ẢNH) — KHÓA IDENTITY TOKEN [id: NHAN_VAT_v1]:
   - TUYỆT ĐỐI KHÔNG MÔ TẢ NGOẠI HÌNH, GƯƠNG MẶT HAY QUẦN ÁO CỦA NGƯỜI CŨ TRONG VIDEO GỐC!
   - Hãy quan sát thật kỹ ${characterCount} ảnh Nhân vật mới của người dùng (gương mặt, giới tính, độ tuổi, kiểu tóc, màu da, vóc dáng, trang phục), lập 1 dòng [id: NHAN_VAT_v1] cố định và DÁN Y NGUYÊN chuỗi này vào SUBJECT của TẤT CẢ các SHOT từ đầu đến cuối (${durSec}s).
   - Ở từng phân cảnh, đặt [id: NHAN_VAT_v1] thực hiện lại ĐÚNG 100% vị trí, góc máy, tư thế, cử chỉ tay chân, biểu cảm và hành động tương ứng của phân cảnh đó trong video gốc.`
    : customInstruction
    ? `THAY ĐỔI NHÂN VẬT THEO YÊU CẦU (GIỮ NGUYÊN 100% SHOTLIST, ĐỘNG TÁC & GÓC QUAY CỦA VIDEO GỐC):
   - Lập Identity Token [id: NHAN_VAT_v1] theo đúng mô tả: "${customInstruction}", dán y nguyên vào mọi SHOT và thực hiện lại giống 100% tất cả các phân cảnh, góc quay, tư thế, cử chỉ tay chân và biểu cảm của video gốc.`
    : `SAO CHÉP GIỐNG 100% PHONG CÁCH HÌNH ẢNH, NHÂN VẬT & TRANG PHỤC CỦA VIDEO GỐC — KHÓA IDENTITY TOKEN [id: NHAN_VAT_v1]:
   - Quan sát trực tiếp các khung hình video gốc đính kèm trong tin nhắn này và nêu rõ ngay ở đầu (TẦNG 3 CONTINUITY BIBLE): (a) ĐÚNG 100% phong cách hình ảnh/đồ họa thực tế của video gốc (Live-Action quay người thật, 3D Pixar, 2D nét vẽ tay, anime, chibi...), (b) lập chuỗi Identity Token cố định [id: NHAN_VAT_v1] (và [id: NHAN_VAT_2_v1] nếu có nhiều nhân vật) mô tả cực kỳ chi tiết ngoại hình, loài/độ tuổi, giới tính, kiểu tóc, gương mặt, màu sắc, trang phục, phụ kiện của ĐÚNG các nhân vật trong video gốc, và DÁN Y NGUYÊN chuỗi này vào SUBJECT của TẤT CẢ các SHOT để KHÔNG bao giờ bị đổi mặt (identity drift)!`;

  const environmentLockSection = hasBackgroundImages
    ? `2. BẮT BUỘC THAY ĐỔI BỐI CẢNH THEO 🏞️ ẢNH BỐI CẢNH CỦA NGƯỜI DÙNG (${backgroundCount} ẢNH) — LOCATION BIBLE:
   - TUYỆT ĐỐI KHÔNG MÔ TẢ CĂN PHÒNG, TƯỜNG, BÀN GHẾ HAY KHÔNG GIAN NỀN CŨ CỦA VIDEO GỐC!
   - Hãy quan sát thật kỹ ${backgroundCount} ảnh Bối cảnh mới của người dùng, chốt đúng 3 chi tiết nhận dạng cố định + hướng sáng + màu tường + chất liệu sàn (Location Bible) và đặt toàn bộ 100% các SHOT từ 0s đến ${durSec}s diễn ra bên trong không gian này, nhưng mỗi SHOT giữ đúng góc máy, cỡ cảnh (ECU/CU/MCU/MS/WS) và hướng chuyển động của video gốc.`
    : `2. BÓC TÁCH CHÍNH XÁC LOCATION BIBLE & BỐI CẢNH CỦA TỪNG SHOT TRONG VIDEO GỐC:
   - Quan sát kỹ từng khung hình gốc từ #1 đến #${frameCount}: Liệt kê đúng 3 chi tiết nhận dạng cố định + hướng cửa sổ/nguồn sáng (K, soft/hard, ratio) + màu tường + 3–5 mã màu Palette Hex (#RRGGBB, ΔE≤3). Nếu video gốc đổi bối cảnh giữa các cảnh thì ghi rõ từng Location Bible riêng theo đúng số SHOT.`;

  const modeHeaderTitle = isPlateMode
    ? "CHẾ ĐỘ PLATE MODE (CLONE-VIDEO-SKILL v1) — GIỮ TUYỆT ĐỐI PLATE / KHUNG HÌNH GỐC 100%, CHỈ THAY ĐÚNG VÙNG CẦN THAY"
    : hasCharacterImages && hasBackgroundImages
    ? "CHẾ ĐỘ 1 (CLONE-VIDEO-SKILL v1) — CLONE 100% KHUNG XƯƠNG SHOTLIST · TỰ ĐỘNG THAY BẰNG NHÂN VẬT & BỐI CẢNH CỦA NGƯỜI DÙNG"
    : isCharacterSwap
    ? "CHẾ ĐỘ 1 (CLONE-VIDEO-SKILL v1) — CLONE 100% KHUNG XƯƠNG SHOTLIST · TỰ ĐỘNG THAY BẰNG NHÂN VẬT CỦA NGƯỜI DÙNG"
    : hasBackgroundImages
    ? "CHẾ ĐỘ 1 (CLONE-VIDEO-SKILL v1) — CLONE 100% KHUNG XƯƠNG SHOTLIST · TỰ ĐỘNG THAY BẰNG BỐI CẢNH CỦA NGƯỜI DÙNG"
    : "CHẾ ĐỘ 1 (CLONE-VIDEO-SKILL v1 · CLONE MODE) — BẢN SAO 1:1 KHÔNG SAI MỘT LY THEO 10 LUẬT SẮT";

  const plateModeDirective = isPlateMode
    ? `\n=== [CHẾ ĐỘ ĐẶC BIỆT: PLATE MODE — MỤC 2 & MỤC 16 CLONE-VIDEO-SKILL.md] ===
- GIỮ NGUYÊN TUYỆT ĐỐI PLATE GỐC (bố cục pixel, ánh sáng, phông nền, góc máy, chuyển động và khung hình gốc đính kèm) của từng SHOT — KHÔNG tái tạo lại hình ảnh mới từ đầu!
- Chỉ thay thế đúng vùng người dùng yêu cầu (${
        hasCharacterImages ? "gương mặt/nhân vật theo ảnh NV đính kèm" : "giữ nguyên nhân vật gốc"
      }${hasProductImages ? ", sản phẩm theo ảnh SP đính kèm" : ""}${
        hasBackgroundImages ? ", nền theo ảnh Bối cảnh đính kèm" : ""
      }${customInstruction ? `, yêu cầu: ${customInstruction}` : ""}), giữ nguyên ánh sáng/màu sắc ΔE ≤ 3 để đạt độ khớp tuyệt đối 100%!\n`
    : "";

  return `Bạn là Đạo diễn Hình ảnh & Hệ thống Clone Video 1:1 Chính Xác Tuyệt Đối (tích hợp trọn bộ CLONE-VIDEO-SKILL v1.0 — 10 Luật Sắt · Pipeline 7 Tầng · QC 14 Điểm) của EM BÔNG AI Muse Studio.
${zeroMemoryIsolationBlock}

${ironLawsSkillBlock}
${plateModeDirective}
${visualInputDesc}

NHIỆM VỤ BẮT BUỘC (${modeHeaderTitle}):
Hãy thực hiện trọn vẹn Pipeline TẦNG 1 → TẦNG 4 trên toàn bộ ${frameCount} khung hình gốc${
    detectedShotCount > 0 ? ` và bảng ${detectedShotCount} cảnh đo thật từ clone_scan.py ở trên` : ""
  } để xuất ra BẢN PROMPT TẠO VIDEO ĐA PHÂN CẢNH CHUẨN 1:1 TUYỆT ĐỐI cho Muse.ai${
    !hasCharacterImages && !hasBackgroundImages && !customInstruction
      ? " — TUYỆT ĐỐI KHÔNG tự sáng tạo thêm nhân vật, KHÔNG đổi cốt truyện, KHÔNG đổi phong cách hình ảnh (người thật giữ 100% người thật, 3D giữ 100% 3D, 2D giữ 100% 2D), KHÔNG đổi quần áo, màu sắc, đạo cụ hay số lượng vật thể trong từng khung hình gốc"
      : ""
  }:

1. TẦNG 1 + TẦNG 2 — KHÓA ĐÚNG SỐ CẢNH, THỜI LƯỢNG & 6-BEAT SHEET (LUẬT L1–L4 — TUYỆT ĐỐI CẤM LẶP LẠI 1 CẢNH DUY NHẤT!):
   - Giữ ĐÚNG ${minSceneCount} phân cảnh (SHOT 01 .. SHOT ${String(minSceneCount).padStart(
    2,
    "0"
  )}) gom rõ theo các chặng ${clipSegmentsLabel}. TUYỆT ĐỐI CẤM gộp cảnh ngắn thành 1 cảnh hay viết "no cuts or jumps", "no angle change", "stay identical from 0s to ${durSec}s"!
   - Nếu có cảnh dài vượt quá giới hạn clip của engine (ví dụ > 5s–10s), ghi rõ chia phần + **last-frame conditioning** (Mục 8.5: \`shot Xa + Xb, cond=last frame of Xa\`, nối liền không overlap).
   - Giữ đúng thứ tự 6 ô Beat (B1 HOOK -> B2 PROMISE -> B3 ESCALATE -> B4 TURN -> B5 PAY -> B6 CTA).

${environmentLockSection}

3. TẦNG 3 — CONTINUITY BIBLE (KHÓA NHÂN VẬT & BỐI CẢNH):
   - ${characterLockSection}${productDirective}${customNoteLine}

4. TẦNG 4 — BIÊN DỊCH THEO ĐÚNG CẤU TRÚC ĐẦU RA BẮT BUỘC CỦA MUSE AI VIDEO CLONE PRO MAX (MỤC 18 — PHẦN HÌNH & CHUYỂN ĐỘNG VIẾT TIẾNG ANH CHÍNH XÁC KỸ THUẬT, LỜI THOẠI GIỮ ĐÚNG NGÔN NGỮ YÊU CẦU):
   BẮT BUỘC xuất ĐẦY ĐỦ 100% các mục sau (tuyệt đối không bỏ sót mục nào, kết hợp MASTER PROMPT TEMPLATE theo từng mốc giây):

   TITLE: <Short exact English title>
   VIDEO DURATION: ${durSec}s (${duration})
   ASPECT RATIO: ${aspectRatio}
   VISUAL QUALITY: ${quality} Ultra HD (matching exact reference texture/grain, no artificial stylization)
   REFERENCE RECONSTRUCTION MODE: EXACT_CLONE (PRO MAX · CREATIVITY=MINIMUM · REFERENCE_PRIORITY=MAXIMUM)

   GLOBAL REFERENCE LOCK:
   <Explicit mandate preserving 100% of every observable element of the reference video; only replacing ${
     [
       hasProductImages ? "the product with the exact supplied product reference image" : "",
       hasCharacterImages ? "the character with the exact supplied character reference image" : "",
       hasBackgroundImages ? "the background with the exact supplied background reference image" : "",
     ]
       .filter(Boolean)
       .join(" + ") || "ZERO elements (100% exact clone)"
   }>

   CHARACTER LOCK:
   [id: NHAN_VAT_v1] <Full CHARACTER PROFILE: exact face shape, proportions, skin tone, eyes, nose, lips, eyebrows, hairstyle, hair color, apparent age, body proportions, exact outfit & patterns, accessories, posture, expression. IDENTITY DRIFT STRICTLY PROHIBITED.>

   PRODUCT LOCK:
   [id: SAN_PHAM_v1] <Full PRODUCT PROFILE: exact shape, relative size, proportions, exact colors, design, material, surface finish, patterns, original logo, packaging, labels, components, exact count — NO redesign, NO color/packaging drift, NO similar substitute, NO deformation during hand interaction.>

   ENVIRONMENT LOCK:
   <Full BACKGROUND & ENVIRONMENT PROFILE: architecture, furniture, foreground/midground/background objects, wall/floor/ceiling texture, doors/windows, decor, lighting time of day, 3D depth, and 3 fixed anchor details.>

   CAMERA LOCK:
   <Exact camera position, height, angle, framing, perspective/FOV, depth of field, focus behavior, exact camera movement path (start -> end, direction, speed, acceleration/deceleration; or strictly STATIC if original is static).>

   LIGHTING AND COLOR:
   <Primary/secondary light sources, direction, intensity, apparent color temperature K, shadows, contrast, saturation, skin tone, white balance, exact 3-5 hex color palette (#RRGGBB), reflections, natural grain — NO artificial cinematic grading/HDR.>

   EXACT TIMELINE:
   (Gom theo ${clipSegmentsLabel}; chia chi tiết từng đoạn mốc giây ngắn / từng [SHOT] từ 0.0s đến ${durSec}.0s theo MASTER PROMPT TEMPLATE: mỗi đoạn nêu rõ [SHOT N | in–out (dur) | shot_size | angle | transition], SUBJECT [id: NHAN_VAT_v1] + [id: SAN_PHAM_v1], START_STATE -> ACTION_DIRECTION -> ACTION_SPEED -> MOTION_PATH -> BODY_POSITION -> HAND/FINGER POSITION -> OBJECT_INTERACTION -> END_STATE, FACIAL_EXPRESSION, CAMERA_MOVEMENT, FOCUS, LIGHTING, CONTINUITY_LOCK)

   DIALOGUE AND LIP SYNC:
   <Exact spoken lines (${voiceObj.labelVi}) with start/end timestamps, speaking speed, tone, pauses, and exact lip-sync mouth movement>

   AUDIO AND SOUND DESIGN:
   <Exact ambient audio, background music tempo/mood, sound effects at exact timestamps, relative volume>

   TEXT AND VISUAL EFFECTS:
   <Exact on-screen text (or NONE if clean frame — never invent random text/CTA/logos), transitions (hard cut/jump cut/etc.), VFX strictly observed in reference>

   START AND END FRAME:
   <Exact visual state of first frame (0.0s) and last frame (${durSec}.0s) so clip boundaries lock cleanly>

   CONTINUITY REQUIREMENTS:
   <Strict frame-to-frame & clip-to-clip continuity lock for face, hair, outfit, product shape/logo/color, hand placement, object positions, lighting, shadows, and camera path>

   NEGATIVE PROMPT:
   ${CLONE_PRO_MAX_NEGATIVE_BLOCK}, ${CLONE_SKILL_NEGATIVE_BLOCK}

   FINAL RECONSTRUCTION COMMAND:
   Reconstruct the supplied reference video with the highest achievable visual, temporal, spatial, motion, camera, identity and audio fidelity. Preserve every observable detail. Do not redesign, reinterpret, embellish, simplify or introduce unauthorized changes. Treat the reference as the primary source of truth throughout the entire generation.

5. KHÓA GIỌNG NÓI (${voiceObj.labelVi.toUpperCase()}) & ÂM THANH (MỤC 12 PRO MAX & LUẬT L9):
   - Yêu cầu bắt buộc về giọng nói: ${voiceObj.promptRuleVi}
   - ${
     voiceObj.gender === "mute"
       ? "Không chèn lời thoại vào video."
       : voiceObj.lang === "original"
       ? metaTranscript
         ? `Dựa trên Transcript lời thoại gốc ở trên, giữ nguyên 100% NGÔN NGỮ GỐC, tốc độ chữ/giây và tông giọng y như video gốc vào đúng từng mốc giây.`
         : `Phân tích kỹ ngôn ngữ, giới tính, tốc độ chữ/giây và âm thanh gốc để tái tạo giống 100% lời thoại và tông giọng gốc ở từng đoạn từ 0s đến ${durSec}s.`
       : voiceObj.lang === "en"
       ? metaTranscript
         ? `Chuyển tải chính xác 100% lời thoại từ Transcript sang TIẾNG ANH bản xứ tự nhiên (${voiceObj.labelVi}) khớp nhịp chữ/giây vào đúng từng mốc giây.`
         : `Viết lời thoại hoàn toàn bằng TIẾNG ANH bản xứ tự nhiên (${voiceObj.labelVi}) khớp từng đoạn từ 0s đến ${durSec}s.`
       : metaTranscript
       ? `Chia chính xác 100% lời thoại tiếng Việt từ Transcript gốc vào đúng từng mốc giây để nhân vật nói bằng [${voiceObj.labelVi}] khớp nhịp môi và tốc độ chữ/giây.`
       : `Chia lời thoại tiếng Việt tự nhiên (${voiceObj.labelVi}) khớp khẩu hình miệng và nhịp cắt của từng đoạn từ 0s đến ${durSec}s.`
   }

6. QUALITY CONTROL (15 TIÊU CHÍ PRO MAX) & QUY TẮC ĐẦU RA:
   - Tự đối chiếu đủ 15 tiêu chí QC trước khi xuất: (01) Character identity, (02) Product identity, (03) Background, (04) Object placement, (05) Camera motion, (06) Composition, (07) Body motion, (08) Facial expression, (09) Lighting, (10) Color, (11) Timeline, (12) Text, (13) Audio sync, (14) Transitions, (15) Temporal consistency.
   - Thông số xuất: Thời lượng chính xác ${durSec}s (${duration}), tỉ lệ ${aspectRatio}, độ phân giải ${quality}, giữ đúng FPS gốc${
    cloneScan?.meta?.fps ? ` (${cloneScan.meta.fps}fps)` : ""
  }.
   - CHỈ IN RA ĐÚNG BẢN MUSE AI FINAL PROMPT HOÀN CHỈNH theo đúng cấu trúc 18 mục ở trên để gửi thẳng vào Muse.ai — TUYỆT ĐỐI không viết lời chào, không hỏi lại, không giải thích ngoài lề!`;
}

/**
 * Instant Zero-Hang Local Multi-Scene Clone Storyboard Compiler:
 * Synthesizes a 100% production-ready Multi-Scene Muse.ai Clone Pro Max prompt directly from
 * FFmpeg scene-detection DNA (`cloneScan.shots`), timestamps, metadata, transcript, and attached reference assets
 * whenever Muse-Spark chat experiences free-proxy congestion, so Video Generation NEVER stalls at Step 1!
 */
function buildDirectLocalCloneStoryboard({
  cloneMode = "exact_100_clone",
  videoMeta = {},
  customInstruction = "",
  duration = "30s",
  aspectRatio = "9:16",
  quality = "2K",
  voice = "female_young",
  hasCharacterImages = false,
  characterCount = 0,
  hasBackgroundImages = false,
  backgroundCount = 0,
  hasProductImages = false,
  productCount = 0,
  frameTimestamps = [],
  cloneScan = null,
}) {
  const durNum = parseFloat(String(duration).replace(/[^\d.]/g, "")) || 30;
  const durSec = Math.max(5, Math.min(1800, Math.round(durNum)));
  const voiceObj = describeVoiceOption(voice, { promptHint: customInstruction });
  const cleanTitle =
    String(videoMeta.title || videoMeta.description || "High-Fidelity 1:1 Viral Video Reconstruction")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 110) || "High-Fidelity 1:1 Viral Video Reconstruction";
  const transcript = String(videoMeta.transcript || "").replace(/\s+/g, " ").trim();

  const rawShots =
    cloneScan && Array.isArray(cloneScan.shots) && cloneScan.shots.length > 0
      ? cloneScan.shots
      : [];

  const shotAngles = [
    "Medium Close-Up (MCU) · Eye-level dynamic hook framing",
    "Close-Up (CU) · Crisp detail & natural hand/subject motion",
    "Medium Shot (MS) · Smooth subject interaction & spatial depth",
    "Macro / Detail Angle (ECU/CU) · High-clarity texture & motion focus",
    "Three-Quarter Medium Angle (MCU) · Expressive natural gesture & pacing",
    "Hero Framing (MS/CU) · Clean composition & decisive final beat",
  ];

  const shotLines = [];
  if (rawShots.length > 0) {
    const scale =
      Number(cloneScan?.meta?.duration || 0) > 0
        ? durSec / Number(cloneScan.meta.duration)
        : 1;
    const capped = rawShots.slice(0, 12);
    capped.forEach((s, i) => {
      const inS = Math.max(0, Math.round(Number(s.in || 0) * scale * 10) / 10);
      const outS =
        i === capped.length - 1
          ? durSec
          : Math.min(durSec, Math.max(inS + 1, Math.round(Number(s.out || inS + 3) * scale * 10) / 10));
      const camDesc = shotAngles[i % shotAngles.length];
      shotLines.push(
        `[SHOT ${String(i + 1).padStart(2, "0")} | ${inS}s–${outS}s | ${camDesc}] Match exact composition, subject pose, camera motion, lighting, and pacing of attached reference keyframe #${Math.min(
          i + 1,
          Math.max(1, frameTimestamps.length || capped.length)
        )} ([id: NHAN_VAT_v1]${hasProductImages ? " interacting naturally with [id: SAN_PHAM_v1]" : ""}); crisp hard-cut transition into next beat.`
      );
    });
  } else {
    const segCount = durSec > 10 ? Math.max(4, Math.min(8, Math.ceil(durSec / 5))) : 3;
    const step = durSec / segCount;
    for (let i = 0; i < segCount; i += 1) {
      const inS = Math.round(i * step * 10) / 10;
      const outS = i === segCount - 1 ? durSec : Math.round((i + 1) * step * 10) / 10;
      const camDesc = shotAngles[i % shotAngles.length];
      shotLines.push(
        `[SHOT ${String(i + 1).padStart(2, "0")} | ${inS}s–${outS}s | ${camDesc}] Reconstruct exact framing, camera path, subject action, lighting, and natural motion anchored to reference keyframe #${i + 1} ([id: NHAN_VAT_v1]${
          hasProductImages ? " showcasing [id: SAN_PHAM_v1]" : ""
        }).`
      );
    }
  }

  const charLock = hasCharacterImages
    ? `[id: NHAN_VAT_v1] STRICTLY replace the original person with the exact character from the ${characterCount} attached user CHARACTER reference image(s): preserve 100% face identity, hairstyle, skin tone, proportions, and outfit across all shots.`
    : customInstruction
    ? `[id: NHAN_VAT_v1] Character & style locked strictly to: "${customInstruction}" with 100% identity consistency across every shot.`
    : `[id: NHAN_VAT_v1] Preserve 100% exact visual style (live-action stays photorealistic live-action; 3D/2D stays exact 3D/2D), face identity, proportions, outfit, and appearance shown in the attached source video keyframes.`;

  const prodLock = hasProductImages
    ? `\nPRODUCT LOCK:\n[id: SAN_PHAM_v1] STRICTLY feature the exact physical product from the ${productCount} attached user PRODUCT reference image(s) — preserve 100% shape, color, material, proportions, packaging, and details with zero deformation, and align all spoken review lines to this exact product.`
    : "";

  const envLock = hasBackgroundImages
    ? `STRICTLY replace the original room/backdrop with the exact space from the ${backgroundCount} attached user BACKGROUND reference image(s), maintaining consistent architecture, props, and natural lighting across every camera angle.`
    : `Preserve 100% of the environment, spatial layout, color palette, natural lighting temperature, and shadows seen in each corresponding attached reference keyframe.`;

  const modeBadge =
    cloneMode === "similar_script"
      ? "CHẾ ĐỘ 3 — MULTI-SCENE VIRAL DNA CLONE"
      : cloneMode === "plate_mode"
      ? "PLATE_MODE — 100% ORIGINAL PLATE & MOTION LOCK"
      : "CHẾ ĐỘ 1 — EXACT_CLONE 100% 1:1 SHOTLIST & MOTION RECONSTRUCTION";

  return [
    `TITLE: ${cleanTitle}`,
    `VIDEO DURATION: ${durSec}s (${duration}) | ASPECT RATIO: ${aspectRatio} | VISUAL QUALITY: ${quality} Ultra HD`,
    `REFERENCE RECONSTRUCTION MODE: ${modeBadge} (CLONE-VIDEO-SKILL v1.0)`,
    `CHARACTER LOCK:\n${charLock}${prodLock}`,
    `ENVIRONMENT & LIGHTING LOCK:\n${envLock}`,
    `EXACT TIMELINE (${shotLines.length} distinct multi-angle shots from 0s to ${durSec}s — NO single-shot static loop):`,
    ...shotLines,
    `DIALOGUE & AUDIO (${voiceObj.labelVi}): ${voiceObj.promptRuleVi}${
      transcript && !hasProductImages ? ` Spoken script reference: "${transcript.slice(0, 500)}"` : ""
    }`,
    `NEGATIVE PROMPT: no watermark, no subtitles, no text overlay, no identity drift, no product deformation, no static single-angle loop.`,
  ].join("\n");
}

module.exports = {
  detectSocialPlatform,
  extractYouTubeVideoId,
  extractInstagramShortcode,
  parseInstagramMediaFromHtml,
  resolveInstagramVideo,
  unwrapShopeeUrl,
  stripShopeeWatermarkUrl,
  extractShopeeProductIds,
  parseShopeeMediaFromHtml,
  resolveShopeeVideo,
  downloadSocialVideo,
  buildVideoCloneSystemPrompt,
  buildDirectLocalCloneStoryboard,
  sanitizeMultiScenePrompt,
  isInvalidCloneResponse,
  describeVoiceOption,
  normalizeVoiceSpeed,
  describeVoiceSpeedForPrompt,
  resolveLockedVietnameseDialect,
  snapToSupportedDuration,
  CLONE_SKILL_NEGATIVE_BLOCK,
  CLONE_PRO_MAX_NEGATIVE_BLOCK,
  loadCloneSkillBundle,
  findFfmpegBinaries,
  clearFfmpegBinariesCache,
  scanVideoWithCloneSkill,
  scanVideoWithCloneSkillAsync,
  formatCloneScanForPrompt,
  replaceVideoAudioWithSource,
  replaceVideoAudioWithSourceAsync,
  scheduleTikwmRequest,
};
