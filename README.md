<div align="center">
  <img src="./assets/bokeru-arena-header.svg" alt="BOKERU ARENA — Golden Studio Real-Time AI Comedy Battle" width="100%" />

  <h1>BOKERU ARENA（ボケルアリーナ）</h1>

  <p>
    <strong>Golden-studio real-time AI photo-caption comedy battle powered by three simultaneous Gemini Live voice sessions.</strong><br />
    One MC and two rival comedians view the same prompt photo, hear each other live through a 24kHz → 16kHz PCM audio bridge, trade jokes and sharp retorts, and compete for 10/10 <em>Kami-Boke</em> points — with built-in 720p MP4 broadcast recording.
  </p>

  <p>
    🌐 <strong>English</strong> | <a href="./README.ja.md">日本語</a>
  </p>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-F5C518?style=flat-square" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/Gemini_Live_API-3_Sessions-4285F4?style=flat-square&logo=google&logoColor=white" alt="Gemini Live API 3 Sessions" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
    <img src="https://img.shields.io/badge/Recording-MP4_WebCodecs-E11D48?style=flat-square" alt="Auto MP4 Recording" />
  </p>
</div>

---

## ✨ Key Features

- **3-Session Gemini Live Simultaneous Voice Bridge**
  Launches three independent Gemini Live (`gemini-3.8-live`) sessions — **MC**, **Contestant A**, and **Contestant B** — staggered by `250ms` for stable startup, with live per-seat connection indicators and zero microphone permission required to watch and interact.
- **Real-Time 24kHz → 16kHz PCM Audio Routing**
  The active floor-holder's `24kHz` Int16 PCM output is streamed to browser speakers and the recording mix while simultaneously downsampled to `16kHz` PCM on the server and piped into the other two Live sessions. Contestant B hears Contestant A's actual voice and cadence for callback jokes, and the MC reacts to delivery and timing.
- **Multimodal Topic Photo Sharing**
  Encodes the current stage photo as Base64 JPEG and broadcasts it to all three Live sessions simultaneously. Supports **5 built-in surreal preset photos**, **local image uploads**, and an **AI Topic Generator** (`gemini-4-hydrogen`) that crafts fresh illustrated 16:9 comedy scenes on demand.
- **Strict Director Floor-Control Loop**
  Prevents overlapping speech chaos using `turnComplete` + client playback completion confirmation + silence & max-turn timeout safeguards:
  `MC Intro → Buzzer SE → Contestant A → 10-Lamp & MC Judge → Buzzer SE → Contestant B → 10-Lamp & MC Judge`.
  At **15 seconds remaining**, the director silently injects a finale cue into the MC with live scores to wrap up the match and crown the winner naturally.
- **10-Lamp Gold Hybrid Judging & Studio Effects**
  MC scores each joke (`6–10` points) with sequential rising lamp chimes synthesized via Web Audio API. Viewers can also smash **`爆笑! +1`** in real time to boost the gauge — hitting `10/10` triggers the **`神ボケ!!`** gold flash overlay, synthesized taiko drum + brass fanfare SE, and increments that contestant's score.
- **Single-Screen Zero-Scroll Golden Studio UI**
  Locked to `h-dvh w-screen overflow-hidden` (`720px–1080px` desktop viewports) with obsidian studio lighting, crimson Contestant A booth, electric-blue Contestant B booth, central photo monitor with flip-card answer telops, MC judging deck, and studio control footer.
- **Permission-Free Authentic `.mp4` Broadcast Recording**
  Renders a live `1280×720 @ 30fps` broadcast compositor Canvas mixed with all voices and studio SEs without calling `getDisplayMedia()`. Prioritizes native `MediaRecorder` `video/mp4`, falls back to WebCodecs (`H.264 + AAC`) + `mp4-muxer` for genuine `.mp4` output, and only uses `.webm` with an honest `.webm` filename if neither MP4 path is supported.

---

## 🎙️ Cast, Voices & Match Rules

Open the **Settings (`設定`)** modal in the header to customize match rules and cast personas:

| Seat | Default Name | Default Voice | Role & Style |
| :--- | :--- | :--- | :--- |
| **MC** | `MC クロノ` | `Charon` | Sharp, composed host who announces topics, delivers retorts, and scores (`6–10`) |
| **Contestant A** | `紅蓮のパッカー` | `Puck` | High-energy curveball comedian (Crimson booth) |
| **Contestant B** | `蒼氷のコレオ` | `Kore` | Deadpan surreal & dry-wit strategist who plays off A's jokes (Electric Blue booth) |

- **Selectable Gemini Live Voices**: `Charon`, `Puck`, `Kore`, `Fenrir`, `Zephyr`
- **Match Duration**: `60s` / `90s` (default) / `120s` (hidden finale directive injected at `≤ 15s`)

---

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Client["Browser Studio UI (React 19 + Web Audio + Canvas)"]
    UI["3-Booth Golden Studio UI"]
    Audio["StudioAudioEngine\n24kHz Gapless Playback + SE Synth"]
    Rec["StudioCanvasRecorder\n1280x720@30fps + MP4 Muxer"]
    UI --> Audio
    UI --> Rec
    Audio --> Rec
  end

  subgraph Server["Express + WebSocket Server (server.ts)"]
    WS["/ws/arena\nArenaBridgeController\nFloor Control + 24kHz→16kHz Resampler"]
    API["POST /api/topics/generate\nGemini 4 Hydrogen SVG Scene"]
  end

  subgraph Gemini["Google Gemini API (Server-Side Only)"]
    MC["Live Session: MC\n(Charon)"]
    A["Live Session: Seat A\n(Puck)"]
    B["Live Session: Seat B\n(Kore)"]
  end

  UI <-->|WebSocket JSON / PCM| WS
  UI -->|HTTP POST| API
  WS <-->|Base64 JPEG + 16kHz/24kHz PCM| MC
  WS <-->|Base64 JPEG + 16kHz/24kHz PCM| A
  WS <-->|Base64 JPEG + 16kHz/24kHz PCM| B
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** `>= 20`
- A **Gemini API key** (`GEMINI_API_KEY`)

### Setup & Run

```bash
# 1. Clone the repository
git clone https://github.com/Sunwood-ai-labs/bokeru-arena.git
cd bokeru-arena

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Edit .env and set GEMINI_API_KEY="your_api_key_here"

# 4. Start the full-stack Express + Vite dev server on http://localhost:3000
npm run dev
```

Open `http://localhost:3000` in your browser and press **`番組スタート`** (no microphone permission required).

---

## 🗂️ Project Structure

```text
bokeru-arena/
├── assets/
│   └── bokeru-arena-header.svg      # Flat golden-studio hero banner for README
├── public/
│   └── favicon.svg                  # Golden studio SVG favicon
├── server/
│   ├── arenaBridge.ts               # 3-session Gemini Live bridge, 24kHz→16kHz routing & Director FSM
│   ├── geminiClient.ts              # Server-side GoogleGenAI clients (standard + v1beta Live)
│   └── topicGenerator.ts            # AI comedy topic & 16:9 SVG scene generator
├── server.ts                        # Express HTTP + WebSocket (/ws/arena) + Vite middleware server
├── src/
│   ├── assets/images/               # 5 built-in 16:9 surreal comedy preset photos
│   ├── components/
│   │   ├── ContestantBooth.tsx      # Seat A (crimson) & Seat B (blue) booths, buzzer & waveforms
│   │   ├── ControlDeckFooter.tsx    # Start/Stop, topic switcher/upload/AI gen, +1 boost, MP4 controls
│   │   ├── McJudgingDeck.tsx        # 10-lamp gold gauge, MC seat monitor & scrollable log
│   │   ├── SettingsModal.tsx        # Match duration (60/90/120s) & 5-voice cast customization
│   │   ├── StudioHeader.tsx         # Single-row studio logo, scoreboard & countdown bar
│   │   └── TopicStage.tsx           # Photo frame, flip-card telop, Kami-Boke flash & final result
│   ├── lib/
│   │   ├── audioPcm.ts              # Pure 24kHz→16kHz resampler, Base64 PCM & RMS utilities
│   │   ├── audioPcm.test.ts         # Node unit tests for PCM bridging math
│   │   ├── directorEngine.ts        # Pure floor-control state machine & hybrid scoring rules
│   │   ├── directorEngine.test.ts   # Node unit tests for turn loop, score parser & finale trigger
│   │   ├── imageUtils.ts            # Image loader & Base64 JPEG encoder
│   │   ├── presets.ts               # Built-in preset photo topics
│   │   ├── studioAudio.ts           # Web Audio 24kHz mixer, analysers & synthesized TV comedy SEs
│   │   ├── studioRecorder.ts        # 1280x720@30fps Canvas compositor & native/WebCodecs MP4 recorder
│   │   └── types.ts                 # Shared WebSocket, cast & battle state types
│   ├── App.tsx                      # Main studio orchestration & WebSocket client
│   ├── index.css                    # Tailwind CSS v4 studio theme & telop styling
│   └── main.tsx                     # React entry point
├── .env.example                     # Environment variable template
├── index.html                       # HTML entry point & Japanese broadcast fonts
├── LICENSE                          # MIT License
├── README.md                        # English documentation
└── README.ja.md                     # Japanese documentation
```

---

## 🧪 Testing & Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the full-stack Express + Vite development server on port `3000` |
| `npm run build` | Build the production frontend bundle (`dist/`) |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm start` | Start the production Node server (`node server.ts`) |
| `npx tsx --test src/lib/audioPcm.test.ts src/lib/directorEngine.test.ts` | Run unit tests for PCM resampling and Director floor/scoring logic |

---

## 📄 License

Released under the [MIT License](./LICENSE).
