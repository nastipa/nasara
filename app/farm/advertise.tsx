import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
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

const uploadFile = async (uri: string): Promise<string> => {
  const formData = new FormData();

  const extension = uri.split(".").pop()?.split("?")[0] || "jpg";
  const mimeType =
    extension.toLowerCase() === "png"
      ? "image/png"
      : extension.toLowerCase() === "webp"
      ? "image/webp"
      : "image/jpeg";

  formData.append(
    "file",
    {
      uri,
      name: `farm-ad.${extension}`,
      type: mimeType,
    } as any
  );

  const res = await fetch(`${API_URL}/upload`, {
    method: "POST",
    body: formData,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.url) {
    throw new Error(data.error || "Banner image upload failed.");
  }

  return data.url;
};

export default function FarmAdvertiseScreen() {
  const router = useRouter();

  const [farmId, setFarmId] = useState<number | null>(null);
  const [userId, setUserId] = useState("");
  const [title, setTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [days, setDays] = useState("1");
  const [reference, setReference] = useState("");
  const [bannerUri, setBannerUri] = useState<string | null>(null);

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
          "Please log in to advertise your farm.",
          "error",
          () => router.back()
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

      if (data) {
        setFarmId(data.id);
      } else {
        showMessage(
          "Farm Not Found",
          "Create your farm profile before submitting an advertisement.",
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

  const pickBanner = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        showMessage(
          "Permission Required",
          "Please allow photo library access to select your advertisement banner.",
          "info"
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 0.85,
        allowsEditing: true,
        aspect: [16, 9],
      });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setBannerUri(result.assets[0].uri);
      }
    } catch (error: any) {
      showMessage(
        "Image Error",
        error.message || "Could not select your banner image.",
        "error"
      );
    }
  };

  const submit = async () => {
    if (loading) return;

    if (!farmId || !userId) {
      showMessage(
        "Farm Not Found",
        "Your farm profile could not be found. Please try again.",
        "error"
      );
      return;
    }

    if (!title.trim()) {
      showMessage(
        "Advertisement Title",
        "Enter a title for your advertisement.",
        "info"
      );
      return;
    }

    if (!phone.trim()) {
      showMessage(
        "Phone Number Required",
        "Enter a contact phone number for interested customers.",
        "info"
      );
      return;
    }

    if (!reference.trim()) {
      showMessage(
        "Payment Reference",
        "Enter your MTN MoMo transaction reference.",
        "info"
      );
      return;
    }

    if (!bannerUri) {
      showMessage(
        "Banner Required",
        "Please select an image for your advertisement.",
        "info"
      );
      return;
    }

    const numberOfDays = Number(days);

    if (!Number.isInteger(numberOfDays) || numberOfDays < 1) {
      showMessage(
        "Invalid Duration",
        "Enter a valid advertising duration of at least one day.",
        "error"
      );
      return;
    }

    if (!Number.isFinite(numberOfDays * PRICE_PER_DAY)) {
      showMessage("Invalid Amount", "Please check the advertising duration.", "error");
      return;
    }

    try {
      setLoading(true);

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error(
          "Your login session has expired. Please log in again."
        );
      }

      // Upload advertisement banner.
      const bannerUrl = await uploadFile(bannerUri);

      const total = numberOfDays * PRICE_PER_DAY;

      // Save advertisement request.
      const { data: adRequest, error: requestError } =
        await (supabase as any)
          .from("farm_ad_requests")
          .insert({
            farm_id: farmId,
            user_id: userId,
            title: title.trim(),
            phone: phone.trim(),
            days: numberOfDays,
            amount: total,
            momo_reference: reference.trim(),
            banner_url: bannerUrl,
            status: "pending",
          })
          .select("id")
          .single();

      if (requestError) throw requestError;

      // Notify Nasara administrators.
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
              type: "farm_ad_request",
              ref_id: adRequest.id,
            }),
          }
        );

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          console.log("FARM AD NOTIFICATION ERROR:", result);
        } else {
          notificationSent = true;
        }
      } catch (notificationError) {
        console.log("FARM AD NOTIFICATION ERROR:", notificationError);
      }

      if (notificationSent) {
        showMessage(
          "Advertisement Submitted!",
          "Your farm advertisement has been saved successfully. Nasara administrators have been notified to verify your MoMo payment. Your banner will be reviewed before publication.",
          "success",
          () => router.back()
        );
      } else {
        showMessage(
          "Advertisement Saved",
          "Your advertisement request has been saved and is awaiting payment verification. However, the admin notification could not be sent. Your request is still recorded.",
          "info",
          () => router.back()
        );
      }
    } catch (error: any) {
      console.log("FARM AD SUBMISSION ERROR:", error);

      showMessage(
        "Submission Failed",
        error.message || "Could not submit your advertisement. Please try again.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  const parsedDays = Number(days);
  const total =
    Number.isInteger(parsedDays) && parsedDays > 0
      ? parsedDays * PRICE_PER_DAY
      : 0;

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor="#071629" />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          disabled={loading}
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerText}>
          <Text style={styles.headerEyebrow}>NASARA FARM</Text>
          <Text style={styles.headerTitle}>Promote Your Farm</Text>
          <Text style={styles.headerSubtitle}>
            Reach more customers and grow your business
          </Text>
        </View>

        <View style={styles.headerIcon}>
          <Text style={styles.headerIconText}>📢</Text>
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
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.introCard}>
              <View style={styles.introIcon}>
                <Text style={{ fontSize: 27 }}>🚀</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.introTitle}>
                  Give Your Farm More Visibility
                </Text>
                <Text style={styles.introText}>
                  Advertise your farm, products or services to people
                  discovering opportunities on Nasara.
                </Text>
              </View>
            </View>

            <View style={styles.priceCard}>
              <View style={styles.priceTop}>
                <View>
                  <Text style={styles.priceLabel}>ADVERTISING RATE</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceAmount}>GH₵30</Text>
                    <Text style={styles.pricePer}>/ day</Text>
                  </View>
                </View>

                <View style={styles.priceBadge}>
                  <Text style={styles.priceBadgeText}>FARM PROMOTION</Text>
                </View>
              </View>

              <View style={styles.priceDivider} />

              <Text style={styles.paymentHeading}>PAYMENT DETAILS</Text>

              <View style={styles.paymentRow}>
                <View style={styles.paymentIcon}>
                  <Text style={{ fontSize: 18 }}>📱</Text>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.paymentLabel}>MTN Mobile Money</Text>
                  <Text style={styles.paymentNumber}>0539703374</Text>
                  <Text style={styles.paymentName}>Nasara App</Text>
                </View>

                <View style={styles.verifiedPill}>
                  <Text style={styles.verifiedText}>MoMo</Text>
                </View>
              </View>

              <Text style={styles.paymentNote}>
                Pay the total advertising fee to the number above before
                submitting your payment reference.
              </Text>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionNumber}>01</Text>
              <View>
                <Text style={styles.sectionTitle}>Advertisement Details</Text>
                <Text style={styles.sectionSubtitle}>
                  Tell customers what you want to promote
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>Advertisement Title *</Text>
              <TextInput
                placeholder="e.g. Quality Maize Available for Sale"
                placeholderTextColor="#9CA3AF"
                value={title}
                onChangeText={setTitle}
                editable={!loading}
                style={styles.input}
                maxLength={100}
              />

              <Text style={styles.inputLabel}>Contact Phone Number *</Text>
              <TextInput
                placeholder="Enter your contact number"
                placeholderTextColor="#9CA3AF"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                editable={!loading}
                style={styles.input}
              />

              <Text style={styles.inputLabel}>Advertising Duration *</Text>
              <View style={styles.durationRow}>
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

              <Text style={styles.inputLabel}>Or enter number of days</Text>
              <TextInput
                placeholder="Number of days"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
                value={days}
                onChangeText={setDays}
                editable={!loading}
                style={styles.input}
              />

              <View style={styles.totalCard}>
                <View>
                  <Text style={styles.totalCaption}>TOTAL ADVERTISING FEE</Text>
                  <Text style={styles.totalDescription}>
                    GH₵30 × {Number.isInteger(parsedDays) && parsedDays > 0 ? parsedDays : 0} days
                  </Text>
                </View>
                <Text style={styles.totalAmount}>
                  GH₵{total.toLocaleString("en-GH")}
                </Text>
              </View>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionNumber}>02</Text>
              <View>
                <Text style={styles.sectionTitle}>Advertisement Banner</Text>
                <Text style={styles.sectionSubtitle}>
                  Choose an attractive image for your advert
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <TouchableOpacity
                onPress={pickBanner}
                disabled={loading}
                activeOpacity={0.85}
                style={[
                  styles.uploadArea,
                  bannerUri && styles.uploadAreaSelected,
                ]}
              >
                {bannerUri ? (
                  <Image
                    source={{ uri: bannerUri }}
                    style={styles.bannerPreview}
                    contentFit="cover"
                  />
                ) : (
                  <>
                    <View style={styles.uploadIcon}>
                      <Text style={{ fontSize: 27 }}>🖼️</Text>
                    </View>
                    <Text style={styles.uploadTitle}>Upload Banner Image</Text>
                    <Text style={styles.uploadDescription}>
                      Select a clear, attractive image from your gallery
                    </Text>
                    <View style={styles.uploadButton}>
                      <Text style={styles.uploadButtonText}>Choose Image</Text>
                    </View>
                  </>
                )}
              </TouchableOpacity>

              {bannerUri && (
                <TouchableOpacity
                  onPress={pickBanner}
                  disabled={loading}
                  style={styles.changeImageButton}
                >
                  <Text style={styles.changeImageText}>
                    ↻ Change Banner Image
                  </Text>
                </TouchableOpacity>
              )}

              <Text style={styles.imageHint}>
                Recommended: Landscape image with a clear view of your
                farm, products or services.
              </Text>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionNumber}>03</Text>
              <View>
                <Text style={styles.sectionTitle}>Payment Confirmation</Text>
                <Text style={styles.sectionSubtitle}>
                  Enter your MoMo transaction reference
                </Text>
              </View>
            </View>

            <View style={styles.formCard}>
              <Text style={styles.inputLabel}>MoMo Transaction Reference *</Text>
              <TextInput
                placeholder="Enter your payment reference"
                placeholderTextColor="#9CA3AF"
                value={reference}
                onChangeText={setReference}
                editable={!loading}
                style={styles.input}
                autoCapitalize="characters"
              />

              <View style={styles.noticeCard}>
                <Text style={styles.noticeIcon}>ℹ️</Text>
                <Text style={styles.noticeText}>
                  Your advertisement will remain pending until Nasara
                  administrators verify your payment. Submission does not
                  mean the advertisement is already published.
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={submit}
              disabled={loading || farmLoading}
              activeOpacity={0.85}
              style={[
                styles.submitButton,
                (loading || farmLoading) && styles.submitDisabled,
              ]}
            >
              {loading ? (
                <>
                  <ActivityIndicator color="#071629" />
                  <Text style={styles.submitText}>Submitting Advertisement...</Text>
                </>
              ) : (
                <>
                  <Text style={styles.submitIcon}>✓</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.submitText}>
                      I've Paid — Submit for Verification
                    </Text>
                    <Text style={styles.submitSubtext}>
                      Total payment: GH₵{total.toLocaleString("en-GH")}
                    </Text>
                  </View>
                  <Text style={styles.submitArrow}>›</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.footerText}>
              Powered by Nasara · Helping Ghanaian farms reach more customers
            </Text>
          </ScrollView>
        </KeyboardAvoidingView>
      )}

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
              style={styles.messageButton}
              activeOpacity={0.85}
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
  headerIconText: {
    fontSize: 22,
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
  priceCard: {
    backgroundColor: "#0B203B",
    borderRadius: 20,
    padding: 19,
    marginBottom: 25,
  },
  priceTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
    fontSize: 32,
    fontWeight: "900",
  },
  pricePer: {
    color: "#FFFFFF",
    fontSize: 13,
    marginLeft: 5,
  },
  priceBadge: {
    backgroundColor: "rgba(214,173,85,0.15)",
    borderWidth: 1,
    borderColor: "rgba(214,173,85,0.35)",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  priceBadgeText: {
    color: "#F2CD79",
    fontSize: 9,
    fontWeight: "900",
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
  verifiedPill: {
    backgroundColor: "rgba(214,173,85,0.15)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  verifiedText: {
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
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 8,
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
  durationRow: {
    flexDirection: "row",
    gap: 7,
    marginBottom: 17,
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
    marginTop: 1,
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
  uploadArea: {
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#C8D2DF",
    backgroundColor: "#F8FAFC",
    borderRadius: 15,
    minHeight: 205,
    alignItems: "center",
    justifyContent: "center",
    padding: 15,
    overflow: "hidden",
  },
  uploadAreaSelected: {
    borderStyle: "solid",
    borderColor: "#D6AD55",
    padding: 0,
  },
  uploadIcon: {
    width: 55,
    height: 55,
    borderRadius: 17,
    backgroundColor: "#FFF4D9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  uploadTitle: {
    color: "#10233E",
    fontWeight: "900",
    fontSize: 14,
  },
  uploadDescription: {
    color: "#8491A3",
    fontSize: 11,
    textAlign: "center",
    marginTop: 7,
    lineHeight: 17,
  },
  uploadButton: {
    backgroundColor: "#102947",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 14,
  },
  uploadButtonText: {
    color: "#F2CD79",
    fontWeight: "900",
    fontSize: 11,
  },
  bannerPreview: {
    width: "100%",
    height: 205,
  },
  changeImageButton: {
    alignSelf: "center",
    paddingVertical: 12,
  },
  changeImageText: {
    color: "#9A742F",
    fontSize: 12,
    fontWeight: "900",
  },
  imageHint: {
    color: "#8491A3",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 11,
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