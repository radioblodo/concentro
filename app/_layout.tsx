import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
} from "@react-navigation/native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";

import BrandedSplash from "@/components/branded-splash";
import OnboardingCarousel from "@/components/onboarding-carousel";
import { useColorScheme } from "@/hooks/use-color-scheme";

const LightTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: "#FFFFFF", // 👈 Pure white everywhere
    card: "#FFFFFF", // 👈 Header + Tab bar background white
    border: "#E5E5E5", // 👈 Clean thin divider line
  },
};

export const unstable_settings = {
  anchor: "(tabs)",
};

const HAS_ONBOARDED_KEY = "concentro:hasOnboarded";

// Keep the native splash up until we know whether onboarding is needed, so
// there's no flash of the app before the carousel appears for new users.
SplashScreen.preventAutoHideAsync().catch(() => {});

type AppState = "loading" | "onboarding" | "ready";

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const [appState, setAppState] = useState<AppState>("loading");

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [hasOnboarded] = await Promise.all([
        AsyncStorage.getItem(HAS_ONBOARDED_KEY),
        new Promise((resolve) => setTimeout(resolve, 900)), // minimum brand splash time
      ]);
      if (cancelled) return;
      setAppState(hasOnboarded === "true" ? "ready" : "onboarding");
      await SplashScreen.hideAsync();
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const finishOnboarding = useCallback(() => {
    AsyncStorage.setItem(HAS_ONBOARDED_KEY, "true").catch(() => {});
    setAppState("ready");
  }, []);

  if (appState === "loading") {
    return <BrandedSplash />;
  }

  if (appState === "onboarding") {
    return <OnboardingCarousel onDone={finishOnboarding} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === "dark" ? DarkTheme : LightTheme}>
        <Stack>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="modal"
            options={{ presentation: "modal", title: "Modal" }}
          />
        </Stack>
        <StatusBar style="auto" />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
