# ULTRON — Personal Android AI Assistant

Native Kotlin Android app for Android 8.0+.

## First build scope
- Dark assistant interface
- Tap-to-speak via Android SpeechRecognizer
- Spoken replies via Android TextToSpeech
- Gemini API integration with editable model name
- API key encrypted on-device using AndroidX Security / Android Keystore
- GitHub Actions debug APK build

## Build
JDK 17, Android SDK 35 and Gradle 8.9 are used. GitHub Actions builds the debug APK on pushes to main and uploads it as the `ULTRON-debug-apk` artifact.

## Open-source components
- [openWakeWord Android](https://github.com/msnilsen/openwakeword-android): Apache-2.0 code. Pretrained models have separate terms; upstream documents CC BY-NC-SA 4.0 for its included pretrained models. Dependency is included for integration evaluation, but continuous listening is not enabled in this first build.
- AndroidX and Material Components retain their upstream licences.

## Current limitations
- Tap-to-speak works while the app is open.
- The wake-word service is a safe placeholder; it does not continuously record audio yet.
- Phone calls, messages and control of other apps are not silently performed.
- Gemini requires internet and a valid API key. Model availability can change; choose a model enabled for your API key.
- This is a debug APK, not a signed Play Store release.

## Privacy
Microphone permission is requested for speech input. Android's speech recognition service handles recognition; the app sends recognised text to Gemini, not a raw audio recording. Keep your API key private.
