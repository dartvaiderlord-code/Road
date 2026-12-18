"""Rebuild the CC0 ambience set. Run from the output directory using Python 3, scipy, numpy and FFmpeg."""

from pathlib import Path
import numpy as np
from scipy import signal
import subprocess as sp
import sys
import hashlib

raw = Path(sys.argv[1] if len(sys.argv) > 1 else "sources")
raw.mkdir(exist_ok=True)
sr = 44100


def recording(filename, seconds, highpass, channels=2):
    p = raw / filename
    if not p.exists():
        args = ["curl", "-fsSL", "--retry", "2"]
        # For long FLACs only the first 5 MiB are necessary for the selected clips.
        if filename.endswith(".flac"):
            args += ["-r", "0-5242879"]
        sp.run(
            args
            + ["https://opengameart.org/sites/default/files/" + filename, "-o", str(p)],
            check=True,
        )
    a = sp.check_output(
        [
            "ffmpeg",
            "-xerror",
            "-v",
            "error",
            "-i",
            str(p),
            "-t",
            str(seconds),
            "-ar",
            str(sr),
            "-ac",
            str(channels),
            "-f",
            "f32le",
            "-",
        ]
    )
    a = np.frombuffer(a, dtype="<f4").reshape(-1, channels)
    assert abs(len(a) / sr - seconds) < 0.03, filename
    print(filename, "SHA256 of source PCM", hashlib.sha256(a.tobytes()).hexdigest())
    return signal.sosfiltfilt(
        signal.butter(2, highpass, btype="highpass", fs=sr, output="sos"), a, axis=0
    )


def cross(tail, head, n):
    t = np.linspace(0, np.pi / 2, n)[:, None]
    return np.cos(t) * tail[-n:] + np.sin(t) * head[:n]


def loop(a, seconds):
    n = round(sr * seconds)
    return np.concatenate([a[n:-n], cross(a, a, n)])


def save(name, a, target=0.092):
    a = a * (target / np.sqrt(np.mean(a * a)))
    # Limit only rare peaks, keeping plenty of headroom after MP3 encoding.
    a = 0.86 * np.tanh(a / 0.86)
    path = name + ".mp3"
    sp.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-ar",
            str(sr),
            "-ac",
            str(a.shape[1]),
            "-f",
            "f32le",
            "-i",
            "-",
            "-map_metadata",
            "-1",
            "-codec:a",
            "libmp3lame",
            "-q:a",
            "4",
            path,
        ],
        input=a.astype("<f4").tobytes(),
        check=True,
    )
    buf = sp.check_output(
        ["ffmpeg", "-xerror", "-v", "error", "-i", path, "-f", "f32le", "-"]
    )
    b = np.frombuffer(buf, dtype="<f4").reshape(-1, a.shape[1])
    assert b.shape == a.shape and np.abs(b).max() < 1
    print(
        path,
        "s",
        round(len(b) / sr, 3),
        "peak",
        round(float(np.max(abs(b))), 3),
        "RMS dBFS",
        round(10 * np.log10(np.mean(b * b)), 2),
        "loop boundary step",
        np.max(abs(b[0] - b[-1])),
    )


save("rain", loop(recording("amb_rain2.flac", 33, 60)[sr:], 2))
save("tree-wind", loop(recording("storm_arwen_2022.flac", 35, 48)[sr * 2 :], 3))
save("birds", loop(recording("birds-isaiah658_0.ogg", 29.5, 210)[sr // 2 :], 2))
# Repeat the short glass recording with a small pitch/time variation.
a = recording("rain_on_window_loop.wav", 10.8, 85)
b = signal.resample_poly(a, 26, 25, axis=0)
n = round(sr * 0.85)
save("rain-glass", loop(np.concatenate([a[:-n], cross(a, b, n), b[n:]]), 0.85))
# Thunder is a single event. Leave a short lead-in and fade the natural tail.
a = recording("rain-thunder.ogg", 44.3, 25, 1)[round(sr * 20.8) :]
a[: round(sr * 0.5)] *= np.linspace(0, 1, round(sr * 0.5))[:, None]
a[-sr * 4 :] *= np.linspace(1, 0, sr * 4)[:, None]
save("thunder", a, 0.12)
