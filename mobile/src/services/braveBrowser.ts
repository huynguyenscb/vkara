import * as IntentLauncher from 'expo-intent-launcher';
import { Linking, Platform } from 'react-native';

const BRAVE_ANDROID_PACKAGE = 'com.brave.browser';
const BRAVE_ANDROID_ACTIVITIES = [
  'com.google.android.apps.chrome.Main',
  'org.chromium.chrome.browser.document.ChromeLauncherActivity',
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
    for (const className of BRAVE_ANDROID_ACTIVITIES) {
      try {
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: targetUrl,
          packageName: BRAVE_ANDROID_PACKAGE,
          className,
        });
        return true;
      } catch {
        // Try next activity class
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
