#!/usr/bin/env python3
"""
Audio-First Timing Extractor (0 AI credits).
Extracts exact duration via ffprobe and word/segment/pause cue timestamps via
local faster-whisper (with automatic FFmpeg silencedetect fallback).
"""
import argparse
import json
import os
import re
import subprocess
import sys


def get_audio_info(input_path: str) -> dict:
    cmd = [
        "ffprobe",
        "-v", "error",
        "-show_entries", "format=duration:stream=sample_rate,channels",
        "-of", "json",
        input_path,
    ]
    raw = subprocess.check_output(cmd, text=True)
    data = json.loads(raw)
    duration = float(data.get("format", {}).get("duration", 0.0))
    streams = data.get("streams", [])
    sample_rate = int(streams[0].get("sample_rate", 48000)) if streams else 48000
    channels = int(streams[0].get("channels", 1)) if streams else 1
    if duration <= 0:
        raise RuntimeError(f"Invalid audio duration ({duration}) for {input_path}")
    return {"durationSec": round(duration, 3), "sampleRate": sample_rate, "channels": channels}


def extract_pauses(words: list, duration_sec: float, min_pause: float = 0.25) -> list:
    pauses = []
    if not words:
        return pauses
    if words[0]["start"] >= min_pause:
        pauses.append({"start": 0.0, "end": round(words[0]["start"], 3), "duration": round(words[0]["start"], 3)})
    for i in range(len(words) - 1):
        gap = words[i + 1]["start"] - words[i]["end"]
        if gap >= min_pause:
            pauses.append({
                "start": round(words[i]["end"], 3),
                "end": round(words[i + 1]["start"], 3),
                "duration": round(gap, 3),
            })
    tail = duration_sec - words[-1]["end"]
    if tail >= min_pause:
        pauses.append({
            "start": round(words[-1]["end"], 3),
            "end": round(duration_sec, 3),
            "duration": round(tail, 3),
        })
    return pauses


def try_faster_whisper(input_path: str, model_size: str, duration_sec: float):
    try:
        from faster_whisper import WhisperModel  # type: ignore
    except Exception:
        return None

    try:
        model = WhisperModel(model_size, device="cpu", compute_type="int8")
        segments_iter, _ = model.transcribe(
            input_path,
            word_timestamps=True,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 250},
        )
        words = []
        segments = []
        for idx, seg in enumerate(segments_iter):
            seg_text = (seg.text or "").strip()
            segments.append({
                "id": idx,
                "start": round(float(seg.start), 3),
                "end": round(float(seg.end), 3),
                "text": seg_text,
            })
            if seg.words:
                for w in seg.words:
                    wt = (w.word or "").strip()
                    if wt:
                        words.append({
                            "word": wt,
                            "start": round(float(w.start), 3),
                            "end": round(float(w.end), 3),
                        })
        if not words and not segments:
            return None
        return {
            "method": "faster-whisper",
            "words": words,
            "segments": segments,
            "pauses": extract_pauses(words, duration_sec),
        }
    except Exception as exc:
        print(f"[audio_timing] faster-whisper failed ({exc}), falling back to ffmpeg silencedetect.", file=sys.stderr)
        return None


def fallback_silencedetect(input_path: str, duration_sec: float, script_text: str):
    proc = subprocess.run(
        ["ffmpeg", "-i", input_path, "-af", "silencedetect=noise=-32dB:d=0.22", "-f", "null", "-"],
        capture_output=True,
        text=True,
        check=False,
    )
    stderr = proc.stderr or ""
    starts = [float(m) for m in re.findall(r"silence_start:\s*([0-9.]+)", stderr)]
    ends = [float(m) for m in re.findall(r"silence_end:\s*([0-9.]+)", stderr)]

    silences = []
    for i, s in enumerate(starts):
        e = ends[i] if i < len(ends) else duration_sec
        if e > s:
            silences.append((max(0.0, s), min(duration_sec, e)))

    # Invert silences into speech intervals
    speech_spans = []
    cursor = 0.0
    for s, e in silences:
        if s - cursor >= 0.08:
            speech_spans.append((cursor, s))
        cursor = max(cursor, e)
    if duration_sec - cursor >= 0.08:
        speech_spans.append((cursor, duration_sec))
    if not speech_spans:
        speech_spans = [(0.0, duration_sec)]

    raw_words = [w for w in re.split(r"\s+", (script_text or "").strip()) if w]
    words = []
    segments = []

    if raw_words:
        total_speech = sum(b - a for a, b in speech_spans)
        # Distribute words proportionally to character weights across speech spans
        weights = [max(2, len(w)) for w in raw_words]
        total_weight = sum(weights)

        # Build cumulative timing inside speech_spans
        def map_speech_offset(offset_sec: float) -> float:
            rem = max(0.0, min(total_speech, offset_sec))
            for a, b in speech_spans:
                span = b - a
                if rem <= span + 1e-6:
                    return a + rem
                rem -= span
            return speech_spans[-1][1]

        acc_w = 0.0
        for w, wt in zip(raw_words, weights):
            t0 = map_speech_offset((acc_w / total_weight) * total_speech)
            acc_w += wt
            t1 = map_speech_offset((acc_w / total_weight) * total_speech)
            words.append({"word": w, "start": round(t0, 3), "end": round(max(t0 + 0.05, t1), 3)})

        # Group words into segments aligned with pauses between speech_spans
        for idx, (a, b) in enumerate(speech_spans):
            seg_words = [w["word"] for w in words if w["start"] >= a - 0.05 and w["end"] <= b + 0.05]
            if seg_words:
                segments.append({
                    "id": idx,
                    "start": round(a, 3),
                    "end": round(b, 3),
                    "text": " ".join(seg_words),
                })
    else:
        for idx, (a, b) in enumerate(speech_spans):
            segments.append({
                "id": idx,
                "start": round(a, 3),
                "end": round(b, 3),
                "text": f"[Speech segment {idx + 1}]",
            })

    pauses = [
        {"start": round(s, 3), "end": round(e, 3), "duration": round(e - s, 3)}
        for s, e in silences
        if e - s >= 0.25
    ]

    return {
        "method": "ffmpeg-silencedetect",
        "words": words,
        "segments": segments,
        "pauses": pauses,
    }


def main():
    parser = argparse.ArgumentParser(description="Analyze voiceover timing locally.")
    parser.add_argument("--input", required=True, help="Path to voiceover audio file")
    parser.add_argument("--output", required=True, help="Path to output timing.json")
    parser.add_argument("--script", default="", help="Optional path to script text file")
    parser.add_argument("--model", default="tiny", help="faster-whisper model size")
    args = parser.parse_args()

    script_text = ""
    if args.script and os.path.exists(args.script):
        with open(args.script, "r", encoding="utf-8") as fh:
            script_text = fh.read()

    info = get_audio_info(args.input)
    result = try_faster_whisper(args.input, args.model, info["durationSec"])
    if result is None:
        result = fallback_silencedetect(args.input, info["durationSec"], script_text)

    payload = {
        **info,
        "method": result["method"],
        "words": result["words"],
        "segments": result["segments"],
        "pauses": result["pauses"],
    }

    os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
    tmp_out = args.output + ".tmp"
    with open(tmp_out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)
    os.replace(tmp_out, args.output)
    print(f"Wrote {args.output} ({payload['durationSec']}s, method={payload['method']}, words={len(payload['words'])})")


if __name__ == "__main__":
    main()
