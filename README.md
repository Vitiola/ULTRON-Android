# ULTRON — Android personal assistant

ULTRON is a native Android personal-assistant project.

## Implemented in the current development build

- Tap-to-speak voice input through Android speech recognition.
- Spoken replies through Android TextToSpeech.
- Gemini API integration with a user-configurable model name.
- API key encrypted locally with AndroidX encrypted preferences.
- On-device quick skills: tell time/date, open installed apps, open Android/Wi-Fi settings, web search, Google Maps navigation, open phone dialer, set timer/alarm through Android UI.
- Private notes saved locally in encrypted preferences (say “remember that …”; ask “what do you remember?”).
- Draft an SMS in the messaging app; the user reviews and sends it.
- GitHub Actions builds a debug APK and uploads it as an artifact.

## Build and download

Every push to `main` runs **ULTRON Android CI**. After a successful run, open **Actions → ULTRON Android CI → Artifacts** and download `ULTRON-debug-apk`.

## Setup on the phone

1. Install the APK.
2. Grant microphone permission when prompted.
3. Open **AI Settings**, enter your Gemini API key and a model name supported by your Google AI Studio account.
4. Tap **TAP TO SPEAK** and speak.

Speech recognition uses the speech service configured on Android and may require internet. Gemini requests send your spoken question to Google's API.

## Not implemented yet — do not assume these features work

- Always-on wake word / background listening. The current service is a safe placeholder; it does not continuously record audio or detect “Hey ULTRON”.
- Native offline speech recognition and custom wake-word model.
- Automatic calling or sending messages (ULTRON intentionally opens the dialer/messaging UI for user confirmation).
- Full calendar/reminder manager, notification reading, deep phone controls, and cross-session conversational AI memory.

This is an early development build. A successful CI build proves compilation and APK packaging, not that every feature has been tested on a physical phone.

## Privacy and safety

- Never commit your Gemini API key to GitHub.
- Microphone use requires Android permission.
- Saved notes and API key are stored locally using AndroidX encrypted preferences.
- Voice text is sent to Gemini only when using the AI response path.
