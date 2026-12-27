"""Voices the listening tests with Kokoro, an open-source speech model (Apache-2.0).

Writes one MP3 per script to public/media/listening and the start time of every line to
data/open/listening-timing/<script>.json. Finished scripts are skipped, so it can be stopped and rerun.

Setup:  uv venv -p 3.12 data/cache/tts && uv pip install -p data/cache/tts kokoro-onnx soundfile
Models: kokoro-v1.0.int8.onnx and voices-v1.0.bin from github.com/thewh1teagle/kokoro-onnx/releases
Usage:  data/cache/tts/bin/python scripts/data/listening-audio.py <ielts-prep data dir> <model dir> [worker/workers]
"""
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import onnxruntime
from kokoro_onnx import Kokoro

data, models = Path(sys.argv[1]), Path(sys.argv[2])
worker, workers = map(int, sys.argv[3].split("/")) if len(sys.argv) > 3 else (0, 1)
audio_dir, timing_dir = Path("public/media/listening"), Path("data/open/listening-timing")
audio_dir.mkdir(parents=True, exist_ok=True)
timing_dir.mkdir(parents=True, exist_ok=True)


def rows(name):
    return [json.loads(line) for line in (data / f"{name}.jsonl").read_text().splitlines() if line.strip() and not line.startswith("//")]


# Several workers share the processor, so each gets a few threads only.
options = onnxruntime.SessionOptions()
options.intra_op_num_threads = 3
voice = Kokoro.from_session(onnxruntime.InferenceSession(str(models / "kokoro-v1.0.int8.onnx"), options), str(models / "voices-v1.0.bin"))

used = [test[f"p{part}_id"] for test in rows("listening_tests") for part in range(1, 5)]
scripts = {row["id"]: row["script_json"] for row in rows("listening_scripts")}

for script_id in used[worker::workers]:
    timing_file = timing_dir / f"{script_id}.json"
    if timing_file.exists():
        continue
    script = scripts[script_id]
    voices = {speaker["id"]: speaker["voice"] for speaker in script["speakers"]}
    parts, starts, position, rate = [], [], 0, 24000
    for line in script["lines"]:
        name = voices[line["speaker"]]
        samples, rate = voice.create(line["text"], voice=name, speed=1.0, lang="en-us" if name.startswith("a") else "en-gb")
        silence = np.zeros(int(rate * line.get("pause_after_ms", 300) / 1000), dtype=np.float32)
        starts.append(round(position / rate, 2))
        parts += [samples, silence]
        position += len(samples) + len(silence)
    target = audio_dir / f"{script_id}.mp3"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-",
         "-af", "loudnorm=I=-18:TP=-2", "-ar", "24000", "-c:a", "libmp3lame", "-q:a", "7", str(target)],
        input=np.concatenate(parts).astype(np.float32).tobytes(), check=True)
    # Written last: its presence marks the script as finished.
    timing_file.write_text(json.dumps({"seconds": round(position / rate, 1), "starts": starts}))
    print(script_id, f"{position / rate:.0f}s", f"{os.path.getsize(target) // 1024} KB", flush=True)
