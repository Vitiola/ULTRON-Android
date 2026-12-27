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
    description: 'Default ULTRON model for fast everyday voice responses.',
  },
  {
    id: 'gemini-helium',
    label: 'gemini-helium',
    description: 'Balanced intelligence model for deeper explanations and Q&A.',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020305]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ultron-settings-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0C0F14] p-6 text-[#EEF1F5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id="ultron-settings-title" className="font-display text-lg font-medium tracking-wide">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#8B95A5] transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-[#E11D38]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-5 text-sm leading-relaxed text-[#8B95A5]">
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
            <legend className="text-sm font-medium text-[#EEF1F5]">Gemini model</legend>
            <div className="space-y-2">
              {MODEL_OPTIONS.map((option) => {
                const selected = model === option.id;
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? 'border-[#E11D38]/70 bg-[#E11D38]/10'
                        : 'border-white/10 bg-[#07090D] hover:border-white/20'
                    }`}
                  >
                    <input
                      type="radio"
                      name="ultron-model"
                      value={option.id}
                      checked={selected}
                      onChange={() => setModel(option.id)}
                      className="mt-1 accent-[#E11D38]"
                    />
                    <span className="min-w-0">
                      <span className="block font-mono text-sm text-[#EEF1F5]">{option.label}</span>
                      <span className="block text-xs text-[#8B95A5]">{option.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label htmlFor="ultron-language" className="block text-sm font-medium text-[#EEF1F5]">
              Voice and recognition language
            </label>
            <select
              id="ultron-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#07090D] px-3 py-3 text-sm text-[#EEF1F5] focus-visible:outline-2 focus-visible:outline-[#E11D38]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value || 'default'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#07090D] px-4 py-3">
            <span className="text-sm text-[#EEF1F5]">Speak replies aloud</span>
            <input
              type="checkbox"
              checked={ttsEnabled}
              onChange={(e) => setTtsEnabled(e.target.checked)}
              className="h-5 w-5 accent-[#E11D38]"
            />
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium text-[#8B95A5] transition-colors hover:bg-white/5 hover:text-white whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#E11D38] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#FF2E4C] whitespace-nowrap shrink-0"
            >
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
