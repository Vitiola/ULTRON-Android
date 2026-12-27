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
  onListeningChange: (listening: boolean, hearingSpeech: boolean) => void;
  onSpeakingChange: (speaking: boolean) => void;
  onWakeDetected: () => void;
  onWakeActiveChange: (active: boolean) => void;
  onSpeechError: (message: string) => void;
  onNotice: (message: string) => void;
}

export function useSpeech({
  language,
  ttsEnabled,
  onCommandTranscript,
  onListeningChange,
  onSpeakingChange,
  onWakeDetected,
  onWakeActiveChange,
  onSpeechError,
  onNotice,
}: UseSpeechOptions) {
  const isRecognitionSupported = typeof window !== 'undefined' && getSpeechRecognitionCtor() !== null;
  const isTtsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [isListeningCommand, setIsListeningCommand] = useState(false);
  const [isWakeActive, setIsWakeActive] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimText, setInterimText] = useState('');

  // Mutable live refs read directly inside the 3D render loop (zero React re-renders per frame!)
  const audioLevelRef = useRef<number>(0);
  const speechPulseRef = useRef<number>(0);

  const commandRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeActiveRef = useRef(false);
  const handingOffRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);

  // Live microphone audio meter resources
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number>(0);

  const callbacksRef = useRef({
    onCommandTranscript,
    onListeningChange,
    onSpeakingChange,
    onWakeDetected,
    onWakeActiveChange,
    onSpeechError,
    onNotice,
    language,
    ttsEnabled,
  });

  useEffect(() => {
    callbacksRef.current = {
      onCommandTranscript,
      onListeningChange,
      onSpeakingChange,
      onWakeDetected,
      onWakeActiveChange,
      onSpeechError,
      onNotice,
      language,
      ttsEnabled,
    };
  }, [
    onCommandTranscript,
    onListeningChange,
    onSpeakingChange,
    onWakeDetected,
    onWakeActiveChange,
    onSpeechError,
    onNotice,
    language,
    ttsEnabled,
  ]);

  const stopMicMeter = useCallback(() => {
    if (micRafRef.current) {
      window.cancelAnimationFrame(micRafRef.current);
      micRafRef.current = 0;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {});
      micCtxRef.current = null;
    }
    audioLevelRef.current = 0;
  }, []);

  const startMicMeter = useCallback(async () => {
    stopMicMeter();
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.65;
      source.connect(analyser);

      micStreamRef.current = stream;
      micCtxRef.current = ctx;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const sample = () => {
        if (!micCtxRef.current) return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / data.length);
        audioLevelRef.current = Math.min(1, rms * 4.5);
        micRafRef.current = window.requestAnimationFrame(sample);
      };
      micRafRef.current = window.requestAnimationFrame(sample);
    } catch {
      // Optional audio meter; speech recognition itself handles permission feedback.
    }
  }, [stopMicMeter]);

  const speak = useCallback((text: string) => {
    if (!callbacksRef.current.ttsEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = callbacksRef.current.language || navigator.language || 'en-US';
      utterance.rate = 0.98;
      utterance.pitch = 0.92;

      utterance.onstart = () => {
        setIsSpeaking(true);
        speechPulseRef.current = 1.0;
        callbacksRef.current.onSpeakingChange(true);
      };
      utterance.onboundary = () => {
        speechPulseRef.current = 0.85 + Math.random() * 0.25;
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        speechPulseRef.current = 0;
        callbacksRef.current.onSpeakingChange(false);
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        speechPulseRef.current = 0;
        callbacksRef.current.onSpeakingChange(false);
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      setIsSpeaking(false);
      callbacksRef.current.onSpeakingChange(false);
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
    setIsSpeaking(false);
    speechPulseRef.current = 0;
    callbacksRef.current.onSpeakingChange(false);
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopWakeListeningInternal = useCallback(
    (notify: boolean) => {
      wakeActiveRef.current = false;
      handingOffRef.current = true;
      clearRestartTimer();
      setIsWakeActive(false);
      callbacksRef.current.onWakeActiveChange(false);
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
      if (notify) {
        callbacksRef.current.onNotice('Background wake-word listening stopped.');
      }
    },
    [clearRestartTimer]
  );

  const stopCommandListening = useCallback(() => {
    stopMicMeter();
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
    callbacksRef.current.onListeningChange(false, false);
  }, [stopMicMeter]);

  const startCommandListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      callbacksRef.current.onNotice(
        'Speech recognition is unavailable in this browser. Use the keyboard input instead.'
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
        callbacksRef.current.onListeningChange(true, false);
        void startMicMeter();
      };
      rec.onspeechstart = () => {
        callbacksRef.current.onListeningChange(true, true);
      };
      rec.onspeechend = () => {
        stopMicMeter();
        callbacksRef.current.onListeningChange(false, false);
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
          stopMicMeter();
          setInterimText('');
          setIsListeningCommand(false);
          commandRecRef.current = null;
          callbacksRef.current.onListeningChange(false, false);
          callbacksRef.current.onCommandTranscript(finalTranscript.trim());
        }
      };
      rec.onerror = (event) => {
        stopMicMeter();
        commandRecRef.current = null;
        setIsListeningCommand(false);
        setInterimText('');
        callbacksRef.current.onListeningChange(false, false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          callbacksRef.current.onSpeechError(
            'Microphone permission was denied. Allow access and try again.'
          );
        } else if (event.error !== 'aborted' && event.error !== 'no-speech') {
          callbacksRef.current.onSpeechError('Voice input stopped. Please try again.');
        }
      };
      rec.onend = () => {
        stopMicMeter();
        commandRecRef.current = null;
        setIsListeningCommand(false);
        setInterimText('');
        if (!gotFinal) {
          callbacksRef.current.onListeningChange(false, false);
        }
      };

      rec.start();
    } catch {
      stopMicMeter();
      commandRecRef.current = null;
      setIsListeningCommand(false);
      callbacksRef.current.onListeningChange(false, false);
      callbacksRef.current.onSpeechError('Could not start voice recognition.');
    }
  }, [startMicMeter, stopCommandListening, stopMicMeter, stopSpeechOutput, stopWakeListeningInternal]);

  const startWakeSession = useCallback(() => {
    if (!wakeActiveRef.current || handingOffRef.current) return;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      stopWakeListeningInternal(false);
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
          callbacksRef.current.onWakeActiveChange(false);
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
          stopWakeListeningInternal(false);
          callbacksRef.current.onSpeechError(
            'Microphone permission was denied for wake-word listening.'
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
        'Continuous wake-phrase activation requires a browser with Web Speech Recognition.'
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
    callbacksRef.current.onWakeActiveChange(true);
    callbacksRef.current.onNotice('Listening for “Hey ULTRON” while this tab remains open.');
    startWakeSession();
  }, [startWakeSession, stopCommandListening, stopSpeechOutput]);

  const disableWakeListening = useCallback(() => {
    stopWakeListeningInternal(true);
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
    isSpeaking,
    interimText,
    audioLevelRef,
    speechPulseRef,
    startCommandListening,
    stopCommandListening,
    enableWakeListening,
    disableWakeListening,
    speak,
    stopSpeechOutput,
  };
}
