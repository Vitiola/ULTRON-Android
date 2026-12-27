import type { TranscriptAction } from '../types';

export const WAKE_PHRASES = [
  'hey ultron',
  'hey ultra',
  'hello ultron',
  'हे अल्ट्रॉन',
  'है अल्ट्रॉन',
  'अल्ट्रॉन',
] as const;

export function containsWakePhrase(spoken: string): boolean {
  const normalized = spoken
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return false;
  return WAKE_PHRASES.some((phrase) => normalized.includes(phrase));
}

export type LocalCommandResult =
  | { handled: false }
  | {
      handled: true;
      reply: string;
      action?: TranscriptAction;
      saveNote?: string;
      createTimer?: { label: string; seconds: number };
      createAlarm?: { label: string; hour: number; minute: number; targetTimestamp: number };
    };

function substringAfter(text: string, delimiter: string): string {
  const idx = text.toLowerCase().indexOf(delimiter.toLowerCase());
  if (idx === -1) return '';
  return text.slice(idx + delimiter.length);
}

function substringBefore(text: string, delimiter: string): string {
  const idx = text.toLowerCase().indexOf(delimiter.toLowerCase());
  if (idx === -1) return text;
  return text.slice(0, idx);
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatClock12(hour: number, minute: number): string {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return formatTime(d);
}

export function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function parseLocalCommand(raw: string, savedNotes: string[]): LocalCommandResult {
  const q = raw.trim();
  const lower = q.toLowerCase();

  if (lower.includes('what time') || lower === 'time' || lower.includes('current time')) {
    return { handled: true, reply: `It is ${formatTime(new Date())}.` };
  }

  if (
    lower.includes("today's date") ||
    lower.includes('what date') ||
    lower === 'date' ||
    lower.includes('which day')
  ) {
    return { handled: true, reply: `Today is ${formatDate(new Date())}.` };
  }

  if (lower.includes('open settings') || lower === 'settings') {
    return {
      handled: true,
      reply:
        'Browsers cannot open device system settings directly. You can open ULTRON AI Settings from the button in this app.',
    };
  }

  if (lower.includes('open wifi') || lower.includes('wifi settings')) {
    return {
      handled: true,
      reply: 'Browsers cannot open Wi-Fi settings directly. Please open your device settings manually.',
    };
  }

  if (lower.startsWith('search the web for ') || lower.startsWith('google ')) {
    const query = (lower.startsWith('google ') ? substringAfter(q, 'google ') : substringAfter(q, ' for ')).trim();
    if (!query) {
      return { handled: true, reply: 'Tell me what you want to search for.' };
    }
    return {
      handled: true,
      reply: `Ready to search the web for "${query}".`,
      action: {
        label: `Open Google search`,
        href: `https://www.google.com/search?q=${encodeURIComponent(query)}`,
        external: true,
      },
    };
  }

  if (lower.startsWith('navigate to ') || lower.startsWith('directions to ')) {
    const place = substringAfter(q, ' to ').trim();
    if (!place) {
      return { handled: true, reply: 'Tell me where you want directions to.' };
    }
    return {
      handled: true,
      reply: `Ready to open navigation to ${place}.`,
      action: {
        label: `Open Google Maps`,
        href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`,
        external: true,
      },
    };
  }

  if (lower.includes('open dialer') || lower.includes('open phone')) {
    return {
      handled: true,
      reply: 'Opening the phone dialer link. You choose whether to place a call.',
      action: {
        label: 'Open phone dialer',
        href: 'tel:',
      },
    };
  }

  if (lower.startsWith('set a timer for ') || lower.startsWith('set timer for ')) {
    const phrase = substringAfter(q, ' for ');
    const match = /\d+/.exec(phrase);
    const amount = match ? Number.parseInt(match[0], 10) : NaN;
    if (Number.isFinite(amount) && amount > 0) {
      const isHours = /hour/i.test(phrase);
      const isSeconds = /sec/i.test(phrase);
      const seconds = isHours ? amount * 3600 : isSeconds ? amount : amount * 60;
      const unit = isHours
        ? amount === 1 ? 'hour' : 'hours'
        : isSeconds
          ? amount === 1 ? 'second' : 'seconds'
          : amount === 1 ? 'minute' : 'minutes';
      return {
        handled: true,
        reply: `Timer started for ${amount} ${unit}.`,
        createTimer: {
          label: `ULTRON timer (${amount} ${unit})`,
          seconds,
        },
      };
    }
    return {
      handled: true,
      reply: 'Please say a number, such as "set a timer for 5 minutes".',
    };
  }

  if (lower.startsWith('set an alarm for ') || lower.startsWith('set alarm for ')) {
    const phrase = substringAfter(q, ' for ');
    const match = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i.exec(phrase);
    if (match) {
      let hour = Number.parseInt(match[1], 10);
      const minute = match[2] ? Number.parseInt(match[2], 10) : 0;
      const meridiem = (match[3] || '').toLowerCase();
      if (meridiem === 'pm' && hour < 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;

      if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
        return {
          handled: true,
          reply: 'Please say a valid time, for example "set an alarm for 7 AM".',
        };
      }

      const target = new Date();
      target.setHours(hour, minute, 0, 0);
      if (target.getTime() <= Date.now()) {
        target.setDate(target.getDate() + 1);
      }

      return {
        handled: true,
        reply: `Alarm set for ${formatClock12(hour, minute)}. Keep this tab open for the spoken alert.`,
        createAlarm: {
          label: 'ULTRON alarm',
          hour,
          minute,
          targetTimestamp: target.getTime(),
        },
      };
    }
    return {
      handled: true,
      reply: 'Please say a time, for example "set an alarm for 7 AM".',
    };
  }

  if (lower.startsWith('remember that ') || lower.startsWith('remember ')) {
    const afterRemember = substringAfter(q, 'remember ').trim();
    const note = afterRemember.toLowerCase().startsWith('that ')
      ? afterRemember.slice(5).trim()
      : afterRemember;
    if (note) {
      return {
        handled: true,
        reply: 'I saved that note in this browser.',
        saveNote: note,
      };
    }
    return { handled: true, reply: 'Tell me what you want me to remember.' };
  }

  if (
    lower.includes('what do you remember') ||
    lower.includes('show my notes') ||
    lower.includes('my saved notes')
  ) {
    if (savedNotes.length === 0) {
      return { handled: true, reply: 'You have no saved notes yet.' };
    }
    return {
      handled: true,
      reply: `Your saved notes are: ${savedNotes.join('. ')}`,
    };
  }

  if (lower.startsWith('text ') || lower.startsWith('send a text to ')) {
    const bodyAfterPrefix = lower.startsWith('text ')
      ? substringAfter(q, 'text ')
      : substringAfter(q, 'send a text to ');
    const recipient = substringBefore(bodyAfterPrefix, ' saying ').trim();
    const message = substringAfter(bodyAfterPrefix, ' saying ').trim();
    const smsParams = message ? `?body=${encodeURIComponent(message)}` : '';
    const href = `sms:${encodeURIComponent(recipient)}${smsParams}`;
    return {
      handled: true,
      reply: 'SMS draft ready. Review and send the message yourself.',
      action: {
        label: recipient ? `Open SMS draft to ${recipient}` : 'Open messaging app',
        href,
      },
    };
  }

  if (lower.startsWith('open ')) {
    const appName = substringAfter(q, 'open ').trim();
    if (appName) {
      return {
        handled: true,
        reply: `Browsers cannot launch installed device apps like "${appName}".`,
      };
    }
  }

  return { handled: false };
}
