# NOVA 2.0 — Spatial AI Operating Interface

NOVA 2.0 is a bilingual (English & Arabic RTL) spatial AI assistant interface backed by a zero-dependency Node.js 18+ API server, multi-provider AI adapters, real-time SSE streaming, speech-to-text, text-to-speech, camera vision capture, validated file uploads, IndexedDB persistence, and an Android Kotlin WebView bridge.

## 1. Prerequisites

- **Node.js 18.0.0 or higher** (uses native `fetch`, `node:test`, `zlib`, and `http` with zero external npm dependencies).
- A valid API key for one of the supported AI providers:
  - `openai` (e.g., `gpt-4o-mini`, `gpt-4o`)
  - `gemini` (e.g., `gemini-2.5-flash`)
  - `anthropic` (e.g., `claude-3-5-sonnet-latest`)
  - `openai-compatible` (e.g., Groq, OpenRouter, Together, or local Ollama)

## 2. Installation & Configuration

1. Extract the project archive and enter the project directory:
   ```bash
   cd nova-2.0
   ```
2. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
3. Edit `.env` and set your AI provider credentials **on the backend only**:
   ```env
   AI_PROVIDER=openai
   AI_MODEL=gpt-4o-mini
   AI_BASE_URL=https://api.openai.com/v1
   AI_API_KEY=your_real_api_key_here
   AI_TIMEOUT_MS=60000
   PORT=3000
   HOST=127.0.0.1
   ```
   - **Gemini example:**
     ```env
     AI_PROVIDER=gemini
     AI_MODEL=gemini-2.5-flash
     AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta
     AI_API_KEY=your_gemini_api_key
     ```
   - **Anthropic example:**
     ```env
     AI_PROVIDER=anthropic
     AI_MODEL=claude-3-5-sonnet-latest
     AI_BASE_URL=https://api.anthropic.com/v1
     AI_API_KEY=your_anthropic_api_key
     ```
   - **Optional STT Fallback:** If your target browser lacks `SpeechRecognition`, configure `STT_BASE_URL`, `STT_MODEL=whisper-1`, and `STT_API_KEY` so the `MediaRecorder` fallback can transcribe audio via `POST /api/stt`.

## 3. Running & Testing

1. Start the backend server:
   ```bash
   npm start
   ```
2. Open NOVA in your browser:
   ```
   http://127.0.0.1:3000
   ```
3. **Test the AI Connection:**
   - Click the top status pill or **Settings** -> **AI Connection Diagnostics** -> **Test Connection**.
   - A real minimal prompt is sent through `POST /api/health/test` to your configured provider and displays actual latency and response preview.
4. Run the automated test suite:
   ```bash
   npm test
   ```

## 4. Android APK Integration (`android/`)

The `android/` folder contains the Kotlin integration layer:
- `MainActivity.kt`: Hosts NOVA in a hardened `WebView` (`allowFileAccess = false`, `mixedContentMode = NEVER_ALLOW`), handles runtime `RECORD_AUDIO` and `CAMERA` permissions, and injects `NovaAndroidBridge`.
- `NovaNativeBridge.kt`: Exposes explicit, permission-checked native methods (`getBatteryLevel`, `getMediaVolume`, `setMediaVolume`, `setScreenBrightness`, `openSystemSettings`, `getInstalledApps`, `launchApp`).
- `NovaDatabase.kt`: Room entities/DAOs and `DataStore` preferences for native persistence.
- `AndroidManifest.xml`: Declares required permissions and `<queries>` for launcher apps.

**To build:** Create/open an Android Studio project (minSdk 26+, targetSdk 34), copy `android/app/src/main/` into your module, add `buildConfigField("String", "NOVA_SERVER_URL", "\"https://your-nova-backend.example.com\"")` in `app/build.gradle.kts`, and build & run on a physical device or emulator.

## 5. Troubleshooting

| Symptom / Error | Cause | Resolution |
|---|---|---|
| Top pill shows `BACKEND OFFLINE` | Node server is not running or wrong port | Run `npm start` and open `http://127.0.0.1:3000`. |
| `Invalid API credentials` (401) | `AI_API_KEY` is wrong or expired | Update `AI_API_KEY` in `.env` and restart `npm start`. |
| `Requested model unavailable` (404) | `AI_MODEL` or `AI_BASE_URL` mismatch | Verify exact model ID and base URL for your `AI_PROVIDER`. |
| `Request timed out` (504) | Provider took longer than `AI_TIMEOUT_MS` | Increase `AI_TIMEOUT_MS` in `.env` or check network connectivity. |
| `Usage limit exceeded` (429) | Provider rate limit or quota exhausted | Wait briefly and retry, or check provider billing/quota. |
| `Server speech-to-text fallback is not configured` | Browser lacks `SpeechRecognition` and `STT_API_KEY` is unset | Use Chrome/Edge or configure `STT_BASE_URL` and `STT_API_KEY` in `.env`. |
| Camera/Mic denied | Browser permission blocked or non-HTTPS origin | Serve via `http://localhost` / `http://127.0.0.1` or HTTPS and allow permissions. |

## 6. Functionality Audit: Completed vs. Environment-Dependent

### Completed & Verified
- **Real AI Backend & Multi-Provider Adapters:** `POST /api/chat` (streaming SSE & JSON), `GET /api/health`, `POST /api/health/test`, OpenAI, Gemini, Anthropic, and OpenAI-compatible adapters, timeout & abort handling, capped exponential backoff on transient errors only.
- **Integrated Conversation UI:** Persistent multi-turn history, safe DOM Markdown + code blocks + links, copy, Stop Generation, New/Clear with confirmation, Retry on failure, Enter/Shift+Enter textarea.
- **Voice & TTS:** `SpeechRecognition` + `MediaRecorder` `/api/stt` fallback, track cleanup, `speechSynthesis` playback with Play/Stop.
- **Camera & Vision:** `getUserMedia` live preview, front/rear switch, capture/retake/analyze, track cleanup.
- **File Uploads:** Magic-byte + extension + 10 MB validation, PNG/JPG/WEBP vision, TXT/CSV/JSON/PDF/DOCX text extraction.
- **Persistence & Security:** IndexedDB (`NovaDB`), strict profile schema validation, `textContent`-only DOM rendering (XSS-safe), CSP `script-src 'self'`, zero secrets in frontend.
- **Orb & Bilingual UI:** DPR-aware `ResizeObserver` canvas, `visibilitychange` throttling, full EN/AR RTL localization, preserved `NOVA SPATIAL OBSIDIAN` (`#54DFFF`, 80%, `neural-core`, `obsidian`, `spatial-command`).

### Environment-Dependent / Requires External Credentials or Device Build
- **Live External LLM Calls:** Require a real `AI_API_KEY` in `.env` (no live external key is bundled; verified in this sandbox against a local mock provider HTTP server).
- **Android APK Compilation & Native Hardware Execution:** Kotlin source files are provided in `android/`, but compiling the `.apk` and executing `NovaNativeBridge` requires Android Studio / Android SDK on a host machine.
- **Browser Hardware Toggles:** Browser security sandboxes do not allow toggling OS Wi-Fi, Bluetooth, or system brightness; NOVA honestly labels these as unavailable in browser and routes them to `NovaNativeBridge` on Android.
