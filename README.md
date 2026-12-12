# deterministic-3d-render-pipeline

End-to-end unattended 3D video automation pipeline using Oracle Cloud, Google Antigravity (Gemini AI Pro), FFmpeg, Google Drive, YouTube Private Upload, and multi-channel YouTube-to-Instagram sync via GitHub Actions & Make.com.

![End-to-End Autonomous 3D Video & Distribution Map](assets/workflow-map.png)

> **Cost Note:** Outside of your **Gemini AI Pro** subscription (and optional Apify usage beyond free credits), this entire stack runs on free-tier infrastructure (Oracle Cloud Always Free ARM64 VM, GitHub Actions, Google Drive/Sheets/YouTube APIs, and Make.com free tier).

---

## Architecture Overview

1. **Queue & Checkpoints (Google Sheet → Oracle VPS):**
   - `video-worker.service` polls your Google Sheet (`Antigravity videos`) every 60 seconds for rows marked `READY TO PROCESS`.
   - Every checkpoint (`FETCH_VO` → `ANALYZE_TIMING` → `GEN_SCENE` → `RENDER_FRAMES` → `MIX_AUDIO` → `QA_CHECK` → `UPLOAD_DRIVE` → `UPLOAD_YOUTUBE` → `UPDATE_SHEET`) saves atomic state so interrupted jobs resume mid-render without wasting compute.
2. **Audio & AI Scene Generation (Whisper + Antigravity):**
   - Downloads voiceover audio from Google Drive (or runs voiceless), extracts word/segment timing via `faster-whisper`, and invokes **Google Antigravity (`agy -p`)** to generate and QA-check a deterministic Three.js WebGL scene.
3. **Deterministic 3D Render & Audio Mix (Three.js + FFmpeg):**
   - Captures frames sequentially via headless Chromium (SwiftShader WebGL), closes Chromium before encoding to keep ARM64 RAM usage low, normalizes voiceover loudness to `-14 LUFS`, applies sidechain-ducked background music, and muxes into `final<id>.mp4`.
4. **Drive Backup & Private YouTube Upload:**
   - Uploads `final<id>.mp4` to Google Drive (`UPLOAD_DRIVE`) and publishes it to YouTube with `privacyStatus: "private"` (`UPLOAD_YOUTUBE`).
5. **Auto-Purge VPS (Zero Disk Bloat):**
   - Once `UPLOAD_DRIVE`, `UPLOAD_YOUTUBE`, and `UPDATE_SHEET` (`FINISHED`) all succeed, the worker automatically deletes the local `jobs/job_<id>` directory from the Oracle server while leaving your Google Drive and YouTube uploads untouched.
6. **Multi-Channel Sync & Instagram Auto-Post (GitHub Actions + Make.com):**
   - A scheduled GitHub Actions workflow (`weekly_youtube_sync.yml`) runs up to 8 scans/week across alternating days for two YouTube channels, downloading new Shorts + thumbnails to Google Drive and logging metadata in Google Sheets for **Make.com** to auto-post to Instagram Reels.

---

## Step 1: Oracle Cloud VPS Setup (Free Tier / Pay-As-You-Go)

1. Create an [Oracle Cloud](https://cloud.oracle.com/) account.
   - **Tip:** Free Tier accounts often encounter out-of-capacity errors for ARM instances. Upgrading to **Pay-As-You-Go (PAYG)** (requires a **credit card** for verification) unlocks instant ARM64 capacity while still staying within Always Free limits (`VM.Standard.A1.Flex`, up to 4 OCPUs / 24 GB RAM).
2. Provision an **Ubuntu 24.04 ARM64** instance (`2 OCPUs`, `12 GB RAM`, `50–100 GB` boot volume) and save your SSH private key.
3. Connect via SSH:
   ```bash
   ssh -i /path/to/your-key.key ubuntu@<YOUR_VPS_IP>
