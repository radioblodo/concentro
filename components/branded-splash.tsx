import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, useColorScheme } from "react-native";

export default function BrandedSplash() {
  const scheme = useColorScheme();
  const isDark = scheme === "dark";
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 6,
        tension: 60,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, scale]);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: isDark ? "#000000" : "#ffffff" },
      ]}
    >
      <Animated.Text
        style={[
          styles.wordmark,
          { color: "#6C63FF", opacity, transform: [{ scale }] },
        ]}
      >
        concentro
      </Animated.Text>
      <Animated.Text style={[styles.tagline, { opacity }]}>
        focus. earn. redeem.
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  wordmark: {
    fontSize: 40,
    fontWeight: "700",
    letterSpacing: 1,
  },
  tagline: {
    marginTop: 8,
    fontSize: 14,
    color: "#999",
    letterSpacing: 0.5,
  },
});
