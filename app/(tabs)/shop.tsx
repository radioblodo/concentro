// app/(tabs)/shop.tsx
import { Ionicons } from "@expo/vector-icons";
import { withObservables } from "@nozbe/watermelondb/react";
import React, { useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { Swipeable } from "react-native-gesture-handler";

import database from "../../db";
import Reward from "../../db/models/Reward";
import RewardRedemption from "../../db/models/RewardRedemption";
import Session from "../../db/models/Session";

// Icon format: "Ionicons:icon-name" for vector icons, plain string for emoji
const ICON_OPTIONS = [
  "Ionicons:gift-outline",
  "Ionicons:film-outline",
  "Ionicons:game-controller-outline",
  "Ionicons:cafe-outline",
  "Ionicons:bed-outline",
  "Ionicons:phone-portrait-outline",
  "Ionicons:book-outline",
  "Ionicons:bicycle-outline",
  "Ionicons:restaurant-outline",
  "Ionicons:musical-notes-outline",
  "Ionicons:camera-outline",
  "Ionicons:heart-outline",
  "Ionicons:star-outline",
  "Ionicons:trophy-outline",
  "Ionicons:pizza-outline",
  "Ionicons:ice-cream-outline",
  "Ionicons:walk-outline",
  "Ionicons:barbell-outline",
  "Ionicons:brush-outline",
  "Ionicons:headset-outline",
  "Ionicons:tv-outline",
  "Ionicons:moon-outline",
  "Ionicons:sunny-outline",
  "Ionicons:car-outline",
  "Ionicons:airplane-outline",
  "Ionicons:cart-outline",
  "Ionicons:bag-handle-outline",
  "Ionicons:color-palette-outline",
  "Ionicons:paw-outline",
  "Ionicons:planet-outline",
];

function parseIcon(icon: string) {
  if (icon.startsWith("Ionicons:")) {
    return { type: "vector" as const, name: icon.slice("Ionicons:".length) };
  }
  return { type: "emoji" as const, value: icon };
}

const RewardIcon = ({
  icon,
  size = 22,
  color = "#6C63FF",
}: {
  icon: string;
  size?: number;
  color?: string;
}) => {
  const parsed = parseIcon(icon);
  if (parsed.type === "vector") {
    return <Ionicons name={parsed.name as any} size={size} color={color} />;
  }
  return <Text style={{ fontSize: size }}>{parsed.value}</Text>;
};

interface RewardItemProps {
  reward: Reward;
  canAfford: boolean;
  onRedeem: (reward: Reward) => void;
  onEdit: (reward: Reward) => void;
  onDelete: (reward: Reward) => void;
}

const RewardItem = ({
  reward,
  canAfford,
  onRedeem,
  onEdit,
  onDelete,
}: RewardItemProps) => {
  const swipeRef = useRef<Swipeable>(null);

  const renderLeftActions = () => (
    <View style={styles.swipeActions}>
      <Pressable
        style={styles.swipeEdit}
        onPress={() => {
          swipeRef.current?.close();
          onEdit(reward);
        }}
      >
        <Ionicons name="pencil-outline" size={18} color="#fff" />
        <Text style={styles.swipeActionText}>Edit</Text>
      </Pressable>
      <Pressable
        style={styles.swipeDelete}
        onPress={() => {
          swipeRef.current?.close();
          onDelete(reward);
        }}
      >
        <Ionicons name="trash-outline" size={18} color="#fff" />
        <Text style={styles.swipeActionText}>Delete</Text>
      </Pressable>
    </View>
  );

  return (
    <Swipeable
      ref={swipeRef}
      renderRightActions={renderLeftActions}
      friction={2}
      overshootRight={false}
    >
      <View style={styles.itemContainer}>
        <View style={styles.itemIconWrapper}>
          <RewardIcon
            icon={reward.icon || "Ionicons:gift-outline"}
            size={24}
            color="#6C63FF"
          />
        </View>

        <View style={{ flex: 1 }}>
          <Text style={styles.itemTitle}>{reward.name}</Text>
          <Text style={styles.itemCost}>{reward.cost} pts</Text>
        </View>

        <Pressable
          style={[styles.redeemButton, !canAfford && styles.redeemButtonDisabled]}
          onPress={() => { if (canAfford) onRedeem(reward); }}
        >
          <Text
            style={[
              styles.redeemButtonText,
              !canAfford && styles.redeemButtonTextDisabled,
            ]}
          >
            Redeem
          </Text>
        </Pressable>
      </View>
    </Swipeable>
  );
};

interface ShopScreenProps {
  rewards: Reward[];
  sessions: Session[];
  redemptions: RewardRedemption[];
}

const ShopScreen = ({ rewards, sessions, redemptions }: ShopScreenProps) => {
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [editingReward, setEditingReward] = useState<Reward | null>(null);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());

  const [nameInput, setNameInput] = useState("");
  const [costInput, setCostInput] = useState("");
  const [iconInput, setIconInput] = useState("Ionicons:gift-outline");
  const [gridWidth, setGridWidth] = useState(0);

  const ICON_COLS = 6;
  const GRID_PADDING = 6;
  const ICON_GAP = 6;
  const iconSize =
    gridWidth > 0
      ? Math.floor(
          (gridWidth - GRID_PADDING * 2 - ICON_GAP * (ICON_COLS - 1)) / ICON_COLS
        )
      : 40;

  const visibleRewards = useMemo(
    () => rewards.filter((r) => !deletedIds.has(r.id)),
    [rewards, deletedIds]
  );

  const totalPointsEarned = useMemo(
    () => sessions.reduce((sum, s) => sum + s.pointsEarned, 0),
    [sessions]
  );

  const totalPointsSpent = useMemo(
    () => redemptions.reduce((sum, r) => sum + r.cost, 0),
    [redemptions]
  );

  const balance = totalPointsEarned - totalPointsSpent;

  const handleRedeem = async (reward: Reward) => {
    if (balance < reward.cost) {
      Alert.alert(
        "Not enough points",
        "You don't have enough points to redeem this reward yet."
      );
      return;
    }

    try {
      await database.write(async () => {
        await database.collections
          .get<RewardRedemption>("reward_redemptions")
          .create((redemption: any) => {
            redemption.reward.set(reward);
            redemption.cost = reward.cost;
          });
      });

      Alert.alert(
        "Reward redeemed!",
        `You spent ${reward.cost} points on "${reward.name}".`
      );
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Could not redeem this reward. Please try again.");
    }
  };

  const openCreateModal = () => {
    setEditingReward(null);
    setNameInput("");
    setCostInput("");
    setIconInput("Ionicons:gift-outline");
    setIsModalVisible(true);
  };

  const openEditModal = (reward: Reward) => {
    setEditingReward(reward);
    setNameInput(reward.name);
    setCostInput(String(reward.cost));
    const icon = reward.icon || "Ionicons:gift-outline";
    setIconInput(parseIcon(icon).type === "vector" ? icon : "Ionicons:gift-outline");
    setIsModalVisible(true);
  };

  const closeModal = () => setIsModalVisible(false);

  const handleSaveReward = async () => {
    if (!nameInput.trim() || !costInput.trim()) {
      Alert.alert("Missing fields", "Please enter a name and cost.");
      return;
    }

    const numericCost = Number(costInput);
    if (Number.isNaN(numericCost) || numericCost <= 0) {
      Alert.alert("Invalid cost", "Cost must be a positive number.");
      return;
    }

    const finalIcon = iconInput.trim() || "Ionicons:gift-outline";

    try {
      if (editingReward) {
        await database.write(async () => {
          await editingReward.update((reward: any) => {
            reward.name = nameInput.trim();
            reward.cost = numericCost;
            reward.icon = finalIcon;
          });
        });
      } else {
        await database.write(async () => {
          await database.collections
            .get<Reward>("rewards")
            .create((reward: any) => {
              reward.name = nameInput.trim();
              reward.cost = numericCost;
              reward.icon = finalIcon;
              reward.isPurchased = false;
            });
        });
      }
      closeModal();
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Could not save reward. Please try again.");
    }
  };

  const handleDeleteReward = async (reward: Reward) => {
    const id = reward.id;
    // Optimistically hide the item immediately
    setDeletedIds((prev) => new Set([...prev, id]));
    try {
      await database.write(async () => {
        await reward.destroyPermanently();
      });
    } catch (e) {
      // Rollback if the write failed
      setDeletedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      console.error(e);
      Alert.alert("Error", "Could not delete reward. Please try again.");
    }
  };

  const renderItem = ({ item }: { item: Reward }) => (
    <RewardItem
      reward={item}
      canAfford={balance >= item.cost}
      onRedeem={handleRedeem}
      onEdit={openEditModal}
      onDelete={handleDeleteReward}
    />
  );

  return (
    <View style={styles.container}>
      {/* Balance header */}
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Available Points</Text>
        <View style={styles.balanceRow}>
          <Ionicons name="diamond" size={24} color="#6C63FF" />
          <Text style={styles.balanceValue}>{balance}</Text>
        </View>
        <Text style={styles.balanceSub}>
          Earned: {totalPointsEarned} • Spent: {totalPointsSpent}
        </Text>

        <Pressable style={styles.addRewardButton} onPress={openCreateModal}>
          <Text style={styles.addRewardText}>+ Add Custom Reward</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Rewards</Text>
      {visibleRewards.length === 0 ? (
        <Text style={styles.emptyText}>
          No rewards yet. Add one to get started!
        </Text>
      ) : (
        <FlatList
          data={visibleRewards}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={styles.itemSeparator} />}
        />
      )}

      {/* Create / Edit Reward Modal */}
      <Modal
        visible={isModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.select({ ios: "padding", android: undefined })}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingReward ? "Edit Reward" : "Create Reward"}
            </Text>

            <View style={styles.field}>
              <Text style={styles.label}>Name</Text>
              <TextInput
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="e.g. Bubble tea"
                placeholderTextColor="#aaa"
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Cost (points)</Text>
              <TextInput
                value={costInput}
                onChangeText={setCostInput}
                placeholder="e.g. 60"
                placeholderTextColor="#aaa"
                keyboardType="numeric"
                style={styles.input}
              />
            </View>

            {/* Icon picker */}
            <View style={styles.field}>
              <Text style={styles.label}>Icon</Text>
              <ScrollView
                style={styles.iconGrid}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                <View
                  style={styles.iconGridInner}
                  onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}
                >
                  {ICON_OPTIONS.map((key) => {
                    const selected = iconInput === key;
                    return (
                      <Pressable
                        key={key}
                        style={[
                          styles.iconOption,
                          { width: iconSize, height: iconSize },
                          selected && styles.iconOptionSelected,
                        ]}
                        onPress={() => setIconInput(key)}
                      >
                        <RewardIcon
                          icon={key}
                          size={22}
                          color={selected ? "#fff" : "#6C63FF"}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </View>

            <View style={styles.modalButtonRow}>
              <Pressable style={styles.cancelButton} onPress={closeModal}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable style={styles.saveButton} onPress={handleSaveReward}>
                <Text style={styles.saveText}>
                  {editingReward ? "Save" : "Create"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    marginTop: 64,
    backgroundColor: "#ffffff",
  },

  balanceCard: {
    borderRadius: 16,
    padding: 16,
    backgroundColor: "#F5F3FF",
    marginBottom: 16,
  },
  balanceLabel: { fontSize: 13, color: "#666" },
  balanceRow: {
    flexDirection: "row",
    alignItems: "center",
    columnGap: 8,
    marginTop: 4,
  },
  balanceValue: {
    fontSize: 32,
    fontWeight: "700",
    color: "#301934",
  },
  balanceSub: { fontSize: 12, color: "#777", marginTop: 4 },
  addRewardButton: {
    alignSelf: "flex-start",
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#6C63FF",
  },
  addRewardText: { fontSize: 13, color: "#fff", fontWeight: "600" },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
    color: "#333",
  },
  emptyText: { fontSize: 14, color: "#777", marginTop: 8 },

  itemContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 12,
    backgroundColor: "#fff",
  },
  itemIconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
  },
  itemTitle: { fontSize: 15, color: "#333", fontWeight: "500" },
  itemCost: { fontSize: 13, color: "#777", marginTop: 2 },
  itemSeparator: { height: 1, backgroundColor: "#eee" },

  swipeActions: {
    flexDirection: "row",
  },
  swipeEdit: {
    width: 72,
    backgroundColor: "#6C63FF",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  swipeDelete: {
    width: 72,
    backgroundColor: "#D32F2F",
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },
  swipeActionText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },

  redeemButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#6C63FF",
  },
  redeemButtonDisabled: { backgroundColor: "#ddd" },
  redeemButtonText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  redeemButtonTextDisabled: { color: "#777" },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.25)",
    justifyContent: "center",
    padding: 16,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 20,
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 16,
    textAlign: "center",
  },
  field: { marginBottom: 12 },
  label: { fontSize: 13, color: "#555", marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },

  // Icon picker
  iconGrid: {
    maxHeight: 150,
    borderWidth: 1,
    borderColor: "#eee",
    borderRadius: 10,
  },
  iconGridInner: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 6,
    gap: 6,
  },
  iconOption: {
    borderRadius: 8,
    backgroundColor: "#F5F3FF",
    alignItems: "center",
    justifyContent: "center",
  },
  iconOptionSelected: { backgroundColor: "#6C63FF" },

  modalButtonRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 16,
    columnGap: 10,
  },
  cancelButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#eee",
  },
  cancelText: { fontSize: 14, color: "#555" },
  saveButton: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#6C63FF",
  },
  saveText: { fontSize: 14, color: "#fff", fontWeight: "600" },
});

const enhance = withObservables([], () => ({
  rewards: database.collections.get<Reward>("rewards").query(),
  sessions: database.collections.get<Session>("sessions").query(),
  redemptions: database.collections
    .get<RewardRedemption>("reward_redemptions")
    .query(),
}));

export default enhance(ShopScreen);
