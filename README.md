# ULTRON — Android personal assistant

ULTRON is a native Android personal assistant for a phone-first workflow.

## Features in this build

- Tap-to-speak voice input and spoken replies.
- Optional background phrase activation: tap **ENABLE “HEY ULTRON”** while the app is open. ULTRON runs a microphone foreground service, prefers Android on-device speech recognition when the device provides it, and watches for “Hey ULTRON” (plus common Hindi/English variants).
- When the wake phrase is detected, ULTRON posts a notification. Tap it to open ULTRON and begin a command. Android may block an app from opening itself over another app, so the notification hand-off is intentional.
- Gemini API integration; enter your own API key and model in AI Settings. Default model: `gemini-3.5-flash-lite`. Use a model available to your Google AI Studio account.
- API key and private notes stored locally using AndroidX encrypted preferences.
- Quick commands: time/date, open installed apps, Android/Wi-Fi settings, web search, Google Maps navigation, dialer, timers and alarms.
- Private notes: say “remember that …” and ask “what do you remember?”.
- SMS draft: ULTRON opens your messaging app with the draft; you review and send it.
- GitHub Actions builds a debug APK and uploads it as an artifact.

## Install and configure

1. Download the `ULTRON-debug-apk` artifact from **GitHub → Actions → ULTRON Android CI → latest successful run → Artifacts**.
2. Install it and grant microphone permission.
3. Open **AI Settings**, enter your Gemini API key and a model supported by your account.
4. Tap **TAP TO SPEAK** for normal use.
5. To try background activation, tap **ENABLE “HEY ULTRON”** while ULTRON is visible and grant notification permission. Keep the persistent ULTRON notification visible. Say “Hey ULTRON”; when detected, tap the alert notification to speak your command.
6. Tap **STOP BACKGROUND LISTENING** or the notification's Stop action to turn the microphone service off.

## Important Android limitations

- This is phrase spotting through Android's speech-recognition service, **not** a dedicated always-on acoustic wake-word model such as OpenWakeWord. Detection quality, language support, network use, and availability depend on the speech provider and device. Android on-device recognition is preferred only when available.
- Android requires explicit microphone permission and a visible foreground-service notification. Battery optimization, vendor power management, Android restrictions, or the speech provider may stop or interrupt listening. Start the service while ULTRON is open.
- A wake detection produces a notification hand-off; Android may prevent an app from launching an activity directly over another app.
- No physical Samsung A27 test has been performed by CI. The service must be tested on the target phone before treating it as dependable.
- Calls and messages are never sent automatically; ULTRON opens the relevant Android screen for user confirmation.
- Agriculture, CCSHAU and opportunity alerts are not yet connected to a verified live data source.

## Privacy and safety

- Never commit your Gemini API key to GitHub.
- Microphone listening is opt-in and can be stopped from the app or persistent notification.
- Saved notes and API key are stored locally using AndroidX encrypted preferences.
- Voice text is sent to Gemini only when using the AI response path.

## Build

Every push to `main` runs **ULTRON Android CI**. A successful CI run verifies compilation and APK packaging, not behaviour on a physical phone.
