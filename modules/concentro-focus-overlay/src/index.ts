import { Platform } from "react-native";
import { requireNativeModule } from "expo-modules-core";

type FocusOverlayModule = {
  canDrawOverlaysAsync(): Promise<boolean>;
  openOverlaySettingsAsync(): Promise<void>;
  startFocusGuardAsync(options: {
    breakAllowance: number;
    breakSeconds: number;
    sessionEndTimeEpochMs: number;
    emergencyPhoneNumber?: string;
    emergencySmsNumber?: string;
  }): Promise<void>;
  stopFocusGuardAsync(): Promise<void>;
  completeFocusGuardAsync(): Promise<void>;
  showOverlayAsync(): Promise<void>;
  hideOverlayAsync(): Promise<void>;
  playCompletionSoundAsync(): Promise<void>;
};

const NativeFocusOverlay = (() => {
  if (Platform.OS !== "android") {
    return null;
  }

  try {
    return requireNativeModule<FocusOverlayModule>("ConcentroFocusOverlay");
  } catch {
    return null;
  }
})();

export async function canDrawOverlaysAsync() {
  return NativeFocusOverlay?.canDrawOverlaysAsync() ?? false;
}

export async function openOverlaySettingsAsync() {
  await NativeFocusOverlay?.openOverlaySettingsAsync();
}

export async function startFocusGuardAsync(options: {
  breakAllowance: number;
  breakSeconds: number;
  sessionEndTimeEpochMs: number;
  emergencyPhoneNumber?: string;
  emergencySmsNumber?: string;
}) {
  await NativeFocusOverlay?.startFocusGuardAsync(options);
}

export async function stopFocusGuardAsync() {
  await NativeFocusOverlay?.stopFocusGuardAsync();
}

export async function completeFocusGuardAsync() {
  await NativeFocusOverlay?.completeFocusGuardAsync();
}

export async function showOverlayAsync() {
  await NativeFocusOverlay?.showOverlayAsync();
}

export async function hideOverlayAsync() {
  await NativeFocusOverlay?.hideOverlayAsync();
}

export async function playCompletionSoundAsync() {
  await NativeFocusOverlay?.playCompletionSoundAsync();
}
