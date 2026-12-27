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

export type UltronActionType =
  | 'save_note'
  | 'recall_notes'
  | 'set_timer'
  | 'set_alarm'
  | 'set_reminder'
  | 'web_search'
  | 'maps_navigation'
  | 'open_app'
  | 'open_url'
  | 'open_dialer'
  | 'draft_sms'
  | 'toggle_flashlight'
  | 'open_settings'
  | 'get_time'
  | 'get_date';

export interface UltronAction {
  type: UltronActionType;
  label?: string;
  text?: string;
  query?: string;
  destination?: string;
  appName?: string;
  url?: string;
  recipient?: string;
  message?: string;
  phoneNumber?: string;
  timeText?: string;
  setting?: string;
  seconds?: number;
  hour?: number;
  minute?: number;
  enabled?: boolean;
  requiresConfirmation?: boolean;
}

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
  actionsExecuted?: string[];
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

export interface SavedReminder {
  id: string;
  text: string;
  timeText?: string;
  createdAt: number;
}

export interface AssistantSettings {
  model: GeminiModelId;
  language: string;
  ttsEnabled: boolean;
}

export type ActiveDrawer = 'none' | 'memory' | 'tasks' | 'history';
