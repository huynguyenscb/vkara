import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
  type ExpoSpeechRecognitionErrorCode,
} from 'expo-speech-recognition';

interface UseVoiceSearchOptions {
  onTranscript: (text: string, isFinal: boolean) => void;
}

export interface VoiceSearchState {
  isSupported: boolean;
  isListening: boolean;
  voiceHint: string | null;
  voiceError: string | null;
  canOpenSettings: boolean;
  toggleVoiceSearch: () => Promise<void>;
  stopVoiceSearch: () => void;
  clearVoiceFeedback: () => void;
  openAppSettings: () => void;
}

function mapSpeechErrorToVietnamese(code?: ExpoSpeechRecognitionErrorCode): {
  message: string | null;
  suggestSettings?: boolean;
} {
  switch (code) {
    case 'aborted':
    case 'interrupted':
      return { message: null };
    case 'no-speech':
    case 'speech-timeout':
      return { message: 'Không nghe rõ giọng nói. Hãy bấm Micro và đọc lại.' };
    case 'network':
      return {
        message: 'Tìm bằng giọng nói cần kết nối Internet trên thiết bị này.',
      };
    case 'not-allowed':
      return {
        message: 'Chưa cấp quyền Micro hoặc nhận diện giọng nói.',
        suggestSettings: true,
      };
    case 'service-not-allowed':
      return {
        message: 'Thiết bị chưa bật dịch vụ nhận diện giọng nói.',
        suggestSettings: true,
      };
    case 'language-not-supported':
      return {
        message: 'Thiết bị chưa hỗ trợ nhận diện giọng nói tiếng Việt.',
      };
    case 'busy':
      return { message: 'Micro đang bận, vui lòng thử lại sau giây lát.' };
    case 'audio-capture':
      return { message: 'Không thể thu âm từ Micro trên thiết bị này.' };
    default:
      return { message: 'Chưa nhận diện được giọng nói. Vui lòng thử lại.' };
  }
}

function cleanSpokenQuery(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[.,!?;:–—\-\s]+|[.,!?;:–—\-\s]+$/g, '')
    .trim();
}

export function useVoiceSearch({
  onTranscript,
}: UseVoiceSearchOptions): VoiceSearchState {
  const [isListening, setIsListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [canOpenSettings, setCanOpenSettings] = useState(false);

  const isListeningRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const clearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  onTranscriptRef.current = onTranscript;

  const isSupported = (() => {
    try {
      if (typeof ExpoSpeechRecognitionModule?.isRecognitionAvailable === 'function') {
        return ExpoSpeechRecognitionModule.isRecognitionAvailable();
      }
      return Platform.OS === 'ios' || Platform.OS === 'android';
    } catch {
      return false;
    }
  })();

  const scheduleFeedbackClear = useCallback((ms = 4200) => {
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
    clearTimerRef.current = setTimeout(() => {
      setVoiceError(null);
      setCanOpenSettings(false);
    }, ms);
  }, []);

  const clearVoiceFeedback = useCallback(() => {
    if (clearTimerRef.current) {
      clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    setVoiceError(null);
    setCanOpenSettings(false);
  }, []);

  useSpeechRecognitionEvent('start', () => {
    isListeningRef.current = true;
    setIsListening(true);
    setVoiceError(null);
    setCanOpenSettings(false);
    setVoiceHint('Đang nghe... Hãy đọc tên bài hát hoặc câu hát');
  });

  useSpeechRecognitionEvent('end', () => {
    isListeningRef.current = false;
    setIsListening(false);
    setVoiceHint(null);
  });

  useSpeechRecognitionEvent('result', (event) => {
    const first = event.results?.[0]?.transcript;
    if (!first) return;
    const cleaned = cleanSpokenQuery(first);
    if (!cleaned) return;
    onTranscriptRef.current(cleaned, Boolean(event.isFinal));
  });

  useSpeechRecognitionEvent('error', (event) => {
    isListeningRef.current = false;
    setIsListening(false);
    setVoiceHint(null);

    const mapped = mapSpeechErrorToVietnamese(event.error);
    if (mapped.message) {
      setVoiceError(mapped.message);
      setCanOpenSettings(Boolean(mapped.suggestSettings));
      scheduleFeedbackClear(mapped.suggestSettings ? 7000 : 4200);
    }
  });

  const stopVoiceSearch = useCallback(() => {
    if (!isListeningRef.current) return;
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      // Ignore stop errors if session already ended
    }
    isListeningRef.current = false;
    setIsListening(false);
    setVoiceHint(null);
  }, []);

  // Automatically stop recording if the app goes to background or unmounts
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && isListeningRef.current) {
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // Ignore
        }
        isListeningRef.current = false;
        setIsListening(false);
        setVoiceHint(null);
      }
    });

    return () => {
      sub.remove();
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current);
      if (isListeningRef.current) {
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // Ignore
        }
      }
    };
  }, []);

  const toggleVoiceSearch = useCallback(async () => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    if (isListeningRef.current) {
      stopVoiceSearch();
      return;
    }

    clearVoiceFeedback();

    try {
      const available =
        typeof ExpoSpeechRecognitionModule?.isRecognitionAvailable === 'function'
          ? ExpoSpeechRecognitionModule.isRecognitionAvailable()
          : false;

      if (!available) {
        setVoiceError(
          'Thiết bị chưa hỗ trợ nhận diện giọng nói trực tiếp.'
        );
        scheduleFeedbackClear();
        return;
      }

      const permission =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setVoiceError(
          'Hãy cấp quyền Micro và Nhận diện giọng nói để dùng tính năng này.'
        );
        setCanOpenSettings(!permission.canAskAgain);
        scheduleFeedbackClear(7000);
        return;
      }

      ExpoSpeechRecognitionModule.start({
        lang: 'vi-VN',
        interimResults: true,
        continuous: false,
        maxAlternatives: 1,
        addsPunctuation: false,
        iosTaskHint: 'search',
        androidAudioFocus: true,
        contextualStrings: [
          'karaoke',
          'bolero',
          'nhạc trẻ',
          'nhạc ngoại lời việt',
        ],
      });
    } catch {
      isListeningRef.current = false;
      setIsListening(false);
      setVoiceHint(null);
      setVoiceError('Không thể khởi động Micro lúc này. Vui lòng thử lại.');
      scheduleFeedbackClear();
    }
  }, [clearVoiceFeedback, scheduleFeedbackClear, stopVoiceSearch]);

  const openAppSettings = useCallback(() => {
    void Linking.openSettings();
  }, []);

  return {
    isSupported,
    isListening,
    voiceHint,
    voiceError,
    canOpenSettings,
    toggleVoiceSearch,
    stopVoiceSearch,
    clearVoiceFeedback,
    openAppSettings,
  };
}
