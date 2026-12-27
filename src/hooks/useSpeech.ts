import { useCallback, useEffect, useRef, useState } from 'react';
import { containsWakePhrase } from '../utils/commands';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface UseSpeechOptions {
  language: string;
  ttsEnabled: boolean;
  onCommandTranscript: (text: string) => void;
  onStatusChange: (
    status:
      | 'LISTENING…'
      | 'HEARING YOU…'
      | 'THINKING…'
      | 'READY'
      | 'HEY ULTRON ACTIVATION STARTING'
      | 'LISTENING FOR “HEY ULTRON”'
      | 'BACKGROUND LISTENING STOPPED'
  ) => void;
  onWakeDetected: () => void;
  onNotice: (message: string) => void;
}

export function useSpeech({
  language,
  ttsEnabled,
  onCommandTranscript,
  onStatusChange,
  onWakeDetected,
  onNotice,
}: UseSpeechOptions) {
  const isRecognitionSupported = typeof window !== 'undefined' && getSpeechRecognitionCtor() !== null;
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [isListeningCommand, setIsListeningCommand] = useState(false);
  const [isWakeActive, setIsWakeActive] = useState(false);
  const [interimText, setInterimText] = useState('');

  const commandRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeActiveRef = useRef(false);
  const handingOffRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);

  const callbacksRef = useRef({
    onCommandTranscript,
    onStatusChange,
    onWakeDetected,
    onNotice,
    language,
    ttsEnabled,
  });

  useEffect(() => {
    callbacksRef.current = {
      onCommandTranscript,
      onStatusChange,
      onWakeDetected,
      onNotice,
      language,
      ttsEnabled,
    };
  }, [onCommandTranscript, onStatusChange, onWakeDetected, onNotice, language, ttsEnabled]);

  const speak = useCallback((text: string) => {
    if (!callbacksRef.current.ttsEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = callbacksRef.current.language || navigator.language || 'en-US';
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors if blocked by browser policy.
    }
  }, []);

  const stopSpeechOutput = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // No-op.
      }
    }
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopWakeListeningInternal = useCallback(
    (updateStatus: boolean) => {
      wakeActiveRef.current = false;
      handingOffRef.current = true;
      clearRestartTimer();
      setIsWakeActive(false);
      if (wakeRecRef.current) {
        const rec = wakeRecRef.current;
        wakeRecRef.current = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.abort();
        } catch {
          // No-op.
        }
      }
      if (updateStatus) {
        callbacksRef.current.onStatusChange('BACKGROUND LISTENING STOPPED');
      }
    },
    [clearRestartTimer]
  );

  const stopCommandListening = useCallback(() => {
    if (commandRecRef.current) {
      const rec = commandRecRef.current;
      commandRecRef.current = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.stop();
      } catch {
        // No-op.
      }
    }
    setIsListeningCommand(false);
    setInterimText('');
  }, []);

  const startCommandListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacksRef.current.onNotice(
        'Speech recognition is unavailable in this browser. Type your command below instead.'
      );
      return;
    }

    stopSpeechOutput();
    if (wakeActiveRef.current) {
      stopWakeListeningInternal(false);
    }
    stopCommandListening();

    let gotFinal = false;
    try {
      const rec = new Ctor();
      commandRecRef.current = rec;
      rec.lang = callbacksRef.current.language || navigator.language || 'en-US';
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        setIsListeningCommand(true);
        setInterimText('');
        callbacksRef.current.onStatusChange('LISTENING…');
      };
      rec.onspeechstart = () => {
        callbacksRef.current.onStatusChange('HEARING YOU…');
      };
      rec.onspeechend = () => {
        callbacksRef.current.onStatusChange('THINKING…');
      };
      rec.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalTranscript += text;
          } else {
            interimTranscript += text;
          }
        }
        if (interimTranscript) {
          setInterimText(interimTranscript.trim());
        }
        if (finalTranscript.trim()) {
          gotFinal = true;
          setInterimText('');
          setIsListeningCommand(false);
          commandRecRef.current = null;
          callbacksRef.current.onCommandTranscript(finalTranscript.trim());
        }
      };
      rec.onerror = (event) => {
        commandRecRef.current = null;
        setIsListeningCommand(false);
        setInterimText('');
        callbacksRef.current.onStatusChange('READY');
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          callbacksRef.current.onNotice(
            'Microphone permission was denied. Allow microphone access and try again.'
          );
        } else if (event.error !== 'aborted') {
          callbacksRef.current.onNotice('Voice input stopped. Try again.');
        }
      };
      rec.onend = () => {
        commandRecRef.current = null;
        setIsListeningCommand(false);
        setInterimText('');
        if (!gotFinal) {
          callbacksRef.current.onStatusChange('READY');
        }
      };

      rec.start();
    } catch {
      commandRecRef.current = null;
      setIsListeningCommand(false);
      callbacksRef.current.onStatusChange('READY');
      callbacksRef.current.onNotice('Could not start voice recognition. Please try again.');
    }
  }, [stopCommandListening, stopSpeechOutput, stopWakeListeningInternal]);

  const startWakeSession = useCallback(() => {
    if (!wakeActiveRef.current || handingOffRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      stopWakeListeningInternal(true);
      callbacksRef.current.onNotice('Speech recognition is unavailable in this browser.');
      return;
    }

    try {
      if (wakeRecRef.current) {
        try {
          wakeRecRef.current.abort();
        } catch {
          // No-op.
        }
        wakeRecRef.current = null;
      }

      const rec = new Ctor();
      wakeRecRef.current = rec;
      rec.lang = callbacksRef.current.language || navigator.language || 'en-US';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      rec.onstart = () => {
        callbacksRef.current.onStatusChange('LISTENING FOR “HEY ULTRON”');
      };

      rec.onresult = (event) => {
        if (!wakeActiveRef.current || handingOffRef.current) return;
        let combined = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          for (let j = 0; j < result.length; j++) {
            combined += ` ${result[j]?.transcript ?? ''}`;
          }
        }
        if (containsWakePhrase(combined)) {
          handingOffRef.current = true;
          wakeActiveRef.current = false;
          clearRestartTimer();
          setIsWakeActive(false);
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          wakeRecRef.current = null;
          try {
            rec.abort();
          } catch {
            // No-op.
          }

          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('ULTRON is ready', {
                body: 'I heard you. Return to ULTRON to speak your command.',
              });
            } catch {
              // Ignore notification failures in restricted frames.
            }
          }

          callbacksRef.current.onWakeDetected();
        }
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          stopWakeListeningInternal(true);
          callbacksRef.current.onNotice(
            'Microphone permission was denied. Background listening could not start.'
          );
          return;
        }
        if (wakeActiveRef.current && !handingOffRef.current) {
          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            startWakeSession();
          }, 900);
        }
      };

      rec.onend = () => {
        wakeRecRef.current = null;
        if (wakeActiveRef.current && !handingOffRef.current) {
          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            startWakeSession();
          }, 900);
        }
      };

      rec.start();
    } catch {
      if (wakeActiveRef.current && !handingOffRef.current) {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          startWakeSession();
        }, 900);
      }
    }
  }, [clearRestartTimer, stopWakeListeningInternal]);

  const enableWakeListening = useCallback(async () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacksRef.current.onNotice(
        'Continuous phrase activation requires a browser with Web Speech Recognition (such as Chrome or Edge).'
      );
      return;
    }

    stopCommandListening();
    stopSpeechOutput();

    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // Notification permission is optional.
      }
    }

    handingOffRef.current = false;
    wakeActiveRef.current = true;
    setIsWakeActive(true);
    callbacksRef.current.onStatusChange('HEY ULTRON ACTIVATION STARTING');
    callbacksRef.current.onNotice('Background voice activation started. Keep this tab open.');
    startWakeSession();
  }, [startWakeSession, stopCommandListening, stopSpeechOutput]);

  const disableWakeListening = useCallback(() => {
    stopWakeListeningInternal(true);
    callbacksRef.current.onNotice('ULTRON has stopped background listening.');
  }, [stopWakeListeningInternal]);

  useEffect(() => {
    return () => {
      stopWakeListeningInternal(false);
      stopCommandListening();
      stopSpeechOutput();
    };
  }, [stopCommandListening, stopSpeechOutput, stopWakeListeningInternal]);

  return {
    isRecognitionSupported,
    isTtsSupported,
    isListeningCommand,
    isWakeActive,
    interimText,
    startCommandListening,
    stopCommandListening,
    enableWakeListening,
    disableWakeListening,
    speak,
    stopSpeechOutput,
  };
}
