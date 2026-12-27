# ULTRON — Personal AI Assistant (Web + Native Android)

ULTRON is a Black Chrome futuristic AI assistant powered by Gemini via a secure server-side backend, with both:

- **Web App (`src/` + `server.ts`)**: Real-time 3D Three.js Black Chrome character, voice input/output, Hindi/Hinglish/English support, wake-phrase listening, structured Gemini action execution, and encrypted-free browser local storage.
- **Native Android App (`android/`)**: Native Kotlin Android project with a 60 FPS procedural Black Chrome animated face (`UltronFaceView`), `SpeechRecognizer`, `TextToSpeech` with speaking sync, `WakeWordService`, encrypted local memory (`EncryptedSharedPreferences`), and real Android intents (app launcher, alarms, timers, reminders, Maps, search, flashlight, dialer/SMS confirmation).

## Architecture & Security

- **Server-side Gemini API (`server.ts`)**: Reads `GEMINI_API_KEY` from the server environment (`Settings > Secrets` in AI Studio). Default model: `gemini-3.5-flash-lite` (configurable via `GEMINI_DEFAULT_MODEL` or Settings).
- **No API keys in APK or frontend bundles**: Both the web client and the native Android app send requests over HTTPS to `POST /api/ultron/ask` and check status via `GET /api/health`.
- **Sensitive action confirmation**: Calls (`tel:`) and SMS drafts (`sms:`) always require explicit user confirmation and are never sent silently.

## Configure Gemini

1. Open **Settings > Secrets** in AI Studio (or set `GEMINI_API_KEY` on your hosting server).
2. Add your Gemini API key under the exact secret name `GEMINI_API_KEY`.
3. Test via `GET /api/health` (or **Test server** inside the Android app's Settings dialog).

## Build & Download Android APK (No Laptop Required)

1. Sync this repository to `Vitiola/ULTRON-Android` on GitHub (`main` branch).
2. Open **GitHub → Actions → ULTRON Android APK Build** on your phone.
3. Open the latest successful workflow run (or tap **Run workflow**).
4. Scroll to **Artifacts** and download **`ULTRON-debug-apk`**.
5. Extract the ZIP and install `ULTRON-debug.apk` on your Android phone (allow installing from your browser/files app when prompted).

*(Optional signed release builds run automatically if `RELEASE_KEYSTORE_BASE64`, `RELEASE_KEYSTORE_PASSWORD`, `RELEASE_KEY_ALIAS`, and `RELEASE_KEY_PASSWORD` are configured in GitHub repository secrets.)*

## Local Web Development

- `npm run dev` starts the Express server with Vite middleware on `http://0.0.0.0:3000`.
- `npm run build` builds the React frontend into `dist/`.
