# deterministic-3d-render-pipeline

End-to-end unattended 3D video automation pipeline using **Oracle Cloud (ARM64)**, **Google Antigravity (Gemini AI Pro)**, **Three.js + Headless Chromium**, **FFmpeg**, **Google Drive**, **YouTube Private Upload**, and multi-channel YouTube-to-Instagram sync via **GitHub Actions (Apify)** & **Make.com**.

![Deterministic 3D Render Pipeline Workflow Map](assets/workflow-map.png)

> **Cost Note:** Outside of your **Gemini AI Pro** subscription (and optional Apify usage beyond free credits), this entire stack runs on free-tier infrastructure (Oracle Cloud Always Free ARM64 VM, GitHub Actions, Google Drive/Sheets/YouTube APIs, and Make.com free tier).

---

## Architecture Overview

1. **Queue & Render (Oracle VPS — `video-worker.service`):**
   - Polls a Google Sheet (`Antigravity videos`) every 60 seconds for rows marked `READY TO PROCESS`.
   - Downloads voiceover from Google Drive (or runs voiceless), analyzes timing with `faster-whisper`, and invokes **Antigravity (`agy -p`)** to generate and QA-check a deterministic Three.js scene.
   - Renders frames locally via headless Chromium (SwiftShader WebGL) and muxes video + normalized audio (`-14 LUFS`) + sidechain-ducked music with FFmpeg.
   - Uploads the final `.mp4` to **Google Drive** (`UPLOAD_DRIVE`).
   - Uploads the final `.mp4` to **YouTube as a Private video** (`UPLOAD_YOUTUBE`).
   - Updates the Google Sheet row to `FINISHED` (`UPDATE_SHEET`).
   - **Zero-Waste Cleanup:** Automatically deletes the local job folder on the Oracle VPS once both uploads and the sheet update succeed (Drive and YouTube files remain untouched).

2. **Multi-Channel Sync (GitHub Actions + Apify):**
   - Runs on an alternating schedule (up to 8 runs/week across 2 channels).
   - Scrapes newly published Shorts, fetches transcripts, downloads video + thumbnail, uploads both to Google Drive, and logs the exact `File Name` and metadata into Google Sheets.

3. **Instagram Auto-Posting (Make.com):**
   - Watches new rows in Google Sheets, locates the matching `File Name` in Google Drive, and publishes the Reel to Instagram with title, description, and hashtags.

<details>
<summary><b>View Detailed Checkpoint State Machine (Click to Expand)</b></summary>

```mermaid
flowchart LR
    A[Google Sheets Queue<br/>READY TO PROCESS] --> B[FETCH_VO &<br/>ANALYZE_TIMING]
    B --> C[GEN_SCENE<br/>Antigravity + Three.js]
    C --> D[RENDER_FRAMES<br/>Headless Chromium]
    D --> E[MIX_AUDIO<br/>FFmpeg -14 LUFS]
    E --> F{QA_CHECK}
    F -- Retry --> C
    F -- Pass --> G[UPLOAD_DRIVE<br/>Backup .mp4]
    G --> H[UPLOAD_YOUTUBE<br/>Private Draft]
    H --> I[UPDATE_SHEET<br/>Status: FINISHED]
    I --> J[AUTO-PURGE<br/>Delete Local Server Job]
    H --> K[GitHub Actions + Apify<br/>Multi-Channel Sync]
    K --> L[Make.com<br/>Instagram Reel Publish]
