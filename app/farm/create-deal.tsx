import { useRouter } from "expo-router";
import { useState } from "react";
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

type MessageState = {
  title: string;
  text: string;
  type: "success" | "error" | "info";
  onConfirm?: () => void;
};

const EXPIRY_OPTIONS = ["3", "7", "14", "30"];

export default function CreateDealScreen() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [dealPrice, setDealPrice] = useState("");
  const [days, setDays] = useState("7");

  const [loading, setLoading] = useState(false);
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

  const original = Number(originalPrice);
  const deal = Number(dealPrice);
  const duration = Number(days);

  const validPrices =
    originalPrice.trim() !== "" &&
    dealPrice.trim() !== "" &&
    Number.isFinite(original) &&
    Number.isFinite(deal) &&
    original > 0 &&
    deal > 0 &&
    deal < original;

  const discount = validPrices
    ? Math.round(((original - deal) / original) * 100)
    : 0;

  const savings = validPrices ? original - deal : 0;

  const formattedMoney = (value: number) =>
    value.toLocaleString("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const createDeal = async () => {
    if (loading) return;

    if (!title.trim()) {
      showMessage(
        "Deal Title Required",
        "Enter a clear title for your farm deal.",
        "info"
      );
      return;
    }

    if (!originalPrice.trim() || !dealPrice.trim()) {
      showMessage(
        "Price Required",
        "Enter both the original price and the discounted deal price.",
        "info"
      );
      return;
    }

    if (
      !Number.isFinite(original) ||
      !Number.isFinite(deal) ||
      original <= 0 ||
      deal <= 0
    ) {
      showMessage(
        "Invalid Price",
        "Both prices must be valid amounts greater than zero.",
        "error"
      );
      return;
    }

    if (deal >= original) {
      showMessage(
        "Invalid Deal Price",
        "The deal price must be lower than the original price.",
        "error"
      );
      return;
    }

    if (!Number.isInteger(duration) || duration < 1 || duration > 365) {
      showMessage(
        "Invalid Duration",
        "Enter a valid deal duration between 1 and 365 days.",
        "error"
      );
      return;
    }

    try {
      setLoading(true);

      // ==========================================
      // 1. VERIFY AUTHENTICATED USER
      // ==========================================

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Please log in before creating a farm deal.");
      }

      // ==========================================
      // 2. LOAD FARM PROFILE
      // ==========================================

      const { data: farm, error: farmError } = await (
        supabase as any
      )
        .from("farm_profiles")
        .select("id")
        .eq("user_id", user.id)
        .single();

      if (farmError || !farm) {
        throw new Error(
          "Your farm profile could not be found. Please create a farm first."
        );
      }

      // ==========================================
      // 3. CALCULATE DISCOUNT AND EXPIRY
      // ==========================================

      const discountPercent = Math.round(
        ((original - deal) / original) * 100
      );

      const expires = new Date();
      expires.setDate(expires.getDate() + duration);

      // ==========================================
      // 4. CREATE FARM DEAL
      // ==========================================

      const { error: insertError } = await (
        supabase as any
      )
        .from("farm_deals")
        .insert({
          farm_id: farm.id,
          title: title.trim(),
          description: description.trim(),
          original_price: original,
          deal_price: deal,
          discount_percent: discountPercent,
          expires_at: expires.toISOString(),
        });

      if (insertError) throw insertError;

      // ==========================================
      // 5. SUCCESS
      // ==========================================

      showMessage(
        "Deal Created Successfully!",
        `${title.trim()} is now saved as a farm deal.\n\n` +
          `Original Price: GH₵${formattedMoney(original)}\n` +
          `Deal Price: GH₵${formattedMoney(deal)}\n` +
          `Customer Savings: GH₵${formattedMoney(savings)}\n` +
          `Discount: ${discountPercent}%\n` +
          `Duration: ${duration} days`,
        "success",
        () => router.back()
      );
    } catch (error: any) {
      console.log("CREATE FARM DEAL ERROR:", error);

      showMessage(
        "Unable to Create Deal",
        error?.message || "Something went wrong while creating your deal.",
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
          <Text style={styles.headerTitle}>Create a Deal</Text>
          <Text style={styles.headerSubtitle}>
            Attract buyers with special farm offers
          </Text>
        </View>

        <View style={styles.headerIcon}>
          <Text style={{ fontSize: 23 }}>🔥</Text>
        </View>
      </View>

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
              <Text style={{ fontSize: 27 }}>🏷️</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.introTitle}>
                Turn Your Products Into Special Offers
              </Text>
              <Text style={styles.introText}>
                Create attractive discounts that encourage customers to
                discover and buy from your farm.
              </Text>
            </View>
          </View>

          {/* DEAL PREVIEW */}
          <View style={styles.previewCard}>
            <View style={styles.previewTop}>
              <View style={styles.previewBadge}>
                <Text style={styles.previewBadgeText}>🔥 FARM DEAL</Text>
              </View>

              {validPrices && (
                <View style={styles.discountBadge}>
                  <Text style={styles.discountBadgeText}>
                    {discount}% OFF
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.previewTitle}>
              {title.trim() || "Your Deal Title"}
            </Text>

            <Text style={styles.previewDescription}>
              {description.trim() ||
                "Your deal description will appear here."}
            </Text>

            <View style={styles.previewPriceRow}>
              <View>
                <Text style={styles.previewOldPriceLabel}>
                  ORIGINAL PRICE
                </Text>
                <Text style={styles.previewOldPrice}>
                  GH₵{validPrices ? formattedMoney(original) : "0.00"}
                </Text>
              </View>

              <View style={styles.previewPriceRight}>
                <Text style={styles.previewDealLabel}>SPECIAL DEAL PRICE</Text>
                <Text style={styles.previewDealPrice}>
                  GH₵{validPrices ? formattedMoney(deal) : "0.00"}
                </Text>
              </View>
            </View>

            {validPrices && (
              <View style={styles.savingsBanner}>
                <Text style={styles.savingsText}>
                  Customers save GH₵{formattedMoney(savings)}
                </Text>
              </View>
            )}
          </View>

          {/* DEAL DETAILS */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionNumber}>01</Text>
            <View>
              <Text style={styles.sectionTitle}>Deal Information</Text>
              <Text style={styles.sectionSubtitle}>
                Describe the offer you want customers to see
              </Text>
            </View>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.inputLabel}>DEAL TITLE *</Text>

            <TextInput
              placeholder="e.g. Fresh Maize Special Offer"
              placeholderTextColor="#9CA3AF"
              value={title}
              onChangeText={setTitle}
              editable={!loading}
              maxLength={100}
              style={styles.input}
            />

            <Text style={styles.inputLabel}>DESCRIPTION</Text>

            <TextInput
              placeholder="Describe your product and special offer..."
              placeholderTextColor="#9CA3AF"
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
              editable={!loading}
              maxLength={1000}
              style={[styles.input, styles.descriptionInput]}
            />

            <Text style={styles.characterCount}>
              {description.length}/1000 characters
            </Text>
          </View>

          {/* PRICING */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionNumber}>02</Text>
            <View>
              <Text style={styles.sectionTitle}>Deal Pricing</Text>
              <Text style={styles.sectionSubtitle}>
                Set your original and discounted prices
              </Text>
            </View>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.inputLabel}>ORIGINAL PRICE (GH₵) *</Text>

            <TextInput
              placeholder="e.g. 500"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={originalPrice}
              onChangeText={setOriginalPrice}
              editable={!loading}
              style={styles.input}
            />

            <Text style={styles.inputLabel}>SPECIAL DEAL PRICE (GH₵) *</Text>

            <TextInput
              placeholder="e.g. 400"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={dealPrice}
              onChangeText={setDealPrice}
              editable={!loading}
              style={styles.input}
            />

            <View style={styles.discountCard}>
              <View style={styles.discountIcon}>
                <Text style={{ fontSize: 22 }}>💰</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.discountCaption}>
                  CUSTOMER DISCOUNT
                </Text>
                <Text style={styles.discountValue}>
                  {validPrices ? `${discount}% OFF` : "Enter valid prices"}
                </Text>
              </View>

              {validPrices && (
                <View style={styles.discountSavings}>
                  <Text style={styles.discountSavingsText}>
                    GH₵{formattedMoney(savings)}
                  </Text>
                  <Text style={styles.discountSavingsLabel}>Savings</Text>
                </View>
              )}
            </View>
          </View>

          {/* EXPIRY */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionNumber}>03</Text>
            <View>
              <Text style={styles.sectionTitle}>Deal Duration</Text>
              <Text style={styles.sectionSubtitle}>
                Decide when your special offer expires
              </Text>
            </View>
          </View>

          <View style={styles.formCard}>
            <Text style={styles.inputLabel}>QUICK SELECT</Text>

            <View style={styles.durationRow}>
              {EXPIRY_OPTIONS.map((value) => {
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
                      Days
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.inputLabel}>OR ENTER CUSTOM DURATION</Text>

            <TextInput
              placeholder="Number of days"
              placeholderTextColor="#9CA3AF"
              keyboardType="numeric"
              value={days}
              onChangeText={setDays}
              editable={!loading}
              style={styles.input}
            />

            <View style={styles.expiryNotice}>
              <Text style={styles.expiryIcon}>⏳</Text>
              <Text style={styles.expiryText}>
                Your deal will expire automatically after {duration > 0 ? duration : 0}{" "}
                {duration === 1 ? "day" : "days"}.
              </Text>
            </View>
          </View>

          {/* SUBMIT */}
          <TouchableOpacity
            onPress={createDeal}
            disabled={loading}
            activeOpacity={0.85}
            style={[
              styles.submitButton,
              loading && styles.submitDisabled,
            ]}
          >
            {loading ? (
              <>
                <ActivityIndicator color="#10233E" />
                <Text style={styles.submitText}>Creating Your Deal...</Text>
              </>
            ) : (
              <>
                <Text style={styles.submitIcon}>🔥</Text>

                <View style={{ flex: 1 }}>
                  <Text style={styles.submitText}>Create Farm Deal</Text>
                  <Text style={styles.submitSubtext}>
                    Publish your special offer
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
  introCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    marginBottom: 18,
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
  previewCard: {
    backgroundColor: "#0B203B",
    borderRadius: 20,
    padding: 18,
    marginBottom: 25,
  },
  previewTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  previewBadge: {
    backgroundColor: "rgba(214,173,85,0.15)",
    borderWidth: 1,
    borderColor: "rgba(214,173,85,0.3)",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  previewBadgeText: {
    color: "#F2CD79",
    fontSize: 9,
    fontWeight: "900",
  },
  discountBadge: {
    backgroundColor: "#D6AD55",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
  },
  discountBadgeText: {
    color: "#10233E",
    fontSize: 11,
    fontWeight: "900",
  },
  previewTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 17,
  },
  previewDescription: {
    color: "#C1CBD9",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 7,
  },
  previewPriceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
  },
  previewOldPriceLabel: {
    color: "#AEBAC9",
    fontSize: 9,
    fontWeight: "800",
  },
  previewOldPrice: {
    color: "#C1CBD9",
    fontSize: 15,
    fontWeight: "700",
    textDecorationLine: "line-through",
    marginTop: 5,
  },
  previewPriceRight: {
    alignItems: "flex-end",
  },
  previewDealLabel: {
    color: "#F2CD79",
    fontSize: 9,
    fontWeight: "900",
  },
  previewDealPrice: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "900",
    marginTop: 3,
  },
  savingsBanner: {
    backgroundColor: "rgba(214,173,85,0.13)",
    borderRadius: 10,
    padding: 10,
    marginTop: 17,
  },
  savingsText: {
    color: "#F2CD79",
    fontSize: 11,
    textAlign: "center",
    fontWeight: "900",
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
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 9,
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
  descriptionInput: {
    minHeight: 110,
    paddingTop: 14,
  },
  characterCount: {
    color: "#94A3B8",
    fontSize: 10,
    textAlign: "right",
    marginTop: -12,
    marginBottom: 5,
  },
  discountCard: {
    backgroundColor: "#FFF8E9",
    borderWidth: 1,
    borderColor: "#F0DDAF",
    borderRadius: 14,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginTop: 2,
  },
  discountIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#F8EBCB",
    alignItems: "center",
    justifyContent: "center",
  },
  discountCaption: {
    color: "#8C6B2E",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  discountValue: {
    color: "#102947",
    fontSize: 17,
    fontWeight: "900",
    marginTop: 4,
  },
  discountSavings: {
    alignItems: "flex-end",
  },
  discountSavingsText: {
    color: "#8C6B2E",
    fontSize: 13,
    fontWeight: "900",
  },
  discountSavingsLabel: {
    color: "#9A845D",
    fontSize: 9,
    marginTop: 3,
  },
  durationRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 20,
  },
  durationButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 11,
    paddingVertical: 12,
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
  expiryNotice: {
    backgroundColor: "#F0F5FC",
    borderRadius: 12,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  expiryIcon: {
    fontSize: 17,
  },
  expiryText: {
    color: "#52647B",
    fontSize: 11,
    lineHeight: 17,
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
  },
  submitText: {
    color: "#10233E",
    fontSize: 14,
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