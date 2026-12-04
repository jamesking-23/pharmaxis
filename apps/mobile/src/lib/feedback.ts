import * as Haptics from "expo-haptics";
import { createAudioPlayer, type AudioPlayer } from "expo-audio";

/**
 * Touch feedback. Every call is fire-and-forget: feedback must never block or crash a screen
 * (some phones have no vibrator or have haptics turned off).
 */

/** Light tick for navigation buttons and the sale button. */
export function tap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

/** Firmer tick for confirming actions (complete sale, save). */
export function confirmTap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
}

export function success() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
export function warning() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
}
export function failure() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
}

let player: AudioPlayer | null = null;

/** Prepares the beep so the first scan plays instantly. Safe to call repeatedly. */
export function preloadBeep() {
  if (player) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    player = createAudioPlayer(require("../../assets/sounds/scan-beep.wav"));
    player.volume = 0.8;
  } catch {
    player = null;
  }
}

/** Short (0.12 s) scanner beep plus a vibration tick, played the moment a code is captured. */
export function scanBeep() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  try {
    preloadBeep();
    if (!player) return;
    void player.seekTo(0).catch(() => undefined);
    player.play();
  } catch {
    // Sound is a nicety; scanning continues without it.
  }
}
