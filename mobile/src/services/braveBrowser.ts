import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

const BRAVE_ANDROID_PACKAGE = 'com.brave.browser';
// Android Intent.FLAG_ACTIVITY_NEW_TASK: launches Brave in its own task cleanly and
// ensures startActivityForResult resolves immediately without hanging expo-intent-launcher.
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;
const CATEGORY_BROWSABLE = 'android.intent.category.BROWSABLE';

interface AndroidLaunchAttempt {
  className: string;
  category?: string;
}

// On Android 13+ (API 33+), explicit intents MUST match a declared <intent-filter>.
// Brave/Chromium's exported ACTION_VIEW + http/https alias is IntentDispatcher.
// Main only declares ACTION_MAIN/LAUNCHER (blocked on Android 13+ for ACTION_VIEW),
// and ChromeLauncherActivity is android:exported="false".
const BRAVE_ANDROID_VIEW_ATTEMPTS: AndroidLaunchAttempt[] = [
  {
    className: 'com.google.android.apps.chrome.IntentDispatcher',
    category: CATEGORY_BROWSABLE,
  },
  {
    className: 'com.google.android.apps.chrome.IntentDispatcher',
  },
  {
    className: 'com.google.android.apps.chrome.Main',
  },
];
const BRAVE_PLAY_MARKET_URL = `market://details?id=${BRAVE_ANDROID_PACKAGE}`;
const BRAVE_PLAY_WEB_URL = `https://play.google.com/store/apps/details?id=${BRAVE_ANDROID_PACKAGE}`;
const BRAVE_IOS_APP_STORE_NATIVE_URL =
  'itms-apps://apps.apple.com/vn/app/id1052879175';
const BRAVE_IOS_APP_STORE_URL = 'https://apps.apple.com/vn/app/id1052879175';

/**
 * Checks whether Brave Browser is currently installed on the user's device.
 */
export async function checkBraveInstalled(): Promise<boolean> {
  if (Platform.OS === 'android') {
    try {
      await IntentLauncher.getApplicationIconAsync(BRAVE_ANDROID_PACKAGE);
      return true;
    } catch {
      return false;
    }
  }

  if (Platform.OS === 'ios') {
    try {
      return await Linking.canOpenURL('brave://');
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Opens the official Brave Browser listing directly in the native store app:
 * - Android: Google Play (CH Play) via market://
 * - iOS: Apple App Store via itms-apps://
 */
export async function openBraveStorePage(): Promise<void> {
  if (Platform.OS === 'android') {
    try {
      await Linking.openURL(BRAVE_PLAY_MARKET_URL);
      return;
    } catch {
      await Linking.openURL(BRAVE_PLAY_WEB_URL);
      return;
    }
  }

  if (Platform.OS === 'ios') {
    try {
      await Linking.openURL(BRAVE_IOS_APP_STORE_NATIVE_URL);
      return;
    } catch {
      await Linking.openURL(BRAVE_IOS_APP_STORE_URL);
      return;
    }
  }

  await Linking.openURL('https://brave.com/download/');
}

/**
 * Attempts to open the given mobile YouTube URL directly inside Brave Browser.
 * Returns true if Brave was launched successfully, false otherwise.
 */
export async function openUrlInBrave(targetUrl: string): Promise<boolean> {
  if (Platform.OS === 'android') {
    for (const attempt of BRAVE_ANDROID_VIEW_ATTEMPTS) {
      try {
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: targetUrl,
          packageName: BRAVE_ANDROID_PACKAGE,
          className: attempt.className,
          category: attempt.category,
          flags: FLAG_ACTIVITY_NEW_TASK,
        });
        return true;
      } catch {
        // Try next candidate activity/intent configuration
      }
    }
    return false;
  }

  if (Platform.OS === 'ios') {
    try {
      const installed = await Linking.canOpenURL('brave://');
      if (!installed) return false;
      const deepLink = `brave://open-url?url=${encodeURIComponent(targetUrl)}`;
      await Linking.openURL(deepLink);
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

/**
 * Fallback for Android when Brave is confirmed installed on device:
 * launches the Brave application directly so the user is never bounced back to CH Play.
 */
export function openBraveAppOnly(): boolean {
  if (Platform.OS !== 'android') return false;
  try {
    IntentLauncher.openApplication(BRAVE_ANDROID_PACKAGE);
    return true;
  } catch {
    return false;
  }
}
