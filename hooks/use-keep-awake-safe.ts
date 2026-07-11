import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useEffect } from "react";
import { Platform } from "react-native";

const TAG = "concentro-focus";

// expo-keep-awake's web implementation calls navigator.wakeLock.request()
// without a try/catch, which throws (unhandled) when the page isn't visible
// yet. Native platforms use a real OS API and aren't affected, so only the
// web path needs the extra guarding + retry-on-visible handling.
export function useKeepAwakeSafe() {
  useEffect(() => {
    if (Platform.OS !== "web") {
      activateKeepAwakeAsync(TAG).catch(() => {});
      return () => {
        deactivateKeepAwake(TAG).catch(() => {});
      };
    }

    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return;
    }

    let sentinel: { release?: () => void } | null = null;

    const requestLock = async () => {
      if (document.visibilityState !== "visible" || sentinel) return;
      try {
        sentinel = await (navigator as any).wakeLock.request("screen");
      } catch {
        // Denied because the tab isn't focused/visible yet — retry on visibilitychange.
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        requestLock();
      }
    };

    requestLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      sentinel?.release?.();
    };
  }, []);
}
