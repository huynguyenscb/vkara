import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { CURRENT_APP_VERSION } from './githubUpdater';

const FEEDBACK_EMAIL_ENDPOINT =
  'https://formsubmit.co/ajax/huynguyenscb.tcnh@gmail.com';
const FEEDBACK_EMAIL_SUBJECT =
  'Đánh giá nhận xét người dùng về ứng dụng vKara';
const PENDING_FEEDBACK_KEY = '@vkara/pending_feedback_v1';

const RATING_LABELS: Record<number, string> = {
  1: 'Cần cải thiện',
  2: 'Chưa hài lòng',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Rất hài lòng',
};

export interface FeedbackSubmissionInput {
  rating: number;
  message: string;
  senderName?: string;
}

interface PendingFeedbackRecord {
  id: string;
  rating: number;
  message: string;
  senderName: string;
  appVersion: string;
  platform: string;
  createdAt: string;
}

export interface FeedbackSubmitResult {
  deliveredNow: boolean;
  queuedForRetry: boolean;
}

function formatVietnamTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

async function loadPendingFeedback(): Promise<PendingFeedbackRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_FEEDBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingFeedbackRecord[]) : [];
  } catch {
    return [];
  }
}

async function savePendingFeedback(
  items: PendingFeedbackRecord[]
): Promise<void> {
  try {
    if (items.length === 0) {
      await AsyncStorage.removeItem(PENDING_FEEDBACK_KEY);
    } else {
      await AsyncStorage.setItem(
        PENDING_FEEDBACK_KEY,
        JSON.stringify(items.slice(-20))
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

async function sendRecordToEmailRelay(
  record: PendingFeedbackRecord,
  timeoutMs = 10000
): Promise<boolean> {
  const customWebhook = process.env.EXPO_PUBLIC_FEEDBACK_WEBHOOK_URL?.trim();
  const endpoint = customWebhook || FEEDBACK_EMAIL_ENDPOINT;

  const stars = '★'.repeat(record.rating) + '☆'.repeat(5 - record.rating);
  const ratingText = `${record.rating}/5 sao ${stars} (${RATING_LABELS[record.rating] ?? ''})`;

  const payload = customWebhook
    ? {
        subject: FEEDBACK_EMAIL_SUBJECT,
        rating: record.rating,
        ratingText,
        message: record.message,
        senderName: record.senderName,
        appVersion: record.appVersion,
        platform: record.platform,
        createdAt: formatVietnamTime(record.createdAt),
      }
    : {
        _subject: FEEDBACK_EMAIL_SUBJECT,
        _captcha: 'false',
        _template: 'table',
        'Đánh giá': ratingText,
        'Nội dung góp ý': record.message,
        'Người gửi': record.senderName,
        'Phiên bản ứng dụng': `v${record.appVersion} (${record.platform})`,
        'Thời gian gửi': formatVietnamTime(record.createdAt),
      };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Origin: 'https://vkara.app',
        Referer: 'https://vkara.app/',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!response.ok) {
      return false;
    }

    if (customWebhook) {
      return true;
    }

    try {
      const data = (await response.json()) as {
        success?: boolean | string;
        message?: string;
      };
      const isOk =
        data.success === true ||
        data.success === 'true' ||
        (typeof data.message === 'string' &&
          data.message.toLowerCase().includes('activation'));
      return isOk;
    } catch {
      return true;
    }
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function getRatingLabel(rating: number): string {
  return RATING_LABELS[rating] ?? 'Hài lòng';
}

export async function submitUserFeedback(
  input: FeedbackSubmissionInput,
  isOnline: boolean
): Promise<FeedbackSubmitResult> {
  const cleanedMessage = input.message.trim();
  if (!cleanedMessage) {
    throw new Error('Vui lòng nhập nội dung đánh giá hoặc góp ý.');
  }

  const clampedRating = Math.max(1, Math.min(5, Math.round(input.rating || 5)));
  const record: PendingFeedbackRecord = {
    id: `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    rating: clampedRating,
    message: cleanedMessage,
    senderName: input.senderName?.trim() || 'Khách dùng vKara',
    appVersion: CURRENT_APP_VERSION,
    platform: Platform.OS === 'android' ? 'Android' : Platform.OS === 'ios' ? 'iOS' : 'Web',
    createdAt: new Date().toISOString(),
  };

  if (isOnline) {
    const delivered = await sendRecordToEmailRelay(record, 9000);
    if (delivered) {
      return { deliveredNow: true, queuedForRetry: false };
    }
  }

  // Save offline/retry queue so feedback is delivered silently as soon as network succeeds
  const existing = await loadPendingFeedback();
  await savePendingFeedback([...existing, record]);
  return { deliveredNow: false, queuedForRetry: true };
}

let flushingPromise: Promise<void> | null = null;

export async function flushPendingFeedback(): Promise<void> {
  if (flushingPromise) return flushingPromise;

  flushingPromise = (async () => {
    const pending = await loadPendingFeedback();
    if (pending.length === 0) return;

    const remaining: PendingFeedbackRecord[] = [];
    for (const item of pending) {
      const sent = await sendRecordToEmailRelay(item, 8000);
      if (!sent) {
        remaining.push(item);
      }
    }

    await savePendingFeedback(remaining);
  })().finally(() => {
    flushingPromise = null;
  });

  return flushingPromise;
}
