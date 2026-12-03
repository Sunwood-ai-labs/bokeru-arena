<div align="center">
  <img src="./assets/bokeru-arena-header.svg" alt="BOKERU ARENA — 黄金スタジオ リアルタイム大喜利バトル" width="100%" />

  <h1>BOKERU ARENA（ボケルアリーナ）</h1>

  <p>
    <strong>3本の Gemini Live 音声セッションを同時接続し、お題写真を見てリアルタイム音声でボケ合う黄金スタジオ大喜利バトル番組アプリ。</strong><br />
    MC 1人 ＋ 回答者A・B の2人が同じ写真を共有し、24kHz → 16kHz 音声ブリッジでお互いの声と間を聴き合いながらボケ＆ツッコミを展開。10連ゴールド審査ランプや自動 MP4 録画まで1画面完結で楽しめます。
  </p>

  <p>
    🌐 <a href="./README.md">English</a> | <strong>日本語</strong>
  </p>

  <p>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-F5C518?style=flat-square" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/Gemini_Live_API-3セッション同時接続-4285F4?style=flat-square&logo=google&logoColor=white" alt="Gemini Live API 3セッション同時接続" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
    <img src="https://img.shields.io/badge/録画-自動MP4_WebCodecs-E11D48?style=flat-square" alt="自動MP4録画" />
  </p>
</div>

---

## ✨ 主な特徴

- **3セッション同時 Gemini Live 接続（MC・回答者A・回答者B）**
  3つの独立した Gemini Live（`gemini-3.8-live`）セッションを `250ms` ずつズラして安定起動し、各席の接続ステータスをリアルタイム表示。マイク権限なしで、観戦＆ボタン操作だけで即座に番組をスタートできます。
- **24kHz → 16kHz リアルタイム3人音声ブリッジ**
  現在発話権（Floor）を持つ出演者の出力音声（`24kHz` PCM）をスピーカー＋録画用ミックスへ流しつつ、同時にサーバー側で `16kHz` PCM にリサンプリングして残り2人の入力ストリームへリアルタイム送信。回答者Bが回答者Aのボケを聴いて被せボケを仕掛けたり、MCが声のトーンや間を拾ってツッコミを入れられます。
- **お題写真のリアルタイム画像共有＆3種類のお題ソース**
  表示中のお題写真を Base64 JPEG として全3セッションへ共有します。**内蔵プリセットお題（5枚）**・**手持ち画像のアップロード**・**AIお題生成（`gemini-4-hydrogen` による16:9シュールお題シーン生成）**に対応。
- **厳密なディレクター発話権（Floor）制御＆残り15秒フィナーレ注入**
  `turnComplete`＋クライアント再生完了通知＋無音＆最大ターンタイムアウト保険により、同時発話カオスを防ぎながらテンポ良く進行します：
  `MC（お題発表）→ ピンポーンSE → 回答者A（ボケ）→ 10連ランプ＆MC採点 → ピンポーンSE → 回答者B（ボケ）→ 10連ランプ＆MC採点`。
  試合時間残り **15秒** で MC へ裏からエンディング指示を自動注入し、最終スコア集計・優勝者発表・番組エンディングまで自然に締めます。
- **10連ゴールド審査ランプ＆ハイブリッド採点（「神ボケ!!」演出）**
  ボケ直後に MC 評価（`6〜10点`）でランプが連続点灯（Web Audio 合成SE付き）。さらに視聴者も下部バーの **`爆笑! +1`** ボタンでリアルタイム加点でき、10点満点到達で画面中央の **`神ボケ!!`** ゴールドフラッシュ演出＋和太鼓＆ファンファーレSEが炸裂します。
- **全画面Fit（スクロールなし）黄金大喜利スタジオ UI**
  `h-dvh w-screen overflow-hidden` で `720px〜1080px` の1画面に完結。漆黒スタジオ×ゴールド＆ビビットイエロー基調に、回答者A（クリムゾンレッド）・回答者B（エレクトリックブルー）の早押しランプ・リアルタイム波形・極太フリップ風テロップを配置しています。
- **権限エラーなしの本物 `.mp4` 自動録画＆ダウンロード**
  `getDisplayMedia()` を使わず、アプリ内の `1280×720（16:9 / 30fps）` 合成 Canvas と Web Audio ミックス音声（MC＋A＋B＋各種SE）をリアルタイム合成録画。ネイティブ `MediaRecorder` の `video/mp4` を最優先し、非対応ブラウザでは `mp4-muxer` + WebCodecs（H.264 + AAC）で本物の `.mp4` を生成します（両方非対応時のみ正直に `.webm` でフォールバック）。

---

## 🎙️ キャスト＆試合ルール設定

ヘッダーの **`設定`** モーダルから、制限時間・出演者名・ボイス・キャラ設定を自由に変更できます。

| 席 | 初期キャスト名 | 初期ボイス | 役割・芸風 |
| :--- | :--- | :--- | :--- |
| **MC** | `MC クロノ` | `Charon` | 冷静＆鋭いツッコミで番組を回し、6〜10点で採点する司会 |
| **回答者 A** | `紅蓮のパッカー` | `Puck` | 勢い＆変化球ボケで攻める左ブース（クリムゾン発光） |
| **回答者 B** | `蒼氷のコレオ` | `Kore` | 淡々シュール＆毒舌、被せボケも仕掛ける右ブース（ブルー発光） |

- **選択可能な5ボイス**: `Charon` / `Puck` / `Kore` / `Fenrir` / `Zephyr`
- **試合時間**: `60秒` / `90秒`（初期値） / `120秒`（残り15秒でエンディング指示を自動注入）

---

## 🏗️ アーキテクチャ概要

```mermaid
flowchart LR
  subgraph Client["ブラウザ・スタジオUI（React 19 + Web Audio + Canvas）"]
    UI["3ブース黄金スタジオUI"]
    Audio["StudioAudioEngine\n24kHz ギャップレス再生 + 合成SE"]
    Rec["StudioCanvasRecorder\n1280x720@30fps + MP4 Muxer"]
    UI --> Audio
    UI --> Rec
    Audio --> Rec
  end

  subgraph Server["Express + WebSocket サーバー（server.ts）"]
    WS["/ws/arena\nArenaBridgeController\n発話権制御 + 24kHz→16kHz リサンプル"]
    API["POST /api/topics/generate\nGemini 4 Hydrogen お題生成"]
  end

  subgraph Gemini["Google Gemini API（サーバーサイド専用）"]
    MC["Live セッション: MC\n(Charon)"]
    A["Live セッション: 回答者A\n(Puck)"]
    B["Live セッション: 回答者B\n(Kore)"]
  end

  UI <-->|WebSocket JSON / PCM| WS
  UI -->|HTTP POST| API
  WS <-->|Base64 JPEG + 16kHz/24kHz PCM| MC
  WS <-->|Base64 JPEG + 16kHz/24kHz PCM| A
  WS <-->|Base64 JPEG + 16kHz/24kHz PCM| B
```

---

## 🚀 クイックスタート

### 動作要件

- **Node.js** `>= 20`
- **Gemini API キー**（`GEMINI_API_KEY`）

### セットアップ＆起動手順

```bash
# 1. リポジトリを取得
git clone https://github.com/Sunwood-ai-labs/bokeru-arena.git
cd bokeru-arena

# 2. 依存パッケージをインストール
npm install

# 3. 環境変数ファイルを作成
cp .env.example .env
# .env を開き GEMINI_API_KEY="ご自身のAPIキー" を設定

# 4. Express + Vite 開発サーバーを起動（ポート 3000）
npm run dev
```

ブラウザで `http://localhost:3000` を開き、画面左下の **`番組スタート`** を押すだけでライブ大喜利バトルが始まります（マイク権限は不要です）。

---

## 🗂️ フォルダ構成

```text
bokeru-arena/
├── assets/
│   └── bokeru-arena-header.svg      # README用 フラット黄金スタジオ SVG ヘッダー
├── public/
│   └── favicon.svg                  # 黄金スタジオ SVG ファビコン
├── server/
│   ├── arenaBridge.ts               # 3席 Gemini Live ブリッジ・24kHz→16kHz ルーティング・発話権制御
│   ├── geminiClient.ts              # サーバーサイド GoogleGenAI クライアント（通常 + v1beta Live）
│   └── topicGenerator.ts            # AIお題生成（16:9 シュールSVGシーン）
├── server.ts                        # Express HTTP + WebSocket (/ws/arena) + Vite ミドルウェア
├── src/
│   ├── assets/images/               # 内蔵プリセットお題写真（16:9 × 5枚）
│   ├── components/
│   │   ├── ContestantBooth.tsx      # 回答者A（赤）・B（青）ブース、早押しランプ＆波形
│   │   ├── ControlDeckFooter.tsx    # 開始/終了、お題切替/画像UP/AI生成、爆笑+1、MP4録画操作卓
│   │   ├── McJudgingDeck.tsx        # 10連ゴールド審査ランプ、MC席モニター＆内部スクロールログ
│   │   ├── SettingsModal.tsx        # 試合時間（60/90/120秒）＆5ボイス・キャラ設定モーダル
│   │   ├── StudioHeader.tsx         # 番組ロゴ、A vs B スコアボード＆カウントダウンバー
│   │   └── TopicStage.tsx           # お題写真、極太フリップ風テロップ、神ボケ演出＆結果画面
│   ├── lib/
│   │   ├── audioPcm.ts              # 24kHz→16kHz PCMリサンプリング＆Base64変換（純粋関数）
│   │   ├── audioPcm.test.ts         # PCMブリッジ単体テスト
│   │   ├── directorEngine.ts        # 発話権ステートマシン・ハイブリッド採点・15秒終了判定
│   │   ├── directorEngine.test.ts   # ディレクター制御・採点ロジック単体テスト
│   │   ├── imageUtils.ts            # 画像読み込み＆Base64 JPEG 変換
│   │   ├── presets.ts               # 内蔵プリセットお題データ
│   │   ├── studioAudio.ts           # Web Audio 24kHz ミキサー、波形アナライザ＆合成SEエンジン
│   │   ├── studioRecorder.ts        # 1280x720@30fps 合成Canvas＆ネイティブ/WebCodecs MP4録画
│   │   └── types.ts                 # WebSocket・キャスト・番組状態の共通型定義
│   ├── App.tsx                      # スタジオ統合オーケストレーター＆WebSocketクライアント
│   ├── index.css                    # Tailwind CSS v4 黄金スタジオテーマ＆テロップ演出
│   └── main.tsx                     # React エントリーポイント
├── .env.example                     # 環境変数テンプレート
├── index.html                       # HTML エントリーポイント＆放送用フォント設定
├── LICENSE                          # MIT ライセンス
├── README.md                        # 英語ドキュメント
└── README.ja.md                     # 日本語ドキュメント
```

---

## 🧪 テスト＆スクリプト

| コマンド | 内容 |
| :--- | :--- |
| `npm run dev` | Express + Vite フルスタック開発サーバーを起動（`http://localhost:3000`） |
| `npm run build` | 本番用フロントエンドをビルド（`dist/`） |
| `npm run lint` | TypeScript 型チェックを実行（`tsc --noEmit`） |
| `npm start` | 本番用 Node サーバーを起動（`node server.ts`） |
| `npx tsx --test src/lib/audioPcm.test.ts src/lib/directorEngine.test.ts` | PCMリサンプリング＆ディレクター発話権・採点ロジックの単体テストを実行 |

---

## 📄 ライセンス

本プロジェクトは [MIT License](./LICENSE) のもとで公開されています。
