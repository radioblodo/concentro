import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ViewToken,
} from "react-native";

const SLIDES = [
  {
    icon: "timer-outline" as const,
    title: "Set a timer, stay in it",
    body: "Pick how long you want to focus and hit play. Concentro keeps your screen awake and counts down, so you're not fumbling with your phone mid-session.",
  },
  {
    icon: "flame-outline" as const,
    title: "See your focus add up",
    body: "Every finished session lands on your streak and calendar heatmap. Switch between day, week, and month views to watch your total focus time grow.",
  },
  {
    icon: "gift-outline" as const,
    title: "Earn points, redeem rewards",
    body: "Finishing a session earns you points. Create your own rewards — coffee, an episode, a lazy afternoon — and redeem them from the Shop once you've earned enough.",
  },
];

export default function OnboardingCarousel({
  onDone,
}: {
  onDone: () => void;
}) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [slideHeight, setSlideHeight] = useState(0);
  const listRef = useRef<FlatList>(null);
  const isLast = index === SLIDES.length - 1;

  const goToIndex = (next: number) => {
    listRef.current?.scrollToIndex({ index: next, animated: true });
  };

  // Deriving the current page from onMomentumScrollEnd's contentOffset let
  // the dots/Next button drift out of sync with what's actually on screen
  // (that event doesn't fire reliably for every scroll gesture, e.g. a
  // mouse-drag release on web). onViewableItemsChanged instead reports
  // whichever slide is actually visible, regardless of how it got there —
  // swipe, mouse drag, or a programmatic scrollToIndex from the Next button.
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;
  const handleViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: ViewToken[] }) => {
      const visible = viewableItems[0]?.index;
      if (visible != null) setIndex(visible);
    }
  ).current;

  const getItemLayout = (_: unknown, i: number) => ({
    length: width,
    offset: width * i,
    index: i,
  });

  // A horizontal FlatList's scroll content doesn't reliably stretch to fill
  // the cross-axis (height), so flex alone won't center content vertically.
  // Measure the wrapper instead and size each slide to match explicitly.
  const handleListWrapperLayout = (e: LayoutChangeEvent) => {
    setSlideHeight(e.nativeEvent.layout.height);
  };

  return (
    <View style={styles.container}>
      <Pressable style={styles.skip} onPress={onDone} hitSlop={12}>
        <Text style={styles.skipText}>Skip</Text>
      </Pressable>

      <View style={styles.listWrapper} onLayout={handleListWrapperLayout}>
        <FlatList
          ref={listRef}
          data={SLIDES}
          keyExtractor={(item) => item.title}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          getItemLayout={getItemLayout}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={handleViewableItemsChanged}
          renderItem={({ item }) => (
            <View
              style={[styles.slide, { width, height: slideHeight || undefined }]}
            >
              <View style={styles.iconWrapper}>
                <Ionicons name={item.icon} size={64} color="#6C63FF" />
              </View>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.body}>{item.body}</Text>
            </View>
          )}
        />
      </View>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === index && styles.dotActive]}
            />
          ))}
        </View>

        <Pressable
          style={styles.ctaButton}
          onPress={() => (isLast ? onDone() : goToIndex(index + 1))}
        >
          <Text style={styles.ctaText}>
            {isLast ? "Get Started" : "Next"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
  skip: {
    position: "absolute",
    top: 60,
    right: 24,
    zIndex: 1,
    padding: 8,
  },
  skipText: {
    fontSize: 15,
    color: "#999",
    fontWeight: "500",
  },
  listWrapper: {
    flex: 1,
  },
  slide: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 36,
  },
  iconWrapper: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 32,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#301934",
    textAlign: "center",
    marginBottom: 12,
  },
  body: {
    fontSize: 15,
    color: "#666",
    textAlign: "center",
    lineHeight: 22,
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: 48,
    alignItems: "center",
    gap: 24,
  },
  dots: {
    flexDirection: "row",
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E0DBFF",
  },
  dotActive: {
    backgroundColor: "#6C63FF",
    width: 20,
  },
  ctaButton: {
    width: "100%",
    paddingVertical: 16,
    borderRadius: 999,
    backgroundColor: "#6C63FF",
    alignItems: "center",
  },
  ctaText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
});
