import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function initAndroidNativeUI(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: '#0F1016' });
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    // Non-fatal on older Android WebView or non-native contexts
  }
}

export function registerAndroidBackButton(
  onBack: () => boolean
): () => void {
  if (!isNativeAndroid()) {
    return () => undefined;
  }

  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  void CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBack();
    if (handled) return;

    if (canGoBack) {
      window.history.back();
      return;
    }

    void CapApp.minimizeApp().catch(() => {
      void CapApp.exitApp().catch(() => undefined);
    });
  })
    .then((handle) => {
      if (removed) {
        void handle.remove();
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => undefined);

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => undefined);
    }
  };
}
