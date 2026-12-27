import { useEffect, useState } from 'react';
import { AlarmClock, Bell, Clock, ExternalLink, Trash2, X } from 'lucide-react';
import type {
  ActiveAlarm,
  ActiveDrawer,
  ActiveTimer,
  SavedNote,
  SavedReminder,
  TranscriptEntry,
} from '../types';
import { formatClock12, formatRemaining } from '../utils/commands';

interface SideDrawerProps {
  activeDrawer: ActiveDrawer;
  onClose: () => void;
  notes: SavedNote[];
  onAddNote: (text: string) => void;
  onDeleteNote: (id: string) => void;
  reminders: SavedReminder[];
  onAddReminder: (text: string, timeText?: string) => void;
  onDeleteReminder: (id: string) => void;
  timers: ActiveTimer[];
  alarms: ActiveAlarm[];
  now: number;
  onCreateTimer: (minutes: number) => void;
  onDeleteTimer: (id: string) => void;
  onCreateAlarm: (hour: number, minute: number) => void;
  onDeleteAlarm: (id: string) => void;
  history: TranscriptEntry[];
  onClearHistory: () => void;
}

export function SideDrawer({
  activeDrawer,
  onClose,
  notes,
  onAddNote,
  onDeleteNote,
  reminders,
  onAddReminder,
  onDeleteReminder,
  timers,
  alarms,
  now,
  onCreateTimer,
  onDeleteTimer,
  onCreateAlarm,
  onDeleteAlarm,
  history,
  onClearHistory,
}: SideDrawerProps) {
  const [noteText, setNoteText] = useState('');
  const [reminderText, setReminderText] = useState('');
  const [reminderWhen, setReminderWhen] = useState('');
  const [timerMinutes, setTimerMinutes] = useState('5');
  const [alarmTime, setAlarmTime] = useState('07:00');

  useEffect(() => {
    if (activeDrawer === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeDrawer, onClose]);

  if (activeDrawer === 'none') return null;

  const title =
    activeDrawer === 'memory'
      ? 'Memory'
      : activeDrawer === 'tasks'
        ? 'Tasks & Reminders'
        : 'History';

  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = noteText.trim();
    if (!cleaned) return;
    onAddNote(cleaned);
    setNoteText('');
  };

  const handleReminderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = reminderText.trim();
    if (!cleaned) return;
    onAddReminder(cleaned, reminderWhen.trim() || undefined);
    setReminderText('');
    setReminderWhen('');
  };

  const handleTimerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number.parseInt(timerMinutes, 10);
    if (!Number.isFinite(mins) || mins <= 0) return;
    onCreateTimer(mins);
  };

  const handleAlarmSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const [hh, mm] = alarmTime.split(':').map((part) => Number.parseInt(part, 10));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
    onCreateAlarm(hh, mm);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-[#020305]/65"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0A0D12] text-[#EEF1F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
          <h2 className="font-display text-lg font-medium tracking-wide">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#8B95A5] transition-colors hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {activeDrawer === 'memory' && (
            <div className="space-y-6">
              <p className="text-sm leading-relaxed text-[#8B95A5]">
                Private notes saved in this browser. Say “remember that …” or ask “what do you
                remember?” anytime.
              </p>

              <form onSubmit={handleNoteSubmit} className="flex items-center gap-2">
                <label htmlFor="memory-input" className="sr-only">
                  Add note
                </label>
                <input
                  id="memory-input"
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add a note to memory…"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#050608] px-3.5 py-2 text-sm text-[#EEF1F5] placeholder:text-[#8B95A5]/65 focus-visible:outline-2 focus-visible:outline-[#E11D38]"
                />
                <button
                  type="submit"
                  disabled={!noteText.trim()}
                  className="min-h-[44px] rounded-xl bg-[#E11D38] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#FF2E4C] disabled:bg-white/10 disabled:text-[#8B95A5] whitespace-nowrap shrink-0"
                >
                  Save
                </button>
              </form>

              {notes.length === 0 ? (
                <p className="pt-4 text-sm text-[#8B95A5]">No memories stored yet.</p>
              ) : (
                <ul className="divide-y divide-white/10">
                  {notes.map((note) => (
                    <li key={note.id} className="flex items-start justify-between gap-3 py-3.5">
                      <div className="min-w-0">
                        <p className="text-sm leading-relaxed text-[#EEF1F5]">{note.text}</p>
                        <p className="mt-1 text-xs text-[#8B95A5] tabular-nums">
                          {new Date(note.createdAt).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.id)}
                        aria-label="Delete note"
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#8B95A5] transition-colors hover:bg-white/5 hover:text-white"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {activeDrawer === 'tasks' && (
            <div className="space-y-7">
              <div className="space-y-3">
                <h3 className="text-xs font-medium tracking-wider text-[#8B95A5] uppercase">
                  Add reminder
                </h3>
                <form onSubmit={handleReminderSubmit} className="space-y-2">
                  <input
                    type="text"
                    value={reminderText}
                    onChange={(e) => setReminderText(e.target.value)}
                    placeholder="What should ULTRON remind you?"
                    aria-label="Reminder text"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#050608] px-3.5 py-2 text-sm text-[#EEF1F5] placeholder:text-[#8B95A5]/65 focus-visible:outline-2 focus-visible:outline-[#E11D38]"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={reminderWhen}
                      onChange={(e) => setReminderWhen(e.target.value)}
                      placeholder="When (optional, e.g. tomorrow 9 AM)"
                      aria-label="Reminder time"
                      className="min-h-[42px] flex-1 rounded-xl border border-white/10 bg-[#050608] px-3.5 py-2 text-sm text-[#EEF1F5] placeholder:text-[#8B95A5]/65 focus-visible:outline-2 focus-visible:outline-[#E11D38]"
                    />
                    <button
                      type="submit"
                      disabled={!reminderText.trim()}
                      className="min-h-[42px] rounded-xl bg-[#E11D38] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#FF2E4C] disabled:bg-white/10 disabled:text-[#8B95A5] whitespace-nowrap shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </form>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-medium tracking-wider text-[#8B95A5] uppercase">
                  Quick timer
                </h3>
                <form onSubmit={handleTimerSubmit} className="flex items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    max="720"
                    value={timerMinutes}
                    onChange={(e) => setTimerMinutes(e.target.value)}
                    aria-label="Timer minutes"
                    className="min-h-[44px] w-24 rounded-xl border border-white/10 bg-[#050608] px-3 py-2 font-mono text-sm text-[#EEF1F5] tabular-nums focus-visible:outline-2 focus-visible:outline-[#E11D38]"
                  />
                  <span className="text-sm text-[#8B95A5]">minutes</span>
                  <button
                    type="submit"
                    className="ml-auto min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-[#EEF1F5] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                  >
                    Start
                  </button>
                </form>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-medium tracking-wider text-[#8B95A5] uppercase">
                  Set alarm
                </h3>
                <form onSubmit={handleAlarmSubmit} className="flex items-center gap-2">
                  <input
                    type="time"
                    value={alarmTime}
                    onChange={(e) => setAlarmTime(e.target.value)}
                    aria-label="Alarm time"
                    className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#050608] px-3 py-2 font-mono text-sm text-[#EEF1F5] tabular-nums focus-visible:outline-2 focus-visible:outline-[#E11D38]"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-medium text-[#EEF1F5] transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                  >
                    Set alarm
                  </button>
                </form>
              </div>

              <div className="border-t border-white/10 pt-5">
                {reminders.length === 0 && timers.length === 0 && alarms.length === 0 ? (
                  <p className="text-sm text-[#8B95A5]">
                    No active reminders, timers, or alarms yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-white/10">
                    {reminders.map((rem) => (
                      <li key={rem.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Bell className="h-4 w-4 shrink-0 text-[#22D3EE]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm text-[#EEF1F5]">{rem.text}</p>
                            {rem.timeText && (
                              <p className="text-xs text-[#8B95A5]">{rem.timeText}</p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteReminder(rem.id)}
                          aria-label={`Remove reminder ${rem.text}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#8B95A5] hover:bg-white/5 hover:text-white"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                    {timers.map((timer) => (
                      <li key={timer.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <Clock className="h-4 w-4 shrink-0 text-[#22D3EE]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm text-[#EEF1F5]">{timer.label}</p>
                            <p className="font-mono text-xs text-[#8B95A5] tabular-nums">
                              {timer.fired ? 'Finished' : formatRemaining(timer.endsAt - now)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteTimer(timer.id)}
                          aria-label={`Remove ${timer.label}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#8B95A5] hover:bg-white/5 hover:text-white"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                    {alarms.map((alarm) => (
                      <li key={alarm.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <AlarmClock className="h-4 w-4 shrink-0 text-[#E11D38]" />
                          <div className="min-w-0">
                            <p className="truncate text-sm text-[#EEF1F5]">{alarm.label}</p>
                            <p className="font-mono text-xs text-[#8B95A5] tabular-nums">
                              {formatClock12(alarm.hour, alarm.minute)}
                              {alarm.fired ? ' · Ringing' : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteAlarm(alarm.id)}
                          aria-label={`Remove alarm ${formatClock12(alarm.hour, alarm.minute)}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#8B95A5] hover:bg-white/5 hover:text-white"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeDrawer === 'history' && (
            <div className="space-y-4">
              {history.length > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#8B95A5] tabular-nums">
                    {history.length} {history.length === 1 ? 'exchange' : 'exchanges'}
                  </span>
                  <button
                    type="button"
                    onClick={onClearHistory}
                    className="text-xs font-medium text-[#8B95A5] transition-colors hover:text-white"
                  >
                    Clear history
                  </button>
                </div>
              )}

              {history.length === 0 ? (
                <p className="pt-4 text-sm text-[#8B95A5]">
                  Conversations with ULTRON will appear here.
                </p>
              ) : (
                <ul className="divide-y divide-white/10">
                  {history.map((item) => (
                    <li key={item.id} className="space-y-2 py-4">
                      <p className="text-xs font-medium text-[#8B95A5]">{item.userText}</p>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[#EEF1F5]">
                        {item.assistantText}
                      </p>
                      {item.actionsExecuted && item.actionsExecuted.length > 0 && (
                        <p className="text-xs text-[#8B95A5]">
                          {item.actionsExecuted.join(' · ')}
                        </p>
                      )}
                      {item.action && (
                        <a
                          href={item.action.href}
                          target={item.action.external ? '_blank' : undefined}
                          rel={item.action.external ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline"
                        >
                          <span>{item.action.label}</span>
                          {item.action.external && <ExternalLink className="h-3.5 w-3.5" />}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
