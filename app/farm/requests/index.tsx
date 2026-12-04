import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Platform,
    RefreshControl,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import {
    FarmBuyerRequest,
    formatFarmRequestDate,
    getFarmRequestProfiles,
} from "../../../lib/farmBuyerRequests";
import { supabase } from "../../../lib/supabase";

const NAVY = "#101D38";
const GOLD = "#D9AD55";
const GREEN = "#07865B";
const BG = "#F5F6FA";
const MUTED = "#7A8495";
const BORDER = "#E7EAF0";

export default function FarmBuyerRequestsScreen() {
  const router = useRouter();

  const [requests, setRequests] = useState<FarmBuyerRequest[]>([]);
  const [profiles, setProfiles] = useState<Record<string, any>>({});
  const [userId, setUserId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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

      setUserId(user?.id || null);

      const { data, error } = await (supabase as any)
        .from("farm_buyer_requests")
        .select("*")
        .eq("status", "open")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const rows = (data || []) as FarmBuyerRequest[];

      setRequests(rows);

      const profileData = await getFarmRequestProfiles(
        rows.map((item) => item.buyer_id)
      );

      setProfiles(profileData);
    } catch (error: any) {
      console.log("Farm buyer requests error:", error);

      showMessage(
        "Unable to load requests",
        error?.message || "Please try again."
      );
    }
  }, []);

  useEffect(() => {
    loadRequests().finally(() => setLoading(false));
  }, [loadRequests]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRequests();
    setRefreshing(false);
  };

  const filteredRequests = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return requests;

    return requests.filter((item) => {
      const buyer = profiles[item.buyer_id]?.full_name || "";

      return (
        item.product_name.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query) ||
        item.region.toLowerCase().includes(query) ||
        String(item.district || "").toLowerCase().includes(query) ||
        buyer.toLowerCase().includes(query)
      );
    });
  }, [requests, profiles, search]);

  const openDetails = (id: string) => {
    router.push({
      pathname: "/farm/requests/[id]",
      params: { id },
    });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={GREEN} />
        <Text style={styles.loadingText}>Loading buyer requests...</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={NAVY} />

      <View style={styles.header}>
        <Text style={styles.brand}>NASARA FARMS</Text>
        <Text style={styles.heading}>Buyer Requests</Text>
        <Text style={styles.subtitle}>
          Discover what buyers need and connect with them directly.
        </Text>

        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={styles.goldButton}
            onPress={() => router.push("/farm/requests/create")}
          >
            <Text style={styles.goldButtonText}>＋ Post a Request</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.outlineButton}
            onPress={() => router.push("/farm/requests/my-requests")}
          >
            <Text style={styles.outlineButtonText}>My Requests</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchBox}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search product, buyer or location..."
          placeholderTextColor="#9AA3B2"
          style={styles.searchInput}
        />
      </View>

      <FlatList
        data={filteredRequests}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={GREEN}
          />
        }
        ListHeaderComponent={
          <View style={styles.listHeading}>
            <Text style={styles.sectionTitle}>Open Requests</Text>
            <Text style={styles.count}>
              {filteredRequests.length} available
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🌱</Text>
            <Text style={styles.emptyTitle}>No requests found</Text>
            <Text style={styles.emptyText}>
              New buyer requests will appear here.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const buyer = profiles[item.buyer_id];
          const buyerName = buyer?.full_name || "Nasara Buyer";
          const ownRequest = item.buyer_id === userId;

          return (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => openDetails(item.id)}
              style={styles.card}
            >
              <View style={styles.cardTop}>
                <View style={styles.productIcon}>
                  <Text style={styles.productEmoji}>🌾</Text>
                </View>

                <View style={styles.productInfo}>
                  <Text style={styles.category}>{item.category}</Text>
                  <Text style={styles.productName}>{item.product_name}</Text>
                  <Text style={styles.quantity}>
                    {Number(item.quantity).toLocaleString()} {item.unit} needed
                  </Text>
                </View>

                <View style={styles.openBadge}>
                  <Text style={styles.openBadgeText}>OPEN</Text>
                </View>
              </View>

              <View style={styles.buyerRow}>
                {buyer?.avatar_url ? (
                  <Image
                    source={{ uri: buyer.avatar_url }}
                    style={styles.avatar}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.avatarFallback}>
                    <Text style={styles.avatarLetter}>
                      {buyerName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}

                <View style={{ flex: 1 }}>
                  <Text style={styles.buyerCaption}>REQUESTED BY</Text>
                  <Text style={styles.buyerName}>{buyerName}</Text>
                </View>

                {ownRequest && (
                  <Text style={styles.ownLabel}>YOUR REQUEST</Text>
                )}
              </View>

              <View style={styles.location}>
                <Text style={styles.locationIcon}>📍</Text>
                <Text style={styles.locationText}>
                  {[item.district, item.region].filter(Boolean).join(", ")}
                </Text>
              </View>

              <View style={styles.datePanel}>
                <View style={styles.dateItem}>
                  <Text style={styles.dateLabel}>POSTED ON</Text>
                  <Text style={styles.dateValue}>
                    {formatFarmRequestDate(item.created_at)}
                  </Text>
                </View>

                <View style={styles.dateDivider} />

                <View style={styles.dateItem}>
                  <Text style={styles.dateLabel}>REQUIRED BY</Text>
                  <Text style={styles.requiredDate}>
                    {formatFarmRequestDate(item.required_by)}
                  </Text>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <Text style={styles.budget}>
                  {item.budget_type === "negotiable"
                    ? "Budget: Negotiable"
                    : `Budget: GH₵ ${Number(item.budget_min || 0).toLocaleString()} - ${Number(item.budget_max || 0).toLocaleString()}`}
                </Text>

                <Text style={styles.viewText}>View Request →</Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: MUTED, marginTop: 12 },
  header: {
    backgroundColor: NAVY,
    padding: 20,
    paddingTop: 25,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  brand: { color: GOLD, fontSize: 11, fontWeight: "900", letterSpacing: 2 },
  heading: { color: "#FFFFFF", fontSize: 27, fontWeight: "900", marginTop: 8 },
  subtitle: { color: "#D6DFEC", fontSize: 12, lineHeight: 19, marginTop: 6 },
  headerButtons: { flexDirection: "row", gap: 9, marginTop: 17 },
  goldButton: {
    backgroundColor: GOLD,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  goldButtonText: { color: NAVY, fontWeight: "900", fontSize: 11 },
  outlineButton: {
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  outlineButtonText: { color: GOLD, fontWeight: "900", fontSize: 11 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    margin: 15,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: BORDER,
  },
  searchIcon: { color: GOLD, fontSize: 23, marginRight: 8 },
  searchInput: { flex: 1, color: NAVY, paddingVertical: 13, fontSize: 12 },
  list: { paddingHorizontal: 15, paddingBottom: 30 },
  listHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { color: NAVY, fontSize: 17, fontWeight: "900" },
  count: { color: MUTED, fontSize: 11 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: BORDER,
  },
  cardTop: { flexDirection: "row", alignItems: "center" },
  productIcon: {
    width: 49,
    height: 49,
    borderRadius: 13,
    backgroundColor: "#EAF4EC",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  productEmoji: { fontSize: 25 },
  productInfo: { flex: 1 },
  category: { color: GREEN, fontSize: 9, fontWeight: "900" },
  productName: { color: NAVY, fontSize: 16, fontWeight: "900", marginTop: 3 },
  quantity: { color: MUTED, fontSize: 11, marginTop: 4 },
  openBadge: {
    backgroundColor: "#E6F5EE",
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  openBadgeText: { color: GREEN, fontSize: 9, fontWeight: "900" },
  buyerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 15,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F0F1F4",
  },
  avatar: { width: 38, height: 38, borderRadius: 19, marginRight: 9 },
  avatarFallback: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFF4DF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 9,
  },
  avatarLetter: { color: NAVY, fontWeight: "900", fontSize: 15 },
  buyerCaption: { color: MUTED, fontSize: 8, fontWeight: "800" },
  buyerName: { color: NAVY, fontSize: 12, fontWeight: "900", marginTop: 3 },
  ownLabel: { color: GREEN, fontSize: 8, fontWeight: "900" },
  location: { flexDirection: "row", alignItems: "center", marginTop: 12 },
  locationIcon: { fontSize: 12, marginRight: 6 },
  locationText: { color: MUTED, fontSize: 11 },
  datePanel: {
    flexDirection: "row",
    backgroundColor: "#F7F8FA",
    borderRadius: 10,
    padding: 11,
    marginTop: 13,
  },
  dateItem: { flex: 1 },
  dateLabel: { color: MUTED, fontSize: 8, fontWeight: "900" },
  dateValue: { color: NAVY, fontSize: 11, fontWeight: "800", marginTop: 5 },
  requiredDate: { color: GREEN, fontSize: 11, fontWeight: "900", marginTop: 5 },
  dateDivider: { width: 1, backgroundColor: BORDER, marginHorizontal: 12 },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 13,
  },
  budget: { color: MUTED, fontSize: 10 },
  viewText: { color: NAVY, fontSize: 10, fontWeight: "900" },
  empty: {
    backgroundColor: "#FFFFFF",
    padding: 30,
    borderRadius: 15,
    alignItems: "center",
  },
  emptyIcon: { fontSize: 35 },
  emptyTitle: { color: NAVY, fontSize: 15, fontWeight: "900", marginTop: 10 },
  emptyText: { color: MUTED, fontSize: 11, marginTop: 6 },
});