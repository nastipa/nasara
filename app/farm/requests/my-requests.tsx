import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Platform,
    RefreshControl,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import {
    FarmBuyerRequest,
    formatFarmRequestDate,
} from "../../../lib/farmBuyerRequests";
import { supabase } from "../../../lib/supabase";

const NAVY = "#101D38";
const GOLD = "#D9AD55";
const GREEN = "#07865B";
const MUTED = "#7A8495";
const BORDER = "#E7EAF0";

export default function MyFarmRequestsScreen() {
  const router = useRouter();

  const [requests, setRequests] = useState<FarmBuyerRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);

  const showMessage = (title: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const loadRequests = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setRequests([]);
        return;
      }

      const { data, error } = await (supabase as any)
        .from("farm_buyer_requests")
        .select("*")
        .eq("buyer_id", user.id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setRequests((data || []) as FarmBuyerRequest[]);
    } catch (error: any) {
      console.log("My farm requests error:", error);
      showMessage("Unable to load requests", error?.message || "Please try again.");
    }
  }, []);

  useEffect(() => {
    loadRequests().finally(() => setLoading(false));
  }, [loadRequests]);

  const updateStatus = async (item: FarmBuyerRequest, status: string) => {
    try {
      setWorkingId(item.id);

      const { error } = await (supabase as any)
        .from("farm_buyer_requests")
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq("id", item.id);

      if (error) throw error;

      await loadRequests();

      showMessage(
        "Request updated",
        status === "fulfilled"
          ? "Your request has been marked as fulfilled."
          : "Your request has been cancelled."
      );
    } catch (error: any) {
      console.log("Farm request status error:", error);
      showMessage("Update failed", error?.message || "Please try again.");
    } finally {
      setWorkingId(null);
    }
  };

  const confirmStatus = (item: FarmBuyerRequest, status: string) => {
    const title = status === "fulfilled"
      ? "Mark request as fulfilled?"
      : "Cancel this request?";

    const message = status === "fulfilled"
      ? "Farmers will no longer see this as an open request."
      : "This request will no longer appear in open requests.";

    if (Platform.OS === "web") {
      if (window.confirm(`${title}\n\n${message}`)) {
        updateStatus(item, status);
      }
      return;
    }

    Alert.alert(title, message, [
      { text: "Keep request", style: "cancel" },
      {
        text: "Continue",
        onPress: () => updateStatus(item, status),
      },
    ]);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRequests();
    setRefreshing(false);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={GREEN} />
        <Text style={styles.muted}>Loading your requests...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={NAVY} />

      <View style={styles.header}>
        <Text style={styles.brand}>NASARA FARMS</Text>
        <Text style={styles.heading}>My Requests</Text>
        <Text style={styles.subtitle}>
          Manage the products you are looking to buy.
        </Text>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyTitle}>No requests yet</Text>
            <Text style={styles.muted}>
              Post a request to let farmers know what you need.
            </Text>
            <TouchableOpacity
              style={styles.postButton}
              onPress={() => router.push("/farm/requests/create")}
            >
              <Text style={styles.postText}>＋ POST A REQUEST</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: "/farm/requests/[id]",
                  params: { id: item.id },
                })
              }
            >
              <View style={styles.cardTop}>
                <Text style={styles.category}>{item.category}</Text>
                <Text style={[
                  styles.status,
                  item.status !== "open" && styles.otherStatus,
                ]}>
                  {item.status.toUpperCase()}
                </Text>
              </View>

              <Text style={styles.productName}>{item.product_name}</Text>
              <Text style={styles.quantity}>
                {Number(item.quantity).toLocaleString()} {item.unit}
              </Text>

              <View style={styles.dates}>
                <Text style={styles.dateText}>
                  Posted: {formatFarmRequestDate(item.created_at)}
                </Text>
                <Text style={styles.requiredDate}>
                  Required: {formatFarmRequestDate(item.required_by)}
                </Text>
              </View>
            </TouchableOpacity>

            {item.status === "open" && (
              <View style={styles.actions}>
                <TouchableOpacity
                  disabled={workingId === item.id}
                  onPress={() => confirmStatus(item, "fulfilled")}
                  style={styles.fulfilledButton}
                >
                  <Text style={styles.fulfilledText}>Mark Fulfilled</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={workingId === item.id}
                  onPress={() => confirmStatus(item, "cancelled")}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelText}>Cancel Request</Text>
                </TouchableOpacity>
              </View>
            )}

            {workingId === item.id && (
              <ActivityIndicator color={GREEN} style={{ marginTop: 10 }} />
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F6FA" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  muted: { color: MUTED, fontSize: 11, marginTop: 8 },
  header: { backgroundColor: NAVY, padding: 20, paddingTop: 25 },
  brand: { color: GOLD, fontSize: 10, fontWeight: "900", letterSpacing: 2 },
  heading: { color: "#FFFFFF", fontSize: 25, fontWeight: "900", marginTop: 8 },
  subtitle: { color: "#D6DFEC", fontSize: 11, marginTop: 6 },
  list: { padding: 15, paddingBottom: 30 },
  card: {
    backgroundColor: "#FFFFFF",
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 12,
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between" },
  category: { color: GREEN, fontSize: 9, fontWeight: "900" },
  status: { color: GREEN, fontSize: 9, fontWeight: "900" },
  otherStatus: { color: MUTED },
  productName: { color: NAVY, fontSize: 17, fontWeight: "900", marginTop: 8 },
  quantity: { color: MUTED, fontSize: 11, marginTop: 5 },
  dates: {
    backgroundColor: "#F7F8FA",
    borderRadius: 9,
    padding: 10,
    marginTop: 12,
    gap: 6,
  },
  dateText: { color: NAVY, fontSize: 10, fontWeight: "700" },
  requiredDate: { color: GREEN, fontSize: 10, fontWeight: "900" },
  actions: { flexDirection: "row", gap: 8, marginTop: 12 },
  fulfilledButton: {
    flex: 1,
    backgroundColor: GREEN,
    borderRadius: 8,
    padding: 10,
    alignItems: "center",
  },
  fulfilledText: { color: "#FFFFFF", fontSize: 10, fontWeight: "900" },
  cancelButton: {
    flex: 1,
    backgroundColor: "#FDECEC",
    borderRadius: 8,
    padding: 10,
    alignItems: "center",
  },
  cancelText: { color: "#DC2626", fontSize: 10, fontWeight: "900" },
  empty: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 25,
    alignItems: "center",
  },
  emptyIcon: { fontSize: 35 },
  emptyTitle: { color: NAVY, fontSize: 16, fontWeight: "900", marginTop: 10 },
  postButton: {
    backgroundColor: GOLD,
    padding: 12,
    borderRadius: 9,
    marginTop: 15,
  },
  postText: { color: NAVY, fontWeight: "900", fontSize: 11 },
});