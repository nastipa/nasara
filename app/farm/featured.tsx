import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

type MessageType = "success" | "error" | "info";

type MessageState = {
  visible: boolean;
  title: string;
  message: string;
  type: MessageType;
  onConfirm?: () => void;
};

const API_URL = "https://nasara-upload-server.onrender.com";

const GOLD = "#EAB308";
const NAVY = "#071B35";
const DARK_NAVY = "#0B2545";
const WHITE = "#FFFFFF";
const MUTED = "#64748B";

export default function FeaturedFarmScreen() {
  const router = useRouter();

  const [farmId, setFarmId] = useState<number | null>(null);
  const [userId, setUserId] = useState("");
  const [days, setDays] = useState(1);
  const [reference, setReference] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingFarm, setLoadingFarm] = useState(true);

  const [message, setMessage] = useState<MessageState>({
    visible: false,
    title: "",
    message: "",
    type: "info",
  });

  const showMessage = useCallback(
    (
      title: string,
      description: string,
      type: MessageType = "info",
      onConfirm?: () => void
    ) => {
      setMessage({
        visible: true,
        title,
        message: description,
        type,
        onConfirm,
      });
    },
    []
  );

  const closeMessage = () => {
    const callback = message.onConfirm;

    setMessage((previous) => ({
      ...previous,
      visible: false,
      onConfirm: undefined,
    }));

    if (callback) {
      callback();
    }
  };

  const loadFarm = useCallback(async () => {
    try {
      setLoadingFarm(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) {
        throw authError;
      }

      if (!user) {
        setFarmId(null);
        setUserId("");

        showMessage(
          "Login Required",
          "Please sign in to request featured farm promotion.",
          "error"
        );

        return;
      }

      setUserId(user.id);

      const { data, error } = await (supabase as any)
        .from("farm_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        throw error;
      }

      if (!data) {
        setFarmId(null);

        showMessage(
          "Farm Not Found",
          "You need a registered farm profile before requesting featured promotion.",
          "error"
        );

        return;
      }

      setFarmId(data.id);
    } catch (error: any) {
      console.log("FEATURED FARM LOAD ERROR:", error);

      showMessage(
        "Unable to Load Farm",
        error?.message || "Could not load your farm profile. Please try again.",
        "error"
      );
    } finally {
      setLoadingFarm(false);
    }
  }, [showMessage]);

  useEffect(() => {
    loadFarm();
  }, [loadFarm]);

  const getAmount = () => {
    if (days === 1) return 50;
    if (days === 3) return 150;
    if (days === 7) return 350;

    return days * 50;
  };

  const submitRequest = async () => {
    if (loading) return;

    if (!farmId) {
      showMessage(
        "Farm Not Found",
        "Your farm profile could not be found. Please check your farm account and try again.",
        "error"
      );
      return;
    }

    if (!reference.trim()) {
      showMessage(
        "Missing Reference",
        "Enter your MoMo payment reference before submitting.",
        "error"
      );
      return;
    }

    if (![1, 3, 7].includes(days)) {
      showMessage(
        "Invalid Duration",
        "Please select 1, 3 or 7 days for your featured farm promotion.",
        "error"
      );
      return;
    }

    try {
      setLoading(true);

      // ==========================================
      // 1. GET AUTHENTICATED SESSION
      // ==========================================

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.user || !session.access_token) {
        showMessage(
          "Login Required",
          "Your session has expired. Please sign in again.",
          "error"
        );
        return;
      }

      const authenticatedUserId = session.user.id;

      // ==========================================
      // 2. VERIFY FARM OWNERSHIP
      // ==========================================

      const { data: farm, error: farmError } = await (
        supabase as any
      )
        .from("farm_profiles")
        .select("id")
        .eq("id", farmId)
        .eq("user_id", authenticatedUserId)
        .single();

      if (farmError || !farm) {
        showMessage(
          "Verification Failed",
          "Your farm profile could not be verified. Please refresh and try again.",
          "error"
        );
        return;
      }

      // ==========================================
      // 3. CALCULATE AMOUNT
      // ==========================================

      const totalAmount = getAmount();

      // ==========================================
      // 4. SAVE FEATURED FARM REQUEST
      // ==========================================

      const {
        data: featuredRequest,
        error: insertError,
      } = await (supabase as any)
        .from("farm_featured_requests")
        .insert({
          farm_id: farmId,
          user_id: authenticatedUserId,
          days,
          amount: totalAmount,
          momo_reference: reference.trim(),
          status: "pending",
        })
        .select("id")
        .single();

      if (insertError || !featuredRequest) {
        console.log(
          "FEATURED FARM INSERT ERROR:",
          insertError
        );

        throw new Error(
          insertError?.message ||
            "Could not save your featured farm request."
        );
      }

      // ==========================================
      // 5. NOTIFY NASARA ADMINS
      // ==========================================

      let notificationSent = false;

      try {
        const response = await fetch(
          `${API_URL}/notifications/admin-submit`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              type: "farm_featured_request",
              ref_id: featuredRequest.id,
            }),
          }
        );

        const result = await response.json().catch(() => ({}));

        if (response.ok) {
          notificationSent = true;

          console.log(
            "FEATURED FARM ADMIN NOTIFICATION SENT:",
            result
          );
        } else {
          console.log(
            "FEATURED FARM NOTIFICATION FAILED:",
            result
          );
        }
      } catch (notificationError) {
        console.log(
          "FEATURED FARM NOTIFICATION NETWORK ERROR:",
          notificationError
        );
      }

      // ==========================================
      // 6. CONFIRM SUBMISSION
      // ==========================================

      showMessage(
        "Featured Farm Submitted!",
        `Your featured farm request has been saved and is awaiting admin payment verification.\n\nMoMo Reference:\n${reference.trim()}\n\nAmount: GH₵ ${totalAmount.toFixed(
          2
        )}\n\n${
          notificationSent
            ? "Nasara admins have been notified."
            : "Your request is saved, but the admin notification could not be sent."
        }`,
        "success",
        () => router.back()
      );
    } catch (error: any) {
      console.log("FEATURED FARM ERROR:", error);

      showMessage(
        "Submission Failed",
        error?.message ||
          "Failed to submit your featured farm request. Please try again.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const amount = getAmount();

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={NAVY}
      />

      <LinearGradient
        colors={[NAVY, DARK_NAVY]}
        style={styles.header}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Text style={styles.backButtonText}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerIcon}>
          <Text style={styles.headerEmoji}>⭐</Text>
        </View>

        <Text style={styles.headerTitle}>
          Featured Farm
        </Text>

        <Text style={styles.headerSubtitle}>
          Put your farm in the spotlight on Nasara
        </Text>

        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>
            GROW YOUR FARM VISIBILITY
          </Text>
        </View>
      </LinearGradient>

      {loadingFarm ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator
            size="large"
            color={GOLD}
          />
          <Text style={styles.loadingText}>
            Loading your farm profile...
          </Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={
            Platform.OS === "ios" ? "padding" : undefined
          }
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {/* BENEFITS */}

            <View style={styles.introCard}>
              <Text style={styles.introTitle}>
                Give Your Farm More Visibility
              </Text>

              <Text style={styles.introDescription}>
                Featured farms receive special visibility
                across the Nasara farming ecosystem, helping
                more buyers discover your agricultural
                business.
              </Text>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>👀</Text>
                <Text style={styles.benefitText}>
                  Increase farm visibility
                </Text>
              </View>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>🤝</Text>
                <Text style={styles.benefitText}>
                  Reach more potential buyers
                </Text>
              </View>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>📈</Text>
                <Text style={styles.benefitText}>
                  Grow your farm's market presence
                </Text>
              </View>
            </View>

            {/* PAYMENT DETAILS */}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Payment Details
              </Text>
              <Text style={styles.sectionSubtitle}>
                Make your payment using MTN MoMo
              </Text>
            </View>

            <View style={styles.paymentCard}>
              <View style={styles.paymentTop}>
                <View style={styles.momoIcon}>
                  <Text style={styles.momoIconText}>
                    M
                  </Text>
                </View>

                <View style={styles.paymentHeading}>
                  <Text style={styles.paymentTitle}>
                    MTN Mobile Money
                  </Text>
                  <Text style={styles.paymentSubtitle}>
                    Nasara official payment account
                  </Text>
                </View>

                <View style={styles.secureBadge}>
                  <Text style={styles.secureBadgeText}>
                    MoMo
                  </Text>
                </View>
              </View>

              <View style={styles.paymentDivider} />

              <Text style={styles.paymentLabel}>
                PAYMENT NUMBER
              </Text>

              <Text style={styles.paymentNumber}>
                053 970 3374
              </Text>

              <Text style={styles.paymentLabel}>
                ACCOUNT NAME
              </Text>

              <Text style={styles.accountName}>
                Nasara App
              </Text>

              <View style={styles.paymentNotice}>
                <Text style={styles.paymentNoticeText}>
                  After making payment, enter your
                  transaction reference below. Your request
                  will remain pending until verified by
                  Nasara admins.
                </Text>
              </View>
            </View>

            {/* DURATION */}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Select Featured Duration
              </Text>
              <Text style={styles.sectionSubtitle}>
                Choose how long your farm should be featured
              </Text>
            </View>

            <View style={styles.durationContainer}>
              {[1, 3, 7].map((item) => {
                const selected = days === item;
                const price =
                  item === 1
                    ? 50
                    : item === 3
                    ? 150
                    : 350;

                return (
                  <TouchableOpacity
                    key={item}
                    activeOpacity={0.85}
                    onPress={() => setDays(item)}
                    style={[
                      styles.durationCard,
                      selected && styles.durationCardSelected,
                    ]}
                  >
                    {selected && (
                      <View style={styles.selectedCheck}>
                        <Text style={styles.selectedCheckText}>
                          ✓
                        </Text>
                      </View>
                    )}

                    <Text
                      style={[
                        styles.durationDays,
                        selected && styles.durationTextSelected,
                      ]}
                    >
                      {item}
                    </Text>

                    <Text
                      style={[
                        styles.durationLabel,
                        selected && styles.durationTextSelected,
                      ]}
                    >
                      {item === 1 ? "Day" : "Days"}
                    </Text>

                    <Text
                      style={[
                        styles.durationPrice,
                        selected && styles.durationTextSelected,
                      ]}
                    >
                      GH₵ {price}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* TOTAL */}

            <LinearGradient
              colors={["#FFF7D6", "#FEF3C7"]}
              style={styles.totalCard}
            >
              <View>
                <Text style={styles.totalLabel}>
                  TOTAL PAYMENT
                </Text>
                <Text style={styles.totalDescription}>
                  {days} {days === 1 ? "day" : "days"} of
                  featured promotion
                </Text>
              </View>

              <Text style={styles.totalAmount}>
                GH₵ {amount.toFixed(2)}
              </Text>
            </LinearGradient>

            {/* REFERENCE */}

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Payment Confirmation
              </Text>
              <Text style={styles.sectionSubtitle}>
                Enter the reference from your MoMo transaction
              </Text>
            </View>

            <View style={styles.inputCard}>
              <Text style={styles.inputLabel}>
                MoMo Transaction Reference
              </Text>

              <TextInput
                value={reference}
                onChangeText={setReference}
                placeholder="Enter payment reference"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />

              <Text style={styles.inputHint}>
                Make sure the reference matches your actual
                payment transaction.
              </Text>
            </View>

            {/* SUBMIT */}

            <TouchableOpacity
              onPress={submitRequest}
              disabled={loading || !farmId}
              activeOpacity={0.85}
              style={[
                styles.submitButton,
                (loading || !farmId) && styles.submitDisabled,
              ]}
            >
              <LinearGradient
                colors={["#FACC15", "#EAB308"]}
                style={styles.submitGradient}
              >
                {loading ? (
                  <ActivityIndicator
                    color={NAVY}
                    size="small"
                  />
                ) : (
                  <Text style={styles.submitText}>
                    ⭐  Submit Featured Request
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <Text style={styles.footerNote}>
              Your featured promotion becomes active after
              payment verification by Nasara admins.
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* SHOW MESSAGE MODAL */}

      <Modal
        visible={message.visible}
        transparent
        animationType="fade"
        onRequestClose={closeMessage}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.messageCard}>
            <View
              style={[
                styles.messageIcon,
                message.type === "success"
                  ? styles.successIcon
                  : message.type === "error"
                  ? styles.errorIcon
                  : styles.infoIcon,
              ]}
            >
              <Text style={styles.messageIconText}>
                {message.type === "success"
                  ? "✓"
                  : message.type === "error"
                  ? "!"
                  : "i"}
              </Text>
            </View>

            <Text style={styles.messageTitle}>
              {message.title}
            </Text>

            <Text style={styles.messageDescription}>
              {message.message}
            </Text>

            <TouchableOpacity
              onPress={closeMessage}
              activeOpacity={0.85}
              style={styles.messageButton}
            >
              <Text style={styles.messageButtonText}>
                {message.type === "success"
                  ? "Continue"
                  : "Okay"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F7FB",
  },
  flex: {
    flex: 1,
  },
  header: {
    paddingTop: Platform.OS === "ios" ? 58 : 42,
    paddingBottom: 28,
    paddingHorizontal: 22,
    alignItems: "center",
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  backButton: {
    position: "absolute",
    top: Platform.OS === "ios" ? 54 : 35,
    left: 18,
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  backButtonText: {
    color: WHITE,
    fontSize: 34,
    lineHeight: 38,
    marginTop: -4,
  },
  headerIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: "rgba(234,179,8,0.16)",
    borderWidth: 1,
    borderColor: "rgba(234,179,8,0.4)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  headerEmoji: {
    fontSize: 31,
  },
  headerTitle: {
    color: WHITE,
    fontSize: 27,
    fontWeight: "900",
  },
  headerSubtitle: {
    color: "#CBD5E1",
    fontSize: 13,
    marginTop: 7,
    textAlign: "center",
  },
  headerBadge: {
    backgroundColor: "rgba(234,179,8,0.15)",
    borderRadius: 30,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginTop: 15,
  },
  headerBadgeText: {
    color: GOLD,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: MUTED,
    marginTop: 12,
    fontSize: 13,
  },
  content: {
    padding: 18,
    paddingBottom: 45,
  },
  introCard: {
    backgroundColor: WHITE,
    padding: 19,
    borderRadius: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  introTitle: {
    color: NAVY,
    fontSize: 17,
    fontWeight: "900",
  },
  introDescription: {
    color: "#64748B",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 9,
    marginBottom: 15,
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  benefitIcon: {
    fontSize: 17,
    marginRight: 10,
  },
  benefitText: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "700",
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: NAVY,
    fontSize: 17,
    fontWeight: "900",
  },
  sectionSubtitle: {
    color: MUTED,
    fontSize: 12,
    marginTop: 5,
  },
  paymentCard: {
    backgroundColor: WHITE,
    borderRadius: 20,
    padding: 18,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  paymentTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  momoIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
  },
  momoIconText: {
    color: "#DC2626",
    fontSize: 23,
    fontWeight: "900",
  },
  paymentHeading: {
    flex: 1,
    marginLeft: 12,
  },
  paymentTitle: {
    color: NAVY,
    fontWeight: "900",
    fontSize: 14,
  },
  paymentSubtitle: {
    color: MUTED,
    fontSize: 11,
    marginTop: 3,
  },
  secureBadge: {
    backgroundColor: "#ECFDF5",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  secureBadgeText: {
    color: "#059669",
    fontSize: 10,
    fontWeight: "900",
  },
  paymentDivider: {
    height: 1,
    backgroundColor: "#E8EDF4",
    marginVertical: 17,
  },
  paymentLabel: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 5,
  },
  paymentNumber: {
    color: NAVY,
    fontSize: 25,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 5,
    marginBottom: 15,
  },
  accountName: {
    color: NAVY,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 5,
  },
  paymentNotice: {
    backgroundColor: "#FFF7D6",
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
  },
  paymentNoticeText: {
    color: "#854D0E",
    fontSize: 11,
    lineHeight: 18,
  },
  durationContainer: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
  },
  durationCard: {
    flex: 1,
    backgroundColor: WHITE,
    borderRadius: 17,
    paddingVertical: 18,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    position: "relative",
  },
  durationCardSelected: {
    backgroundColor: NAVY,
    borderColor: GOLD,
  },
  selectedCheck: {
    position: "absolute",
    top: 7,
    right: 8,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: GOLD,
    alignItems: "center",
    justifyContent: "center",
  },
  selectedCheckText: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "900",
  },
  durationDays: {
    color: NAVY,
    fontSize: 27,
    fontWeight: "900",
  },
  durationLabel: {
    color: MUTED,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 1,
  },
  durationPrice: {
    color: "#B7791F",
    fontSize: 13,
    fontWeight: "900",
    marginTop: 10,
  },
  durationTextSelected: {
    color: WHITE,
  },
  totalCard: {
    borderRadius: 18,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 25,
  },
  totalLabel: {
    color: "#854D0E",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  totalDescription: {
    color: "#92400E",
    fontSize: 11,
    marginTop: 5,
  },
  totalAmount: {
    color: NAVY,
    fontSize: 23,
    fontWeight: "900",
  },
  inputCard: {
    backgroundColor: WHITE,
    padding: 17,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  inputLabel: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 10,
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: NAVY,
    fontSize: 14,
  },
  inputHint: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 9,
  },
  submitButton: {
    borderRadius: 15,
    overflow: "hidden",
    marginTop: 23,
    elevation: 3,
  },
  submitDisabled: {
    opacity: 0.55,
  },
  submitGradient: {
    minHeight: 55,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 15,
  },
  submitText: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
  },
  footerNote: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 14,
    paddingHorizontal: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(3,12,27,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
  },
  messageCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: WHITE,
    borderRadius: 24,
    padding: 25,
    alignItems: "center",
  },
  messageIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },
  successIcon: {
    backgroundColor: "#DCFCE7",
  },
  errorIcon: {
    backgroundColor: "#FEE2E2",
  },
  infoIcon: {
    backgroundColor: "#DBEAFE",
  },
  messageIconText: {
    fontSize: 30,
    fontWeight: "900",
    color: NAVY,
  },
  messageTitle: {
    color: NAVY,
    fontSize: 20,
    fontWeight: "900",
    textAlign: "center",
  },
  messageDescription: {
    color: "#64748B",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 12,
  },
  messageButton: {
    width: "100%",
    backgroundColor: GOLD,
    borderRadius: 13,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 23,
  },
  messageButtonText: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
  },
});