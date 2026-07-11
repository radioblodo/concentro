import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { BarChart, ContributionGraph } from "react-native-chart-kit";

import database from "../../db";
import Session from "../../db/models/Session";

type Range = "day" | "week" | "month";

interface SessionRecord {
  id: string;
  durationMinutes: number;
  pointsEarned: number;
  createdAt: Date;
}

export default function StatsScreen() {
  const { width: screenWidth } = useWindowDimensions();
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const scrollViewRef = React.useRef<ScrollView>(null);
  const [range, setRange] = useState<Range>("day");
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<{
    date: string;
    count: number;
  } | null>(null);

  // Live subscription to sessions
  useEffect(() => {
    const collection = database.collections.get<Session>("sessions");

    const subscription = collection
      .query()
      .observe()
      .subscribe((records) => {
        const mapped: SessionRecord[] = records.map((s) => ({
          id: s.id,
          durationMinutes: s.durationMinutes,
          pointsEarned: s.pointsEarned,
          createdAt: s.createdAt ?? new Date(),
        }));

        console.log("LOADED SESSIONS (live):", mapped);
        setSessions(mapped);
        setLoading(false);
      });

    return () => subscription.unsubscribe();
  }, []);

  // Summary totals
  const totals = useMemo(() => {
    const totalMinutes = sessions.reduce(
      (sum, s) => sum + s.durationMinutes,
      0
    );
    const totalPoints = sessions.reduce((sum, s) => sum + s.pointsEarned, 0);
    return {
      totalMinutes: Math.round(totalMinutes),
      totalPoints: Math.round(totalPoints),
      sessionCount: sessions.length,
    };
  }, [sessions]);

  // Formatting helpers
  const fmtDay = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;

  const fmtMonth = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

  const weekKey = (d: Date) => {
    const date = new Date(d);
    const oneJan = new Date(date.getFullYear(), 0, 1);
    const week = Math.ceil(
      ((date.getTime() - oneJan.getTime()) / 86400000 + oneJan.getDay() + 1) / 7
    );
    return `${date.getFullYear()}-W${String(week).padStart(2, "0")}`;
  };

  // Build aggregated data for the selected range
  const { labels, values } = useMemo(() => {
    if (sessions.length === 0) {
      return { labels: [] as string[], values: [] as number[] };
    }

    const now = new Date();
    const map: Record<string, number> = {};

    const add = (key: string, mins: number) => {
      map[key] = (map[key] || 0) + mins;
    };

    if (range === "day") {
      const cutoff = new Date(now);
      cutoff.setDate(now.getDate() - 6); // last 7 days incl. today

      sessions.forEach((s) => {
        if (s.createdAt >= cutoff && s.createdAt <= now) {
          add(fmtDay(s.createdAt), s.durationMinutes);
        }
      });
    } else if (range === "week") {
      const cutoff = new Date(now);
      cutoff.setDate(now.getDate() - 7 * 7); // last ~8 weeks

      sessions.forEach((s) => {
        if (s.createdAt >= cutoff && s.createdAt <= now) {
          add(weekKey(s.createdAt), s.durationMinutes);
        }
      });
    } else {
      // month
      const cutoff = new Date(now);
      cutoff.setMonth(now.getMonth() - 5); // last 6 months

      sessions.forEach((s) => {
        if (s.createdAt >= cutoff && s.createdAt <= now) {
          add(fmtMonth(s.createdAt), s.durationMinutes);
        }
      });
    }

    const entries = Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1));
    return {
      labels: entries.map(([k]) => k),
      values: entries.map(([, v]) => v),
    };
  }, [sessions, range]);

  // 🔥 Streak + heatmap data (last 28 days)
  const { heatmapValues, currentStreak, longestStreak } = useMemo(() => {
    if (sessions.length === 0) {
      return {
        heatmapValues: [] as { date: string; count: number }[],
        currentStreak: 0,
        longestStreak: 0,
      };
    }

    // Aggregate minutes per day
    const byDay: Record<string, number> = {};
    sessions.forEach((s) => {
      const key = fmtDay(s.createdAt);
      byDay[key] = (byDay[key] || 0) + s.durationMinutes;
    });

    // ---- current streak: count backwards from today ----
    const oneDayMs = 24 * 60 * 60 * 1000;
    let current = 0;
    let cursor = new Date();
    // normalize time
    cursor.setHours(0, 0, 0, 0);

    while (true) {
      const key = fmtDay(cursor);
      if (byDay[key] && byDay[key] > 0) {
        current += 1;
        cursor = new Date(cursor.getTime() - oneDayMs);
      } else {
        break;
      }
    }

    // ---- longest streak across all days ----
    const keys = Object.keys(byDay).sort(); // "YYYY-MM-DD"
    let longest = 0;
    let streak = 0;
    let prevDate: Date | null = null;

    keys.forEach((k) => {
      const d = new Date(k);
      d.setHours(0, 0, 0, 0);

      if (prevDate) {
        const diffDays = Math.round(
          (d.getTime() - prevDate.getTime()) / oneDayMs
        );
        if (diffDays === 1) {
          streak += 1;
        } else {
          streak = 1;
        }
      } else {
        streak = 1;
      }

      longest = Math.max(longest, streak);
      prevDate = d;
    });

    // ---- heatmap values for last 365 days ----
    const endDate = new Date();
    endDate.setHours(0, 0, 0, 0);

    const values: { date: string; count: number }[] = [];
    for (let i = 0; i < 365; i++) {
      const d = new Date(endDate);
      d.setDate(endDate.getDate() - i);
      const key = fmtDay(d);
      const minutes = byDay[key] || 0;

      if (minutes > 0) {
        values.push({
          date: key, // "YYYY-MM-DD"
          count: minutes, // used to color intensity
        });
      }
    }

    return {
      heatmapValues: values,
      currentStreak: current,
      longestStreak: longest,
    };
  }, [sessions]);
  console.log("HEATMAP VALUES:", heatmapValues);
  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" />
        <Text>Loading Stats...</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {/* Summary cards */}
      <View style={styles.summary}>
        <StatCard label="Minutes" value={totals.totalMinutes} icon="time-outline" iconColor="#4F46E5" />
        <StatCard label="Points" value={totals.totalPoints} icon="diamond" iconColor="#3B82F6" />
        <StatCard label="Sessions" value={totals.sessionCount} icon="flame-outline" iconColor="#EF4444" />
      </View>

      {/* 🔥 Streak + heatmap */}
      <View style={styles.streakContainer}>
        <View style={styles.streakHeaderRow}>
          <View>
            <Text style={styles.streakTitle}>Streak</Text>
            <Text style={styles.streakSubtitle}>
              Keep showing up every day 💪
            </Text>
          </View>
          <View style={styles.streakNumbers}>
            <View style={styles.streakNumberBlock}>
              <Text style={styles.streakLabel}>Current</Text>
              <Text style={styles.streakValue}>
                {currentStreak} day{currentStreak === 1 ? "" : "s"}
              </Text>
            </View>
            <View style={styles.streakNumberBlock}>
              <Text style={styles.streakLabel}>Best</Text>
              <Text style={styles.streakValue}>
                {longestStreak} day{longestStreak === 1 ? "" : "s"}
              </Text>
            </View>
          </View>
        </View>
        
        <View style={styles.heatmapWrapper}>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                ref={scrollViewRef}
                onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({animated: false})}
            >
                <ContributionGraph
                  style={{ marginTop: -10 }}
                  values={heatmapValues}
                  endDate={new Date()}
                  numDays={365} // last 52 weeks
                  width={1100}  // Large fixed width to enable horizontal scrolling
                  height={180}
                  chartConfig={{
                    backgroundColor: "#ffffff",
                    backgroundGradientFrom: "#ffffff",
                    backgroundGradientTo: "#ffffff",
                    color: (opacity = 1) => `rgba(108, 99, 255, ${opacity})`,
                    labelColor: (opacity = 1) => `rgba(120, 120, 120, ${opacity})`,
                  }}
                  gutterSize={4}
                  squareSize={16}
                  // tooltipDataAttrs is required by the lib but not used in RN – just return empty object
                  tooltipDataAttrs={() => ({})}
                  onDayPress={({ date, count }: { date: Date; count: number }) => {
                    // debug to verify tap works:
                    console.log("DAY PRESSED:", date, count);
        
                    // format date back to "YYYY-MM-DD" for display
                    const d =
                      typeof date === "string" ? new Date(date) : (date as Date);
                    const display =
                      `${d.getFullYear()}-` +
                      String(d.getMonth() + 1).padStart(2, "0") +
                      "-" +
                      String(d.getDate()).padStart(2, "0");
        
                    setSelectedDay({
                      date: display,
                      count,
                    });
                  }}
                />
            </ScrollView>
        </View>
        {selectedDay && (
          <View style={styles.tooltip}>
            <Text style={styles.tooltipTitle}>{selectedDay.date}</Text>
            <Text style={styles.tooltipText}>
              {selectedDay.count} min focused
            </Text>
          </View>
        )}
      </View>

      {/* Range selector */}
      <View style={styles.selector}>
        {(["day", "week", "month"] as Range[]).map((r) => (
          <Pressable
            key={r}
            style={[styles.btn, range === r && styles.btnActive]}
            onPress={() => setRange(r)}
          >
            <Text style={[styles.btnText, range === r && styles.btnTextActive]}>
              {r.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Chart */}
      <View style={styles.chartContainer}>
        {labels.length === 0 ? (
          <Text style={styles.noDataText}>No data for this range yet 🤓</Text>
        ) : (
          <BarChart
            data={{
              labels,
              datasets: [{ data: values }],
            }}
            width={screenWidth - 32} // padding 16 on sides
            height={260}
            fromZero
            showValuesOnTopOfBars
            yAxisLabel=""
            yAxisSuffix=""
            chartConfig={{
              backgroundColor: "#ffffff",
              backgroundGradientFrom: "#ffffff",
              backgroundGradientTo: "#ffffff",
              decimalPlaces: 0,
              color: (opacity = 1) => `rgba(108, 99, 255, ${opacity})`, // purple bars
              labelColor: (opacity = 1) => `rgba(100, 100, 100, ${opacity})`,
              barPercentage: 0.6,
            }}
            style={styles.chart}
            verticalLabelRotation={labels.length > 4 ? 30 : 0}
          />
        )}
      </View>
    </ScrollView>
  );
}

const StatCard = ({
  label,
  value,
  icon,
  iconColor = "#6C63FF",
}: {
  label: string;
  value: number;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
}) => (
  <View style={styles.statCard}>
    <Ionicons name={icon} size={20} color={iconColor} style={{ marginBottom: 4 }} />
    <Text style={styles.statLabel}>{label}</Text>
    <Text style={styles.statValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 40,
    marginTop: 64,
    backgroundColor: "#ffffff",
  },
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  summary: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    marginHorizontal: 4,
    backgroundColor: "#ffffff",
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#EEEEEE",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 2,
  },
  statLabel: {
    fontSize: 12,
    color: "#666",
  },
  statValue: {
    fontSize: 20,
    fontWeight: "700",
    color: "#333",
    marginTop: 4,
  },
  selector: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: "#F3F3F3",
    padding: 4,
    borderRadius: 999,
    marginBottom: 16,
  },
  btn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  btnActive: {
    backgroundColor: "#6C63FF",
  },
  btnText: {
    fontSize: 13,
    color: "#555",
  },
  btnTextActive: {
    color: "#ffffff",
    fontWeight: "700",
  },
  chartContainer: {
    alignItems: "center",
    marginTop: 8,
  },
  chart: {
    borderRadius: 12,
  },
  streakContainer: {
    marginTop: 16,
    marginBottom: 24,
    padding: 8,
    borderRadius: 16,
    backgroundColor: "#ffffff",
  },
  streakHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 12,
  },
  streakTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
  },
  streakSubtitle: {
    fontSize: 12,
    color: "#777",
    marginTop: 2,
  },
  streakNumbers: {
    flexDirection: "row",
    columnGap: 12,
  },
  streakNumberBlock: {
    alignItems: "flex-end",
  },
  streakLabel: {
    fontSize: 11,
    color: "#777",
  },
  streakValue: {
    fontSize: 16,
    fontWeight: "700",
    color: "#6C63FF",
  },
  noDataText: {
    marginTop: 40,
    textAlign: "center",
    color: "#777",
  },
  tooltip: {
    marginTop: 8,
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "#6C63FF",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 4,
    elevation: 3,
  },
  tooltipTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#333",
    marginBottom: 2,
    textAlign: "center",
  },
  tooltipText: {
    fontSize: 12,
    color: "#555",
    textAlign: "center",
  },
  heatmapWrapper: {
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    paddingTop: 0,
    paddingHorizontal: 8,
    paddingBottom: 8,
    marginTop: 8,
    overflow: "hidden",
  },
});
