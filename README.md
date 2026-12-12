# deterministic-3d-render-pipeline

An end-to-end, unattended 3D video production and multi-channel distribution pipeline built to run 24/7 on an Oracle Cloud ARM64 VPS using **Google Antigravity (Gemini AI Pro)**, **Three.js + Headless Chromium**, **FFmpeg**, **Google Drive**, **YouTube Data API v3**, **GitHub Actions (Apify)**, and **Make.com**.

> **Cost Note:** Outside of your **Gemini AI Pro** subscription (and optional Apify usage beyond free credits), this stack is designed to run on free-tier infrastructure (Oracle Cloud Always Free ARM64 VM, GitHub Actions, Google Drive/Sheets/YouTube APIs, and Make.com free tier).

![Pipeline Architecture](docs/architecture.png)

---

## Workflow Map (At a Glance)

```mermaid
flowchart LR
    subgraph VPS["1. Oracle Cloud ARM64 VPS (video-worker.service)"]
        direction TB
        S1["Google Sheet<br/>(Row: READY TO PROCESS)"] --> S2["Fetch Voiceover & Timing<br/>(Drive + faster-whisper)"]
        S2 --> S3["Generate & QA 3D Scene<br/>(Antigravity / Gemini AI Pro)"]
        S3 --> S4["Deterministic Render & Mix<br/>(Three.js + Chromium + FFmpeg)"]
    end

    subgraph CLOUD["2. Cloud Delivery & Cleanup"]
        direction TB
        C1["Upload Final MP4<br/>(Google Drive)"] --> C2["Publish Private Draft<br/>(YouTube Data API v3)"]
        C2 --> C3["Mark FINISHED &<br/>Auto-Purge Local Disk"]
    end

    subgraph DIST["3. Cross-Platform Sync"]
        direction TB
        D1["GitHub Actions + Apify<br/>(Multi-Channel Scraper)"] --> D2["Save Video + Thumbnail<br/>& Log Metadata to Sheet"]
        D2 --> D3["Make.com Scenario<br/>(Auto-Post Instagram Reels)"]
    end

    S4 --> C1
    C2 -.-> D1
