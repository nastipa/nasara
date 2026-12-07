import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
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

// =====================================================
// NASARA FARM SERVICES
// Modern farm services and equipment rental listings
// =====================================================

const NAVY = "#101B35";
const NAVY_LIGHT = "#1C2B4A";
const GOLD = "#D9A441";
const GOLD_LIGHT = "#FFF4D9";
const WHITE = "#FFFFFF";
const BACKGROUND = "#F4F6FA";
const MUTED = "#64748B";
const BORDER = "#E2E8F0";
const GREEN = "#16845B";

const SERVICE_GROUPS = [
  {
    title: "Machinery & Equipment Rental",
    icon: "🚜",
    categories: [
      "Tractor Rental",
      "Harvester Rental",
      "Sprayer Rental",
      "Water Pump Rental",
      "Plough Rental",
      "Generator Rental",
      "Planter Rental",
      "Thresher Rental",
      "Power Tiller Rental",
      "Sheller Rental",
      "Irrigation Equipment Rental",
      "Farm Trailer Rental",
    ],
  },
  {
    title: "Farm Operations",
    icon: "🌾",
    categories: [
      "Tractor Ploughing",
      "Land Preparation",
      "Planting Service",
      "Harvesting",
      "Threshing",
      "Shelling",
      "Crop Spraying",
      "Weeding Service",
      "Pruning Service",
      "Post-Harvest Handling",
      "Land Clearing",
      "Farm Labour",
    ],
  },
  {
    title: "Livestock & Veterinary",
    icon: "🐄",
    categories: [
      "Veterinary Service",
      "Animal Vaccination",
      "Animal Treatment",
      "Artificial Insemination",
      "Livestock Breeding",
      "Animal Health Consultation",
      "Poultry Management",
      "Livestock Management",
      "Animal Nutrition Advice",
    ],
  },
  {
    title: "Irrigation & Water",
    icon: "💧",
    categories: [
      "Irrigation Installation",
      "Irrigation Maintenance",
      "Borehole Services",
      "Water Pump Installation",
      "Water Pump Repairs",
      "Drip Irrigation Setup",
      "Farm Water Supply",
    ],
  },
  {
    title: "Transport & Logistics",
    icon: "🚚",
    categories: [
      "Transportation",
      "Produce Delivery",
      "Farm Machinery Transportation",
      "Livestock Transportation",
      "Farm Logistics",
      "Produce Collection",
    ],
  },
  {
    title: "Professional Farm Services",
    icon: "👨‍🌾",
    categories: [
      "Farm Consultancy",
      "Agricultural Extension Service",
      "Soil Testing",
      "Soil Analysis",
      "Farm Planning",
      "Farm Business Advisory",
      "Crop Disease Diagnosis",
      "Pest Management",
      "Agricultural Training",
      "Farm Record Management",
      "Farm Setup",
      "Greenhouse Installation",
    ],
  },
  {
    title: "Processing & Other Services",
    icon: "🏭",
    categories: [
      "Cassava Processing",
      "Maize Milling",
      "Rice Milling",
      "Shea Processing",
      "Oil Processing",
      "Food Processing",
      "Cold Storage Service",
      "Warehouse Service",
      "Packaging Service",
      "Other Farm Service",
    ],
  },
];

const SERVICE_CATEGORIES = SERVICE_GROUPS.flatMap(
  (group) => group.categories
);

const RENTAL_SERVICES = [
  "Tractor Rental",
  "Harvester Rental",
  "Sprayer Rental",
  "Water Pump Rental",
  "Plough Rental",
  "Generator Rental",
  "Planter Rental",
  "Thresher Rental",
  "Power Tiller Rental",
  "Sheller Rental",
  "Irrigation Equipment Rental",
  "Farm Trailer Rental",
];

const RENTAL_PERIODS = [
  "Per Hour",
  "Per Day",
  "Per Week",
  "Per Month",
];

type MessageType = "success" | "error" | "info";

type MessageState = {
  visible: boolean;
  title: string;
  message: string;
  type: MessageType;
};

const initialMessage: MessageState = {
  visible: false,
  title: "",
  message: "",
  type: "info",
};

// =====================================================
// CUSTOM SHOW MESSAGE
// =====================================================

function MessageDialog({
  message,
  onClose,
}: {
  message: MessageState;
  onClose: () => void;
}) {
  const accent =
    message.type === "success"
      ? GREEN
      : message.type === "error"
        ? "#DC4444"
        : GOLD;

  const icon =
    message.type === "success"
      ? "✓"
      : message.type === "error"
        ? "!"
        : "ℹ️";

  return (
    <Modal
      transparent
      visible={message.visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.messageCard}>
          <View
            style={[
              styles.messageIcon,
              { backgroundColor: `${accent}18` },
            ]}
          >
            <Text
              style={[
                styles.messageIconText,
                { color: accent },
              ]}
            >
              {icon}
            </Text>
          </View>

          <Text style={styles.messageTitle}>
            {message.title}
          </Text>

          <Text style={styles.messageText}>
            {message.message}
          </Text>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onClose}
            style={[
              styles.messageButton,
              { backgroundColor: NAVY },
            ]}
          >
            <Text style={styles.messageButtonText}>
              Continue
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// =====================================================
// FILE UPLOAD
// =====================================================

const uploadFile = async (
  uri: string
): Promise<string> => {
  const formData = new FormData();

  if (Platform.OS === "web") {
    const response = await fetch(uri);

    if (!response.ok) {
      throw new Error("Unable to read selected media.");
    }

    const blob = await response.blob();

    const extension =
      blob.type.includes("video") ? "mp4" : "jpg";

    formData.append(
      "file",
      blob,
      `farm-service-${Date.now()}.${extension}`
    );
  } else {
    const isVideo =
      uri.toLowerCase().includes(".mp4") ||
      uri.toLowerCase().includes(".mov") ||
      uri.toLowerCase().includes(".m4v");

    formData.append(
      "file",
      {
        uri,
        name: `farm-service-${Date.now()}.${
          isVideo ? "mp4" : "jpg"
        }`,
        type: isVideo ? "video/mp4" : "image/jpeg",
      } as any
    );
  }

  const upload = await fetch(
    "https://nasara-upload-server.onrender.com/upload",
    {
      method: "POST",
      body: formData,
    }
  );

  if (!upload.ok) {
    throw new Error("Media upload failed. Please try again.");
  }

  const data = await upload.json();

  if (!data?.url) {
    throw new Error("The upload server did not return a media URL.");
  }

  return data.url;
};

// =====================================================
// MAIN SCREEN
// =====================================================

export default function CreateServiceScreen() {
  const [farmId, setFarmId] = useState<number | null>(null);
  const [userId, setUserId] = useState("");

  const [loadingFarm, setLoadingFarm] = useState(true);
  const [saving, setSaving] = useState(false);

  const [serviceName, setServiceName] = useState("");
  const [serviceCategory, setServiceCategory] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");

  const [rentalPeriod, setRentalPeriod] = useState("Per Day");

  const [images, setImages] = useState<string[]>([]);
  const [videoUri, setVideoUri] = useState("");

  const [message, setMessage] =
    useState<MessageState>(initialMessage);

  const isRental = RENTAL_SERVICES.includes(serviceCategory);

  const showMessage = (
    title: string,
    text: string,
    type: MessageType = "info"
  ) => {
    setMessage({
      visible: true,
      title,
      message: text,
      type,
    });
  };

  const closeMessage = () => {
    setMessage(initialMessage);
  };

  // ===================================================
  // LOAD FARM ACCOUNT
  // ===================================================

  useEffect(() => {
    loadFarm();
  }, []);

  const loadFarm = async () => {
    try {
      setLoadingFarm(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        showMessage(
          "Login Required",
          "Please log in to create a farm service.",
          "info"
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
          "Farm Profile Required",
          "Create your farm profile before publishing a service.",
          "info"
        );

        return;
      }

      setFarmId(data.id);
    } catch (error: any) {
      console.log("LOAD FARM ERROR:", error);

      showMessage(
        "Unable to Load Farm",
        error?.message || "Please try again.",
        "error"
      );
    } finally {
      setLoadingFarm(false);
    }
  };

  // ===================================================
  // SELECT MEDIA
  // ===================================================

  const pickMedia = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        showMessage(
          "Permission Required",
          "Allow Nasara to access your photo library to add service images or videos.",
          "info"
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.All,
          allowsMultipleSelection: true,
          selectionLimit: 6,
          quality: 0.75,
          videoMaxDuration: 120,
        });

      if (result.canceled || !result.assets?.length) {
        return;
      }

      const video = result.assets.find(
        (asset) => asset.type === "video"
      );

      if (video) {
        setVideoUri(video.uri);
        setImages([]);
        return;
      }

      const selectedImages = result.assets
        .filter((asset) => asset.type === "image")
        .map((asset) => asset.uri)
        .slice(0, 6);

      if (!selectedImages.length) {
        showMessage(
          "No Images Selected",
          "Please select an image or video.",
          "info"
        );
        return;
      }

      setVideoUri("");
      setImages(selectedImages);
    } catch (error: any) {
      console.log("PICK MEDIA ERROR:", error);

      showMessage(
        "Media Selection Failed",
        error?.message || "Unable to select media.",
        "error"
      );
    }
  };

  const removeImage = (index: number) => {
    setImages((previous) =>
      previous.filter((_, i) => i !== index)
    );
  };

  const removeVideo = () => {
    setVideoUri("");
  };

  // ===================================================
  // SELECT CATEGORY
  // ===================================================

  const selectCategory = (category: string) => {
    setServiceCategory(category);

    if (RENTAL_SERVICES.includes(category)) {
      setServiceName(category);
    } else if (RENTAL_SERVICES.includes(serviceCategory)) {
      setServiceName("");
    }
  };

  // ===================================================
  // SAVE SERVICE
  // ===================================================

  const saveService = async () => {
    if (saving) return;

    if (!farmId || !userId) {
      showMessage(
        "Farm Not Found",
        "Your farm profile could not be found. Please create or check your farm profile.",
        "error"
      );
      return;
    }

    if (!serviceCategory) {
      showMessage(
        "Select a Category",
        "Choose the category that best describes your service.",
        "info"
      );
      return;
    }

    if (!serviceName.trim()) {
      showMessage(
        "Service Name Required",
        "Enter the name of the service you want to offer.",
        "info"
      );
      return;
    }

    if (price.trim() && (
      !Number.isFinite(Number(price)) ||
      Number(price) < 0
    )) {
      showMessage(
        "Invalid Price",
        "Enter a valid non-negative service price.",
        "error"
      );
      return;
    }

    if (isRental && !price.trim()) {
      showMessage(
        "Rental Price Required",
        "Enter the rental price for this equipment or machinery.",
        "info"
      );
      return;
    }

    try {
      setSaving(true);

      // Upload selected video
      let uploadedVideo: string | null = null;

      if (videoUri) {
        uploadedVideo = await uploadFile(videoUri);
      }

      // Upload selected images
      const uploadedImages = await Promise.all(
        images.map((imageUri) => uploadFile(imageUri))
      );

      const servicePrice = Number(price || 0);

      const { error } = await (supabase as any)
        .from("farm_stocks")
        .insert({
          farm_id: farmId,
          user_id: userId,

          listing_type: "service",

          category: serviceCategory,
          product_name: serviceName.trim(),
          description: description.trim(),

          quantity: 0,
          unit: "Service",

          price: servicePrice,

          is_rental: isRental,
          rental_price: isRental ? servicePrice : null,
          rental_period: isRental ? rentalPeriod : null,

          image_url: uploadedImages[0] || null,
          images: uploadedImages,

          video_url: uploadedVideo,
        });

      if (error) {
        console.log("SERVICE DATABASE ERROR:", error);
        throw error;
      }

      // Reset form after successful creation
      setServiceName("");
      setServiceCategory("");
      setDescription("");
      setPrice("");
      setRentalPeriod("Per Day");
      setImages([]);
      setVideoUri("");

      showMessage(
        "Service Published Successfully!",
        "Your farm service is now listed on Nasara. Customers can discover your service through the farm marketplace.",
        "success"
      );
    } catch (error: any) {
      console.log("CREATE SERVICE ERROR:", error);

      showMessage(
        "Service Creation Failed",
        error?.message ||
          "Something went wrong while creating your service. Please try again.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  // ===================================================
  // LOADING SCREEN
  // ===================================================

  if (loadingFarm) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={NAVY}
        />

        <View style={styles.loadingLogo}>
          <Text style={styles.loadingLogoText}>N</Text>
        </View>

        <ActivityIndicator
          size="large"
          color={GOLD}
          style={{ marginTop: 22 }}
        />

        <Text style={styles.loadingTitle}>
          Preparing Your Farm
        </Text>

        <Text style={styles.loadingSubtitle}>
          Loading your service workspace...
        </Text>

        <MessageDialog
          message={message}
          onClose={closeMessage}
        />
      </View>
    );
  }

  // ===================================================
  // MAIN UI
  // ===================================================

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={NAVY}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>N</Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.brandName}>NASARA FARM</Text>
              <Text style={styles.brandSubtitle}>
                SERVICES MARKETPLACE
              </Text>
            </View>

            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>
                SELL
              </Text>
            </View>
          </View>

          <Text style={styles.headerTitle}>
            Create a Farm Service
          </Text>

          <Text style={styles.headerDescription}>
            Offer agricultural services, equipment rental and professional support to farmers and businesses.
          </Text>

          <View style={styles.headerFeatures}>
            <View style={styles.headerFeature}>
              <Text style={styles.featureIcon}>🌾</Text>
              <Text style={styles.featureText}>Get Discovered</Text>
            </View>

            <View style={styles.headerFeature}>
              <Text style={styles.featureIcon}>🤝</Text>
              <Text style={styles.featureText}>Find Customers</Text>
            </View>
          </View>
        </View>

        {/* FORM INTRO */}
        <View style={styles.sectionIntro}>
          <View>
            <Text style={styles.sectionTitle}>
              Service Details
            </Text>
            <Text style={styles.sectionSubtitle}>
              Tell customers what you offer
            </Text>
          </View>

          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>
              NEW LISTING
            </Text>
          </View>
        </View>

        {/* CATEGORY */}
        <View style={styles.card}>
          <View style={styles.fieldHeading}>
            <Text style={styles.fieldTitle}>
              Service Category
            </Text>
            <Text style={styles.required}>Required</Text>
          </View>

          <Text style={styles.helperText}>
            Select the type of service you provide.
          </Text>

          {SERVICE_GROUPS.map((group) => (
            <View
              key={group.title}
              style={styles.categoryGroup}
            >
              <View style={styles.categoryGroupHeading}>
                <Text style={styles.categoryGroupIcon}>
                  {group.icon}
                </Text>

                <Text style={styles.categoryGroupTitle}>
                  {group.title}
                </Text>
              </View>

              <View style={styles.categoryGrid}>
                {group.categories.map((item) => {
                  const selected =
                    serviceCategory === item;

                  return (
                    <TouchableOpacity
                      key={item}
                      activeOpacity={0.8}
                      onPress={() => selectCategory(item)}
                      style={[
                        styles.categoryChip,
                        selected && styles.categoryChipSelected,
                      ]}
                    >
                      {selected && (
                        <Text style={styles.categoryCheck}>
                          ✓
                        </Text>
                      )}

                      <Text
                        style={[
                          styles.categoryText,
                          selected && styles.categoryTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))}
        </View>

        {/* SERVICE NAME */}
        <View style={styles.card}>
          <Text style={styles.fieldTitle}>
            Service Name
          </Text>

          <Text style={styles.helperText}>
            Give your service a clear name customers can understand.
          </Text>

          <TextInput
            placeholder="e.g. Tractor Ploughing Service"
            placeholderTextColor="#94A3B8"
            value={serviceName}
            onChangeText={setServiceName}
            style={styles.input}
            maxLength={100}
          />

          <Text style={styles.characterCount}>
            {serviceName.length}/100
          </Text>

          <View style={styles.divider} />

          {/* DESCRIPTION */}
          <Text style={styles.fieldTitle}>
            Service Description
          </Text>

          <Text style={styles.helperText}>
            Explain what customers can expect from your service.
          </Text>

          <TextInput
            placeholder="Describe your service, coverage area, equipment available, experience or other useful details..."
            placeholderTextColor="#94A3B8"
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
            maxLength={1500}
            style={[
              styles.input,
              styles.descriptionInput,
            ]}
          />

          <Text style={styles.characterCount}>
            {description.length}/1500
          </Text>
        </View>

        {/* PRICING */}
        <View style={styles.card}>
          <View style={styles.fieldHeading}>
            <Text style={styles.fieldTitle}>
              Service Pricing
            </Text>

            <View style={styles.optionalBadge}>
              <Text style={styles.optionalText}>
                GHS
              </Text>
            </View>
          </View>

          <Text style={styles.helperText}>
            Enter the amount you charge for this service.
          </Text>

          <View style={styles.priceInputContainer}>
            <View style={styles.currencyBox}>
              <Text style={styles.currencyText}>GH₵</Text>
            </View>

            <TextInput
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              value={price}
              onChangeText={setPrice}
              keyboardType="decimal-pad"
              style={styles.priceInput}
            />
          </View>

          {isRental && (
            <View style={styles.rentalPanel}>
              <View style={styles.rentalHeading}>
                <Text style={styles.rentalIcon}>🚜</Text>

                <View style={{ flex: 1 }}>
                  <Text style={styles.rentalTitle}>
                    Equipment Rental
                  </Text>

                  <Text style={styles.rentalSubtitle}>
                    Choose how the rental is charged.
                  </Text>
                </View>
              </View>

              <Text style={styles.fieldTitle}>
                Rental Period
              </Text>

              <View style={styles.rentalPeriodGrid}>
                {RENTAL_PERIODS.map((item) => {
                  const selected = rentalPeriod === item;

                  return (
                    <TouchableOpacity
                      key={item}
                      activeOpacity={0.8}
                      onPress={() => setRentalPeriod(item)}
                      style={[
                        styles.rentalPeriodChip,
                        selected && styles.rentalPeriodSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.rentalPeriodText,
                          selected && styles.rentalPeriodTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.rentalNote}>
                The price you entered will be associated with the selected rental period.
              </Text>
            </View>
          )}
        </View>

        {/* MEDIA */}
        <View style={styles.card}>
          <View style={styles.fieldHeading}>
            <Text style={styles.fieldTitle}>
              Service Photos & Video
            </Text>

            <Text style={styles.optionalLabel}>
              Optional
            </Text>
          </View>

          <Text style={styles.helperText}>
            Add photos or a video to help customers understand your service.
          </Text>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={pickMedia}
            style={styles.mediaPicker}
          >
            <View style={styles.mediaPickerIcon}>
              <Text style={styles.mediaPickerEmoji}>
                📸
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.mediaPickerTitle}>
                Add Photos or Video
              </Text>

              <Text style={styles.mediaPickerSubtitle}>
                Select up to 6 photos or one video
              </Text>
            </View>

            <Text style={styles.mediaPickerArrow}>＋</Text>
          </TouchableOpacity>

          {/* IMAGE PREVIEWS */}
          {images.length > 0 && (
            <View style={styles.previewSection}>
              <Text style={styles.previewHeading}>
                Selected Photos ({images.length})
              </Text>

              <View style={styles.imageGrid}>
                {images.map((uri, index) => (
                  <View
                    key={`${uri}-${index}`}
                    style={styles.imagePreview}
                  >
                    <Image
                      source={{ uri }}
                      style={styles.previewImage}
                    />

                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => removeImage(index)}
                      style={styles.removeMediaButton}
                    >
                      <Text style={styles.removeMediaText}>
                        ×
                      </Text>
                    </TouchableOpacity>

                    {index === 0 && (
                      <View style={styles.coverLabel}>
                        <Text style={styles.coverLabelText}>
                          COVER
                        </Text>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* VIDEO PREVIEW */}
          {videoUri ? (
            <View style={styles.videoPreview}>
              <View style={styles.videoIcon}>
                <Text style={{ fontSize: 25 }}>🎥</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.videoTitle}>
                  Service Video Selected
                </Text>

                <Text style={styles.videoSubtitle}>
                  Your video will be uploaded with this listing.
                </Text>
              </View>

              <TouchableOpacity
                onPress={removeVideo}
                style={styles.removeVideoButton}
              >
                <Text style={styles.removeVideoText}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* PUBLISH INFORMATION */}
        <View style={styles.publishInfo}>
          <Text style={styles.publishIcon}>💡</Text>

          <View style={{ flex: 1 }}>
            <Text style={styles.publishTitle}>
              Help Customers Find You
            </Text>

            <Text style={styles.publishText}>
              Use an accurate category, clear description and genuine service photos. This helps customers understand your offer before contacting you.
            </Text>
          </View>
        </View>

        {/* SUBMIT */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={saveService}
          disabled={saving || !farmId}
          style={[
            styles.submitButton,
            (saving || !farmId) && styles.submitButtonDisabled,
          ]}
        >
          {saving ? (
            <ActivityIndicator
              color={WHITE}
              size="small"
            />
          ) : (
            <Text style={styles.submitIcon}>✦</Text>
          )}

          <Text style={styles.submitButtonText}>
            {saving ? "Publishing Service..." : "Publish Farm Service"}
          </Text>
        </TouchableOpacity>

        <Text style={styles.footerText}>
          Powered by Nasara • Africa's Digital Business Ecosystem
        </Text>

        <View style={{ height: 35 }} />
      </ScrollView>

      <MessageDialog
        message={message}
        onClose={closeMessage}
      />
    </KeyboardAvoidingView>
  );
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  scrollContent: {
    paddingBottom: 20,
  },

  loadingScreen: {
    flex: 1,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingLogo: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: GOLD,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingLogoText: {
    color: NAVY,
    fontSize: 34,
    fontWeight: "900",
  },

  loadingTitle: {
    color: WHITE,
    fontSize: 19,
    fontWeight: "800",
    marginTop: 25,
  },

  loadingSubtitle: {
    color: "#B8C4D8",
    fontSize: 13,
    marginTop: 7,
  },

  header: {
    backgroundColor: NAVY,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 24 : 20,
    paddingBottom: 27,
    borderBottomLeftRadius: 27,
    borderBottomRightRadius: 27,
  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 28,
  },

  brandIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: GOLD,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  brandIconText: {
    color: NAVY,
    fontSize: 25,
    fontWeight: "900",
  },

  brandName: {
    color: WHITE,
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 1.5,
  },

  brandSubtitle: {
    color: "#B9C5D8",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 2,
    marginTop: 3,
  },

  headerBadge: {
    backgroundColor: "rgba(217,164,65,0.16)",
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },

  headerBadgeText: {
    color: GOLD,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },

  headerTitle: {
    color: WHITE,
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: -0.6,
  },

  headerDescription: {
    color: "#C5D0E0",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 10,
    maxWidth: 340,
  },

  headerFeatures: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 22,
    gap: 10,
  },

  headerFeature: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },

  featureIcon: {
    fontSize: 14,
    marginRight: 7,
  },

  featureText: {
    color: WHITE,
    fontSize: 11,
    fontWeight: "700",
  },

  sectionIntro: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    marginTop: 25,
    marginBottom: 14,
  },

  sectionTitle: {
    color: NAVY,
    fontSize: 20,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: MUTED,
    fontSize: 12,
    marginTop: 4,
  },

  stepBadge: {
    backgroundColor: GOLD_LIGHT,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },

  stepBadgeText: {
    color: "#91651C",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.7,
  },

  card: {
    backgroundColor: WHITE,
    marginHorizontal: 14,
    marginBottom: 13,
    padding: 17,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EDF0F5",
    shadowColor: NAVY,
    shadowOpacity: 0.035,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },

  fieldHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  fieldTitle: {
    color: NAVY,
    fontSize: 15,
    fontWeight: "800",
  },

  required: {
    color: "#DC4444",
    fontSize: 10,
    fontWeight: "800",
  },

  optionalLabel: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "700",
  },

  optionalBadge: {
    backgroundColor: GOLD_LIGHT,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },

  optionalText: {
    color: "#91651C",
    fontSize: 10,
    fontWeight: "900",
  },

  helperText: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 13,
  },

  categoryGroup: {
    marginTop: 17,
  },

  categoryGroupHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },

  categoryGroupIcon: {
    fontSize: 17,
    marginRight: 8,
  },

  categoryGroupTitle: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "800",
    flex: 1,
  },

  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F4F6FA",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 10,
  },

  categoryChipSelected: {
    backgroundColor: NAVY,
    borderColor: GOLD,
  },

  categoryCheck: {
    color: GOLD,
    fontSize: 12,
    fontWeight: "900",
    marginRight: 5,
  },

  categoryText: {
    color: "#475569",
    fontSize: 11,
    fontWeight: "600",
  },

  categoryTextSelected: {
    color: WHITE,
    fontWeight: "800",
  },

  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: NAVY,
    fontSize: 14,
    marginTop: 5,
  },

  descriptionInput: {
    minHeight: 125,
    textAlignVertical: "top",
    lineHeight: 21,
  },

  characterCount: {
    textAlign: "right",
    color: "#94A3B8",
    fontSize: 10,
    marginTop: 5,
  },

  divider: {
    height: 1,
    backgroundColor: BORDER,
    marginVertical: 19,
  },

  priceInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    overflow: "hidden",
  },

  currencyBox: {
    backgroundColor: GOLD_LIGHT,
    height: 51,
    minWidth: 62,
    alignItems: "center",
    justifyContent: "center",
  },

  currencyText: {
    color: "#91651C",
    fontSize: 14,
    fontWeight: "900",
  },

  priceInput: {
    flex: 1,
    paddingHorizontal: 14,
    height: 51,
    color: NAVY,
    fontSize: 17,
    fontWeight: "800",
  },

  rentalPanel: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E8D7AF",
    borderRadius: 14,
    padding: 14,
    marginTop: 17,
  },

  rentalHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 17,
  },

  rentalIcon: {
    fontSize: 27,
    marginRight: 11,
  },

  rentalTitle: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
  },

  rentalSubtitle: {
    color: MUTED,
    fontSize: 11,
    marginTop: 3,
  },

  rentalPeriodGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },

  rentalPeriodChip: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  rentalPeriodSelected: {
    backgroundColor: NAVY,
    borderColor: NAVY,
  },

  rentalPeriodText: {
    color: MUTED,
    fontSize: 11,
    fontWeight: "700",
  },

  rentalPeriodTextSelected: {
    color: WHITE,
  },

  rentalNote: {
    color: MUTED,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 12,
  },

  mediaPicker: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#D7DFEA",
    borderStyle: "dashed",
    borderRadius: 14,
    padding: 14,
    marginTop: 4,
  },

  mediaPickerIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  mediaPickerEmoji: {
    fontSize: 21,
  },

  mediaPickerTitle: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "800",
  },

  mediaPickerSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 4,
  },

  mediaPickerArrow: {
    color: GOLD,
    fontSize: 27,
    fontWeight: "800",
  },

  previewSection: {
    marginTop: 17,
  },

  previewHeading: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 10,
  },

  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
  },

  imagePreview: {
    width: 91,
    height: 91,
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
    backgroundColor: "#E2E8F0",
  },

  previewImage: {
    width: "100%",
    height: "100%",
  },

  removeMediaButton: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: "#DC4444",
    alignItems: "center",
    justifyContent: "center",
  },

  removeMediaText: {
    color: WHITE,
    fontSize: 19,
    lineHeight: 21,
    fontWeight: "900",
  },

  coverLabel: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(16,27,53,0.85)",
    paddingVertical: 4,
    alignItems: "center",
  },

  coverLabelText: {
    color: WHITE,
    fontSize: 8,
    fontWeight: "900",
  },

  videoPreview: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 12,
    padding: 12,
    marginTop: 14,
  },

  videoIcon: {
    width: 42,
    height: 42,
    borderRadius: 11,
    backgroundColor: WHITE,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  videoTitle: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "800",
  },

  videoSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 4,
  },

  removeVideoButton: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: "#FEE2E2",
  },

  removeVideoText: {
    color: "#B91C1C",
    fontSize: 10,
    fontWeight: "800",
  },

  publishInfo: {
    flexDirection: "row",
    backgroundColor: GOLD_LIGHT,
    borderRadius: 14,
    padding: 15,
    marginHorizontal: 14,
    marginTop: 1,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "#F1D9A7",
  },

  publishIcon: {
    fontSize: 23,
    marginRight: 11,
  },

  publishTitle: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 5,
  },

  publishText: {
    color: "#715A32",
    fontSize: 11,
    lineHeight: 18,
  },

  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: NAVY,
    marginHorizontal: 14,
    paddingVertical: 17,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: GOLD,
    shadowColor: NAVY,
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
    gap: 10,
  },

  submitButtonDisabled: {
    opacity: 0.55,
  },

  submitIcon: {
    color: GOLD,
    fontSize: 19,
    fontWeight: "900",
  },

  submitButtonText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "900",
  },

  footerText: {
    color: "#94A3B8",
    fontSize: 10,
    textAlign: "center",
    marginTop: 17,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(5,12,27,0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
  },

  messageCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: WHITE,
    borderRadius: 22,
    padding: 24,
    alignItems: "center",
  },

  messageIcon: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },

  messageIconText: {
    fontSize: 29,
    fontWeight: "900",
  },

  messageTitle: {
    color: NAVY,
    fontSize: 19,
    fontWeight: "900",
    textAlign: "center",
  },

  messageText: {
    color: MUTED,
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 10,
  },

  messageButton: {
    width: "100%",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 22,
  },

  messageButtonText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
  },
});