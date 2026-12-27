import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { AssistantSettings, GeminiModelId } from '../types';

interface SettingsModalProps {
  open: boolean;
  settings: AssistantSettings;
  serverConfigured: boolean | null;
  onClose: () => void;
  onSave: (next: AssistantSettings) => void;
}

const MODEL_OPTIONS: { id: GeminiModelId; label: string; description: string }[] = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'gemini-3.5-flash-lite',
    description: 'Default ULTRON model for fast everyday voice replies.',
  },
  {
    id: 'gemini-helium',
    label: 'gemini-helium',
    description: 'Balanced model for richer Q&A and explanations.',
  },
];

const LANGUAGE_OPTIONS = [
  { value: '', label: 'Browser default' },
  { value: 'en-IN', label: 'English (India)' },
  { value: 'hi-IN', label: 'Hindi (India)' },
  { value: 'en-US', label: 'English (US)' },
];

export function SettingsModal({
  open,
  settings,
  serverConfigured,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [model, setModel] = useState<GeminiModelId>(settings.model);
  const [language, setLanguage] = useState(settings.language);
  const [ttsEnabled, setTtsEnabled] = useState(settings.ttsEnabled);

  useEffect(() => {
    if (open) {
      setModel(settings.model);
      setLanguage(settings.language);
      setTtsEnabled(settings.ttsEnabled);
    }
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040811]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ultron-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#91A4BD]/20 bg-[#111C2E] p-6 text-[#EAF2FF] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id="ultron-settings-title" className="font-display text-lg font-semibold tracking-tight">
            ULTRON AI Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#91A4BD] transition-colors hover:bg-[#1A2A44] hover:text-[#EAF2FF] focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-5 text-sm leading-relaxed text-[#91A4BD]">
          Gemini requests are routed through the server.{' '}
          {serverConfigured === false
            ? 'Configure GEMINI_API_KEY in Settings > Secrets to enable AI responses.'
            : 'API credentials are managed automatically on the server.'}
        </p>

        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            onSave({ model, language, ttsEnabled });
          }}
        >
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-[#EAF2FF]">Gemini model</legend>
            <div className="space-y-2">
              {MODEL_OPTIONS.map((option) => {
                const selected = model === option.id;
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                      selected
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/10'
                        : 'border-[#91A4BD]/15 bg-[#080D18]/60 hover:border-[#91A4BD]/35'
                    }`}
                  >
                    <input
                      type="radio"
                      name="ultron-model"
                      value={option.id}
                      checked={selected}
                      onChange={() => setModel(option.id)}
                      className="mt-1 accent-[#00E5FF]"
                    />
                    <span className="min-w-0">
                      <span className="block font-mono text-sm text-[#EAF2FF]">{option.label}</span>
                      <span className="block text-xs text-[#91A4BD]">{option.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label htmlFor="ultron-language" className="block text-sm font-medium text-[#EAF2FF]">
              Speech recognition and voice language
            </label>
            <select
              id="ultron-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-xl border border-[#91A4BD]/20 bg-[#080D18] px-3 py-3 text-sm text-[#EAF2FF] focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value || 'default'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#91A4BD]/15 bg-[#080D18]/60 px-4 py-3">
            <span className="text-sm text-[#EAF2FF]">Speak replies aloud</span>
            <input
              type="checkbox"
              checked={ttsEnabled}
              onChange={(e) => setTtsEnabled(e.target.checked)}
              className="h-5 w-5 accent-[#00E5FF]"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium text-[#91A4BD] transition-colors hover:bg-[#1A2A44] hover:text-[#EAF2FF] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#00E5FF]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#00D4E8] px-5 py-2 text-sm font-semibold text-[#06111D] transition-colors hover:bg-[#00E5FF] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF]"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
