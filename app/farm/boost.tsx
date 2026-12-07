import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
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

const PRICE_PER_DAY = 30;
const API_URL = "https://nasara-upload-server.onrender.com";

type MessageState = {
  title: string;
  text: string;
  type: "success" | "error" | "info";
  onConfirm?: () => void;
};

export default function FarmBoostScreen() {
  const router = useRouter();

  const [farmId, setFarmId] = useState<number | null>(null);
  const [days, setDays] = useState("1");
  const [reference, setReference] = useState("");

  const [loading, setLoading] = useState(false);
  const [farmLoading, setFarmLoading] = useState(true);
  const [message, setMessage] = useState<MessageState | null>(null);

  const showMessage = (
    title: string,
    text: string,
    type: MessageState["type"] = "info",
    onConfirm?: () => void
  ) => {
    setMessage({ title, text, type, onConfirm });
  };

  const closeMessage = () => {
    const callback = message?.onConfirm;
    setMessage(null);
    callback?.();
  };

  useEffect(() => {
    loadFarm();
  }, []);

  const loadFarm = async () => {
    try {
      setFarmLoading(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        showMessage(
          "Login Required",
          "Please log in to boost your farm.",
          "error",
          () => router.back()
        );
        return;
      }

      const { data, error } = await (supabase as any)
        .from("farm_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setFarmId(data.id);
      } else {
        showMessage(
          "Farm Not Found",
          "You need to create a farm profile before submitting a boost request.",
          "info",
          () => router.back()
        );
      }
    } catch (error: any) {
      console.log("LOAD FARM ERROR:", error);

      showMessage(
        "Unable to Load Farm",
        error.message || "Could not load your farm profile.",
        "error"
      );
    } finally {
      setFarmLoading(false);
    }
  };

  const parsedDays = Number(days);

  const amount =
    Number.isInteger(parsedDays) && parsedDays > 0
      ? parsedDays * PRICE_PER_DAY
      : 0;

  const submitBoost = async () => {
    if (loading) return;

    if (!farmId) {
      showMessage(
        "Farm Not Found",
        "Your farm profile could not be found. Please try again.",
        "error"
      );
      return;
    }

    const numberOfDays = Number(days);

    if (!Number.isInteger(numberOfDays) || numberOfDays < 1) {
      showMessage(
        "Invalid Duration",
        "Please enter a valid number of days. The minimum is one day.",
        "error"
      );
      return;
    }

    if (!reference.trim()) {
      showMessage(
        "Payment Reference Required",
        "Enter your MTN MoMo transaction reference.",
        "info"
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
        throw new Error("Your login session has expired. Please log in again.");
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
          "Your farm profile could not be verified. Please try again."
        );
      }

      // ==========================================
      // 3. CALCULATE PAYMENT
      // ==========================================

      const totalAmount = numberOfDays * PRICE_PER_DAY;

      // ==========================================
      // 4. SAVE FARM BOOST REQUEST
      // ==========================================

      const { data: boostRequest, error: boostError } = await (
        supabase as any
      )
        .from("farm_boost_requests")
        .insert({
          farm_id: farmId,
          user_id: authenticatedUserId,
          days: numberOfDays,
          amount: totalAmount,
          momo_reference: reference.trim(),
          status: "pending",
        })
        .select("id")
        .single();

      if (boostError || !boostRequest) {
        console.log("FARM BOOST INSERT ERROR:", boostError);

        throw new Error(
          boostError?.message || "Could not save your farm boost request."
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
              type: "farm_boost_request",
              ref_id: boostRequest.id,
            }),
          }
        );

        const result = await response.json().catch(() => ({}));

        if (response.ok) {
          notificationSent = true;
          console.log("FARM BOOST ADMIN NOTIFICATION SENT:", result);
        } else {
          console.log("FARM BOOST NOTIFICATION FAILED:", result);
        }
      } catch (notificationError) {
        console.log(
          "FARM BOOST NOTIFICATION NETWORK ERROR:",
          notificationError
        );
      }

      // ==========================================
      // 6. SUCCESS MESSAGE
      // ==========================================

      showMessage(
        "Farm Boost Submitted!",
        "Your farm boost request has been saved and is awaiting admin verification.\n\n" +
          "MoMo Reference: " +
          reference.trim() +
          "\n\n" +
          "Amount: GH₵ " +
          totalAmount.toFixed(2) +
          "\n\n" +
          (notificationSent
            ? "Nasara administrators have been notified."
            : "Your request is saved, but the admin notification could not be sent."),
        "success",
        () => router.back()
      );
    } catch (error: any) {
      console.log("FARM BOOST ERROR:", error);

      showMessage(
        "Boost Submission Failed",
        error?.message || "Failed to submit your farm boost request.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor="#071629" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          disabled={loading}
          style={styles.backButton}
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerText}>
          <Text style={styles.headerEyebrow}>NASARA FARM</Text>
          <Text style={styles.headerTitle}>Boost Your Farm</Text>
          <Text style={styles.headerSubtitle}>
            Increase your visibility and reach more customers
          </Text>
        </View>

        <View style={styles.headerIcon}>
          <Text style={{ fontSize: 23 }}>🚀</Text>
        </View>
      </View>

      {farmLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#D6AD55" />
          <Text style={styles.loadingText}>Loading your farm...</Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >
            {/* INTRO */}
            <View style={styles.introCard}>
              <View style={styles.introIcon}>
                <Text style={{ fontSize: 27 }}>🌟</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.introTitle}>
                  Put Your Farm in the Spotlight
                </Text>
                <Text style={styles.introText}>
                  Give your farm more visibility across Nasara and help
                  potential customers discover your business.
                </Text>
              </View>
            </View>

            {/* BENEFITS */}
            <View style={styles.benefitsCard}>
              <Text style={styles.benefitsTitle}>
                WHY BOOST YOUR FARM?
              </Text>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>👀</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.benefitHeading}>
                    Increased Visibility
                  </Text>
                  <Text style={styles.benefitDescription}>
                    Give your farm additional exposure to people browsing Nasara.
                  </Text>
                </View>
              </View>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>🤝</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.benefitHeading}>
                    More Discovery Opportunities
                  </Text>
                  <Text style={styles.benefitDescription}>
                    Help more potential buyers discover your farm.
                  </Text>
                </View>
              </View>

              <View style={styles.benefitRow}>
                <Text style={styles.benefitIcon}>📈</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.benefitHeading}>
                    Grow Your Business
                  </Text>
                  <Text style={styles.benefitDescription}>
                    Increase your opportunities to connect with customers.
                  </Text>
                </View>
              </View>
            </View>

            {/* PRICING */}
            <View style={styles.priceCard}>
              <Text style={styles.priceLabel}>FARM BOOST RATE</Text>

              <View style={styles.priceRow}>
                <Text style={styles.priceAmount}>GH₵30</Text>
                <Text style={styles.pricePer}>per day</Text>
              </View>

              <View style={styles.priceDivider} />

              <Text style={styles.paymentHeading}>PAYMENT DETAILS</Text>

              <View style={styles.paymentRow}>
                <View style={styles.paymentIcon}>
                  <Text style={{ fontSize: 19 }}>📱</Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.paymentLabel}>MTN Mobile Money</Text>
                  <Text style={styles.paymentNumber}>0539703374</Text>
                  <Text style={styles.paymentName}>Nasara App</Text>
                </View>

                <View style={styles.paymentBadge}>
                  <Text style={styles.paymentBadgeText}>MoMo</Text>
                </View>
              </View>

              <Text style={styles.paymentNote}>
                Make payment to the number above and enter your transaction
                reference below.
              </Text>
            </View>

            {/* DURATION */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionNumber}>01</Text>
              <View>
                <Text style={styles.sectionTitle}>Choose Boost Duration</Text>
                <Text style={styles.sectionSubtitle}>
                  Select how long you want to boost your farm
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>QUICK SELECT</Text>

              <View style={styles.durationGrid}>
                {["1", "3", "7", "14", "30"].map((value) => {
                  const selected = days === value;

                  return (
                    <TouchableOpacity
                      key={value}
                      disabled={loading}
                      onPress={() => setDays(value)}
                      style={[
                        styles.durationButton,
                        selected && styles.durationSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.durationText,
                          selected && styles.durationTextSelected,
                        ]}
                      >
                        {value}
                      </Text>
                      <Text
                        style={[
                          styles.durationSmall,
                          selected && styles.durationSmallSelected,
                        ]}
                      >
                        {value === "1" ? "Day" : "Days"}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.inputLabel}>OR ENTER CUSTOM DURATION</Text>

              <TextInput
                value={days}
                onChangeText={setDays}
                keyboardType="numeric"
                placeholder="Enter number of days"
                placeholderTextColor="#9CA3AF"
                editable={!loading}
                style={styles.input}
              />

              <View style={styles.totalCard}>
                <View>
                  <Text style={styles.totalCaption}>TOTAL BOOST COST</Text>
                  <Text style={styles.totalDescription}>
                    GH₵30 ×{" "}
                    {Number.isInteger(parsedDays) && parsedDays > 0
                      ? parsedDays
                      : 0}{" "}
                    days
                  </Text>
                </View>

                <Text style={styles.totalAmount}>
                  GH₵{amount.toLocaleString("en-GH")}
                </Text>
              </View>
            </View>

            {/* PAYMENT REFERENCE */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionNumber}>02</Text>
              <View>
                <Text style={styles.sectionTitle}>Payment Confirmation</Text>
                <Text style={styles.sectionSubtitle}>
                  Provide your MoMo transaction reference
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>
                MTN MoMo Transaction Reference *
              </Text>

              <TextInput
                value={reference}
                onChangeText={setReference}
                placeholder="Enter payment reference"
                placeholderTextColor="#9CA3AF"
                editable={!loading}
                autoCapitalize="characters"
                style={styles.input}
              />

              <View style={styles.noticeCard}>
                <Text style={styles.noticeIcon}>ℹ️</Text>
                <Text style={styles.noticeText}>
                  Your boost request will remain pending until Nasara
                  administrators verify your payment. Boost activation is
                  subject to verification.
                </Text>
              </View>
            </View>

            {/* SUBMIT */}
            <TouchableOpacity
              onPress={submitBoost}
              disabled={loading || farmLoading}
              activeOpacity={0.85}
              style={[
                styles.submitButton,
                loading && styles.submitDisabled,
              ]}
            >
              {loading ? (
                <>
                  <ActivityIndicator color="#10233E" />
                  <Text style={styles.submitText}>Submitting Request...</Text>
                </>
              ) : (
                <>
                  <Text style={styles.submitIcon}>✓</Text>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.submitText}>
                      Submit Farm Boost Request
                    </Text>
                    <Text style={styles.submitSubtext}>
                      Payment: GH₵{amount.toLocaleString("en-GH")}
                    </Text>
                  </View>

                  <Text style={styles.submitArrow}>›</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.footerText}>
              Powered by Nasara · Helping Ghanaian farms grow
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* CUSTOM SHOWMESSAGE MODAL */}
      <Modal
        visible={!!message}
        transparent
        animationType="fade"
        onRequestClose={closeMessage}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.messageCard}>
            <View
              style={[
                styles.messageIcon,
                message?.type === "success"
                  ? styles.messageSuccess
                  : message?.type === "error"
                  ? styles.messageError
                  : styles.messageInfo,
              ]}
            >
              <Text style={styles.messageIconText}>
                {message?.type === "success"
                  ? "✓"
                  : message?.type === "error"
                  ? "!"
                  : "i"}
              </Text>
            </View>

            <Text style={styles.messageTitle}>{message?.title}</Text>

            <Text style={styles.messageText}>{message?.text}</Text>

            <TouchableOpacity
              onPress={closeMessage}
              activeOpacity={0.85}
              style={styles.messageButton}
            >
              <Text style={styles.messageButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F4F6FA",
  },
  header: {
    backgroundColor: "#071629",
    paddingHorizontal: 18,
    paddingTop: Platform.OS === "ios" ? 55 : 20,
    paddingBottom: 25,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  backIcon: {
    color: "#FFFFFF",
    fontSize: 32,
    lineHeight: 36,
    marginTop: -4,
  },
  headerText: {
    flex: 1,
  },
  headerEyebrow: {
    color: "#D6AD55",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
    marginBottom: 4,
  },
  headerTitle: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "900",
  },
  headerSubtitle: {
    color: "#C1CBD9",
    fontSize: 11,
    marginTop: 4,
  },
  headerIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: "rgba(214,173,85,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    padding: 16,
    paddingBottom: 45,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  loadingText: {
    color: "#64748B",
    marginTop: 12,
    fontWeight: "600",
  },
  introCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E9EDF3",
  },
  introIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "#FFF6E4",
    alignItems: "center",
    justifyContent: "center",
  },
  introTitle: {
    color: "#10233E",
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 5,
  },
  introText: {
    color: "#64748B",
    fontSize: 12,
    lineHeight: 18,
  },
  benefitsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 17,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#E9EDF3",
  },
  benefitsTitle: {
    color: "#9A742F",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
    marginBottom: 15,
  },
  benefitRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 15,
  },
  benefitIcon: {
    fontSize: 21,
    width: 30,
  },
  benefitHeading: {
    color: "#10233E",
    fontSize: 12,
    fontWeight: "900",
  },
  benefitDescription: {
    color: "#718096",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },
  priceCard: {
    backgroundColor: "#0B203B",
    borderRadius: 20,
    padding: 19,
    marginBottom: 25,
  },
  priceLabel: {
    color: "#C1CBD9",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 5,
  },
  priceAmount: {
    color: "#F2CD79",
    fontSize: 34,
    fontWeight: "900",
  },
  pricePer: {
    color: "#FFFFFF",
    fontSize: 13,
    marginLeft: 6,
  },
  priceDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.12)",
    marginVertical: 17,
  },
  paymentHeading: {
    color: "#D6AD55",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginBottom: 13,
  },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  paymentIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  paymentLabel: {
    color: "#C1CBD9",
    fontSize: 11,
  },
  paymentNumber: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "900",
    marginTop: 2,
  },
  paymentName: {
    color: "#D6AD55",
    fontSize: 11,
    marginTop: 2,
    fontWeight: "700",
  },
  paymentBadge: {
    backgroundColor: "rgba(214,173,85,0.15)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  paymentBadgeText: {
    color: "#F2CD79",
    fontSize: 10,
    fontWeight: "900",
  },
  paymentNote: {
    color: "#C1CBD9",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 15,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 12,
  },
  sectionNumber: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: "#102947",
    color: "#F2CD79",
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: 12,
    fontWeight: "900",
    overflow: "hidden",
    paddingTop: 10,
  },
  sectionTitle: {
    color: "#10233E",
    fontSize: 15,
    fontWeight: "900",
  },
  sectionSubtitle: {
    color: "#7B8798",
    fontSize: 11,
    marginTop: 3,
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginBottom: 25,
    borderWidth: 1,
    borderColor: "#E9EDF3",
  },
  inputLabel: {
    color: "#26364C",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 5,
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: "#10233E",
    fontSize: 13,
    marginBottom: 17,
  },
  durationGrid: {
    flexDirection: "row",
    gap: 7,
    marginBottom: 20,
  },
  durationButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 11,
    paddingVertical: 11,
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  durationSelected: {
    backgroundColor: "#102947",
    borderColor: "#102947",
  },
  durationText: {
    color: "#26364C",
    fontWeight: "900",
    fontSize: 14,
  },
  durationTextSelected: {
    color: "#F2CD79",
  },
  durationSmall: {
    color: "#8491A3",
    fontSize: 9,
    marginTop: 3,
  },
  durationSmallSelected: {
    color: "#FFFFFF",
  },
  totalCard: {
    backgroundColor: "#FFF8E9",
    borderWidth: 1,
    borderColor: "#F0DDAF",
    borderRadius: 14,
    padding: 15,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 2,
  },
  totalCaption: {
    color: "#8C6B2E",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  totalDescription: {
    color: "#8C6B2E",
    fontSize: 11,
    marginTop: 5,
  },
  totalAmount: {
    color: "#102947",
    fontSize: 23,
    fontWeight: "900",
  },
  noticeCard: {
    backgroundColor: "#F0F5FC",
    borderRadius: 12,
    padding: 13,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
  },
  noticeIcon: {
    fontSize: 16,
  },
  noticeText: {
    color: "#52647B",
    fontSize: 11,
    lineHeight: 18,
    flex: 1,
  },
  submitButton: {
    backgroundColor: "#D6AD55",
    borderRadius: 16,
    padding: 17,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    shadowColor: "#10233E",
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  submitDisabled: {
    opacity: 0.65,
  },
  submitIcon: {
    color: "#10233E",
    fontSize: 22,
    fontWeight: "900",
  },
  submitText: {
    color: "#10233E",
    fontSize: 13,
    fontWeight: "900",
  },
  submitSubtext: {
    color: "#5E4A26",
    fontSize: 10,
    marginTop: 4,
  },
  submitArrow: {
    color: "#10233E",
    fontSize: 27,
    fontWeight: "900",
  },
  footerText: {
    color: "#94A0AF",
    fontSize: 10,
    textAlign: "center",
    marginTop: 20,
    lineHeight: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(3,12,25,0.68)",
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
  },
  messageCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 23,
    width: "100%",
    maxWidth: 380,
    alignItems: "center",
  },
  messageIcon: {
    width: 58,
    height: 58,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },
  messageSuccess: {
    backgroundColor: "#E7F7ED",
  },
  messageError: {
    backgroundColor: "#FDECEC",
  },
  messageInfo: {
    backgroundColor: "#FFF5DF",
  },
  messageIconText: {
    color: "#102947",
    fontSize: 27,
    fontWeight: "900",
  },
  messageTitle: {
    color: "#10233E",
    fontSize: 19,
    fontWeight: "900",
    textAlign: "center",
  },
  messageText: {
    color: "#64748B",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 10,
  },
  messageButton: {
    backgroundColor: "#102947",
    borderRadius: 12,
    paddingVertical: 14,
    width: "100%",
    alignItems: "center",
    marginTop: 22,
  },
  messageButtonText: {
    color: "#F2CD79",
    fontSize: 13,
    fontWeight: "900",
  },
});