# Gestura

**Real-time American Sign Language captions — entirely in your browser.**

Gestura turns a webcam feed into live English captions. You sign in front of the camera; the app detects hand landmarks, classifies individual ASL signs with an on-device neural network, and uses Google Gemini to stitch those signs into natural sentences. No backend server, no video upload, no account required beyond a free Gemini API key.

Built and maintained by **[iconicvenom](https://github.com/iconicvenom)**.

---

## Table of contents

- [Why Gestura exists](#why-gestura-exists)
- [How it works](#how-it-works)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Project structure](#project-structure)
- [The ASL classifier model](#the-asl-classifier-model)
- [Configuration](#configuration)
- [Deploy to Vercel](#deploy-to-vercel)
- [Browser support](#browser-support)
- [Limitations & known issues](#limitations--known-issues)
- [Development](#development)
- [Author & contributions](#author--contributions)
- [Acknowledgements](#acknowledgements)

---

## Why Gestura exists

Most accessibility tools for sign language rely on cloud video processing or specialized hardware. Gestura takes a different path: **everything sensitive stays on the client**. Your webcam frames never leave the device for classification. Only a short list of detected sign labels (e.g. `HELLO, HOW, YOU`) is sent to Gemini when it is time to form a caption — not raw video.

That design makes Gestura:

- **Private** — landmark detection and sign classification run locally
- **Fast to try** — clone, add an API key, run `npm run dev`
- **Deployable anywhere** — a static Vite build with special HTTP headers

---

## How it works

Gestura runs a four-stage pipeline on every camera frame:

```mermaid
flowchart LR
    A[Webcam] --> B[MediaPipe Hands + Face]
    B --> C[Hand crop 224×224]
    C --> D[ResNet50 ONNX classifier]
    D --> E[Sign buffer A, B, HELLO...]
    E --> F[Gemini 2.0 Flash]
    F --> G[Live caption]
```

### Stage 1 — Camera capture (`useCamera`)

Opens the front-facing webcam via `getUserMedia`, mirrors the feed for a natural selfie view, and draws frames onto a hidden `<canvas>` at native resolution. Handles permission errors, missing devices, and cameras locked by other apps with clear on-screen messages.

### Stage 2 — Landmark detection (`useLandmarks`)

MediaPipe **Hands** tracks up to one hand at ~15 FPS and computes a padded bounding box around the hand landmarks. MediaPipe **Face Mesh** runs in parallel to confirm a face is present (used for status indicators). Landmark data is written to a shared ref so the classifier can read the latest hand region without triggering React re-renders on every frame.

### Stage 3 — Sign classification (`useClassifier`)

A **ResNet50** image classifier (29 classes: A–Z, `SPACE`, `DELETE`, `NOTHING`) runs in the browser through **Transformers.js** with an ONNX weight export. When a hand is detected:

1. The hand region is cropped from the canvas
2. The crop is resized to 224×224
3. The model predicts the most likely sign

Predictions below 55% confidence are discarded. Accepted signs must also pass a **stability gate** in `App.jsx`: the same label must be held for 250 ms at ≥92% confidence, with a 400 ms cooldown between accepted signs. This filters jitter and accidental double-counting.

### Stage 4 — Caption generation (`useGemini`)

Detected signs accumulate in a rolling buffer (max 20 signs). After **2 seconds of inactivity** — or when the buffer fills — the sign sequence is sent to **Gemini 2.0 Flash** with a prompt that asks for one fluent English sentence. The buffer clears after a successful caption. If Gemini is unavailable, raw sign chips remain visible as a fallback.

---

## Features

| Feature | Description |
|---------|-------------|
| **Live sign overlay** | Current prediction and confidence shown on the camera feed |
| **Caption board** | Animated caption area with raw sign chips while Gemini processes |
| **Caption history** | Slide-up drawer with the last 10 generated captions |
| **Pause / resume** | Freeze sign detection without stopping the camera |
| **Status bar** | Hand, face, and model readiness indicators |
| **Offline-capable classifier** | ONNX model served from `public/models/` and cached by the browser |
| **Graceful degradation** | Clear errors for camera, model load, and API failures |

---

## Tech stack

| Layer | Technology |
|-------|------------|
| UI | React 19 + Vite 8 |
| Styling | Inline styles + Tailwind (utility setup) |
| Animation | Framer Motion |
| Hand / face tracking | MediaPipe Hands & Face Mesh (WASM) |
| Sign classification | [@huggingface/transformers](https://github.com/huggingface/transformers.js) + ONNX Runtime WebAssembly |
| Caption fluency | Google Gemini 2.0 Flash (REST API) |
| Deployment | Vercel (static hosting + COOP/COEP headers) |

---

## Quick start

### Prerequisites

- **Node.js** 18+
- **Chrome or Edge** (required — see [Browser support](#browser-support))
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com) (free tier, no credit card)

### Install & run

```bash
git clone https://github.com/iconicvenom/gestura.git
cd gestura
npm install
```

Create a `.env` file in the project root:

```env
VITE_GEMINI_API_KEY=your_key_here
```

Start the dev server:

```bash
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`), allow camera access, and wait for the model progress bar to reach 100%. The first load downloads ~94 MB of model weights; subsequent visits use the browser cache.

---

## Project structure

```
gestura/
├── public/
│   ├── models/asl-sign-language-classifier/   # ONNX export + config (browser inference)
│   └── mediapipe/                             # Hands & Face Mesh WASM bundles
├── scripts/
│   ├── export_onnx.py                         # Re-export PyTorch weights to ONNX
│   └── test-browser-model.mjs                 # Headless model smoke test
├── src/
│   ├── hooks/
│   │   ├── useCamera.js                       # Webcam capture & canvas mirroring
│   │   ├── useLandmarks.js                    # MediaPipe hand/face tracking
│   │   ├── useClassifier.js                   # Transformers.js ONNX inference
│   │   └── useGemini.js                       # Caption generation via Gemini API
│   ├── components/
│   │   ├── CameraView.jsx                     # Video feed + live overlay
│   │   ├── CaptionBoard.jsx                   # Caption + sign chips
│   │   ├── StatusBar.jsx                      # Controls & status indicators
│   │   ├── LiveSignOverlay.jsx                # On-camera prediction display
│   │   └── Controls.jsx                       # Pause / clear actions
│   ├── App.jsx                                # Pipeline orchestration & sign buffer logic
│   ├── main.jsx
│   └── index.css
├── vercel.json                                # COOP / COEP headers for SharedArrayBuffer
├── vite.config.js
└── package.json
```

---

## The ASL classifier model

Gestura uses [Abuzaid01/asl-sign-language-classifier](https://huggingface.co/Abuzaid01/asl-sign-language-classifier) — a **ResNet50** fine-tuned on 29 ASL classes:

| Class | Meaning |
|-------|---------|
| `A` – `Z` | Fingerspelled letters |
| `SPACE` | Word separator |
| `DELETE` | Backspace / undo last sign |
| `NOTHING` | No meaningful sign detected |

The upstream Hugging Face repo ships **PyTorch weights only**, which cannot run directly in a browser. This project includes a pre-exported **ONNX** model in `public/models/` so Transformers.js can load it with `local_files_only: true` — no Hugging Face CDN dependency at runtime.

### Re-exporting the ONNX model

If you need to regenerate weights (e.g. after updating the upstream checkpoint):

```bash
python3 -m venv .venv
.venv/bin/pip install torch torchvision onnx onnxscript huggingface_hub
.venv/bin/python scripts/export_onnx.py
```

This downloads the PyTorch checkpoint, exports `model.onnx`, and copies `config.json` + `preprocessor_config.json` into `public/models/`.

---

## Configuration

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_GEMINI_API_KEY` | Yes | Google Gemini API key. Injected at **build time** by Vite. |

> **Security note:** Because this is a `VITE_` variable, the key is embedded in the client bundle. Restrict the key by HTTP referrer in Google Cloud Console for production deployments, or proxy requests through your own backend if you need to keep the key secret.

### Tunable constants (in source)

| Constant | Location | Default | Purpose |
|----------|----------|---------|---------|
| `CAPTION_CONFIDENCE_THRESHOLD` | `App.jsx` | `0.92` | Min confidence to accept a sign into the buffer |
| `STABLE_HOLD_MS` | `App.jsx` | `250` | How long a sign must be stable before acceptance |
| `SIGN_COOLDOWN_MS` | `App.jsx` | `400` | Minimum gap between accepted signs |
| `GEMINI_DEBOUNCE_MS` | `useGemini.js` | `2000` | Idle time before sending buffer to Gemini |
| `CONFIDENCE_THRESHOLD` | `useClassifier.js` | `0.55` | Min score to surface a live prediction |

---

## Deploy to Vercel

Gestura is a static Vite app. Vercel is the recommended host because `vercel.json` sets the cross-origin isolation headers required for Transformers.js WASM (`SharedArrayBuffer`).

1. Push this repository to GitHub
2. Import the project at [vercel.com](https://vercel.com)
3. Framework preset: **Vite** (build: `npm run build`, output: `dist`)
4. Add environment variable: `VITE_GEMINI_API_KEY` = your key
5. Deploy

The included `vercel.json` applies these headers to every route:

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: require-corp`
- `Cross-Origin-Resource-Policy: same-origin`

> **Deployment size:** The ONNX model is ~94 MB. Ensure it is committed to git. Hobby-tier Vercel projects have deployment size limits — if the build fails, consider Vercel Pro or hosting the model on a CDN.

### CLI alternative

```bash
npm i -g vercel
vercel
vercel env add VITE_GEMINI_API_KEY
vercel --prod
```

---

## Browser support

| Browser | Supported | Notes |
|---------|-----------|-------|
| **Chrome** | Yes | Recommended |
| **Edge** | Yes | Chromium-based, full WASM support |
| **Firefox** | No | Incomplete `SharedArrayBuffer` / cross-origin isolation |
| **Safari** | No | MediaPipe WASM limitations |

Camera access requires **HTTPS** in production (Vercel provides this automatically). Local development works over `http://localhost`.

---

## Limitations & known issues

- **Fingerspelling only** — The classifier recognizes individual letters (A–Z), not full ASL word signs like "thank you" or "hello" as single gestures.
- **Single hand** — MediaPipe is configured for one hand (`maxNumHands: 1`).
- **Lighting & background** — Classification accuracy drops with poor lighting, busy backgrounds, or hands outside the frame.
- **Gemini dependency** — Fluent captions require an internet connection and a valid API key. Without Gemini, raw sign labels still appear.
- **Client-exposed API key** — The Gemini key ships in the frontend bundle unless you add a server-side proxy.
- **Large first load** — ~94 MB model download on first visit; cached afterward.

---

## Development

```bash
npm run dev      # Start Vite dev server (COOP/COEP headers enabled)
npm run build    # Production build → dist/
npm run preview  # Preview production build locally
npm run lint     # ESLint
```

`vite.config.js` mirrors the Vercel COOP/COEP headers in dev mode so Transformers.js behaves the same locally and in production.

---

## Author & contributions

**Author:** [iconicvenom](https://github.com/iconicvenom)

All design, architecture, and implementation of Gestura — including the browser ONNX pipeline, MediaPipe integration, Gemini caption flow, and UI — were created by **iconicvenom**.

Contributions, issues, and pull requests are welcome on [github.com/iconicvenom/gestura](https://github.com/iconicvenom/gestura).

---

## Acknowledgements

- [Abuzaid01](https://huggingface.co/Abuzaid01) — ASL sign language classifier model on Hugging Face
- [Hugging Face Transformers.js](https://github.com/huggingface/transformers.js) — in-browser ML inference
- [Google MediaPipe](https://developers.google.com/mediapipe) — hand and face landmark detection
- [Google Gemini](https://ai.google.dev/) — natural-language caption generation

---

<p align="center">
  Made with care by <a href="https://github.com/iconicvenom">iconicvenom</a>
</p>
