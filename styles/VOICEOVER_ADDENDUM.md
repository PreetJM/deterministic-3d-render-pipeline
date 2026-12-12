# VOICEOVER & UNATTENDED PIPELINE ADDENDUM (APPLIES TO ALL 8 STYLES)

When running inside the unattended cloud pipeline (`pipeline/worker.mjs`), you MUST follow this addendum on top of the selected style prompt (which already includes each style's `OPTIONAL ADDENDUM`).

---

## 0. MODE & PRECEDENCE DECLARATION (NON-NEGOTIABLE)
- **`MODE = USER_RECORDED_VOICE`** is ALWAYS active for every pipeline job. Never fall back to `MUSIC_ONLY`, `LEGACY_ELEVENLABS`, `EXISTING_TTS_OR_USER_MP3`, or any TTS service.
- **`PIXEL_CAPTIONS = ON`** for `pixel-explainer-reels`: always render crisp ALL-CAPS pixel-font voiceover captions on the `270×480` internal grid via `/pixel-explainer/dynamicUtils.js` (`drawPixelVoiceoverCaption`) without colliding with the top HUD or center 3D machine.
- **No interactive approval gates or extra pilot renders:** Because `pipeline/worker.mjs` already runs `FETCH_VO`, `ANALYZE_TIMING`, `RENDER_FRAMES`, `MIX_AUDIO` (non-destructive `-14 LUFS` working-copy normalization + sidechain music ducking on separate stems), and `QA_CHECK`, you MUST **NOT**:
  - pause for user input, ask to upload audio, or wait for approval (`WAIT`);
  - render a separate 3–20 s pilot MP4 or call `export.mjs` yourself during `GEN_SCENE`;
  - modify or overwrite the raw voiceover file (`vo_raw.*`).

---

## 1. Unattended Inputs
You are given a single job directory `jobs/job_<id>/` containing:
- `job.json`: `{ id, topic, style, script, voiceover_file, music_mood }`
- `timing.json`: Audio-first analysis of the user's pre-recorded voiceover:
  - `durationSec` (exact float seconds from `ffprobe`)
  - `words`: `[{ word, start, end }]`
  - `segments`: `[{ id, start, end, text }]`
  - `pauses`: `[{ start, end, duration }]`

---

## 2. Deterministic WebGL Render Contract (`jobs/job_<id>/scene/index.html`)
Every generated video scene MUST live under `jobs/job_<id>/scene/` with entry file `jobs/job_<id>/scene/index.html` and implement this exact interface:

1. **Local Three.js import map (zero external network/CDN requests):**
   ```html
   <script type="importmap">
   {
     "imports": {
       "three": "/node_modules/three/build/three.module.js"
     }
   }
   </script>
   ```
   (Plus optional reusable workspace modules such as `/engine/...` or `/pixel-explainer/...`.)
2. **Canvas element:** `<canvas id="stage"></canvas>` sized cleanly to match export mode (`?export=1` or `?export=1&lowres=1`).
3. **Readiness & metadata globals:**
   - `window.ENGINE_META = { width, height, fps, totalFrames, pixelUpscale, internalWidth, internalHeight }`
     - `totalFrames = Math.max(fps, Math.ceil(timing.durationSec * fps))`
     - Keep `width`, `height`, `fps` faithful to the selected style (`1080×1920 @ 30fps`, `1080×1920 @ 60fps` pixel-upscaled, `1920×1080 @ 30fps`, or `1920×818 @ 25fps`).
   - `window.renderFrame = function(frameIndex) { ... }` — strictly deterministic for any integer `0 <= frameIndex < totalFrames`:
     - **NO** `Date.now()`, `performance.now()`, `Math.random()`, `requestAnimationFrame` dependency, or real-time physics accumulators.
     - Always derive state purely from `t = frameIndex / fps` and seeded PRNG (`mulberry32`).
   - `window.__ENGINE_READY__ = true` once shaders/Canvas2D textures/geometries are built and ready for synchronous frame capture.
4. **Silent frame render:** Audio (`vo_norm.wav` normalized non-destructively from a working copy to `-14 LUFS` + sidechain-ducked mood music on separate stems) is mixed externally by `pipeline/mix_audio.mjs` and muxed by FFmpeg. Do NOT play WebAudio during headless `?export=1` capture.

---

## 3. Audio-First Synchronization (All 8 Styles)
- **Exact duration:** Total video length MUST equal `timing.durationSec` (`totalFrames = Math.ceil(timing.durationSec * fps)`). Never time-stretch or pitch-shift the voiceover.
- **Speech-locked choreography:** Trigger every camera cut, object reveal, HUD callout, label type-on, and impact reaction using `timing.words`, `timing.segments`, and `timing.pauses` so picture changes align directly to the narrator's voice.
- **No external paid APIs:**
  - Never call Seedance, ElevenLabs, external TTS, or paid stock downloaders.
  - For **`ink-story-shorts`**: build flat 2D ligne-claire environments, drawn characters (never blank capsules/silhouettes), parallax foreground layers, smooth traveling camera moves, and gold `#DCA906` 6px-black-stroke captions procedurally inside Three.js + Canvas2D layers so it runs 100% locally at `$0` external API cost.
  - For **`pixel-explainer-reels`**: use `/pixel-explainer/dynamicUtils.js` (`computeTimelineFromTiming`, `buildDynamicSpeedLadder`, `drawPixelVoiceoverCaption`) together with `/pixel-explainer/pixelPost.js`, `/pixel-explainer/hud.js`, `/pixel-explainer/pixelFont.js`, and `/pixel-explainer/palette.js`, keeping `PIXEL_CAPTIONS = ON` inside safe bounds without obscuring the upper HUD or focal 3D machine.
