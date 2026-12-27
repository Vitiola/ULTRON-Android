import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Pause,
  Radio,
  Send,
  Settings,
  Trash2,
  ExternalLink,
  VolumeX,
  Clock,
  AlarmClock,
} from 'lucide-react';
import type {
  ActiveAlarm,
  ActiveTimer,
  AssistantSettings,
  AssistantStatus,
  SavedNote,
  TranscriptAction,
  TranscriptEntry,
} from './types';
import { formatClock12, formatRemaining, parseLocalCommand } from './utils/commands';
import { playAlertChime } from './utils/audio';
import { useSpeech } from './hooks/useSpeech';
import { SettingsModal } from './components/SettingsModal';

const STORAGE_KEYS = {
  notes: 'ultron_notes_v1',
  settings: 'ultron_settings_v1',
  timers: 'ultron_timers_v1',
  alarms: 'ultron_alarms_v1',
} as const;

const DEFAULT_SETTINGS: AssistantSettings = {
  model: 'gemini-3.5-flash-lite',
  language: '',
  ttsEnabled: true,
};

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [status, setStatus] = useState<AssistantStatus>('YOUR PERSONAL AI ASSISTANT');
  const [settings, setSettings] = useState<AssistantSettings>(() =>
    readJson<AssistantSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [notes, setNotes] = useState<SavedNote[]>(() =>
    readJson<SavedNote[]>(STORAGE_KEYS.notes, [])
  );
  const [timers, setTimers] = useState<ActiveTimer[]>(() =>
    readJson<ActiveTimer[]>(STORAGE_KEYS.timers, [])
  );
  const [alarms, setAlarms] = useState<ActiveAlarm[]>(() =>
    readJson<ActiveAlarm[]>(STORAGE_KEYS.alarms, [])
  );
  const [transcript, setTranscript] = useState<TranscriptEntry | null>(null);
  const [history, setHistory] = useState<TranscriptEntry[]>([]);
  const [typedInput, setTypedInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wakeAlertVisible, setWakeAlertVisible] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const noticeTimeoutRef = useRef<number | null>(null);
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimeoutRef.current = null;
    }, 5000);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors.
    }
  }, [notes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors.
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.timers, JSON.stringify(timers));
    } catch {
      // Ignore storage quota errors.
    }
  }, [timers]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.alarms, JSON.stringify(alarms));
    } catch {
      // Ignore storage quota errors.
    }
  }, [alarms]);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean } | null) => {
        if (data && typeof data.configured === 'boolean') {
          setServerConfigured(data.configured);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current !== null) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const recordExchange = useCallback(
    (
      userText: string,
      assistantText: string,
      source: 'local' | 'gemini' | 'error',
      action?: TranscriptAction
    ) => {
      const entry: TranscriptEntry = {
        id: createId(),
        userText,
        assistantText,
        timestamp: Date.now(),
        source,
        action,
      };
      setTranscript(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 12));
    },
    []
  );

  const speakRef = useRef<(text: string) => void>(() => {});

  const askUltron = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question) return;

      setWakeAlertVisible(false);
      setTranscript({
        id: 'pending',
        userText: question,
        assistantText: 'Thinking…',
        timestamp: Date.now(),
        source: 'local',
      });

      const localResult = parseLocalCommand(
        question,
        notesRef.current.map((n) => n.text)
      );

      if (localResult.handled) {
        if (localResult.saveNote) {
          const newNote: SavedNote = {
            id: createId(),
            text: localResult.saveNote,
            createdAt: Date.now(),
          };
          setNotes((prev) => [newNote, ...prev]);
        }
        if (localResult.createTimer) {
          const timer: ActiveTimer = {
            id: createId(),
            label: localResult.createTimer.label,
            endsAt: Date.now() + localResult.createTimer.seconds * 1000,
            totalSeconds: localResult.createTimer.seconds,
            fired: false,
          };
          setTimers((prev) => [timer, ...prev]);
        }
        if (localResult.createAlarm) {
          const alarm: ActiveAlarm = {
            id: createId(),
            label: localResult.createAlarm.label,
            hour: localResult.createAlarm.hour,
            minute: localResult.createAlarm.minute,
            targetTimestamp: localResult.createAlarm.targetTimestamp,
            fired: false,
          };
          setAlarms((prev) => [alarm, ...prev]);
        }
        recordExchange(question, localResult.reply, 'local', localResult.action);
        setStatus('READY');
        speakRef.current(localResult.reply);
        return;
      }

      setStatus('ULTRON IS THINKING');
      setIsSending(true);
      try {
        const res = await fetch('/api/ultron/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            model: settingsRef.current.model,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          answer?: string;
          error?: string;
        };

        if (!res.ok) {
          const message = data.error || `Server returned HTTP ${res.status}.`;
          if (res.status === 503) {
            setServerConfigured(false);
            setStatus('API KEY REQUIRED');
          } else {
            setStatus('CONNECTION ERROR');
          }
          recordExchange(
            question,
            `Connection failed. ${message}`,
            'error'
          );
          return;
        }

        setServerConfigured(true);
        const answer = (data.answer ?? '').trim();
        recordExchange(question, answer, 'gemini');
        setStatus('READY');
        speakRef.current(answer);
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Unknown error';
        setStatus('CONNECTION ERROR');
        recordExchange(
          question,
          `Connection failed. Check internet and server availability. ${detail}`,
          'error'
        );
      } finally {
        setIsSending(false);
      }
    },
    [recordExchange]
  );

  const handleWakeDetected = useCallback(() => {
    playAlertChime('wake');
    setWakeAlertVisible(true);
    setStatus('READY');
    showNotice('ULTRON heard you. Tap the alert banner to speak your command.');
  }, [showNotice]);

  const speech = useSpeech({
    language: settings.language,
    ttsEnabled: settings.ttsEnabled,
    onCommandTranscript: (text) => {
      void askUltron(text);
    },
    onStatusChange: (nextStatus) => {
      setStatus(nextStatus);
    },
    onWakeDetected: handleWakeDetected,
    onNotice: showNotice,
  });

  useEffect(() => {
    speakRef.current = speech.speak;
  }, [speech.speak]);

  // Tick active timers and alarms every second.
  useEffect(() => {
    const hasPending =
      timers.some((t) => !t.fired) || alarms.some((a) => !a.fired);
    if (!hasPending) return;

    const interval = window.setInterval(() => {
      const current = Date.now();
      setNow(current);

      setTimers((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (!t.fired && current >= t.endsAt) {
            changed = true;
            playAlertChime('timer');
            showNotice(`${t.label} finished.`);
            speakRef.current(`${t.label} finished.`);
            return { ...t, fired: true };
          }
          return t;
        });
        return changed ? next : prev;
      });

      setAlarms((prev) => {
        let changed = false;
        const next = prev.map((a) => {
          if (!a.fired && current >= a.targetTimestamp) {
            changed = true;
            playAlertChime('timer');
            const label = formatClock12(a.hour, a.minute);
            showNotice(`Alarm reached: ${label}`);
            speakRef.current(`It is ${label}. Your ULTRON alarm is ringing.`);
            return { ...a, fired: true };
          }
          return a;
        });
        return changed ? next : prev;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timers, alarms, showNotice]);

  const handleSaveSettings = useCallback(
    (next: AssistantSettings) => {
      setSettings(next);
      setSettingsOpen(false);
      showNotice('Settings saved in this browser.');
    },
    [showNotice]
  );

  const handleSubmitTyped = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const value = typedInput.trim();
      if (!value || isSending) return;
      setTypedInput('');
      void askUltron(value);
    },
    [typedInput, isSending, askUltron]
  );

  const handleAddNote = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const text = noteInput.trim();
      if (!text) return;
      setNotes((prev) => [{ id: createId(), text, createdAt: Date.now() }, ...prev]);
      setNoteInput('');
      showNotice('Note saved in this browser.');
    },
    [noteInput, showNotice]
  );

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const handleDeleteTimer = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleDeleteAlarm = useCallback((id: string) => {
    setAlarms((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const quickCommands = useMemo(
    () => [
      'What time is it?',
      "Today's date",
      'Set a timer for 5 minutes',
      'What do you remember?',
    ],
    []
  );

  const activeTimersCount = timers.filter((t) => !t.fired).length;
  const activeAlarmsCount = alarms.filter((a) => !a.fired).length;

  return (
    <div className="min-h-dvh bg-[#080D18] text-[#EAF2FF]">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Header / Brand identity faithful to original ULTRON */}
        <header className="flex flex-col items-center gap-2 text-center">
          <h1 className="font-display text-3xl font-semibold tracking-[0.22em] text-[#00E5FF] sm:text-4xl">
            U L T R O N
          </h1>
          <p className="text-xs font-medium tracking-[0.12em] text-[#91A4BD]">
            {status}
          </p>
        </header>

        {/* Wake hand-off banner */}
        {wakeAlertVisible && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00E5FF]/50 bg-[#00E5FF]/10 px-4 py-3">
            <span className="text-sm font-medium text-[#EAF2FF]">
              ULTRON heard you. Ready to listen for your command.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setWakeAlertVisible(false);
                  speech.startCommandListening();
                }}
                className="min-h-[40px] rounded-lg bg-[#00D4E8] px-4 py-2 text-xs font-semibold text-[#06111D] transition-colors hover:bg-[#00E5FF] whitespace-nowrap shrink-0"
              >
                Speak command
              </button>
              <button
                type="button"
                onClick={() => setWakeAlertVisible(false)}
                className="min-h-[40px] rounded-lg px-3 py-2 text-xs font-medium text-[#91A4BD] transition-colors hover:text-[#EAF2FF] whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Toast / feedback notice */}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-[#91A4BD]/25 bg-[#111C2E] px-4 py-3 text-center text-sm text-[#EAF2FF]"
          >
            {notice}
          </div>
        )}

        {/* Main responsive layout */}
        <main className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Primary assistant column */}
          <section className="flex flex-col gap-4 lg:col-span-7">
            {/* Core 4 action buttons preserved from MainActivity.kt */}
            <div className="grid grid-cols-1 gap-3">
              <button
                type="button"
                onClick={() => {
                  if (speech.isListeningCommand) {
                    speech.stopCommandListening();
                    setStatus('READY');
                  } else {
                    speech.startCommandListening();
                  }
                }}
                className="flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-xl bg-[#00D4E8] px-5 py-3 text-sm font-semibold tracking-wide text-[#06111D] transition-colors hover:bg-[#00E5FF] active:scale-[0.99] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
              >
                <Mic className="h-5 w-5 shrink-0" />
                <span>{speech.isListeningCommand ? 'STOP LISTENING' : 'TAP TO SPEAK'}</span>
              </button>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void speech.enableWakeListening()}
                  disabled={speech.isWakeActive}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D4E8] px-4 py-3 text-sm font-semibold text-[#06111D] transition-colors hover:bg-[#00E5FF] disabled:cursor-default disabled:bg-[#00E5FF]/25 disabled:text-[#00E5FF] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                >
                  <Radio className="h-4 w-4 shrink-0" />
                  <span>{speech.isWakeActive ? 'LISTENING FOR WAKE' : 'ENABLE “HEY ULTRON”'}</span>
                </button>

                <button
                  type="button"
                  onClick={speech.disableWakeListening}
                  disabled={!speech.isWakeActive}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D4E8] px-4 py-3 text-sm font-semibold text-[#06111D] transition-colors hover:bg-[#00E5FF] disabled:cursor-default disabled:bg-[#111C2E] disabled:text-[#91A4BD] disabled:border disabled:border-[#91A4BD]/20 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                >
                  <Pause className="h-4 w-4 shrink-0" />
                  <span>STOP BACKGROUND LISTENING</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D4E8] px-4 py-3 text-sm font-semibold text-[#06111D] transition-colors hover:bg-[#00E5FF] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
                >
                  <Settings className="h-4 w-4 shrink-0" />
                  <span>AI SETTINGS</span>
                </button>

                <button
                  type="button"
                  onClick={speech.stopSpeechOutput}
                  disabled={!speech.isTtsSupported}
                  className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border border-[#91A4BD]/25 bg-[#111C2E] px-4 py-3 text-sm font-medium text-[#EAF2FF] transition-colors hover:bg-[#16243B] disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
                >
                  <VolumeX className="h-4 w-4 shrink-0" />
                  <span>Stop speaking</span>
                </button>
              </div>
            </div>

            {/* Live interim transcript when microphone is active */}
            {speech.interimText && (
              <div className="rounded-xl border border-[#00E5FF]/30 bg-[#111C2E]/80 px-4 py-3 text-sm text-[#91A4BD]">
                Hearing: <span className="text-[#EAF2FF]">{speech.interimText}</span>
              </div>
            )}

            {/* Main Transcript box matching MainActivity.kt */}
            <div className="rounded-xl border border-[#91A4BD]/15 bg-[#111C2E] p-5 sm:p-6">
              {transcript ? (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs font-medium text-[#91A4BD]">You</p>
                    <p className="mt-1 text-base leading-relaxed text-[#EAF2FF]">
                      {transcript.userText}
                    </p>
                  </div>
                  <div className="border-t border-[#91A4BD]/15 pt-4">
                    <p className="text-xs font-medium text-[#00E5FF]">ULTRON</p>
                    <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed text-[#EAF2FF]">
                      {transcript.assistantText}
                    </p>
                    {transcript.action && (
                      <a
                        href={transcript.action.href}
                        target={transcript.action.external ? '_blank' : undefined}
                        rel={transcript.action.external ? 'noopener noreferrer' : undefined}
                        className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#00D4E8] px-4 py-2 text-sm font-semibold text-[#06111D] transition-colors hover:bg-[#00E5FF] whitespace-nowrap"
                      >
                        <span>{transcript.action.label}</span>
                        {transcript.action.external && <ExternalLink className="h-4 w-4" />}
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-base leading-relaxed text-[#EAF2FF]">
                  Hello. I am ULTRON. Tap to speak or type a command below to ask me anything.
                </p>
              )}
            </div>

            {/* Keyboard input fallback for desktop / browsers without speech recognition */}
            <form onSubmit={handleSubmitTyped} className="flex items-center gap-2">
              <label htmlFor="ultron-command-input" className="sr-only">
                Ask ULTRON or type a command
              </label>
              <input
                id="ultron-command-input"
                type="text"
                value={typedInput}
                onChange={(e) => setTypedInput(e.target.value)}
                placeholder="Type a command or ask ULTRON…"
                className="min-h-[48px] flex-1 rounded-xl border border-[#91A4BD]/20 bg-[#111C2E] px-4 py-3 text-sm text-[#EAF2FF] placeholder:text-[#91A4BD]/70 focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
              />
              <button
                type="submit"
                disabled={isSending || !typedInput.trim()}
                aria-label="Send command"
                className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl bg-[#00D4E8] px-4 text-[#06111D] transition-colors hover:bg-[#00E5FF] disabled:cursor-not-allowed disabled:bg-[#111C2E] disabled:text-[#91A4BD] focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>

            {/* Quick command triggers */}
            <div className="flex flex-wrap gap-2">
              {quickCommands.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => void askUltron(cmd)}
                  disabled={isSending}
                  className="min-h-[40px] rounded-lg border border-[#91A4BD]/20 bg-[#111C2E]/70 px-3 py-2 text-xs font-medium text-[#91A4BD] transition-colors hover:border-[#00E5FF]/50 hover:text-[#EAF2FF] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
                >
                  {cmd}
                </button>
              ))}
            </div>

            {/* Limitation / privacy note faithfully ported from MainActivity.kt */}
            <p className="px-1 text-xs leading-relaxed text-[#91A4BD]">
              Background voice activation uses browser speech recognition and watches for “Hey
              ULTRON” (including Hindi variants) while this tab remains open. Availability depends
              on your browser and microphone permissions. Voice text is sent to Gemini only when
              using the AI response path. Calls and messages are never sent automatically.
            </p>
          </section>

          {/* Secondary column: Notes, active timers/alarms, recent transcript */}
          <aside className="flex flex-col gap-5 lg:col-span-5">
            {/* Active timers & alarms */}
            {(timers.length > 0 || alarms.length > 0) && (
              <section className="rounded-xl border border-[#91A4BD]/15 bg-[#111C2E] p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-[#EAF2FF]">
                    Timers and alarms
                  </h2>
                  <span className="text-xs text-[#91A4BD] tabular-nums">
                    {activeTimersCount + activeAlarmsCount} active
                  </span>
                </div>
                <ul className="divide-y divide-[#91A4BD]/10">
                  {timers.map((timer) => {
                    const remaining = timer.endsAt - now;
                    return (
                      <li key={timer.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Clock className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm text-[#EAF2FF]">{timer.label}</p>
                            <p className="font-mono text-xs text-[#91A4BD] tabular-nums">
                              {timer.fired ? 'Finished' : formatRemaining(remaining)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteTimer(timer.id)}
                          aria-label={`Remove ${timer.label}`}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-[#91A4BD] transition-colors hover:bg-[#1A2A44] hover:text-[#EAF2FF]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    );
                  })}
                  {alarms.map((alarm) => (
                    <li key={alarm.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <AlarmClock className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                        <div className="min-w-0">
                          <p className="truncate text-sm text-[#EAF2FF]">{alarm.label}</p>
                          <p className="font-mono text-xs text-[#91A4BD] tabular-nums">
                            {formatClock12(alarm.hour, alarm.minute)}
                            {alarm.fired ? ' · Ringing' : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAlarm(alarm.id)}
                        aria-label={`Remove alarm for ${formatClock12(alarm.hour, alarm.minute)}`}
                        className="flex h-10 w-10 items-center justify-center rounded-lg text-[#91A4BD] transition-colors hover:bg-[#1A2A44] hover:text-[#EAF2FF]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Private local notes */}
            <section className="rounded-xl border border-[#91A4BD]/15 bg-[#111C2E] p-5">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-[#EAF2FF]">Saved notes</h2>
                <span className="text-xs text-[#91A4BD] tabular-nums">
                  {notes.length} {notes.length === 1 ? 'note' : 'notes'} · Local
                </span>
              </div>

              <form onSubmit={handleAddNote} className="mb-4 flex items-center gap-2">
                <label htmlFor="ultron-note-input" className="sr-only">
                  Add a private note
                </label>
                <input
                  id="ultron-note-input"
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Save a note or say “remember that …”"
                  className="min-h-[42px] flex-1 rounded-lg border border-[#91A4BD]/20 bg-[#080D18] px-3 py-2 text-sm text-[#EAF2FF] placeholder:text-[#91A4BD]/70 focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
                />
                <button
                  type="submit"
                  disabled={!noteInput.trim()}
                  className="min-h-[42px] rounded-lg bg-[#00D4E8] px-4 py-2 text-xs font-semibold text-[#06111D] transition-colors hover:bg-[#00E5FF] disabled:bg-[#1A2A44] disabled:text-[#91A4BD] whitespace-nowrap shrink-0"
                >
                  Save
                </button>
              </form>

              {notes.length === 0 ? (
                <p className="text-sm text-[#91A4BD]">
                  You have no saved notes yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#91A4BD]/10">
                  {notes.map((note) => (
                    <li key={note.id} className="flex items-start justify-between gap-3 py-2.5">
                      <p className="text-sm leading-relaxed text-[#EAF2FF]">{note.text}</p>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(note.id)}
                        aria-label="Delete note"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#91A4BD] transition-colors hover:bg-[#1A2A44] hover:text-[#EAF2FF]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Recent conversation */}
            {history.length > 1 && (
              <section className="rounded-xl border border-[#91A4BD]/15 bg-[#111C2E] p-5">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-[#EAF2FF]">
                    Recent exchanges
                  </h2>
                  <button
                    type="button"
                    onClick={() => setHistory([])}
                    className="text-xs font-medium text-[#91A4BD] transition-colors hover:text-[#EAF2FF]"
                  >
                    Clear
                  </button>
                </div>
                <ul className="divide-y divide-[#91A4BD]/10">
                  {history.slice(1, 5).map((item) => (
                    <li key={item.id} className="space-y-1 py-3">
                      <p className="text-xs font-medium text-[#91A4BD]">{item.userText}</p>
                      <p className="line-clamp-2 text-sm text-[#EAF2FF]">{item.assistantText}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Concise supported commands reference */}
            <section className="px-1 text-xs leading-relaxed text-[#91A4BD]">
              <p className="font-medium text-[#EAF2FF]">Supported commands</p>
              <p className="mt-1.5">
                Time and date · Web search (“google …”) · Navigation (“navigate to …”) · Phone
                dialer · Timers (“set a timer for 5 minutes”) · Alarms (“set an alarm for 7 AM”) ·
                Notes (“remember that …”, “what do you remember?”) · SMS draft (“text … saying …”)
              </p>
              <p className="mt-2 font-mono text-[11px] text-[#91A4BD]">
                Model: {settings.model}
              </p>
            </section>
          </aside>
        </main>
      </div>

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        serverConfigured={serverConfigured}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
