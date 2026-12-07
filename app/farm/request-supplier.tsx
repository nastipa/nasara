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

const SUPPLIER_FEE = 150;
const API_URL = "https://nasara-upload-server.onrender.com";

const NAVY = "#071B35";
const GOLD = "#EAB308";
const WHITE = "#FFFFFF";

type MessageType = "success" | "error" | "info";

type MessageState = {
  visible: boolean;
  title: string;
  message: string;
  type: MessageType;
  onConfirm?: () => void;
};

export default function RequestSupplierScreen() {
  const router = useRouter();

  const [farmId, setFarmId] = useState<number | null>(null);
  const [userId, setUserId] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [reference, setReference] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadingFarm, setLoadingFarm] = useState(true);

  const [message, setMessage] = useState<MessageState>({
    visible: false,
    title: "",
    message: "",
    type: "info",
  });

  // ==========================================
  // SHOW MESSAGE
  // ==========================================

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

  // ==========================================
  // LOAD FARM PROFILE
  // ==========================================

  const loadFarm = useCallback(async () => {
    try {
      setLoadingFarm(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setFarmId(null);
        setUserId("");

        showMessage(
          "Login Required",
          "Please log in to request certified supplier status.",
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

      if (error) throw error;

      if (!data) {
        setFarmId(null);

        showMessage(
          "Farm Not Found",
          "You need a registered farm profile before requesting certified supplier status.",
          "error"
        );

        return;
      }

      setFarmId(data.id);
    } catch (error: any) {
      console.log("LOAD FARM ERROR:", error);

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

  // ==========================================
  // SUBMIT SUPPLIER REQUEST
  // ==========================================

  const submitRequest = async () => {
    if (loading) return;

    if (!farmId || !userId) {
      showMessage(
        "Farm Not Found",
        "Your farm profile could not be found. Please check your account and try again.",
        "error"
      );
      return;
    }

    if (!businessName.trim()) {
      showMessage(
        "Business Name Required",
        "Enter your registered business name before continuing.",
        "error"
      );
      return;
    }

    if (!reference.trim()) {
      showMessage(
        "Payment Reference Required",
        "Enter your MTN MoMo transaction reference.",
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
        throw new Error(
          "Your login session has expired. Please log in again."
        );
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
        throw new Error(
          "Your farm profile could not be verified. Please refresh and try again."
        );
      }

      // ==========================================
      // 3. SAVE SUPPLIER REQUEST
      // ==========================================

      const {
        data: supplierRequest,
        error: requestError,
      } = await (supabase as any)
        .from("farm_supplier_requests")
        .insert({
          farm_id: farmId,
          user_id: authenticatedUserId,
          business_name: businessName.trim(),
          momo_reference: reference.trim(),
          status: "pending",
        })
        .select("id")
        .single();

      if (requestError || !supplierRequest) {
        console.log(
          "SUPPLIER REQUEST INSERT ERROR:",
          requestError
        );

        throw new Error(
          requestError?.message ||
            "Could not save your supplier request."
        );
      }

      // ==========================================
      // 4. NOTIFY NASARA ADMINISTRATORS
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
              type: "farm_supplier_request",
              ref_id: supplierRequest.id,
            }),
          }
        );

        const result = await response.json().catch(() => ({}));

        if (response.ok) {
          notificationSent = true;

          console.log(
            "SUPPLIER ADMIN NOTIFICATION SENT:",
            result
          );
        } else {
          console.log(
            "SUPPLIER NOTIFICATION ERROR:",
            result
          );
        }
      } catch (notificationError) {
        console.log(
          "SUPPLIER NOTIFICATION NETWORK ERROR:",
          notificationError
        );
      }

      // ==========================================
      // 5. SHOW SUBMISSION RESULT
      // ==========================================

      if (notificationSent) {
        showMessage(
          "Request Submitted!",
          "Your certified supplier request has been successfully submitted.\n\nNasara administrators have been notified to verify your payment.\n\nYour request will remain pending until verification is completed.",
          "success",
          () => router.back()
        );
      } else {
        showMessage(
          "Request Saved",
          "Your supplier request has been saved and is awaiting payment verification.\n\nHowever, the admin notification could not be sent. Your request is still recorded.",
          "success",
          () => router.back()
        );
      }
    } catch (error: any) {
      console.log("SUPPLIER REQUEST ERROR:", error);

      showMessage(
        "Submission Failed",
        error?.message ||
          "Could not submit your supplier request. Please try again.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={NAVY}
      />

      {/* HEADER */}

      <LinearGradient
        colors={[NAVY, "#12365C"]}
        style={styles.header}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          activeOpacity={0.8}
        >
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerIcon}>
          <Text style={styles.headerEmoji}>🏆</Text>
        </View>

        <Text style={styles.headerTitle}>
          Certified Supplier
        </Text>

        <Text style={styles.headerSubtitle}>
          Build trust and grow your agricultural business
        </Text>

        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>
            NASARA FARM SUPPLIER PROGRAM
          </Text>
        </View>
      </LinearGradient>

      {loadingFarm ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={GOLD} />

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
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* INTRODUCTION */}

            <View style={styles.introCard}>
              <View style={styles.introIcon}>
                <Text style={styles.introEmoji}>🌟</Text>
              </View>

              <Text style={styles.introTitle}>
                Become a Nasara Certified Supplier
              </Text>

              <Text style={styles.introDescription}>
                Apply for certified supplier status and
                strengthen your business presence within the
                Nasara agricultural marketplace.
              </Text>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>✓</Text>
                <Text style={styles.benefitText}>
                  Build buyer confidence
                </Text>
              </View>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>✓</Text>
                <Text style={styles.benefitText}>
                  Strengthen your business credibility
                </Text>
              </View>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>✓</Text>
                <Text style={styles.benefitText}>
                  Join the Nasara supplier network
                </Text>
              </View>
            </View>

            {/* APPLICATION FEE */}

            <Text style={styles.sectionTitle}>
              Application Payment
            </Text>

            <View style={styles.feeCard}>
              <Text style={styles.feeLabel}>
                CERTIFIED SUPPLIER APPLICATION FEE
              </Text>

              <Text style={styles.feeAmount}>
                GH₵ {SUPPLIER_FEE.toFixed(2)}
              </Text>

              <Text style={styles.feeDescription}>
                One-time application fee
              </Text>

              <View style={styles.feeDivider} />

              <View style={styles.paymentRow}>
                <View style={styles.momoIcon}>
                  <Text style={styles.momoIconText}>M</Text>
                </View>

                <View style={styles.paymentInfo}>
                  <Text style={styles.paymentTitle}>
                    MTN Mobile Money
                  </Text>
                  <Text style={styles.paymentSubtitle}>
                    Nasara official payment account
                  </Text>
                </View>
              </View>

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
                  Make your payment first, then enter your
                  transaction reference in the application
                  form below.
                </Text>
              </View>
            </View>

            {/* BUSINESS DETAILS */}

            <Text style={styles.sectionTitle}>
              Business Information
            </Text>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>
                Business Name
              </Text>

              <TextInput
                value={businessName}
                onChangeText={setBusinessName}
                placeholder="Enter your business name"
                placeholderTextColor="#94A3B8"
                editable={!loading}
                autoCapitalize="words"
                style={styles.input}
              />

              <Text style={styles.inputHint}>
                Enter the name under which your business
                operates.
              </Text>

              <View style={styles.inputDivider} />

              <Text style={styles.inputLabel}>
                MoMo Transaction Reference
              </Text>

              <TextInput
                value={reference}
                onChangeText={setReference}
                placeholder="Enter your payment reference"
                placeholderTextColor="#94A3B8"
                editable={!loading}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />

              <Text style={styles.inputHint}>
                Use the exact transaction reference from
                your MTN MoMo payment.
              </Text>
            </View>

            {/* APPLICATION SUMMARY */}

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>
                Application Summary
              </Text>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>
                  Application
                </Text>

                <Text style={styles.summaryValue}>
                  Certified Supplier
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>
                  Business
                </Text>

                <Text
                  style={styles.summaryValue}
                  numberOfLines={1}
                >
                  {businessName.trim() || "Not entered"}
                </Text>
              </View>

              <View style={styles.summaryDivider} />

              <View style={styles.summaryRow}>
                <Text style={styles.summaryTotalLabel}>
                  Total Fee
                </Text>

                <Text style={styles.summaryTotal}>
                  GH₵ {SUPPLIER_FEE.toFixed(2)}
                </Text>
              </View>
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
                    ✓  I've Paid - Submit for Verification
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <Text style={styles.footerNote}>
              Your application will remain pending until
              Nasara administrators verify your payment.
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
    paddingBottom: 27,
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
  backText: {
    color: WHITE,
    fontSize: 34,
    lineHeight: 38,
    marginTop: -4,
  },
  headerIcon: {
    width: 60,
    height: 60,
    borderRadius: 19,
    backgroundColor: "rgba(234,179,8,0.16)",
    borderWidth: 1,
    borderColor: "rgba(234,179,8,0.4)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  headerEmoji: {
    fontSize: 30,
  },
  headerTitle: {
    color: WHITE,
    fontSize: 26,
    fontWeight: "900",
  },
  headerSubtitle: {
    color: "#CBD5E1",
    fontSize: 12,
    marginTop: 7,
    textAlign: "center",
  },
  headerBadge: {
    backgroundColor: "rgba(234,179,8,0.15)",
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 30,
    marginTop: 14,
  },
  headerBadgeText: {
    color: GOLD,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 12,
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
  introIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: "#FFF7D6",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  introEmoji: {
    fontSize: 22,
  },
  introTitle: {
    color: NAVY,
    fontSize: 17,
    fontWeight: "900",
  },
  introDescription: {
    color: "#64748B",
    fontSize: 12,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 13,
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },
  benefitIcon: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: "#DCFCE7",
    color: "#15803D",
    textAlign: "center",
    lineHeight: 21,
    fontSize: 12,
    fontWeight: "900",
    marginRight: 10,
  },
  benefitText: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "700",
  },
  sectionTitle: {
    color: NAVY,
    fontSize: 17,
    fontWeight: "900",
    marginBottom: 12,
  },
  feeCard: {
    backgroundColor: WHITE,
    borderRadius: 20,
    padding: 19,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  feeLabel: {
    color: "#64748B",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  feeAmount: {
    color: NAVY,
    fontSize: 32,
    fontWeight: "900",
    marginTop: 7,
  },
  feeDescription: {
    color: "#64748B",
    fontSize: 11,
    marginTop: 3,
  },
  feeDivider: {
    height: 1,
    backgroundColor: "#E8EDF4",
    marginVertical: 18,
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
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
  paymentInfo: {
    marginLeft: 12,
  },
  paymentTitle: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
  },
  paymentSubtitle: {
    color: "#64748B",
    fontSize: 10,
    marginTop: 3,
  },
  paymentLabel: {
    color: "#64748B",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 7,
  },
  paymentNumber: {
    color: NAVY,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 5,
  },
  accountName: {
    color: NAVY,
    fontSize: 14,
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
  formCard: {
    backgroundColor: WHITE,
    padding: 17,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E8EDF4",
    marginBottom: 20,
  },
  inputLabel: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 9,
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: NAVY,
    fontSize: 13,
  },
  inputHint: {
    color: "#64748B",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 8,
  },
  inputDivider: {
    height: 1,
    backgroundColor: "#E8EDF4",
    marginVertical: 18,
  },
  summaryCard: {
    backgroundColor: WHITE,
    borderRadius: 17,
    padding: 17,
    borderWidth: 1,
    borderColor: "#E8EDF4",
  },
  summaryTitle: {
    color: NAVY,
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 15,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    gap: 12,
  },
  summaryLabel: {
    color: "#64748B",
    fontSize: 11,
  },
  summaryValue: {
    color: NAVY,
    fontSize: 11,
    fontWeight: "800",
    flexShrink: 1,
    textAlign: "right",
  },
  summaryDivider: {
    height: 1,
    backgroundColor: "#E8EDF4",
    marginVertical: 5,
  },
  summaryTotalLabel: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
  },
  summaryTotal: {
    color: "#B7791F",
    fontSize: 19,
    fontWeight: "900",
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
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  submitText: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
    textAlign: "center",
  },
  footerNote: {
    color: "#64748B",
    fontSize: 10,
    lineHeight: 17,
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