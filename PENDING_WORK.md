# ULTRON — Verified Pending Work

This backlog separates repository/build work from features that still need live credentials or a physical Android device. A successful CI build does not prove that Gemini or Android device actions work end-to-end.

## P0 — Required before calling ULTRON ready

- [ ] Configure `GEMINI_API_KEY` as a server-side secret in the actual deployed backend environment. Never put it in the APK or frontend.
- [ ] Verify the deployed backend URL is the correct live service and that `GET /api/health` reports `configured: true`.
- [ ] Send a real request through `POST /api/ultron/ask` and verify a non-empty Gemini reply and valid structured JSON actions.
- [ ] Confirm `ALLOWED_ORIGIN` matches the exact deployed web-app origin if the web frontend and API are hosted on different origins. Native Android HTTPS requests do not send browser CORS preflights.
- [ ] Install the generated APK on a physical Android phone and test microphone permission, Hindi/English recognition, TTS, network errors, and app lifecycle.
- [ ] Verify Android actions on-device: app launch, timer, alarm, Maps, search, flashlight, dialer confirmation, and SMS draft confirmation.

## P1 — Known feature gaps from source inspection

- [ ] **Scheduled reminders:** reminders are currently stored locally with their text/time description; they are not yet scheduled to trigger at the requested time. Implement Android AlarmManager/WorkManager plus notification permission handling and reboot rescheduling.
- [ ] **Wake phrase reliability:** the current foreground service uses Android SpeechRecognizer to listen for phrases and then posts a notification. It is not a dedicated low-power wake-word engine, and the user must tap the notification to begin a command. Validate behavior across screen-off, battery saver, microphone restrictions, and Android versions before promising always-on hands-free operation.
- [ ] **Background service recovery:** test foreground-service start/stop, notification controls, process death, and battery optimisation behavior on the target Samsung device.
- [ ] **Action validation:** add automated tests for malformed or incomplete Gemini action payloads and ensure each action reports success only after Android confirms the operation.
- [ ] **Backend integration tests:** add tests for missing/invalid API key, invalid model, quota/rate limit, malformed request, empty response, and network failure.
- [ ] **Web client tests:** verify CORS, voice support fallback, mobile layout, persistence, and API failure states in the deployed web frontend.

## P2 — Product improvements

- [ ] Improve reminder/task management with edit, delete, completion, and notification history.
- [ ] Add user-controlled memory review, deletion, and export.
- [ ] Add a proper automated test suite for local commands and structured action parsing.
- [ ] Add crash/error diagnostics that never log API keys or private note contents.
- [ ] Verify accessibility, screen-reader labels, font scaling, and low-battery animation behavior.

## Current verified repository facts

- Native Kotlin Android source exists under `android/`.
- A React/Three.js web client and Express backend also exist.
- The Android APK GitHub Actions workflow exists.
- The latest workflow run before the CI repair failed before any job ran; the release job used the `secrets` context in a job-level condition, which GitHub Actions does not permit. The workflow has been changed to gate signed releases with the repository variable `ENABLE_SIGNED_RELEASE`.
- Previous successful Android CI runs are older than the latest source changes. The next workflow run must succeed before treating the current APK as build-verified.
- No physical-device test has been performed by this repository audit.

## Signed release configuration

The signed release job is disabled by default. To enable it, first configure all four repository secrets:

- `RELEASE_KEYSTORE_BASE64`
- `RELEASE_KEYSTORE_PASSWORD`
- `RELEASE_KEY_ALIAS`
- `RELEASE_KEY_PASSWORD`

Then set repository Actions variable `ENABLE_SIGNED_RELEASE=true`. Keep the keystore and passwords private. Debug APK builds do not require signing secrets.
