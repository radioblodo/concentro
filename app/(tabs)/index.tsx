import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { CountdownCircleTimer } from "react-native-countdown-circle-timer";
import database from "../../db/index"; // Ensure this path is correct
import Session from "../../db/models/Session";
import { useKeepAwakeSafe } from "../../hooks/use-keep-awake-safe";
import {
  canDrawOverlaysAsync,
  completeFocusGuardAsync,
  hideOverlayAsync,
  openOverlaySettingsAsync,
  playCompletionSoundAsync,
  showOverlayAsync,
  startFocusGuardAsync,
  stopFocusGuardAsync,
} from "../../modules/concentro-focus-overlay/src";

const PHONE_BREAK_ALLOWANCE = 3;
const PHONE_BREAK_SECONDS = 5 * 60;
const motivationalMessages = [
  "Stay focused – every minute counts 💪",
  "Avoid distractions, your future self will thank you ✨",
  "Deep work in progress… keep going! 🔥",
  "Put your phone down, power up your brain 🧠",
];

export default function FocusScreen() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [key, setKey] = useState(0); // Used to reset the timer
  const [duration, setDuration] = useState(25 * 60); // Default 25 mins
  const [initialRemainingTime, setInitialRemainingTime] = useState(duration);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [editedMinutes, setEditedMinutes] = useState(String(duration / 60));
  const [isWaitingForOverlayPermission, setIsWaitingForOverlayPermission] =
    useState(false);
  const [motivationIndex, setMotivationIndex] = useState(0);

  const { width } = useWindowDimensions();
  const timerSize = Math.min(width * 0.75, 300);

  useEffect(() => {
    if (!isPlaying) return;

    const interval = setInterval(() => {
      setMotivationIndex((prev) => (prev + 1) % motivationalMessages.length);
    }, 15000); // change every 15s

    return () => clearInterval(interval);
  }, [isPlaying]);

  useKeepAwakeSafe(); // Keep screen on!

  // The countdown library advances via requestAnimationFrame, which stalls
  // whenever the screen turns off (manually or via auto-lock) or the app is
  // backgrounded. Track the real completion timestamp so we can resync the
  // displayed remaining time against the wall clock when we come back.
  const remainingRef = useRef(duration);
  const endTimeRef = useRef<number | null>(null);
  const completionHandledRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);

  const startFocusGuard = useCallback(async () => {
    const sessionEndTimeEpochMs = Date.now() + remainingRef.current * 1000;
    endTimeRef.current = sessionEndTimeEpochMs;
    await startFocusGuardAsync({
      breakAllowance: PHONE_BREAK_ALLOWANCE,
      breakSeconds: PHONE_BREAK_SECONDS,
      sessionEndTimeEpochMs,
    });
    await showOverlayAsync();
  }, []);

  const startFocus = useCallback(
    (minutes: number) => {
      const seconds = minutes * 60;
      completionHandledRef.current = false;
      setDuration(seconds);
      remainingRef.current = seconds;
      setInitialRemainingTime(seconds);
      setKey((prev) => prev + 1); // Reset animation to 0
      setIsPlaying(true);
      void startFocusGuard();
    },
    [startFocusGuard]
  );

  const onComplete = useCallback(() => {
    if (completionHandledRef.current) {
      return { shouldRepeat: false };
    }
    completionHandledRef.current = true;
    void playCompletionSoundAsync();

    // 1. Calculate Points
    const points = duration / 60;

    // 2. Save to DB
    database.write(async () => {
      await database.collections.get<Session>("sessions").create((session) => {
        session.durationMinutes = points;
        session.pointsEarned = points;
      });
    });

    // 3. Notify User
    Alert.alert("Session Complete!", `You earned ${points} points! 💎`);

    // 4. Reset
    setIsPlaying(false);
    remainingRef.current = 0;
    setInitialRemainingTime(0);
    setKey((prev) => prev + 1); // Force the timer to remount at 0 remaining time
    void completeFocusGuardAsync();
    return { shouldRepeat: false };
  }, [duration]);

  useEffect(() => {
    if (isPlaying) {
      endTimeRef.current = Date.now() + remainingRef.current * 1000;
    }
  }, [isPlaying, key]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      const cameFromBackground = /inactive|background/.test(appStateRef.current);
      appStateRef.current = nextState;

      if (isPlaying && /inactive|background/.test(nextState)) {
        void showOverlayAsync();
      }

      if (
        cameFromBackground &&
        nextState === "active" &&
        isWaitingForOverlayPermission
      ) {
        setIsWaitingForOverlayPermission(false);
        void (async () => {
          if (await canDrawOverlaysAsync()) {
            if (completionHandledRef.current) {
              startFocus(duration / 60);
              return;
            }

            setIsPlaying(true);
            void startFocusGuard();
          }
        })();
      }

      if (
        cameFromBackground &&
        nextState === "active" &&
        isPlaying &&
        endTimeRef.current
      ) {
        void hideOverlayAsync();
        const secondsLeft = Math.round((endTimeRef.current - Date.now()) / 1000);
        if (secondsLeft <= 0) {
          setIsPlaying(false);
          onComplete();
        } else {
          remainingRef.current = secondsLeft;
          setInitialRemainingTime(secondsLeft);
          setKey((prev) => prev + 1); // Remount timer at the correct remaining time
        }
      }
    });

    return () => subscription.remove();
  }, [
    duration,
    isPlaying,
    isWaitingForOverlayPermission,
    onComplete,
    startFocus,
    startFocusGuard,
  ]);

  const ensureOverlayPermission = async () => {
    if (Platform.OS !== "android") {
      return true;
    }

    if (await canDrawOverlaysAsync()) {
      return true;
    }

    Alert.alert(
      "Allow display over other apps",
      "Concentro needs this Android permission to show the focus guard when you leave the app during a session.",
      [
        { text: "Not now", style: "cancel" },
        {
          text: "Open settings",
          onPress: () => {
            setIsWaitingForOverlayPermission(true);
            void openOverlaySettingsAsync();
          },
        },
      ]
    );

    return false;
  };

  const handleStartPress = async () => {
    if (completionHandledRef.current) {
      if (await ensureOverlayPermission()) {
        startFocus(duration / 60);
      }
      return;
    }

    if (await ensureOverlayPermission()) {
      setIsPlaying(true);
      void startFocusGuard();
    }
  };

  const handleEditTimePress = () => {
    setIsPlaying(false); // Pause timer while editing
    void stopFocusGuardAsync();
    setEditedMinutes(String(duration / 60)); // ← prefill current value
    setIsModalVisible(true); // Show modal to edit time
  };

  const stopFocus = () => {
    setIsPlaying(false);
    void stopFocusGuardAsync();
    completionHandledRef.current = false;
    remainingRef.current = duration;
    setInitialRemainingTime(duration);
    setKey((prev) => prev + 1); // Reset
  };

  const handleCancelEdit = () => {
    setIsModalVisible(false);
  };

  const handleSaveEdit = () => {
    const minutes = parseInt(editedMinutes, 10);
    if (isNaN(minutes) || minutes <= 0) {
      Alert.alert("Invalid Input", "Please enter a valid number of minutes.");
      return;
    }
    const seconds = minutes * 60;
    setDuration(seconds);
    remainingRef.current = seconds;
    setInitialRemainingTime(seconds);
    setKey((prev) => prev + 1); // Reset timer
    setIsModalVisible(false);
  };

  const handleInfoPress = () => {
    Alert.alert(
      "Don’t close the app!",
      "If you close the app or switch away during this focus session, it may not be counted and you won’t earn the points."
    );
  };

  return (
    <View style={styles.container}>
      <Pressable style={styles.infoBanner} onPress={handleInfoPress}>
        <Text style={styles.infoText}>
          {isPlaying
            ? motivationalMessages[motivationIndex]
            : "Tap to learn how to earn points. Don’t close the app during a focus session."}
        </Text>
      </Pressable>
      <View style={styles.timerWrapper}>
        <CountdownCircleTimer
          key={key}
          isPlaying={isPlaying}
          duration={duration}
          initialRemainingTime={initialRemainingTime}
          onUpdate={(remainingTime) => {
            remainingRef.current = remainingTime;
          }}
          colors={["#004777", "#F7B801", "#A30000", "#A30000"]}
          colorsTime={[duration, duration / 2, duration / 4, 0]}
          onComplete={onComplete}
          size={timerSize}
        >
          {({ remainingTime }) => {
            const minutes = Math.floor(remainingTime / 60);
            const seconds = remainingTime % 60;
            return (
              <Pressable onPress={handleEditTimePress}>
                <Text style={[styles.timerText, { fontSize: timerSize * 0.15 }]}>
                  {minutes}:{seconds < 10 ? `0${seconds}` : seconds}
                </Text>
              </Pressable>
            );
          }}
        </CountdownCircleTimer>
      </View>

      <View style={styles.controls}>
        {!isPlaying && (
          <Pressable
            style={styles.controlsButton}
            onPress={handleStartPress}
          >
            <Ionicons name="play" size={28} color="white" />
          </Pressable>
        )}
        {isPlaying && (
          <Pressable
            style={styles.controlsButton}
            onPress={() => {
              setIsPlaying(false);
              void stopFocusGuardAsync();
            }}
          >
            <Ionicons name="pause" size={28} color="white" />
          </Pressable>
        )}
        <Pressable style={styles.controlsButton} onPress={stopFocus}>
          <Ionicons name="stop" size={28} color="white" />
        </Pressable>
      </View>

      <Modal visible={isModalVisible} transparent={true} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text>Edit Focus Duration (minutes)</Text>
            <TextInput
              value={editedMinutes}
              onChangeText={(text) => setEditedMinutes(text)}
              keyboardType="numeric"
              style={styles.modalInput}
            />
            <View style={styles.modalButtonsRow}>
              <Pressable onPress={handleCancelEdit}>
                <Text>Cancel</Text>
              </Pressable>
              <Pressable onPress={handleSaveEdit}>
                <Text>OK</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  timerWrapper: {
    marginBottom: 50,
  },
  timerText: {
    fontWeight: "bold",
    color: "#333",
  },
  controls: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    width: "80%",
    gap: 10,
  },
  controlsButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "purple",
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  modalCard: {
    width: "90%",
    maxWidth: 320,
    padding: 20,
    backgroundColor: "#fff",
    borderRadius: 10,
    alignItems: "center",
  },
  modalInput: {
    borderBottomWidth: 1,
    borderColor: "#ccc",
    width: "100%",
    marginVertical: 15,
    fontSize: 18,
    textAlign: "center",
  },
  modalButtonsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
  },
  infoBanner: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginBottom: 20,
    borderRadius: 20,
    backgroundColor: "#f5f0ff",
    maxWidth: "90%",
  },
  infoText: {
    textAlign: "center",
    fontSize: 14,
    color: "#4a148c",
  },
});
