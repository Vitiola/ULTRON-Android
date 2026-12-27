import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  ExternalLink,
  History,
  Keyboard,
  Mic,
  Moon,
  NotebookPen,
  Power,
  Radio,
  Send,
  Settings,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ActiveAlarm,
  ActiveDrawer,
  ActiveTimer,
  AssistantSettings,
  AssistantStatusLabel,
  SavedNote,
  SavedReminder,
  TranscriptAction,
  TranscriptEntry,
  UltronAction,
  UltronMode,
} from './types';
import { formatClock12, parseLocalCommand } from './utils/commands';
import { playAlertChime } from './utils/audio';
import { useSpeech } from './hooks/useSpeech';
import { UltronViewport } from './components/UltronViewport';
import { SettingsModal } from './components/SettingsModal';
import { SideDrawer } from './components/SideDrawer';

const STORAGE_KEYS = {
  notes: 'ultron_notes_v1',
  reminders: 'ultron_reminders_v1',
  settings: 'ultron_settings_v1',
  timers: 'ultron_timers_v1',
  alarms: 'ultron_alarms_v1',
} as const;

const DEFAULT_SETTINGS: AssistantSettings = {
  model: 'gemini-3.5-flash-lite',
  language: '',
  ttsEnabled: true,
};

const MODE_LABELS: Record<UltronMode, AssistantStatusLabel> = {
  WAKE_UP: 'ACTIVATING',
  IDLE: 'ONLINE',
  LISTENING: 'LISTENING',
  THINKING: 'THINKING',
  SPEAKING: 'SPEAKING',
  SUCCESS: 'COMPLETE',
  WARNING: 'ALERT',
  ERROR: 'ERROR',
  SLEEPING: 'SLEEPING',
};

const MODE_COLORS: Record<UltronMode, string> = {
  WAKE_UP: 'text-[#E11D38]',
  IDLE: 'text-[#B6C0CF]',
  LISTENING: 'text-[#22D3EE]',
  THINKING: 'text-[#22D3EE]',
  SPEAKING: 'text-[#FF2E4C]',
  SUCCESS: 'text-[#22D3EE]',
  WARNING: 'text-[#FF7034]',
  ERROR: 'text-[#FF2E4C]',
  SLEEPING: 'text-[#6B7280]',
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
  const [mode, setMode] = useState<UltronMode>('WAKE_UP');
  const [settings, setSettings] = useState<AssistantSettings>(() =>
    readJson<AssistantSettings>(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [notes, setNotes] = useState<SavedNote[]>(() =>
    readJson<SavedNote[]>(STORAGE_KEYS.notes, [])
  );
  const [reminders, setReminders] = useState<SavedReminder[]>(() =>
    readJson<SavedReminder[]>(STORAGE_KEYS.reminders, [])
  );
  const [timers, setTimers] = useState<ActiveTimer[]>(() =>
    readJson<ActiveTimer[]>(STORAGE_KEYS.timers, [])
  );
  const [alarms, setAlarms] = useState<ActiveAlarm[]>(() =>
    readJson<ActiveAlarm[]>(STORAGE_KEYS.alarms, [])
  );
  const [transcript, setTranscript] = useState<TranscriptEntry | null>(null);
  const [history, setHistory] = useState<TranscriptEntry[]>([]);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [wakeAlertVisible, setWakeAlertVisible] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const noticeTimeoutRef = useRef<number | null>(null);
  const transientModeTimeoutRef = useRef<number | null>(null);
  const idleSleepTimeoutRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const notesRef = useRef(notes);
  notesRef.current = notes;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const historyRef = useRef(history);
  historyRef.current = history;
  const wakeActiveRef = useRef(false);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimeoutRef.current !== null) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimeoutRef.current = null;
    }, 4500);
  }, []);

  const clearTransientModeTimer = useCallback(() => {
    if (transientModeTimeoutRef.current !== null) {
      window.clearTimeout(transientModeTimeoutRef.current);
      transientModeTimeoutRef.current = null;
    }
  }, []);

  const scheduleIdleReturn = useCallback(
    (ms: number) => {
      clearTransientModeTimer();
      transientModeTimeoutRef.current = window.setTimeout(() => {
        setMode((prev) =>
          prev === 'SUCCESS' || prev === 'WARNING' || prev === 'ERROR' ? 'IDLE' : prev
        );
        transientModeTimeoutRef.current = null;
      }, ms);
    },
    [clearTransientModeTimer]
  );

  // Persist user data locally
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes));
    } catch {
      // Ignore quota errors.
    }
  }, [notes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.reminders, JSON.stringify(reminders));
    } catch {
      // Ignore quota errors.
    }
  }, [reminders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore quota errors.
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.timers, JSON.stringify(timers));
    } catch {
      // Ignore quota errors.
    }
  }, [timers]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.alarms, JSON.stringify(alarms));
    } catch {
      // Ignore quota errors.
    }
  }, [alarms]);

  // Check server Gemini configuration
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

  // Gentle auto-sleep after 3 minutes of inactivity when not listening
  useEffect(() => {
    if (idleSleepTimeoutRef.current !== null) {
      window.clearTimeout(idleSleepTimeoutRef.current);
      idleSleepTimeoutRef.current = null;
    }
    if (mode === 'IDLE' && !wakeActiveRef.current) {
      idleSleepTimeoutRef.current = window.setTimeout(() => {
        setMode((prev) => (prev === 'IDLE' && !wakeActiveRef.current ? 'SLEEPING' : prev));
      }, 180_000);
    }
    return () => {
      if (idleSleepTimeoutRef.current !== null) {
        window.clearTimeout(idleSleepTimeoutRef.current);
        idleSleepTimeoutRef.current = null;
      }
    };
  }, [mode]);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current !== null) window.clearTimeout(noticeTimeoutRef.current);
      clearTransientModeTimer();
    };
  }, [clearTransientModeTimer]);

  const recordExchange = useCallback(
    (
      userText: string,
      assistantText: string,
      source: 'local' | 'gemini' | 'error',
      action?: TranscriptAction,
      actionsExecuted?: string[]
    ) => {
      const entry: TranscriptEntry = {
        id: createId(),
        userText,
        assistantText,
        timestamp: Date.now(),
        source,
        action,
        actionsExecuted,
      };
      setTranscript(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 24));
    },
    []
  );

  const executeStructuredActions = useCallback((actions: UltronAction[]) => {
    const summaries: string[] = [];
    let primaryLink: TranscriptAction | undefined;
    let honestNote: string | undefined;

    for (const action of actions) {
      switch (action.type) {
        case 'save_note': {
          if (action.text?.trim()) {
            setNotes((prev) => [
              { id: createId(), text: action.text!.trim(), createdAt: Date.now() },
              ...prev,
            ]);
            summaries.push('Saved note');
          }
          break;
        }
        case 'recall_notes': {
          const allNotes = notesRef.current.map((n) => n.text);
          honestNote =
            allNotes.length > 0
              ? `Saved notes: ${allNotes.join('. ')}`
              : 'You have no saved notes yet.';
          summaries.push('Read notes');
          break;
        }
        case 'set_reminder': {
          if (action.text?.trim()) {
            setReminders((prev) => [
              {
                id: createId(),
                text: action.text!.trim(),
                timeText: action.timeText?.trim(),
                createdAt: Date.now(),
              },
              ...prev,
            ]);
            summaries.push(
              action.timeText ? `Reminder saved (${action.timeText})` : 'Reminder saved'
            );
          }
          break;
        }
        case 'set_timer': {
          if (action.seconds && action.seconds > 0) {
            setTimers((prev) => [
              {
                id: createId(),
                label: action.label || 'ULTRON timer',
                endsAt: Date.now() + action.seconds! * 1000,
                totalSeconds: action.seconds!,
                fired: false,
              },
              ...prev,
            ]);
            summaries.push(`Timer set (${action.seconds}s)`);
          }
          break;
        }
        case 'set_alarm': {
          if (
            typeof action.hour === 'number' &&
            typeof action.minute === 'number'
          ) {
            const target = new Date();
            target.setHours(action.hour, action.minute, 0, 0);
            if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
            setAlarms((prev) => [
              {
                id: createId(),
                label: action.label || 'ULTRON alarm',
                hour: action.hour!,
                minute: action.minute!,
                targetTimestamp: target.getTime(),
                fired: false,
              },
              ...prev,
            ]);
            summaries.push(`Alarm set (${formatClock12(action.hour, action.minute)})`);
          }
          break;
        }
        case 'web_search': {
          if (action.query?.trim()) {
            primaryLink = {
              label: `Search: ${action.query.trim().slice(0, 32)}`,
              href: `https://www.google.com/search?q=${encodeURIComponent(action.query.trim())}`,
              external: true,
            };
            summaries.push('Search link ready');
          }
          break;
        }
        case 'maps_navigation': {
          if (action.destination?.trim()) {
            primaryLink = {
              label: `Directions: ${action.destination.trim().slice(0, 28)}`,
              href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(action.destination.trim())}`,
              external: true,
            };
            summaries.push('Maps link ready');
          }
          break;
        }
        case 'open_url': {
          if (action.url) {
            try {
              const parsed = new URL(action.url);
              if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                primaryLink = {
                  label: action.label || `Open ${parsed.hostname}`,
                  href: parsed.toString(),
                  external: true,
                };
                summaries.push('Link ready');
              }
            } catch {
              // Ignore invalid URL
            }
          }
          break;
        }
        case 'open_dialer': {
          const cleanPhone = (action.phoneNumber || '').replace(/[^\d+*#]/g, '');
          primaryLink = {
            label: cleanPhone ? `Dial ${cleanPhone}` : 'Open phone dialer',
            href: `tel:${cleanPhone}`,
          };
          summaries.push('Confirmation required: dialer');
          break;
        }
        case 'draft_sms': {
          const recipient = encodeURIComponent(action.recipient || '');
          const body = action.message ? `?body=${encodeURIComponent(action.message)}` : '';
          primaryLink = {
            label: action.recipient ? `Review SMS to ${action.recipient}` : 'Open SMS draft',
            href: `sms:${recipient}${body}`,
          };
          summaries.push('Confirmation required: SMS draft');
          break;
        }
        case 'get_time': {
          honestNote = `Current time is ${new Intl.DateTimeFormat(undefined, {
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          }).format(new Date())}.`;
          summaries.push('Checked time');
          break;
        }
        case 'get_date': {
          honestNote = `Today is ${new Intl.DateTimeFormat(undefined, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          }).format(new Date())}.`;
          summaries.push('Checked date');
          break;
        }
        case 'open_app': {
          honestNote = `Web browsers cannot launch installed apps like ${action.appName || 'that app'}. Install the native ULTRON Android app from GitHub Actions for full app launching.`;
          summaries.push('Requires Android app');
          break;
        }
        case 'toggle_flashlight': {
          honestNote =
            'Browsers cannot control the phone flashlight directly. Install the native ULTRON Android app for torch control.';
          summaries.push('Requires Android app');
          break;
        }
        case 'open_settings': {
          honestNote =
            'Browsers cannot open device system settings directly. Use the native ULTRON Android app for device settings intents.';
          summaries.push('Requires Android app');
          break;
        }
      }
    }

    return { summaries, primaryLink, honestNote };
  }, []);

  const speakRef = useRef<(text: string) => void>(() => {});

  const askUltron = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question) return;

      clearTransientModeTimer();
      setWakeAlertVisible(false);
      setTranscript({
        id: 'pending',
        userText: question,
        assistantText: 'Processing…',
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
        setMode('SUCCESS');
        scheduleIdleReturn(1800);
        speakRef.current(localResult.reply);
        return;
      }

      setMode('THINKING');
      setIsSending(true);
      try {
        // Send recent turns for conversational continuity
        const context = historyRef.current
          .filter((item) => item.source !== 'error')
          .slice(0, 6)
          .reverse()
          .map((item) => ({
            userText: item.userText,
            assistantText: item.assistantText,
          }));

        const res = await fetch('/api/ultron/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            model: settingsRef.current.model,
            platform: 'web',
            history: context,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          answer?: string;
          reply?: string;
          emotion?: string;
          actions?: UltronAction[];
          error?: string;
        };

        if (!res.ok) {
          const message = data.error || `Server returned HTTP ${res.status}.`;
          if (res.status === 503) {
            setServerConfigured(false);
            setMode('WARNING');
          } else {
            setMode('ERROR');
          }
          scheduleIdleReturn(3600);
          recordExchange(question, message, 'error');
          return;
        }

        setServerConfigured(true);
        const rawActions = Array.isArray(data.actions) ? data.actions : [];
        const executed = executeStructuredActions(rawActions);
        const baseReply = (data.reply ?? data.answer ?? '').trim();
        const finalAnswer = executed.honestNote
          ? executed.honestNote
          : baseReply || 'Done.';

        recordExchange(
          question,
          finalAnswer,
          'gemini',
          executed.primaryLink,
          executed.summaries
        );

        const emotionMode: UltronMode =
          data.emotion === 'warning'
            ? 'WARNING'
            : data.emotion === 'error'
              ? 'ERROR'
              : data.emotion === 'success' || executed.summaries.length > 0
                ? 'SUCCESS'
                : 'IDLE';

        if (settingsRef.current.ttsEnabled) {
          setMode(emotionMode === 'WARNING' || emotionMode === 'ERROR' ? emotionMode : 'SPEAKING');
          speakRef.current(finalAnswer);
        } else {
          setMode(emotionMode);
          scheduleIdleReturn(1800);
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Network error';
        setMode('ERROR');
        scheduleIdleReturn(3600);
        recordExchange(question, `Connection failed. ${detail}`, 'error');
      } finally {
        setIsSending(false);
      }
    },
    [clearTransientModeTimer, executeStructuredActions, recordExchange, scheduleIdleReturn]
  );

  const handleListeningChange = useCallback(
    (listening: boolean) => {
      if (listening) {
        clearTransientModeTimer();
        setMode('LISTENING');
      } else {
        setMode((prev) => (prev === 'LISTENING' ? 'IDLE' : prev));
      }
    },
    [clearTransientModeTimer]
  );

  const handleSpeakingChange = useCallback(
    (speaking: boolean) => {
      if (speaking) {
        clearTransientModeTimer();
        setMode('SPEAKING');
      } else {
        setMode((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
      }
    },
    [clearTransientModeTimer]
  );

  const handleWakeDetected = useCallback(() => {
    playAlertChime('wake');
    setWakeAlertVisible(true);
    setMode('WAKE_UP');
    showNotice('Wake phrase detected. Tap the prompt to speak your command.');
  }, [showNotice]);

  const handleWakeActiveChange = useCallback((active: boolean) => {
    wakeActiveRef.current = active;
    if (active) {
      setMode((prev) => (prev === 'SLEEPING' ? 'IDLE' : prev));
    }
  }, []);

  const handleSpeechError = useCallback(
    (message: string) => {
      setMode('WARNING');
      scheduleIdleReturn(2800);
      showNotice(message);
    },
    [scheduleIdleReturn, showNotice]
  );

  const speech = useSpeech({
    language: settings.language,
    ttsEnabled: settings.ttsEnabled,
    onCommandTranscript: (text) => {
      void askUltron(text);
    },
    onListeningChange: handleListeningChange,
    onSpeakingChange: handleSpeakingChange,
    onWakeDetected: handleWakeDetected,
    onWakeActiveChange: handleWakeActiveChange,
    onSpeechError: handleSpeechError,
    onNotice: showNotice,
  });

  useEffect(() => {
    speakRef.current = speech.speak;
  }, [speech.speak]);

  // Tick active timers and alarms every second
  useEffect(() => {
    const hasPending = timers.some((t) => !t.fired) || alarms.some((a) => !a.fired);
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
            setMode('WARNING');
            scheduleIdleReturn(4000);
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
            setMode('WARNING');
            scheduleIdleReturn(4500);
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
  }, [timers, alarms, scheduleIdleReturn, showNotice]);

  useEffect(() => {
    if (keyboardOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [keyboardOpen]);

  const handleToggleMic = useCallback(() => {
    if (mode === 'SLEEPING') {
      setMode('WAKE_UP');
    }
    if (speech.isListeningCommand) {
      speech.stopCommandListening();
      setMode('IDLE');
    } else {
      setWakeAlertVisible(false);
      speech.startCommandListening();
    }
  }, [mode, speech]);

  const handleToggleSleep = useCallback(() => {
    clearTransientModeTimer();
    if (mode === 'SLEEPING') {
      setMode('WAKE_UP');
    } else {
      speech.stopCommandListening();
      speech.stopSpeechOutput();
      if (speech.isWakeActive) speech.disableWakeListening();
      setMode('SLEEPING');
    }
  }, [clearTransientModeTimer, mode, speech]);

  const handleWakeComplete = useCallback(() => {
    setMode((prev) => (prev === 'WAKE_UP' ? 'IDLE' : prev));
  }, []);

  const handleSubmitTyped = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const value = typedInput.trim();
      if (!value || isSending) return;
      setTypedInput('');
      setKeyboardOpen(false);
      void askUltron(value);
    },
    [typedInput, isSending, askUltron]
  );

  const handleSaveSettings = useCallback(
    (next: AssistantSettings) => {
      setSettings(next);
      setSettingsOpen(false);
      showNotice('Settings saved.');
    },
    [showNotice]
  );

  const handleAddNote = useCallback(
    (text: string) => {
      setNotes((prev) => [{ id: createId(), text, createdAt: Date.now() }, ...prev]);
      showNotice('Memory saved.');
    },
    [showNotice]
  );

  const handleCreateTimer = useCallback(
    (minutes: number) => {
      setTimers((prev) => [
        {
          id: createId(),
          label: `ULTRON timer (${minutes} ${minutes === 1 ? 'min' : 'mins'})`,
          endsAt: Date.now() + minutes * 60 * 1000,
          totalSeconds: minutes * 60,
          fired: false,
        },
        ...prev,
      ]);
      showNotice(`Timer started for ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`);
    },
    [showNotice]
  );

  const handleCreateAlarm = useCallback(
    (hour: number, minute: number) => {
      const target = new Date();
      target.setHours(hour, minute, 0, 0);
      if (target.getTime() <= Date.now()) {
        target.setDate(target.getDate() + 1);
      }
      setAlarms((prev) => [
        {
          id: createId(),
          label: 'ULTRON alarm',
          hour,
          minute,
          targetTimestamp: target.getTime(),
          fired: false,
        },
        ...prev,
      ]);
      showNotice(`Alarm set for ${formatClock12(hour, minute)}.`);
    },
    [showNotice]
  );

  const handleAddReminder = useCallback(
    (text: string, timeText?: string) => {
      setReminders((prev) => [{ id: createId(), text, timeText, createdAt: Date.now() }, ...prev]);
      showNotice('Reminder saved.');
    },
    [showNotice]
  );

  const activeTaskCount =
    reminders.length +
    timers.filter((t) => !t.fired).length +
    alarms.filter((a) => !a.fired).length;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#050608] text-[#EEF1F5]">
      {/* Full-viewport real-time 3D Black Chrome ULTRON stage */}
      <div className="absolute inset-0">
        <UltronViewport
          mode={mode}
          audioLevelRef={speech.audioLevelRef}
          speechPulseRef={speech.speechPulseRef}
          onWakeComplete={handleWakeComplete}
        />
      </div>

      {/* Subtle bottom vignette legibility gradient so text stays sharp without boxing the face */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-64 bg-gradient-to-t from-[#030406] via-[#030406]/80 to-transparent"
      />

      {/* Minimal Top Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-4 px-5 pt-5 sm:px-8 sm:pt-6">
        <span className="pointer-events-auto font-display text-sm font-semibold tracking-[0.28em] text-[#EEF1F5]/90 whitespace-nowrap shrink-0">
          ULTRON
        </span>

        <nav className="pointer-events-auto flex items-center gap-1 sm:gap-2" aria-label="Utility navigation">
          <button
            type="button"
            onClick={() => setActiveDrawer('memory')}
            aria-label="Memory"
            className="flex min-h-[42px] items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#A1AAB8] transition-colors hover:bg-white/5 hover:text-white whitespace-nowrap shrink-0"
          >
            <NotebookPen className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Memory</span>
            {notes.length > 0 && (
              <span className="font-mono text-[11px] text-[#8B95A5] tabular-nums">
                {notes.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer('tasks')}
            aria-label="Tasks and timers"
            className="flex min-h-[42px] items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#A1AAB8] transition-colors hover:bg-white/5 hover:text-white whitespace-nowrap shrink-0"
          >
            <Clock className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Tasks</span>
            {activeTaskCount > 0 && (
              <span className="font-mono text-[11px] text-[#22D3EE] tabular-nums">
                {activeTaskCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer('history')}
            aria-label="Conversation history"
            className="flex min-h-[42px] items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium text-[#A1AAB8] transition-colors hover:bg-white/5 hover:text-white whitespace-nowrap shrink-0"
          >
            <History className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">History</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSleep}
            aria-label={mode === 'SLEEPING' ? 'Wake ULTRON' : 'Put ULTRON to sleep'}
            title={mode === 'SLEEPING' ? 'Wake ULTRON' : 'Sleep'}
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg text-[#A1AAB8] transition-colors hover:bg-white/5 hover:text-white shrink-0"
          >
            {mode === 'SLEEPING' ? <Power className="h-4 w-4 text-[#E11D38]" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            title="Settings"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-lg text-[#A1AAB8] transition-colors hover:bg-white/5 hover:text-white shrink-0"
          >
            <Settings className="h-4 w-4" />
          </button>
        </nav>
      </header>

      {/* Wake phrase hand-off prompt */}
      {wakeAlertVisible && (
        <div className="fixed inset-x-0 top-16 z-20 flex justify-center px-4 sm:top-20">
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-[#22D3EE]/45 bg-[#0A0D12]/95 px-4 py-2.5 text-sm shadow-xl">
            <span className="text-[#EEF1F5]">ULTRON heard you.</span>
            <button
              type="button"
              onClick={() => {
                setWakeAlertVisible(false);
                speech.startCommandListening();
              }}
              className="min-h-[36px] rounded-lg bg-[#22D3EE] px-3.5 py-1.5 text-xs font-semibold text-[#041016] hover:bg-[#57E1F6] whitespace-nowrap shrink-0"
            >
              Speak now
            </button>
            <button
              type="button"
              onClick={() => setWakeAlertVisible(false)}
              aria-label="Dismiss wake prompt"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8B95A5] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Subtle transient notice */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 top-16 z-20 flex justify-center px-4 sm:top-20"
        >
          {!wakeAlertVisible && (
            <p className="rounded-lg border border-white/10 bg-[#0A0D12]/95 px-3.5 py-2 text-xs text-[#D5DCE6] shadow-lg">
              {notice}
            </p>
          )}
        </div>
      )}

      {/* Bottom Interaction Zone: Status + Minimal Conversation + Primary Mic Dock */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-3 px-4 pb-6 sm:gap-4 sm:pb-8">
        {/* Status Indicator */}
        <p
          aria-live="polite"
          className={`font-display text-xs font-medium tracking-[0.26em] ${MODE_COLORS[mode]}`}
        >
          {MODE_LABELS[mode]}
          {speech.isWakeActive && mode === 'IDLE' ? ' · HEY ULTRON READY' : ''}
        </p>

        {/* Minimal Conversation Readout */}
        {(speech.interimText || transcript) && (
          <div className="pointer-events-auto w-full max-w-xl text-center">
            {speech.interimText ? (
              <p className="text-sm leading-relaxed text-[#22D3EE]">{speech.interimText}</p>
            ) : transcript ? (
              <div className="space-y-1.5 px-2">
                <p className="truncate text-xs text-[#8B95A5]">{transcript.userText}</p>
                <p className="line-clamp-3 text-sm leading-relaxed text-[#EEF1F5] sm:text-[15px]">
                  {transcript.assistantText}
                </p>
                {transcript.action && (
                  <a
                    href={transcript.action.href}
                    target={transcript.action.external ? '_blank' : undefined}
                    rel={transcript.action.external ? 'noopener noreferrer' : undefined}
                    className="mt-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#22D3EE]/35 bg-[#0A0F16]/90 px-3.5 py-1.5 text-xs font-medium text-[#22D3EE] transition-colors hover:border-[#22D3EE]/70 hover:text-white whitespace-nowrap"
                  >
                    <span>{transcript.action.label}</span>
                    {transcript.action.external && <ExternalLink className="h-3.5 w-3.5" />}
                  </a>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* Inline sleek keyboard command bar when toggled */}
        {keyboardOpen && (
          <form
            onSubmit={handleSubmitTyped}
            className="pointer-events-auto flex w-full max-w-lg items-center gap-2 rounded-2xl border border-white/12 bg-[#0B0E14]/95 p-1.5 pl-4 shadow-2xl"
          >
            <label htmlFor="ultron-typed-input" className="sr-only">
              Type a command for ULTRON
            </label>
            <input
              ref={inputRef}
              id="ultron-typed-input"
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              placeholder="Ask ULTRON or give a command…"
              className="min-h-[42px] flex-1 bg-transparent text-sm text-[#EEF1F5] placeholder:text-[#8B95A5]/70 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isSending || !typedInput.trim()}
              aria-label="Send message"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E11D38] text-white transition-colors hover:bg-[#FF2E4C] disabled:bg-white/10 disabled:text-[#8B95A5]"
            >
              <Send className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setKeyboardOpen(false)}
              aria-label="Close keyboard input"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-[#8B95A5] hover:bg-white/5 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Primary Tactile Microphone Interaction + Minimal Flanking Controls */}
        <div className="pointer-events-auto flex items-center justify-center gap-5 pt-1 sm:gap-7">
          {/* Wake phrase toggle */}
          <button
            type="button"
            onClick={() => {
              if (speech.isWakeActive) {
                speech.disableWakeListening();
              } else {
                void speech.enableWakeListening();
              }
            }}
            aria-label={
              speech.isWakeActive
                ? 'Disable Hey ULTRON wake listening'
                : 'Enable Hey ULTRON wake listening'
            }
            title={
              speech.isWakeActive ? 'Hey ULTRON active — tap to stop' : 'Enable “Hey ULTRON”'
            }
            className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
              speech.isWakeActive
                ? 'border-[#22D3EE]/70 bg-[#22D3EE]/15 text-[#22D3EE]'
                : 'border-white/12 bg-[#0C0F14]/90 text-[#A1AAB8] hover:border-white/25 hover:text-white'
            }`}
          >
            <Radio className="h-5 w-5" />
          </button>

          {/* Dominant central Microphone button */}
          <button
            type="button"
            onClick={handleToggleMic}
            aria-label={speech.isListeningCommand ? 'Stop listening' : 'Speak to ULTRON'}
            className={`group relative flex h-[76px] w-[76px] items-center justify-center rounded-full border transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 ${
              speech.isListeningCommand
                ? 'border-[#22D3EE] bg-[#0B1F27] text-[#22D3EE] shadow-[0_0_32px_rgba(34,211,238,0.35)] focus-visible:outline-[#22D3EE]'
                : mode === 'SPEAKING'
                  ? 'border-[#FF2E4C] bg-[#24090F] text-[#FF2E4C] shadow-[0_0_30px_rgba(225,29,56,0.35)] focus-visible:outline-[#E11D38]'
                  : 'border-[#E11D38]/75 bg-gradient-to-b from-[#1E222B] to-[#0B0D12] text-[#EEF1F5] shadow-[0_0_26px_rgba(225,29,56,0.22),inset_0_1px_0_rgba(255,255,255,0.16)] hover:border-[#FF2E4C] focus-visible:outline-[#E11D38]'
            }`}
          >
            <Mic className="h-7 w-7 transition-transform duration-150 group-hover:scale-105" />
          </button>

          {/* Keyboard / Stop Speaking toggle */}
          {speech.isSpeaking ? (
            <button
              type="button"
              onClick={speech.stopSpeechOutput}
              aria-label="Stop speaking"
              title="Stop speaking"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-[#E11D38]/60 bg-[#E11D38]/15 text-[#FF2E4C] transition-colors hover:bg-[#E11D38]/25"
            >
              <VolumeX className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setKeyboardOpen((prev) => !prev)}
              aria-label="Type command"
              title="Type command"
              className={`flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${
                keyboardOpen
                  ? 'border-white/35 bg-white/10 text-white'
                  : 'border-white/12 bg-[#0C0F14]/90 text-[#A1AAB8] hover:border-white/25 hover:text-white'
              }`}
            >
              <Keyboard className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Drawers & Settings Modal */}
      <SideDrawer
        activeDrawer={activeDrawer}
        onClose={() => setActiveDrawer('none')}
        notes={notes}
        onAddNote={handleAddNote}
        onDeleteNote={(id) => setNotes((prev) => prev.filter((n) => n.id !== id))}
        reminders={reminders}
        onAddReminder={handleAddReminder}
        onDeleteReminder={(id) => setReminders((prev) => prev.filter((r) => r.id !== id))}
        timers={timers}
        alarms={alarms}
        now={now}
        onCreateTimer={handleCreateTimer}
        onDeleteTimer={(id) => setTimers((prev) => prev.filter((t) => t.id !== id))}
        onCreateAlarm={handleCreateAlarm}
        onDeleteAlarm={(id) => setAlarms((prev) => prev.filter((a) => a.id !== id))}
        history={history}
        onClearHistory={() => setHistory([])}
      />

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
