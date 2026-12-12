# Antigravity 3D Video Automation Pipeline

An end-to-end, unattended 3D video production and social media distribution pipeline built to run 24/7 on an Oracle Cloud ARM64 VPS using **Google Antigravity (Gemini AI Pro)**, **Three.js + Headless Chromium**, **FFmpeg**, **Google Drive**, **YouTube Data API v3**, **GitHub Actions (Apify)**, and **Make.com**.

> **Cost Note:** Outside of your **Gemini AI Pro** subscription (and optional Apify usage beyond free credits), this entire stack runs on free-tier infrastructure (Oracle Cloud Always Free ARM64 VM, GitHub Actions, Google Drive/Sheets/YouTube APIs, and Make.com free tier).

---

## Architecture Overview

1. **Queue & Render (Oracle VPS — `video-worker.service`):**
   - Polls a Google Sheet (`Antigravity videos`) every 60 seconds for rows marked `READY TO PROCESS`.
   - Downloads voiceover from Google Drive (or runs voiceless), analyzes timing with `faster-whisper`, and invokes **Antigravity (`agy -p`)** to generate and QA-check a deterministic Three.js scene.
   - Renders frames locally via headless Chromium (SwiftShader WebGL) and muxes video + normalized audio + ducked music with FFmpeg.
   - Uploads the final `.mp4` to **Google Drive** (`UPLOAD_DRIVE`).
   - Uploads the final `.mp4` to **YouTube as a Private video** (`UPLOAD_YOUTUBE`).
   - Updates the Google Sheet row to `FINISHED` (`UPDATE_SHEET`).
   - **Auto-deletes** the local job folder on the Oracle VPS so server disk space stays clean (Drive and YouTube files remain untouched).
2. **Multi-Channel Sync (GitHub Actions + Apify):**
   - Runs on an alternating schedule (up to 8 runs/week across 2 channels).
   - Scrapes newly published Shorts, fetches transcripts, downloads video + thumbnail, uploads both to Google Drive, and logs the exact `File Name` and metadata into Google Sheets.
3. **Instagram Auto-Posting (Make.com):**
   - Watches new rows in Google Sheets, locates the matching `File Name` in Google Drive, and publishes the Reel to Instagram with title, description, and hashtags.

---

## Step 1: Oracle Cloud VPS Setup (Free Tier / Pay-As-You-Go)

1. Create an [Oracle Cloud](https://cloud.oracle.com/) account.
   - **Tip:** Oracle Free Tier often has out-of-capacity errors for ARM instances. Upgrading to **Pay-As-You-Go (PAYG)** (requires a **credit card** for verification) unlocks instant ARM64 capacity while still letting you stay within Always Free limits (`VM.Standard.A1.Flex`, up to 4 OCPUs / 24 GB RAM).
2. Provision an **Ubuntu 24.04 ARM64** instance (`2 OCPUs`, `12 GB RAM`, `50–100 GB` boot volume) and save your SSH private key.
3. Connect via SSH:
   ```bash
   ssh -i /path/to/your-key.key ubuntu@<YOUR_VPS_IP>
