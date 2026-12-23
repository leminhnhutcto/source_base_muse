"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);
const { findFfmpegBinaries } = require("./video-cloner");

function getEnvWithFfmpeg(bins) {
  const env = { ...process.env };
  if (bins && bins.dir) {
    const sep = process.platform === "win32" ? ";" : ":";
    env.PATH = `${bins.dir}${sep}${env.PATH || ""}`;
  }
  return env;
}

/**
 * Probes duration (in seconds) and whether the media file contains an audio stream.
 */
async function probeMediaAudioAndDuration(filePath) {
  const bins = findFfmpegBinaries();
  const env = getEnvWithFfmpeg(bins);

  if (bins.ffprobe) {
    try {
      const { stdout } = await execFileAsync(
        bins.ffprobe,
        [
          "-v",
          "quiet",
          "-print_format",
          "json",
          "-show_format",
          "-show_streams",
          filePath,
        ],
        { env, timeout: 15000, windowsHide: true }
      );
      const parsed = JSON.parse(stdout || "{}");
      const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
      const hasVideo = streams.some((s) => s.codec_type === "video");
      const hasAudio = streams.some((s) => s.codec_type === "audio");
      const dur =
        Number(parsed.format?.duration) ||
        Number(streams.find((s) => Number(s.duration) > 0)?.duration) ||
        0;
      return {
        durationSec: dur > 0 ? dur : 10,
        hasVideo,
        hasAudio,
      };
    } catch (_e) {
      // fall through to ffmpeg stderr probe
    }
  }

  if (!bins.ffmpeg) {
    throw new Error("Không tìm thấy bộ xử lý âm thanh FFmpeg trên hệ thống.");
  }

  try {
    await execFileAsync(bins.ffmpeg, ["-hide_banner", "-i", filePath], {
      env,
      timeout: 12000,
      windowsHide: true,
    });
  } catch (err) {
    const stderr = String(err?.stderr || err?.message || "");
    const durM = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i);
    let dur = 10;
    if (durM) {
      dur = Number(durM[1]) * 3600 + Number(durM[2]) * 60 + Number(durM[3]);
    }
    const hasAudio = /Stream\s+#\d+:\d+.*:\s*Audio:/i.test(stderr);
    const hasVideo = /Stream\s+#\d+:\d+.*:\s*Video:/i.test(stderr);
    return { durationSec: dur > 0 ? dur : 10, hasVideo, hasAudio };
  }

  return { durationSec: 10, hasVideo: true, hasAudio: false };
}

function getSidecarPaths(videoPath, cacheDir) {
  const absKey = path.resolve(videoPath).toLowerCase();
  const hash = crypto.createHash("sha1").update(absKey).digest("hex");
  return {
    audioPath: path.join(cacheDir, `${hash}.orig.m4a`),
    metaPath: path.join(cacheDir, `${hash}.meta.json`),
  };
}

/**
 * Caches the untouched original audio track of `videoPath` (outside `media/`) before the first BGM mix
 * so subsequent song swaps, volume tweaks, or "Khôi phục âm gốc" never double-stack background music!
 */
async function ensureOriginalAudioSidecar(videoPath, cacheDir, probeInfo) {
  if (!cacheDir) return { hasOrigAudio: probeInfo.hasAudio, origAudioPath: "" };
  fs.mkdirSync(cacheDir, { recursive: true });
  const { audioPath, metaPath } = getSidecarPaths(videoPath, cacheDir);

  if (fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
      if (Math.abs(Number(meta.durationSec || 0) - probeInfo.durationSec) < 1.0) {
        if (meta.hadOriginalAudio && fs.existsSync(audioPath) && fs.statSync(audioPath).size > 256) {
          return { hasOrigAudio: true, origAudioPath: audioPath, fromSidecar: true };
        }
        if (meta.hadOriginalAudio === false) {
          return { hasOrigAudio: false, origAudioPath: "", fromSidecar: true };
        }
      }
    } catch (_e) {
      // refresh stale sidecar
    }
  }

  if (!probeInfo.hasAudio) {
    fs.writeFileSync(
      metaPath,
      JSON.stringify({
        videoPath: path.resolve(videoPath),
        durationSec: probeInfo.durationSec,
        hadOriginalAudio: false,
        savedAt: Date.now(),
      }),
      "utf8"
    );
    return { hasOrigAudio: false, origAudioPath: "", fromSidecar: false };
  }

  const bins = findFfmpegBinaries();
  const env = getEnvWithFfmpeg(bins);
  const tmpAudio = `${audioPath}.${process.pid}.${Date.now()}.tmp.m4a`;
  try {
    await execFileAsync(
      bins.ffmpeg,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        videoPath,
        "-vn",
        "-ac",
        "2",
        "-ar",
        "48000",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        tmpAudio,
      ],
      { env, timeout: 45000, windowsHide: true }
    );
    if (fs.existsSync(tmpAudio) && fs.statSync(tmpAudio).size > 256) {
      fs.renameSync(tmpAudio, audioPath);
      fs.writeFileSync(
        metaPath,
        JSON.stringify({
          videoPath: path.resolve(videoPath),
          durationSec: probeInfo.durationSec,
          hadOriginalAudio: true,
          savedAt: Date.now(),
        }),
        "utf8"
      );
      return { hasOrigAudio: true, origAudioPath: audioPath, fromSidecar: false };
    }
  } catch (_e) {
    try {
      if (fs.existsSync(tmpAudio)) fs.unlinkSync(tmpAudio);
    } catch (_e2) {}
  }

  return { hasOrigAudio: probeInfo.hasAudio, origAudioPath: "", fromSidecar: false };
}

/**
 * Restores a video's original untouched audio stream (removing added BGM) losslessly (`-c:v copy`).
 */
async function restoreOriginalVideoAudio({ videoPath, cacheDir }) {
  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error("Không tìm thấy file video trên ổ đĩa.");
  }
  if (!cacheDir) {
    return { ok: false, restored: false, reason: "Chưa có bản lưu âm gốc." };
  }
  const { audioPath, metaPath } = getSidecarPaths(videoPath, cacheDir);
  if (!fs.existsSync(metaPath)) {
    return { ok: true, restored: false, reason: "Video này chưa từng chèn nhạc nền." };
  }

  const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg) {
    throw new Error("Không tìm thấy FFmpeg để khôi phục âm thanh.");
  }
  const env = getEnvWithFfmpeg(bins);
  const tmpOut = `${videoPath}.${process.pid}.${Date.now()}.restore.mp4`;

  try {
    if (meta.hadOriginalAudio && fs.existsSync(audioPath)) {
      await execFileAsync(
        bins.ffmpeg,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-i",
          videoPath,
          "-i",
          audioPath,
          "-map",
          "0:v:0",
          "-map",
          "1:a:0",
          "-c:v",
          "copy",
          "-c:a",
          "copy",
          "-movflags",
          "+faststart",
          tmpOut,
        ],
        { env, timeout: 60000, windowsHide: true }
      );
    } else {
      await execFileAsync(
        bins.ffmpeg,
        [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-i",
          videoPath,
          "-c:v",
          "copy",
          "-an",
          "-movflags",
          "+faststart",
          tmpOut,
        ],
        { env, timeout: 60000, windowsHide: true }
      );
    }

    if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size < 512) {
      throw new Error("File video sau khi khôi phục âm gốc không hợp lệ.");
    }
    fs.renameSync(tmpOut, videoPath);
    try {
      if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
    } catch (_e) {}
    return { ok: true, restored: true };
  } finally {
    try {
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    } catch (_e) {}
  }
}

/**
 * Mixes background music (`bgmPath`) into `videoPath` losslessly (`-c:v copy`, 48kHz stereo AAC):
 * - `keepOriginalAudio: true` -> keeps spoken voice crisp at `originalVolume` and layers looped/faded BGM underneath at `bgmVolume`.
 * - `keepOriginalAudio: false` -> mutes original video audio and replaces 100% with the BGM track.
 */
async function mixBackgroundMusicIntoVideo({
  videoPath,
  bgmPath,
  cacheDir = "",
  keepOriginalAudio = true,
  bgmVolume = 0.24,
  originalVolume = 1.0,
  fadeSec = 0.8,
}) {
  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error("Không tìm thấy file video cần chèn nhạc.");
  }
  if (!bgmPath || !fs.existsSync(bgmPath)) {
    throw new Error("Không tìm thấy file nhạc nền đã chọn.");
  }

  const bins = findFfmpegBinaries();
  if (!bins.ffmpeg) {
    throw new Error("Không tìm thấy bộ xử lý FFmpeg trên hệ thống.");
  }
  const env = getEnvWithFfmpeg(bins);

  const probe = await probeMediaAudioAndDuration(videoPath);
  const dur = Math.max(1.0, Number(probe.durationSec) || 10);
  const sidecar = await ensureOriginalAudioSidecar(videoPath, cacheDir, probe);

  const clampedBgmVol = Math.max(0.02, Math.min(2.0, Number(bgmVolume) || 0.24));
  const clampedOrigVol = Math.max(0.1, Math.min(2.0, Number(originalVolume) || 1.0));
  const effFade = Math.min(Math.max(0.2, Number(fadeSec) || 0.8), Math.max(0.2, dur / 4));
  const fadeOutStart = Math.max(0, dur - effFade);

  const shouldMixVoice = Boolean(keepOriginalAudio && sidecar.hasOrigAudio);
  const tmpOut = `${videoPath}.${process.pid}.${Date.now()}.bgm.mp4`;

  try {
    let args;
    if (shouldMixVoice) {
      const voiceInputPath = sidecar.origAudioPath || videoPath;
      const useExternalVoice = Boolean(sidecar.origAudioPath && fs.existsSync(sidecar.origAudioPath));
      if (useExternalVoice) {
        const filter =
          `[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${clampedOrigVol.toFixed(3)}[va];` +
          `[2:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,` +
          `afade=t=in:st=0:d=${effFade.toFixed(2)},afade=t=out:st=${fadeOutStart.toFixed(2)}:d=${effFade.toFixed(2)},volume=${clampedBgmVol.toFixed(3)}[ba];` +
          `[va][ba]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.96[aout]`;
        args = [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-i",
          videoPath,
          "-i",
          voiceInputPath,
          "-stream_loop",
          "-1",
          "-i",
          bgmPath,
          "-filter_complex",
          filter,
          "-map",
          "0:v:0",
          "-map",
          "[aout]",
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
          tmpOut,
        ];
      } else {
        const filter =
          `[0:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${clampedOrigVol.toFixed(3)}[va];` +
          `[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,` +
          `afade=t=in:st=0:d=${effFade.toFixed(2)},afade=t=out:st=${fadeOutStart.toFixed(2)}:d=${effFade.toFixed(2)},volume=${clampedBgmVol.toFixed(3)}[ba];` +
          `[va][ba]amix=inputs=2:duration=first:dropout_transition=2:normalize=0,alimiter=limit=0.96[aout]`;
        args = [
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-i",
          videoPath,
          "-stream_loop",
          "-1",
          "-i",
          bgmPath,
          "-filter_complex",
          filter,
          "-map",
          "0:v:0",
          "-map",
          "[aout]",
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
          tmpOut,
        ];
      }
    } else {
      // Replace audio 100% with BGM (or add BGM to silent video)
      const filter =
        `[1:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,` +
        `afade=t=in:st=0:d=${effFade.toFixed(2)},afade=t=out:st=${fadeOutStart.toFixed(2)}:d=${effFade.toFixed(2)},` +
        `volume=${clampedBgmVol.toFixed(3)},alimiter=limit=0.96[aout]`;
      args = [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        videoPath,
        "-stream_loop",
        "-1",
        "-i",
        bgmPath,
        "-filter_complex",
        filter,
        "-map",
        "0:v:0",
        "-map",
        "[aout]",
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
        dur.toFixed(3),
        "-movflags",
        "+faststart",
        tmpOut,
      ];
    }

    await execFileAsync(bins.ffmpeg, args, {
      env,
      timeout: 90000,
      windowsHide: true,
    });

    if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size < 512) {
      throw new Error("Không xuất được file video sau khi chèn nhạc nền.");
    }
    fs.renameSync(tmpOut, videoPath);

    return {
      ok: true,
      durationSec: dur,
      keptOriginalVoice: shouldMixVoice,
      bgmVolume: clampedBgmVol,
    };
  } finally {
    try {
      if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut);
    } catch (_e) {}
  }
}

/**
 * Selects a BGM track for item `index` according to `trackMode` ("single", "rotate_all", "rotate_custom", "random").
 */
function pickBgmTrackForBatchIndex(vieneu, { trackId = "", trackMode = "single", index = 0 } = {}) {
  const allTracks = typeof vieneu?.listBgmTracks === "function" ? vieneu.listBgmTracks() : [];
  if (!allTracks.length) return null;

  const customTracks = allTracks.filter((t) => !t.builtin);
  let chosen = null;

  if (trackMode === "rotate_custom" && customTracks.length > 0) {
    chosen = customTracks[index % customTracks.length];
  } else if (trackMode === "rotate_all") {
    const pool = customTracks.length > 0 ? customTracks : allTracks;
    chosen = pool[index % pool.length];
  } else if (trackMode === "random") {
    const pool = customTracks.length > 0 ? customTracks : allTracks;
    chosen = pool[Math.floor(Math.random() * pool.length)];
  } else {
    chosen = allTracks.find((t) => t.id === trackId || t.filename === trackId) || allTracks[0];
  }

  const filePath = chosen ? vieneu.resolveBgmTrackPath(chosen.id) : "";
  if (!filePath || !fs.existsSync(filePath)) return null;
  return {
    id: chosen.id,
    name: chosen.name,
    filename: chosen.filename,
    filePath,
  };
}

module.exports = {
  probeMediaAudioAndDuration,
  mixBackgroundMusicIntoVideo,
  restoreOriginalVideoAudio,
  pickBgmTrackForBatchIndex,
};
