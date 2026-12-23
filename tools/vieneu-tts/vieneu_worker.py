#!/usr/bin/env python3
"""
Persistent JSON-Lines RPC worker for VieNeu-TTS (github.com/pnnbao97/VieNeu-TTS),
built-in ONNX Vocal/BGM Separation (Resemble-Enhance core inside VieNeu),
and local Faster-Whisper timestamped speech recognition for EM BONG AI Muse Studio.

Protocol:
  - Reads one JSON command per line from stdin.
  - Writes one JSON response per line to REAL_STDOUT.
  - All library stdout/stderr logs are redirected to stderr so JSON framing never breaks.
"""

import hashlib
import json
import os
import re
import sys
import time
import traceback

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
os.environ.setdefault("PYTHONUTF8", "1")
os.environ.setdefault("ORT_LOGGING_LEVEL", "3")

REAL_STDOUT = sys.stdout
if hasattr(REAL_STDOUT, "reconfigure"):
    REAL_STDOUT.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stdin, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

# Redirect Python stdout -> stderr so library prints never pollute JSON-RPC stream
sys.stdout = sys.stderr

TTS_CACHE = {}
ENROLLED_CACHE = {}
WHISPER_CACHE = {}

HALLUCINATION_RE = re.compile(
    r"(?:hãy\s+subscribe|ghiền\s+mì\s+gõ|đăng\s+ký\s+kênh\s+để\s+không\s+bỏ\s+lỡ|"
    r"cảm\s+ơn\s+các\s+bạn\s+đã\s+xem\s+video|hẹn\s+gặp\s+lại\s+các\s+bạn\s+trong\s+những\s+video|"
    r"subtitles?\s+by|amara\.org|thank\s+you\s+for\s+watching|please\s+subscribe)",
    re.IGNORECASE,
)


def send_json(obj):
    REAL_STDOUT.write(json.dumps(obj, ensure_ascii=False) + "\n")
    REAL_STDOUT.flush()


def log_err(msg):
    sys.stderr.write(f"[vieneu_worker] {msg}\n")
    sys.stderr.flush()


def get_tts(mode="v3turbo", precision="fp32"):
    clean_mode = "v3nano" if str(mode or "").strip().lower() == "v3nano" else "v3turbo"
    cache_key = (clean_mode, str(precision or "fp32").strip().lower())
    if cache_key in TTS_CACHE:
        return TTS_CACHE[cache_key]

    from vieneu import Vieneu

    t0 = time.time()
    log_err(f"Đang nạp Engine Clone Giọng AI ({clean_mode})...")
    kwargs = {"mode": clean_mode}
    if clean_mode == "v3turbo" and cache_key[1] in ("fp32", "int8"):
        kwargs["precision"] = cache_key[1]
    tts = Vieneu(**kwargs)
    TTS_CACHE[cache_key] = tts
    log_err(f"Đã nạp xong Engine Clone Giọng AI ({clean_mode}) trong {time.time() - t0:.2f}s")
    return tts


def format_preset_voices(tts):
    out = []
    try:
        raw = tts.list_preset_voices() or []
        for item in raw:
            if isinstance(item, (list, tuple)) and len(item) >= 2:
                label, vid = str(item[0]), str(item[1])
                out.append({"id": vid, "label": label})
            elif isinstance(item, str):
                out.append({"id": item, "label": item})
    except Exception as exc:
        log_err(f"list_preset_voices error: {exc}")
    return out


def resolve_cloned_alias(tts, mode, ref_audio, denoise=True):
    abs_ref = os.path.abspath(str(ref_audio or "").strip())
    if not abs_ref or not os.path.isfile(abs_ref):
        raise FileNotFoundError(f"Không tìm thấy file giọng mẫu: {abs_ref}")
    st = os.stat(abs_ref)
    key = (mode, abs_ref, int(st.st_mtime_ns), int(st.st_size), bool(denoise))
    if key in ENROLLED_CACHE:
        return ENROLLED_CACHE[key]

    digest = hashlib.sha1(f"{abs_ref}:{st.st_mtime_ns}:{denoise}".encode("utf-8")).hexdigest()[:12]
    alias = f"__embong_clone_{digest}"
    t0 = time.time()
    log_err(f"Enrolling cloned voice {alias} from {os.path.basename(abs_ref)} (denoise={denoise})...")
    if hasattr(tts, "add_voice"):
        tts.add_voice(alias, abs_ref, denoise=bool(denoise), save=False)
        ENROLLED_CACHE[key] = alias
        log_err(f"Enrolled cloned voice {alias} in {time.time() - t0:.2f}s")
        return alias
    return ""


def synth_one(tts, mode, text, voice="", ref_audio="", denoise=True, silence_p=0.06, crossfade_p=0.025):
    clean_text = " ".join(str(text or "").split()).strip()
    if not clean_text:
        raise ValueError("Nội dung văn bản đọc bị trống.")

    use_voice = str(voice or "").strip()
    abs_ref = str(ref_audio or "").strip()

    infer_kwargs = {}
    if mode != "v3nano":
        # Tight natural breath & gentle crossfade between internal chunks -> 100% continuous flowing speech
        infer_kwargs["silence_p"] = float(silence_p)
        infer_kwargs["crossfade_p"] = float(crossfade_p)

    if abs_ref:
        alias = resolve_cloned_alias(tts, mode, abs_ref, denoise=denoise)
        if alias:
            return tts.infer(clean_text, voice=alias, **infer_kwargs)
        return tts.infer(clean_text, ref_audio=abs_ref, denoise=bool(denoise), **infer_kwargs)

    if not use_voice:
        presets = format_preset_voices(tts)
        use_voice = presets[0]["id"] if presets else "Ngọc Huyền"

    return tts.infer(clean_text, voice=use_voice, **infer_kwargs)


def denoise_long_mono(den, mono_44k, sr=44100, chunk_sec=20.0, overlap_sec=1.0):
    """Run OnnxDenoiser cleanly across arbitrary-length audio using Hann overlap-add."""
    import numpy as np

    n = len(mono_44k)
    chunk_len = int(chunk_sec * sr)
    if n <= int(24.0 * sr):
        out = den.denoise(mono_44k, sr)
        return out[:n].astype(np.float32)

    ov = int(overlap_sec * sr)
    step = max(sr, chunk_len - ov)
    acc = np.zeros(n, dtype=np.float32)
    wsum = np.zeros(n, dtype=np.float32)
    win = np.hanning(chunk_len).astype(np.float32)
    # Keep flat interior weights so edges crossfade smoothly
    fade = np.linspace(0.0, 1.0, ov, dtype=np.float32)

    pos = 0
    while pos < n:
        end = min(n, pos + chunk_len)
        seg = mono_44k[pos:end]
        clean = den.denoise(seg, sr)[: len(seg)].astype(np.float32)
        w = np.ones(len(seg), dtype=np.float32)
        if pos > 0 and len(seg) > ov:
            w[:ov] = fade
        if end < n and len(seg) > ov:
            w[-ov:] = fade[::-1]
        acc[pos:end] += clean * w
        wsum[pos:end] += w
        if end >= n:
            break
        pos += step

    return (acc / np.maximum(wsum, 1e-6)).astype(np.float32)


def separate_vocals_and_bgm(tts, input_path, vocals_out_path, bgm_out_path):
    """
    Uses VieNeu's built-in Resemble-Enhance ONNX denoiser ONCE on mono to extract:
      1. Pure isolated vocals (16kHz mono WAV) -> crystal-clear Whisper STT with zero BGM interference.
      2. Stereo instrumental BGM/SFX (48kHz stereo WAV) -> original music with old AI voice removed!
    """
    import numpy as np
    import soundfile as sf
    import soxr

    t0 = time.time()
    den = getattr(getattr(tts, "engine", None), "denoiser", None)
    if den is None:
        raise RuntimeError("Bộ khử nhiễu AI không khả dụng trên backend hiện tại.")

    audio, sr = sf.read(input_path, dtype="float32")
    if audio.ndim == 1:
        stereo = np.stack([audio, audio], axis=1)
    else:
        stereo = audio[:, :2].astype(np.float32)

    if int(sr) != 44100:
        L = soxr.resample(stereo[:, 0], int(sr), 44100).astype(np.float32)
        R = soxr.resample(stereo[:, 1], int(sr), 44100).astype(np.float32)
        stereo = np.stack([L, R], axis=1)
        sr = 44100

    mono = (0.5 * (stereo[:, 0] + stereo[:, 1])).astype(np.float32)
    vocals_44k = denoise_long_mono(den, mono, sr=44100)

    # Optimal least-squares center-vocal subtraction per stereo channel preserves stereo music width
    v_energy = float(np.dot(vocals_44k, vocals_44k)) + 1e-8
    aL = float(np.clip(np.dot(stereo[:, 0], vocals_44k) / v_energy, 0.0, 1.35))
    aR = float(np.clip(np.dot(stereo[:, 1], vocals_44k) / v_energy, 0.0, 1.35))
    bgm_L = stereo[:, 0] - aL * vocals_44k
    bgm_R = stereo[:, 1] - aR * vocals_44k

    # Gentle residual vocal suppression during active vocal peaks so zero ghost AI voice bleeds through
    win_n = max(1, int(0.04 * 44100))
    kernel = np.ones(win_n, dtype=np.float32) / float(win_n)
    v_env = np.sqrt(np.convolve(vocals_44k ** 2, kernel, mode="same") + 1e-10)
    v_peak = float(np.percentile(v_env, 95)) + 1e-6
    v_norm = np.clip(v_env / v_peak, 0.0, 1.0)
    # Soft 28% dip only during strong old-vocal peaks (music stays continuous, old voice residue gone)
    suppress = (1.0 - 0.28 * v_norm).astype(np.float32)
    bgm_stereo_44k = np.stack([bgm_L * suppress, bgm_R * suppress], axis=1)

    def rms_db(x):
        return round(float(20.0 * np.log10(float(np.sqrt(np.mean(x ** 2))) + 1e-9)), 2)

    orig_db = rms_db(mono)
    voc_db = rms_db(vocals_44k)
    bgm_db = rms_db(bgm_stereo_44k)

    # Save 16kHz mono isolated vocals for Whisper STT
    os.makedirs(os.path.dirname(os.path.abspath(vocals_out_path)), exist_ok=True)
    voc_16k = soxr.resample(vocals_44k, 44100, 16000).astype(np.float32)
    sf.write(vocals_out_path, voc_16k, 16000, subtype="PCM_16")

    # Save 48kHz stereo instrumental BGM for final mix
    os.makedirs(os.path.dirname(os.path.abspath(bgm_out_path)), exist_ok=True)
    bgm_L48 = soxr.resample(bgm_stereo_44k[:, 0], 44100, 48000).astype(np.float32)
    bgm_R48 = soxr.resample(bgm_stereo_44k[:, 1], 44100, 48000).astype(np.float32)
    bgm_48k = np.clip(np.stack([bgm_L48, bgm_R48], axis=1), -0.98, 0.98)
    sf.write(bgm_out_path, bgm_48k, 48000, subtype="PCM_16")

    return {
        "vocalsOutPath": vocals_out_path,
        "bgmOutPath": bgm_out_path,
        "origMeanDb": orig_db,
        "vocalsMeanDb": voc_db,
        "bgmMeanDb": bgm_db,
        "durationSec": round(len(mono) / 44100.0, 3),
        "elapsedSec": round(time.time() - t0, 3),
    }


def get_whisper(model_size="small"):
    clean = str(model_size or "small").strip().lower()
    if clean not in ("tiny", "base", "small", "medium"):
        clean = "small"
    if clean in WHISPER_CACHE:
        return WHISPER_CACHE[clean]

    from faster_whisper import WhisperModel

    t0 = time.time()
    log_err(f"Loading Faster-Whisper ({clean}, int8, cpu)...")
    model = WhisperModel(clean, device="cpu", compute_type="int8")
    WHISPER_CACHE[clean] = model
    log_err(f"Loaded Faster-Whisper ({clean}) in {time.time() - t0:.2f}s")
    return model


def load_audio_16k_mono(audio_path):
    """Decode WAV/FLAC/OGG directly to 16kHz mono float32 numpy array (bypasses PyAV quirks)."""
    import numpy as np
    import soundfile as sf
    import soxr

    wav, sr = sf.read(audio_path, dtype="float32")
    if wav.ndim > 1:
        wav = wav.mean(axis=1)
    if int(sr) != 16000:
        wav = soxr.resample(wav, int(sr), 16000).astype("float32")
    return np.ascontiguousarray(wav, dtype=np.float32)


def is_hallucinated_text(text):
    clean = " ".join(str(text or "").split()).strip()
    if len(clean) < 2:
        return True
    if HALLUCINATION_RE.search(clean):
        return True
    # Detect repetitive loop hallucinations ("tuyệt vời, tuyệt vời, tuyệt vời, tuyệt vời")
    words = [w.strip(".,!?;:\"'").lower() for w in clean.split() if w.strip(".,!?;:\"'")]
    if len(words) >= 6:
        unique_ratio = len(set(words)) / float(len(words))
        if unique_ratio < 0.36:
            return True
    return False


def split_long_whisper_segment(seg, max_dur=12.0, total_dur=0.0):
    """Keep natural continuous phrasing; only split very long (>12s) runs at punctuation."""
    text = " ".join(str(seg.text or "").split()).strip()
    if not text or is_hallucinated_text(text):
        return []
    start = max(0.0, float(seg.start or 0.0))
    end = max(start, float(seg.end or start))
    # Drop tail micro-glitches (e.g. 30.00 -> 30.02s phantom repeats)
    if (end - start) < 0.16 or (total_dur > 1.0 and start >= total_dur - 0.14):
        return []

    words = getattr(seg, "words", None) or []
    if (end - start) <= max_dur or len(words) < 6:
        return [{"start": round(start, 3), "end": round(end, 3), "text": text}]

    chunks = []
    cur_words = []
    cur_start = None
    for w in words:
        w_text = str(getattr(w, "word", "") or "")
        w_start = float(getattr(w, "start", start) or start)
        w_end = float(getattr(w, "end", w_start + 0.1) or (w_start + 0.1))
        if cur_start is None:
            cur_start = w_start
        cur_words.append((w_text, w_start, w_end))
        elapsed = w_end - cur_start
        ends_punct = bool(w_text.strip() and w_text.strip()[-1] in ".?!;")
        if (elapsed >= 6.0 and ends_punct) or elapsed >= max_dur:
            chunk_txt = " ".join("".join(x[0] for x in cur_words).split()).strip()
            if chunk_txt and not is_hallucinated_text(chunk_txt):
                chunks.append({
                    "start": round(cur_start, 3),
                    "end": round(max(cur_start + 0.2, w_end), 3),
                    "text": chunk_txt,
                })
            cur_words = []
            cur_start = None

    if cur_words:
        chunk_txt = " ".join("".join(x[0] for x in cur_words).split()).strip()
        if chunk_txt and not is_hallucinated_text(chunk_txt):
            chunks.append({
                "start": round(cur_start if cur_start is not None else start, 3),
                "end": round(max((cur_start or start) + 0.2, cur_words[-1][2]), 3),
                "text": chunk_txt,
            })

    return chunks if chunks else [{"start": round(start, 3), "end": round(end, 3), "text": text}]


def transcribe_with_gap_rescue(model, audio_np, language="vi", initial_prompt=""):
    """
    Two-pass high-recall transcription on isolated vocals:
      Pass 1: Sensitive VAD + condition_on_previous_text=False (zero loop hallucinations).
      Pass 2: Rescues any >= 3.2s gap that still has clear speech energy (> -36dB) using vad_filter=False!
    """
    import numpy as np

    total_dur = len(audio_np) / 16000.0
    base_kwargs = {
        "language": None if language == "auto" else language,
        "word_timestamps": True,
        "beam_size": 5,
        "condition_on_previous_text": False,
        "repetition_penalty": 1.15,
        "no_speech_threshold": 0.68,
        "compression_ratio_threshold": 2.4,
    }
    if initial_prompt:
        base_kwargs["initial_prompt"] = initial_prompt[:450]

    raw_segs, info = model.transcribe(
        audio_np,
        vad_filter=True,
        vad_parameters={
            "threshold": 0.24,
            "min_speech_duration_ms": 150,
            "min_silence_duration_ms": 250,
            "speech_pad_ms": 240,
        },
        **base_kwargs,
    )

    segments = []
    for seg in raw_segs:
        segments.extend(split_long_whisper_segment(seg, max_dur=12.0, total_dur=total_dur))

    # Pass 2: Rescue any >= 3.2s silent-looking gap that actually has vocal energy > -36 dB
    gaps = []
    cursor = 0.0
    for s in sorted(segments, key=lambda x: x["start"]):
        if s["start"] - cursor >= 3.2:
            gaps.append((cursor, s["start"]))
        cursor = max(cursor, s["end"])
    if total_dur - cursor >= 3.2:
        gaps.append((cursor, total_dur))

    for g_start, g_end in gaps:
        i0 = max(0, int(g_start * 16000))
        i1 = min(len(audio_np), int(g_end * 16000))
        sl = audio_np[i0:i1]
        if len(sl) < 16000:
            continue
        rms_db = 20.0 * np.log10(float(np.sqrt(np.mean(sl ** 2))) + 1e-9)
        if rms_db < -36.5:
            continue
        try:
            rescued, _ = model.transcribe(sl, vad_filter=False, **base_kwargs)
            for rseg in rescued:
                for item in split_long_whisper_segment(rseg, max_dur=12.0, total_dur=len(sl) / 16000.0):
                    abs_s = round(g_start + item["start"], 3)
                    abs_e = round(min(g_end, g_start + item["end"]), 3)
                    if abs_e - abs_s >= 0.25:
                        segments.append({"start": abs_s, "end": abs_e, "text": item["text"]})
        except Exception as exc:
            log_err(f"Gap rescue [{g_start:.1f}-{g_end:.1f}s] error: {exc}")

    # Sort & deduplicate consecutive identical phantom phrases
    segments.sort(key=lambda x: x["start"])
    deduped = []
    for seg in segments:
        if deduped and seg["text"].strip().lower() == deduped[-1]["text"].strip().lower():
            if seg["start"] - deduped[-1]["end"] < 1.5:
                continue
        deduped.append(seg)

    return deduped, info, total_dur


def handle_command(req):
    cmd = str(req.get("cmd") or "").strip().lower()
    req_id = req.get("id")

    if cmd == "shutdown":
        send_json({"id": req_id, "ok": True, "shutdown": True})
        sys.exit(0)

    if cmd == "ping":
        has_whisper = False
        try:
            import faster_whisper  # noqa: F401
            has_whisper = True
        except Exception:
            has_whisper = False
        has_vieneu = False
        try:
            import vieneu  # noqa: F401
            has_vieneu = True
        except Exception:
            has_vieneu = False
        return {
            "id": req_id,
            "ok": has_vieneu,
            "hasVieneu": has_vieneu,
            "hasWhisper": has_whisper,
            "python": sys.version.split()[0],
        }

    if cmd == "voices":
        mode = req.get("mode", "v3turbo")
        tts = get_tts(mode=mode)
        return {
            "id": req_id,
            "ok": True,
            "mode": mode,
            "sampleRate": int(getattr(tts, "sample_rate", 48000)),
            "voices": format_preset_voices(tts),
        }

    if cmd == "separate_audio":
        input_path = str(req.get("inputPath") or "").strip()
        vocals_out = str(req.get("vocalsOutPath") or "").strip()
        bgm_out = str(req.get("bgmOutPath") or "").strip()
        if not input_path or not os.path.isfile(input_path):
            raise FileNotFoundError(f"Không tìm thấy file âm thanh gốc: {input_path}")
        tts = get_tts(mode="v3turbo")
        sep = separate_vocals_and_bgm(tts, input_path, vocals_out, bgm_out)
        return {"id": req_id, "ok": True, **sep}

    if cmd == "denoise":
        mode = req.get("mode", "v3turbo")
        input_path = str(req.get("inputPath") or "").strip()
        output_path = str(req.get("outputPath") or "").strip()
        max_seconds = float(req.get("maxSeconds") or 8.0)
        if not input_path or not os.path.isfile(input_path):
            raise FileNotFoundError(f"Không tìm thấy file âm thanh đầu vào: {input_path}")
        if not output_path:
            raise ValueError("Thiếu outputPath cho denoise")
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
        tts = get_tts(mode=mode)
        t0 = time.time()
        if hasattr(tts, "denoise"):
            wav, sr = tts.denoise(input_path, out_path=output_path, max_seconds=max_seconds)
            dur = float(len(wav)) / float(sr or 44100)
            return {
                "id": req_id,
                "ok": True,
                "outputPath": output_path,
                "sampleRate": int(sr or 44100),
                "durationSec": round(dur, 3),
                "elapsedSec": round(time.time() - t0, 3),
            }
        raise RuntimeError("Engine hiện tại không hỗ trợ khử nhiễu denoise")

    if cmd == "synthesize":
        mode = req.get("mode", "v3turbo")
        text = str(req.get("text") or "").strip()
        voice = str(req.get("voice") or "").strip()
        ref_audio = str(req.get("refAudio") or "").strip()
        denoise = bool(req.get("denoise", True))
        output_path = str(req.get("outputPath") or "").strip()
        silence_p = float(req.get("silenceP", 0.06))
        crossfade_p = float(req.get("crossfadeP", 0.025))
        if not output_path:
            raise ValueError("Thiếu outputPath")
        os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
        tts = get_tts(mode=mode)
        t0 = time.time()
        audio = synth_one(
            tts,
            mode,
            text,
            voice=voice,
            ref_audio=ref_audio,
            denoise=denoise,
            silence_p=silence_p,
            crossfade_p=crossfade_p,
        )
        tts.save(audio, output_path)
        sr = int(getattr(tts, "sample_rate", 48000))
        dur = float(len(audio)) / float(sr or 48000)
        return {
            "id": req_id,
            "ok": True,
            "outputPath": output_path,
            "sampleRate": sr,
            "durationSec": round(dur, 3),
            "elapsedSec": round(time.time() - t0, 3),
        }

    if cmd == "synthesize_segments":
        mode = req.get("mode", "v3turbo")
        segments = req.get("segments") or []
        voice = str(req.get("voice") or "").strip()
        ref_audio = str(req.get("refAudio") or "").strip()
        denoise = bool(req.get("denoise", True))
        work_dir = str(req.get("workDir") or "").strip()
        silence_p = float(req.get("silenceP", 0.06))
        crossfade_p = float(req.get("crossfadeP", 0.025))
        if not work_dir:
            raise ValueError("Thiếu workDir")
        os.makedirs(work_dir, exist_ok=True)
        if not isinstance(segments, list) or len(segments) == 0:
            raise ValueError("Danh sách câu thoại (segments) trống")

        tts = get_tts(mode=mode)
        sr = int(getattr(tts, "sample_rate", 48000))
        t0 = time.time()

        # Enroll cloned voice once up front so every segment reuses cached speaker profile
        resolved_voice = voice
        if ref_audio:
            alias = resolve_cloned_alias(tts, mode, ref_audio, denoise=denoise)
            if alias:
                resolved_voice = alias
                ref_audio = ""

        out_segments = []
        for idx, seg in enumerate(segments):
            txt = " ".join(str((seg or {}).get("text") or "").split()).strip()
            if not txt:
                continue
            seg_path = os.path.join(work_dir, f"seg_{idx:03d}.wav")
            audio = synth_one(
                tts,
                mode,
                txt,
                voice=resolved_voice,
                ref_audio=ref_audio,
                denoise=denoise,
                silence_p=silence_p,
                crossfade_p=crossfade_p,
            )
            tts.save(audio, seg_path)
            dur = float(len(audio)) / float(sr or 48000)
            out_segments.append({
                "index": idx,
                "start": float((seg or {}).get("start") or 0.0),
                "end": float((seg or {}).get("end") or 0.0),
                "text": txt,
                "wavPath": seg_path,
                "durationSec": round(dur, 3),
            })

        return {
            "id": req_id,
            "ok": True,
            "sampleRate": sr,
            "elapsedSec": round(time.time() - t0, 3),
            "segments": out_segments,
        }

    if cmd == "transcribe":
        audio_path = str(req.get("audioPath") or "").strip()
        language = str(req.get("language") or "vi").strip() or "vi"
        initial_prompt = str(req.get("initialPrompt") or "").strip()
        model_size = str(req.get("modelSize") or "small").strip()
        if not audio_path or not os.path.isfile(audio_path):
            raise FileNotFoundError(f"Không tìm thấy file âm thanh để nhận diện lời: {audio_path}")

        model = get_whisper(model_size=model_size)
        t0 = time.time()
        audio_np = load_audio_16k_mono(audio_path)
        segments, info, total_dur = transcribe_with_gap_rescue(
            model,
            audio_np,
            language=language,
            initial_prompt=initial_prompt,
        )

        return {
            "id": req_id,
            "ok": True,
            "language": getattr(info, "language", language),
            "duration": round(float(total_dur or getattr(info, "duration", 0.0) or 0.0), 3),
            "elapsedSec": round(time.time() - t0, 3),
            "segments": segments,
        }

    raise ValueError(f"Unknown command: {cmd}")


def main():
    send_json({"ready": True, "python": sys.version.split()[0]})
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            res = handle_command(req)
            send_json(res)
        except SystemExit:
            raise
        except Exception as exc:
            log_err(traceback.format_exc())
            send_json({
                "id": req_id,
                "ok": False,
                "error": str(exc) or "Lỗi xử lý Engine Clone Giọng AI",
            })


if __name__ == "__main__":
    main()
