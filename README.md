# ULTRON — Android personal assistant

ULTRON is a native Android personal-assistant project. The current implementation provides:
- Tap-to-speak voice input using Android's installed speech-recognition service.
- Spoken replies using Android TextToSpeech.
- Gemini API requests using a key stored with AndroidX encrypted preferences.
- A configurable Gemini model name.
- A GitHub Actions workflow that builds a debug APK and uploads it as an artifact.

## Build

Every push to `main` and every pull request runs the Android build workflow. When the workflow succeeds, open the run in **Actions → ULTRON Android CI → Artifacts** and download `ULTRON-debug-apk`.

## Setup on the phone

1. Install the APK.
2. Grant microphone permission when prompted.
3. Open **AI Settings**, enter your Gemini API key and a model name supported by your Google AI Studio account.
4. Tap **TAP TO SPEAK** and speak.

The API key is stored locally using AndroidX encrypted preferences. Speech recognition may use the speech service configured on the device; it is not guaranteed to work offline.

## Important feature status

**Always-on wake word is not implemented yet.** The current `WakeWordService` is deliberately a safe placeholder and does not continuously record audio or detect “Hey ULTRON”. Do not treat background wake-word operation as available until a real on-device wake-word engine and a compatible model are integrated and tested on target Android devices.

This is an early development build, not a release-ready assistant. App launching, reminders, notification reading, persistent memory, and other phone-control skills are not yet implemented.

## Privacy and safety

- Keep your Gemini API key private. Do not commit it to this repository.
- Microphone use requires Android runtime permission.
- Network requests send the spoken text to Google's Gemini API when you use the AI response feature.
