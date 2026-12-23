#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
clone_scan.py — TẦNG 0 + TẦNG 1 của skill CLONE VIDEO 100%
Bóc metadata, cắt cảnh (scene detect), xuất shotlist.csv + dna.json + frame tham chiếu.

Chỉ dùng thư viện chuẩn + ffmpeg/ffprobe. Không cần pip.

Cách dùng:
    python3 clone_scan.py <video> [--out DIR] [--threshold 0.30] [--frames] [--lang vi]

Đầu ra (trong DIR, mặc định ./clone_work):
    shotlist.csv      — mỗi dòng 1 cảnh: số, vào, ra, dài, fps-frames, file frame
    dna.json          — "dấu vân tay" của video: nhịp cắt, độ dài cảnh, beat, hook
    frames/shot_XXX.jpg — khung hình giữa cảnh (dùng làm reference cho image-to-video)
    report.txt        — bản đọc được bằng mắt
"""

import argparse
import json
import os
import re
import subprocess
import sys


def run(cmd):
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return p.returncode, p.stdout.decode("utf-8", "replace"), p.stderr.decode("utf-8", "replace")


def probe(path):
    cmd = [
        "ffprobe", "-v", "error", "-print_format", "json",
        "-show_format", "-show_streams", path,
    ]
    rc, out, err = run(cmd)
    if rc != 0:
        sys.exit("ffprobe loi: " + err.strip()[:400])
    d = json.loads(out)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
    if v is None:
        sys.exit("File khong co stream video.")

    num, den = (v.get("r_frame_rate") or "30/1").split("/")
    fps = float(num) / float(den or 1)

    info = {
        "file": os.path.basename(path),
        "duration": float(d["format"].get("duration") or v.get("duration") or 0),
        "width": int(v["width"]),
        "height": int(v["height"]),
        "fps": round(fps, 3),
        "vcodec": v.get("codec_name"),
        "pix_fmt": v.get("pix_fmt"),
        "vbitrate": int(v.get("bit_rate") or 0),
        "audio": None,
        "container_bitrate": int(d["format"].get("bit_rate") or 0),
        "size_bytes": int(d["format"].get("size") or 0),
    }
    if a:
        info["audio"] = {
            "codec": a.get("codec_name"),
            "channels": a.get("channels"),
            "sample_rate": a.get("sample_rate"),
            "bitrate": int(a.get("bit_rate") or 0),
        }
    return info


def scene_cuts(path, threshold):
    """Tra ve list thoi diem cat canh (giay). Dung filter scene cua ffmpeg."""
    flt = "select='gt(scene,%.4f)',showinfo" % threshold
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-i", path,
           "-filter:v", flt, "-an", "-f", "null", "-"]
    rc, out, err = run(cmd)
    times = []
    for m in re.finditer(r"pts_time:([0-9]+\.?[0-9]*)", err):
        t = float(m.group(1))
        if not times or t - times[-1] > 0.04:
            times.append(round(t, 3))
    return times


def shot_table(info, cuts):
    dur = info["duration"]
    fps = info["fps"] or 30.0
    bounds = [0.0] + [c for c in cuts if 0.05 < c < dur - 0.05] + [dur]
    shots = []
    for i in range(len(bounds) - 1):
        a, b = bounds[i], bounds[i + 1]
        d = round(b - a, 3)
        if d <= 0.02:
            continue
        shots.append({
            "shot": len(shots) + 1,
            "in": round(a, 3),
            "out": round(b, 3),
            "dur": d,
            "frames": int(round(d * fps)),
            "mid": round((a + b) / 2.0, 3),
        })
    return shots


def dna(info, shots):
    n = len(shots)
    dur = info["duration"] or 1.0
    durs = [s["dur"] for s in shots] or [dur]
    cuts_per_10s = round(n / dur * 10.0, 2) if dur else 0
    avg = round(sum(durs) / len(durs), 3)
    hook = durs[0] if durs else 0
    return {
        "shot_count": n,
        "cuts_per_10s": cuts_per_10s,
        "avg_shot_dur": avg,
        "min_shot_dur": min(durs),
        "max_shot_dur": max(durs),
        "hook_dur": hook,
        "hook_ok": hook <= 1.5,
        "pace_class": ("rat_nhanh" if cuts_per_10s >= 8 else
                       "nhanh" if cuts_per_10s >= 5 else
                       "trung_binh" if cuts_per_10s >= 2.5 else "cham"),
        "aspect": "9:16" if info["height"] > info["width"] else
                  ("1:1" if info["height"] == info["width"] else "16:9"),
        "dur": round(dur, 3),
        "fps": info["fps"],
        "dist_dur_hist": {
            "<=0.5s": sum(1 for d in durs if d <= 0.5),
            "0.5-1s": sum(1 for d in durs if 0.5 < d <= 1.0),
            "1-2s": sum(1 for d in durs if 1.0 < d <= 2.0),
            "2-4s": sum(1 for d in durs if 2.0 < d <= 4.0),
            ">4s": sum(1 for d in durs if d > 4.0),
        },
    }


def extract_frames(path, shots, outdir):
    fdir = os.path.join(outdir, "frames")
    os.makedirs(fdir, exist_ok=True)
    made = []
    for s in shots:
        name = "shot_%03d.jpg" % s["shot"]
        fp = os.path.join(fdir, name)
        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
               "-ss", "%.3f" % s["mid"], "-i", path,
               "-frames:v", "1", "-q:v", "2", fp]
        rc, _, _ = run(cmd)
        s["frame"] = name if (rc == 0 and os.path.exists(fp)) else ""
        if s["frame"]:
            made.append(fp)
    return made


def write_csv(shots, path):
    cols = ["shot", "in", "out", "dur", "frames", "mid", "frame"]
    with open(path, "w", encoding="utf-8") as f:
        f.write(",".join(cols) + "\n")
        for s in shots:
            f.write(",".join(str(s.get(c, "")) for c in cols) + "\n")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--out", default="clone_work")
    ap.add_argument("--threshold", type=float, default=0.30)
    ap.add_argument("--frames", action="store_true")
    a = ap.parse_args()

    if not os.path.exists(a.video):
        sys.exit("Khong tim thay file: " + a.video)

    os.makedirs(a.out, exist_ok=True)
    info = probe(a.video)
    cuts = scene_cuts(a.video, a.threshold)
    shots = shot_table(info, cuts)
    if a.frames:
        extract_frames(a.video, shots, a.out)
    d = dna(info, shots)

    write_csv(shots, os.path.join(a.out, "shotlist.csv"))
    with open(os.path.join(a.out, "dna.json"), "w", encoding="utf-8") as f:
        json.dump({"meta": info, "dna": d, "shots": shots}, f, ensure_ascii=False, indent=2)

    lines = []
    lines.append("== META ==")
    lines.append("%s  %dx%d  %.2ffps  %.2fs  %s  audio=%s" % (
        info["file"], info["width"], info["height"], info["fps"], info["duration"],
        info["vcodec"], (info["audio"] or {}).get("codec", "none")))
    lines.append("")
    lines.append("== DNA ==")
    for k, v in d.items():
        lines.append("%-16s %s" % (k, v))
    lines.append("")
    lines.append("== SHOTS (%d) ==" % len(shots))
    for s in shots[:200]:
        lines.append("#%03d  %6.2f -> %6.2f  (%5.2fs / %3d frames)  %s" % (
            s["shot"], s["in"], s["out"], s["dur"], s["frames"], s.get("frame", "")))
    if len(shots) > 200:
        lines.append("... (+%d canh nua, xem shotlist.csv)" % (len(shots) - 200))
    txt = "\n".join(lines)
    with open(os.path.join(a.out, "report.txt"), "w", encoding="utf-8") as f:
        f.write(txt + "\n")
    print(txt)
    print("\n-> %s/shotlist.csv | dna.json | report.txt" % a.out)


if __name__ == "__main__":
    main()
