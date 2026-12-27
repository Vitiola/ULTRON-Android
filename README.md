# ULTRON — Web personal assistant

ULTRON is a React + Express rewrite of the original `Vitiola/ULTRON-Android` personal assistant.

## Features

- Tap-to-speak voice input and spoken replies using the Web Speech API (plus a typed command input fallback).
- Optional background phrase activation: click **ENABLE “HEY ULTRON”** to watch continuously for “Hey ULTRON” (and the same Hindi/English variants from the Android app) while the browser tab stays open, with an optional Web Notification hand-off and **STOP BACKGROUND LISTENING** control.
- Server-side Gemini API integration through `POST /api/ultron/ask` using `@google/genai` (`ai.interactions.create`) with `GEMINI_API_KEY` from the server environment. Default model: `gemini-3.5-flash-lite` (with optional `gemini-helium` selection in **AI SETTINGS**).
- Quick local commands: time/date, web search link, Google Maps navigation link, phone dialer link, live in-browser timers and alarms with chime + spoken alert, private local notes (“remember that …” / “what do you remember?”), and SMS draft links.
- Private notes, preferences, and active timers/alarms stored locally in browser `localStorage`.

## Browser limitations

- Continuous phrase activation uses browser speech recognition rather than a dedicated acoustic wake-word model, and stops if the tab is closed or the browser suspends it.
- Browsers cannot launch installed native apps or open OS/Wi-Fi settings directly; those commands explain the limitation honestly.
- Calls and messages are never sent automatically; ULTRON provides `tel:` / `sms:` / external links for manual confirmation.
- In-browser timers and alarms require the tab to remain open to sound and speak alerts.
- Notes are stored unencrypted in browser `localStorage` instead of AndroidX `EncryptedSharedPreferences`.

## Development

- Set `GEMINI_API_KEY` in the server environment (see `.env.example`).
- `npm run dev` starts the Express server with Vite middleware on `http://0.0.0.0:3000`.
- `npm run build` builds the frontend into `dist/`.
