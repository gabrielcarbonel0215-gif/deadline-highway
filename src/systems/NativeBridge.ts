import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ScreenOrientation } from '@capacitor/screen-orientation';
import { StatusBar } from '@capacitor/status-bar';

export class NativeBridge {
  private isNative = Capacitor.isNativePlatform();
  private enabled = true;

  setHapticsEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  async init(): Promise<void> {
    if (!this.isNative) return;
    try {
      await StatusBar.hide();
    } catch {
      // ignore if unsupported
    }
    try {
      await ScreenOrientation.lock({ orientation: 'landscape' });
    } catch {
      // ignore if unsupported
    }
  }

  async haptic(level: 'light' | 'medium' | 'heavy'): Promise<void> {
    if (!this.enabled) return;
    if (this.isNative) {
      try {
        const style =
          level === 'heavy'
            ? ImpactStyle.Heavy
            : level === 'medium'
              ? ImpactStyle.Medium
              : ImpactStyle.Light;
        await Haptics.impact({ style });
        return;
      } catch {
        // fallback below
      }
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(level === 'heavy' ? 45 : level === 'medium' ? 25 : 10);
      } catch {
        // ignored
      }
    }
  }
}
