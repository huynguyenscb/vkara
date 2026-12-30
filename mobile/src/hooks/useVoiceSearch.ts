import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
  type ExpoSpeechRecognitionErrorCode,
} from 'expo-speech-recognition';

interface UseVoiceSearchOptions {
  language?: 'vi' | 'en';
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

function mapSpeechError(
  code: ExpoSpeechRecognitionErrorCode | undefined,
  lang: 'vi' | 'en'
): {
  message: string | null;
  suggestSettings?: boolean;
} {
  const en = lang === 'en';
  switch (code) {
    case 'aborted':
    case 'interrupted':
      return { message: null };
    case 'no-speech':
    case 'speech-timeout':
      return {
        message: en
          ? 'Could not hear clearly. Tap the Mic and try again.'
          : 'Không nghe rõ giọng nói. Hãy bấm Micro và đọc lại.',
      };
    case 'network':
      return {
        message: en
          ? 'Voice search requires an Internet connection on this device.'
          : 'Tìm bằng giọng nói cần kết nối Internet trên thiết bị này.',
      };
    case 'not-allowed':
      return {
        message: en
          ? 'Microphone or speech recognition permission is denied.'
          : 'Chưa cấp quyền Micro hoặc nhận diện giọng nói.',
        suggestSettings: true,
      };
    case 'service-not-allowed':
      return {
        message: en
          ? 'Speech recognition service is disabled on this device.'
          : 'Thiết bị chưa bật dịch vụ nhận diện giọng nói.',
        suggestSettings: true,
      };
    case 'language-not-supported':
      return {
        message: en
          ? 'Vietnamese speech recognition is not supported on this device.'
          : 'Thiết bị chưa hỗ trợ nhận diện giọng nói tiếng Việt.',
      };
    case 'busy':
      return {
        message: en
          ? 'Microphone is busy. Please try again in a moment.'
          : 'Micro đang bận, vui lòng thử lại sau giây lát.',
      };
    case 'audio-capture':
      return {
        message: en
          ? 'Could not capture audio from the microphone.'
          : 'Không thể thu âm từ Micro trên thiết bị này.',
      };
    default:
      return {
        message: en
          ? 'Could not recognize speech. Please try again.'
          : 'Chưa nhận diện được giọng nói. Vui lòng thử lại.',
      };
  }
}

function cleanSpokenQuery(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .replace(/^[.,!?;:–—\-\s]+|[.,!?;:–—\-\s]+$/g, '')
    .trim();
}

export function useVoiceSearch({
  language = 'vi',
  onTranscript,
}: UseVoiceSearchOptions): VoiceSearchState {
  const [isListening, setIsListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [canOpenSettings, setCanOpenSettings] = useState(false);

  const isListeningRef = useRef(false);
  const languageRef = useRef<'vi' | 'en'>(language);
  languageRef.current = language;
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
    setVoiceHint(
      languageRef.current === 'en'
        ? 'Listening... Say a song title or lyric phrase'
        : 'Đang nghe... Hãy đọc tên bài hát hoặc câu hát'
    );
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

    const mapped = mapSpeechError(event.error, languageRef.current);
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
          languageRef.current === 'en'
            ? 'Direct speech recognition is not supported on this device.'
            : 'Thiết bị chưa hỗ trợ nhận diện giọng nói trực tiếp.'
        );
        scheduleFeedbackClear();
        return;
      }

      const permission =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setVoiceError(
          languageRef.current === 'en'
            ? 'Please grant Microphone & Speech Recognition permissions to use voice search.'
            : 'Hãy cấp quyền Micro và Nhận diện giọng nói để dùng tính năng này.'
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
      setVoiceError(
        languageRef.current === 'en'
          ? 'Could not start the microphone right now. Please try again.'
          : 'Không thể khởi động Micro lúc này. Vui lòng thử lại.'
      );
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
