import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import {
    FarmBuyerRequest,
    formatFarmRequestDate,
    getFarmRequestProfiles,
    openFarmBuyerRequestChat,
} from "../../../lib/farmBuyerRequests";
import { supabase } from "../../../lib/supabase";

const NAVY = "#101D38";
const GOLD = "#D9AD55";
const GREEN = "#07865B";
const MUTED = "#7A8495";
const BORDER = "#E7EAF0";

export default function FarmRequestDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const requestId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [request, setRequest] = useState<FarmBuyerRequest | null>(null);
  const [buyer, setBuyer] = useState<any>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [chatLoading, setChatLoading] = useState(false);

  const showMessage = (title: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!active) return;
        setUserId(user?.id || null);

        if (!requestId) {
          throw new Error("Request not found.");
        }

        const { data, error } = await (supabase as any)
          .from("farm_buyer_requests")
          .select("*")
          .eq("id", requestId)
          .single();

        if (error) throw error;

        if (!active) return;

        const row = data as FarmBuyerRequest;
        setRequest(row);

        const profiles = await getFarmRequestProfiles([row.buyer_id]);

        if (active) {
          setBuyer(profiles[row.buyer_id] || null);
        }
      } catch (error: any) {
        console.log("Farm request details error:", error);
        showMessage(
          "Unable to open request",
          error?.message || "Please try again."
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [requestId]);

  const startChat = async () => {
    if (!request || !userId) {
      showMessage("Login required", "Please log in to contact this buyer.");
      return;
    }

    if (request.buyer_id === userId) {
      showMessage("Your request", "This is your own request.");
      return;
    }

    try {
      setChatLoading(true);

      const roomId = await openFarmBuyerRequestChat(request, userId);

      router.push({
        pathname: "/chat/[id]",
        params: { id: String(roomId) },
      });
    } catch (error: any) {
      console.log("Farm buyer request chat error:", error);

      showMessage(
        "Chat unavailable",
        error?.message || "Could not open the chat. Please try again."
      );
    } finally {
      setChatLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={GREEN} />
        <Text style={styles.loadingText}>Loading request...</Text>
      </View>
    );
  }

  if (!request) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Request unavailable</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const buyerName = buyer?.full_name || "Nasara Buyer";
  const isOwner = request.buyer_id === userId;

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={NAVY} />

      <View style={styles.header}>
        <Text style={styles.brand}>NASARA FARMS</Text>
        <Text style={styles.headerTitle}>Product Request</Text>
        <Text style={styles.headerSubtitle}>Buyer requirements and details</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.topRow}>
            <Text style={styles.category}>{request.category}</Text>
            <Text style={styles.status}>{request.status.toUpperCase()}</Text>
          </View>

          <Text style={styles.productName}>{request.product_name}</Text>

          <Text style={styles.quantity}>
            {Number(request.quantity).toLocaleString()} {request.unit} required
          </Text>

          <View style={styles.buyerBox}>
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
              <Text style={styles.buyerCaption}>REQUEST POSTED BY</Text>
              <Text style={styles.buyerName}>{buyerName}</Text>
            </View>
          </View>

          <View style={styles.datePanel}>
            <View style={styles.dateItem}>
              <Text style={styles.dateLabel}>POSTED ON</Text>
              <Text style={styles.dateValue}>
                {formatFarmRequestDate(request.created_at)}
              </Text>
            </View>

            <View style={styles.dateDivider} />

            <View style={styles.dateItem}>
              <Text style={styles.dateLabel}>REQUIRED BY</Text>
              <Text style={styles.requiredDate}>
                {formatFarmRequestDate(request.required_by)}
              </Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Location</Text>
            <Text style={styles.detailValue}>
              {[request.district, request.region].filter(Boolean).join(", ")}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Budget</Text>
            <Text style={styles.detailValue}>
              {request.budget_type === "negotiable"
                ? "Negotiable"
                : `GH₵ ${Number(request.budget_min || 0).toLocaleString()} – ${Number(request.budget_max || 0).toLocaleString()}`}
            </Text>
          </View>

          <Text style={styles.descriptionTitle}>Additional requirements</Text>
          <Text style={styles.description}>
            {request.description || "No additional description provided."}
          </Text>
        </View>

        {isOwner ? (
          <TouchableOpacity
            style={styles.manageButton}
            onPress={() => router.push("/farm/requests/my-requests")}
          >
            <Text style={styles.manageText}>MANAGE MY REQUESTS</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            disabled={chatLoading || request.status !== "open"}
            style={[
              styles.chatButton,
              (chatLoading || request.status !== "open") && { opacity: 0.6 },
            ]}
            onPress={startChat}
          >
            {chatLoading ? (
              <ActivityIndicator color={NAVY} />
            ) : (
              <Text style={styles.chatText}>💬  CHAT WITH BUYER</Text>
            )}
          </TouchableOpacity>
        )}

        <Text style={styles.notice}>
          Discuss availability, quality, price and delivery through Nasara chat.
          A formal purchase should be made through Farm Orders.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F6FA" },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: MUTED, marginTop: 10 },
  header: { backgroundColor: NAVY, padding: 20, paddingTop: 25 },
  brand: { color: GOLD, fontSize: 10, fontWeight: "900", letterSpacing: 2 },
  headerTitle: { color: "#FFFFFF", fontSize: 24, fontWeight: "900", marginTop: 8 },
  headerSubtitle: { color: "#D6DFEC", fontSize: 11, marginTop: 5 },
  content: { padding: 15, paddingBottom: 35 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    padding: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },
  topRow: { flexDirection: "row", justifyContent: "space-between" },
  category: { color: GREEN, fontSize: 10, fontWeight: "900" },
  status: { color: GREEN, fontSize: 9, fontWeight: "900" },
  productName: { color: NAVY, fontSize: 24, fontWeight: "900", marginTop: 12 },
  quantity: { color: GREEN, fontSize: 14, fontWeight: "800", marginTop: 7 },
  buyerBox: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 20,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, marginRight: 11 },
  avatarFallback: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#FFF4DF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  avatarLetter: { color: NAVY, fontSize: 18, fontWeight: "900" },
  buyerCaption: { color: MUTED, fontSize: 9, fontWeight: "800" },
  buyerName: { color: NAVY, fontSize: 15, fontWeight: "900", marginTop: 4 },
  datePanel: {
    flexDirection: "row",
    backgroundColor: "#F7F8FA",
    padding: 13,
    borderRadius: 10,
    marginTop: 17,
  },
  dateItem: { flex: 1 },
  dateLabel: { color: MUTED, fontSize: 9, fontWeight: "900" },
  dateValue: { color: NAVY, fontSize: 12, fontWeight: "800", marginTop: 6 },
  requiredDate: { color: GREEN, fontSize: 12, fontWeight: "900", marginTop: 6 },
  dateDivider: { width: 1, backgroundColor: BORDER, marginHorizontal: 12 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  detailLabel: { color: MUTED, fontSize: 11 },
  detailValue: { color: NAVY, fontSize: 11, fontWeight: "800", maxWidth: "60%", textAlign: "right" },
  descriptionTitle: { color: NAVY, fontSize: 13, fontWeight: "900", marginTop: 19 },
  description: { color: MUTED, fontSize: 12, lineHeight: 19, marginTop: 8 },
  chatButton: {
    backgroundColor: GOLD,
    borderRadius: 12,
    minHeight: 52,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 16,
  },
  chatText: { color: NAVY, fontWeight: "900", fontSize: 13 },
  manageButton: {
    backgroundColor: NAVY,
    borderRadius: 12,
    minHeight: 52,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 16,
  },
  manageText: { color: GOLD, fontWeight: "900", fontSize: 12 },
  notice: { color: MUTED, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 13 },
  title: { color: NAVY, fontWeight: "900", fontSize: 18 },
  backText: { color: GREEN, marginTop: 12 },
});