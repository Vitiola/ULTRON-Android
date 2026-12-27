export type UltronMode =
  | 'WAKE_UP'
  | 'IDLE'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'SUCCESS'
  | 'WARNING'
  | 'ERROR'
  | 'SLEEPING';

export type AssistantStatusLabel =
  | 'ACTIVATING'
  | 'ONLINE'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'COMPLETE'
  | 'ALERT'
  | 'ERROR'
  | 'SLEEPING';

export type GeminiModelId = 'gemini-3.5-flash-lite' | 'gemini-helium';

export interface TranscriptAction {
  label: string;
  href: string;
  external?: boolean;
}

export interface TranscriptEntry {
  id: string;
  userText: string;
  assistantText: string;
  timestamp: number;
  source: 'local' | 'gemini' | 'error';
  action?: TranscriptAction;
}

export interface SavedNote {
  id: string;
  text: string;
  createdAt: number;
}

export interface ActiveTimer {
  id: string;
  label: string;
  endsAt: number;
  totalSeconds: number;
  fired: boolean;
}

export interface ActiveAlarm {
  id: string;
  label: string;
  hour: number;
  minute: number;
  targetTimestamp: number;
  fired: boolean;
}

export interface AssistantSettings {
  model: GeminiModelId;
  language: string;
  ttsEnabled: boolean;
}

export type ActiveDrawer = 'none' | 'memory' | 'tasks' | 'history';
