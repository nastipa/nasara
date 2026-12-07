import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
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
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

// =====================================================
// NASARA EDIT FARM STOCK
// Supports produce, inputs and services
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
const RED = "#DC4444";

const LISTING_TYPES = [
  { label: "Farm Produce", value: "produce", icon: "🌾" },
  { label: "Farm Inputs", value: "input", icon: "🌱" },
  { label: "Farm Services", value: "service", icon: "👨‍🌾" },
];

const STOCK_CATEGORIES = [
  "Poultry",
  "Livestock",
  "Crops",
  "Fish Farming",
  "Mixed Farm",
  "Cocoa",
  "Cashew",
  "Vegetables",
  "Fruits",
  "Cereals",
  "Roots and Tubers",
  "Legumes",
  "Cash Crops",
  "Seeds & Seedlings",
  "Fertilizers",
  "Agro Chemicals",
  "Crop Protection",
  "Animal Feed",
  "Veterinary Products",
  "Farm Tools",
  "Farm Implements",
  "Tractors & Machinery",
  "Irrigation Equipment",
  "Farm Services",
  "Other",
];

const INPUT_CATEGORIES = [
  "Seeds & Seedlings",
  "Fertilizers",
  "Agro Chemicals",
  "Crop Protection",
  "Animal Feed",
  "Veterinary Products",
  "Farm Tools",
  "Farm Implements",
  "Tractors & Machinery",
  "Irrigation Equipment",
  "Other",
];

const PRODUCE_CATEGORIES = [
  "Poultry",
  "Livestock",
  "Crops",
  "Fish Farming",
  "Mixed Farm",
  "Cocoa",
  "Cashew",
  "Vegetables",
  "Fruits",
  "Cereals",
  "Roots and Tubers",
  "Legumes",
  "Cash Crops",
  "Other",
];

const SERVICE_CATEGORIES = [
  "Tractor Rental",
  "Harvester Rental",
  "Sprayer Rental",
  "Water Pump Rental",
  "Plough Rental",
  "Generator Rental",
  "Planter Rental",
  "Thresher Rental",
  "Tractor Ploughing",
  "Land Preparation",
  "Planting Service",
  "Harvesting",
  "Crop Spraying",
  "Veterinary Service",
  "Animal Vaccination",
  "Artificial Insemination",
  "Transportation",
  "Farm Consultancy",
  "Irrigation Installation",
  "Farm Labour",
  "Soil Testing",
  "Pest Management",
  "Agricultural Training",
  "Other Farm Service",
];

const RENTAL_SERVICES = [
  "Tractor Rental",
  "Harvester Rental",
  "Sprayer Rental",
  "Water Pump Rental",
  "Plough Rental",
  "Generator Rental",
  "Planter Rental",
  "Thresher Rental",
];

const RENTAL_PERIODS = [
  "Per Hour",
  "Per Day",
  "Per Week",
  "Per Month",
];

const STOCK_UNITS = [
  "Bags",
  "Kg",
  "Tonnes",
  "Crates",
  "Animals",
  "Pieces",
  "Litres",
  "Bunches",
  "Boxes",
  "Packs",
  "Pounds",
  "Ponds",
  "Units",
  "Acres",
  "Hectares",
  "Service",
  "Other",
];

type MessageType = "success" | "error" | "info" | "warning";

type DialogState = {
  visible: boolean;
  title: string;
  message: string;
  type: MessageType;
  confirm?: boolean;
  confirmLabel?: string;
  onConfirm?: () => void;
};

const initialDialog: DialogState = {
  visible: false,
  title: "",
  message: "",
  type: "info",
};

// =====================================================
// CUSTOM MESSAGE DIALOG
// =====================================================

function MessageDialog({
  dialog,
  onClose,
  onConfirm,
}: {
  dialog: DialogState;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const accent =
    dialog.type === "success"
      ? GREEN
      : dialog.type === "error"
        ? RED
        : dialog.type === "warning"
          ? "#D97706"
          : GOLD;

  const icon =
    dialog.type === "success"
      ? "✓"
      : dialog.type === "error"
        ? "!"
        : dialog.type === "warning"
          ? "⚠️"
          : "ℹ️";

  return (
    <Modal
      transparent
      visible={dialog.visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.dialogCard}>
          <View
            style={[
              styles.dialogIcon,
              { backgroundColor: `${accent}18` },
            ]}
          >
            <Text
              style={[
                styles.dialogIconText,
                { color: accent },
              ]}
            >
              {icon}
            </Text>
          </View>

          <Text style={styles.dialogTitle}>
            {dialog.title}
          </Text>

          <Text style={styles.dialogMessage}>
            {dialog.message}
          </Text>

          {dialog.confirm ? (
            <View style={styles.dialogActions}>
              <TouchableOpacity
                onPress={onClose}
                style={styles.cancelDialogButton}
              >
                <Text style={styles.cancelDialogText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={onConfirm}
                style={styles.confirmDialogButton}
              >
                <Text style={styles.confirmDialogText}>
                  {dialog.confirmLabel || "Confirm"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={onClose}
              style={styles.dialogContinueButton}
            >
              <Text style={styles.dialogContinueText}>
                Continue
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

// =====================================================
// UPLOAD MEDIA
// =====================================================

const uploadFile = async (
  uri: string,
  mediaType: "image" | "video" = "image"
): Promise<string> => {
  const formData = new FormData();

  const extension =
    mediaType === "video" ? "mp4" : "jpg";

  const mimeType =
    mediaType === "video" ? "video/mp4" : "image/jpeg";

  if (Platform.OS === "web") {
    const response = await fetch(uri);

    if (!response.ok) {
      throw new Error("Unable to read selected media.");
    }

    const blob = await response.blob();

    formData.append(
      "file",
      blob,
      `nasara-farm-${Date.now()}.${extension}`
    );
  } else {
    formData.append(
      "file",
      {
        uri,
        name: `nasara-farm-${Date.now()}.${extension}`,
        type: mimeType,
      } as any
    );
  }

  const response = await fetch(
    "https://nasara-upload-server.onrender.com/upload",
    {
      method: "POST",
      body: formData,
    }
  );

  if (!response.ok) {
    throw new Error("Media upload failed. Please try again.");
  }

  const data = await response.json();

  if (!data?.url) {
    throw new Error("Upload server did not return a media URL.");
  }

  return data.url;
};

// =====================================================
// IMAGE PARSER
// =====================================================

const parseImages = (value: any): string[] => {
  if (!value) return [];

  let parsed = value;

  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return parsed.startsWith("http") ? [parsed] : [];
    }
  }

  if (!Array.isArray(parsed)) {
    parsed = [parsed];
  }

  return parsed
    .map((item: any) => {
      if (typeof item === "string") return item;

      if (item?.url) return item.url;
      if (item?.uri) return item.uri;
      if (item?.path) return item.path;

      return null;
    })
    .filter(
      (item: any): item is string =>
        typeof item === "string" && item.length > 0
    );
};

// =====================================================
// MAIN SCREEN
// =====================================================

export default function EditStockScreen() {
  const params = useLocalSearchParams();
  const id = Array.isArray(params.id)
    ? params.id[0]
    : params.id;

  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [listingType, setListingType] = useState("produce");
  const [category, setCategory] = useState("");
  const [productName, setProductName] = useState("");
  const [description, setDescription] = useState("");

  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const [price, setPrice] = useState("");

  const [isSold, setIsSold] = useState(false);

  const [isRental, setIsRental] = useState(false);
  const [rentalPeriod, setRentalPeriod] = useState("Per Day");

  const [images, setImages] = useState<string[]>([]);
  const [videoUrl, setVideoUrl] = useState("");

  const [dialog, setDialog] =
    useState<DialogState>(initialDialog);

  // ===================================================
  // MESSAGE HANDLERS
  // ===================================================

  const showMessage = (
    title: string,
    message: string,
    type: MessageType = "info"
  ) => {
    setDialog({
      visible: true,
      title,
      message,
      type,
    });
  };

  const showConfirm = (
    title: string,
    message: string,
    onConfirm: () => void,
    confirmLabel = "Confirm",
    type: MessageType = "warning"
  ) => {
    setDialog({
      visible: true,
      title,
      message,
      type,
      confirm: true,
      confirmLabel,
      onConfirm,
    });
  };

  const closeDialog = () => {
    setDialog(initialDialog);
  };

  const handleConfirm = () => {
    const action = dialog.onConfirm;

    setDialog(initialDialog);

    if (action) {
      action();
    }
  };

  // ===================================================
  // CATEGORY OPTIONS
  // ===================================================

  const categoryOptions =
    listingType === "service"
      ? SERVICE_CATEGORIES
      : listingType === "input"
        ? INPUT_CATEGORIES
        : PRODUCE_CATEGORIES;

  // ===================================================
  // LOAD STOCK
  // ===================================================

  useEffect(() => {
    if (!id) {
      setLoading(false);

      showMessage(
        "Missing Product",
        "The product ID could not be found.",
        "error"
      );

      return;
    }

    loadStock();
  }, [id]);

  const loadStock = async () => {
    try {
      setLoading(true);

      const { data, error } = await (supabase as any)
        .from("farm_stocks")
        .select("*")
        .eq("id", id)
        .single();

      if (error) throw error;

      if (!data) {
        throw new Error("This listing could not be found.");
      }

      const parsedImages = parseImages(data.images);

      setListingType(data.listing_type || "produce");
      setCategory(data.category || "");
      setProductName(data.product_name || "");
      setDescription(data.description || "");

      setQuantity(
        data.quantity === null || data.quantity === undefined
          ? ""
          : String(data.quantity)
      );

      setUnit(data.unit || "");

      setPrice(
        data.price === null || data.price === undefined
          ? ""
          : String(data.price)
      );

      setImages(parsedImages);

      setVideoUrl(data.video_url || "");

      setIsSold(Boolean(data.is_sold));

      setIsRental(Boolean(data.is_rental));

      setRentalPeriod(data.rental_period || "Per Day");
    } catch (error: any) {
      console.log("LOAD STOCK ERROR:", error);

      showMessage(
        "Unable to Load Listing",
        error?.message || "Please try again.",
        "error"
      );
    } finally {
      setLoading(false);
    }
  };

  // ===================================================
  // CHANGE LISTING TYPE
  // ===================================================

  const changeListingType = (type: string) => {
    setListingType(type);

    const newOptions =
      type === "service"
        ? SERVICE_CATEGORIES
        : type === "input"
          ? INPUT_CATEGORIES
          : PRODUCE_CATEGORIES;

    if (!newOptions.includes(category)) {
      setCategory("");
    }

    if (type === "service") {
      setUnit("Service");
      setQuantity("0");
    } else if (unit === "Service") {
      setUnit("");
      setQuantity("");
    }

    if (type !== "service") {
      setIsRental(false);
    }
  };

  // ===================================================
  // IMAGE PICKER
  // ===================================================

  const pickImages = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        showMessage(
          "Permission Required",
          "Allow Nasara to access your photo library to select listing images.",
          "info"
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsMultipleSelection: true,
          selectionLimit: 6,
          quality: 0.75,
        });

      if (result.canceled || !result.assets?.length) return;

      const selected = result.assets
        .map((asset) => asset.uri)
        .slice(0, 6);

      setImages(selected);
    } catch (error: any) {
      console.log("PICK IMAGES ERROR:", error);

      showMessage(
        "Image Selection Failed",
        error?.message || "Unable to select images.",
        "error"
      );
    }
  };

  const removeImage = (index: number) => {
    setImages((previous) =>
      previous.filter((_, i) => i !== index)
    );
  };

  // ===================================================
  // VIDEO PICKER
  // ===================================================

  const pickVideo = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        showMessage(
          "Permission Required",
          "Allow Nasara to access your photo library to select a video.",
          "info"
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Videos,
          allowsMultipleSelection: false,
          quality: 0.7,
          videoMaxDuration: 120,
        });

      if (result.canceled || !result.assets?.length) return;

      setVideoUrl(result.assets[0].uri);
    } catch (error: any) {
      console.log("PICK VIDEO ERROR:", error);

      showMessage(
        "Video Selection Failed",
        error?.message || "Unable to select video.",
        "error"
      );
    }
  };

  // ===================================================
  // SAVE STOCK
  // ===================================================

  const saveStock = async () => {
    if (saving || deleting) return;

    if (!id) {
      showMessage(
        "Missing Product",
        "Cannot update a listing without a product ID.",
        "error"
      );
      return;
    }

    if (!category.trim()) {
      showMessage(
        "Category Required",
        "Please select a listing category.",
        "info"
      );
      return;
    }

    if (!productName.trim()) {
      showMessage(
        "Product Name Required",
        "Enter the name of your product or service.",
        "info"
      );
      return;
    }

    const numericPrice = Number(price || 0);
    const numericQuantity = Number(quantity || 0);

    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      showMessage(
        "Invalid Price",
        "Enter a valid non-negative price.",
        "error"
      );
      return;
    }

    if (
      !Number.isFinite(numericQuantity) ||
      numericQuantity < 0
    ) {
      showMessage(
        "Invalid Quantity",
        "Enter a valid non-negative quantity.",
        "error"
      );
      return;
    }

    if (isRental && !price.trim()) {
      showMessage(
        "Rental Price Required",
        "Enter the rental price before updating this listing.",
        "info"
      );
      return;
    }

    try {
      setSaving(true);

      // Keep existing online image URLs.
      // Upload only newly selected local images.
      const uploadedImages = await Promise.all(
        images.map((image) =>
          image.startsWith("http://") ||
          image.startsWith("https://")
            ? Promise.resolve(image)
            : uploadFile(image, "image")
        )
      );

      // Preserve existing online video URL.
      // Upload only a newly selected local video.
      let finalVideoUrl: string | null = videoUrl || null;

      if (
        videoUrl &&
        !videoUrl.startsWith("http://") &&
        !videoUrl.startsWith("https://")
      ) {
        finalVideoUrl = await uploadFile(videoUrl, "video");
      }

      const updateData: any = {
        listing_type: listingType,
        category: category.trim(),
        product_name: productName.trim(),
        description: description.trim(),

        quantity: listingType === "service"
          ? 0
          : numericQuantity,

        unit: listingType === "service"
          ? "Service"
          : unit,

        price: numericPrice,

        image_url: uploadedImages[0] || null,
        images: uploadedImages,

        video_url: finalVideoUrl,

        is_sold: isSold,

        is_rental:
          listingType === "service" ? isRental : false,

        rental_price:
          listingType === "service" && isRental
            ? numericPrice
            : null,

        rental_period:
          listingType === "service" && isRental
            ? rentalPeriod
            : null,
      };

      const { error } = await (supabase as any)
        .from("farm_stocks")
        .update(updateData)
        .eq("id", id);

      if (error) throw error;

      showMessage(
        "Listing Updated!",
        "Your farm listing has been successfully updated on Nasara.",
        "success"
      );
    } catch (error: any) {
      console.log("UPDATE STOCK ERROR:", error);

      showMessage(
        "Update Failed",
        error?.message || "Unable to update your listing. Please try again.",
        "error"
      );
    } finally {
      setSaving(false);
    }
  };

  // ===================================================
  // DELETE STOCK
  // ===================================================

  const deleteStock = () => {
    if (saving || deleting) return;

    showConfirm(
      "Delete Listing?",
      "This will permanently remove this listing from your farm. This action cannot be undone.",
      performDelete,
      "Delete Listing",
      "error"
    );
  };

  const performDelete = async () => {
    try {
      setDeleting(true);

      const { error } = await (supabase as any)
        .from("farm_stocks")
        .delete()
        .eq("id", id);

      if (error) throw error;

      showMessage(
        "Listing Deleted",
        "Your farm listing has been deleted successfully.",
        "success"
      );

      // Return after user closes the success dialog.
      setDialog({
        visible: true,
        title: "Listing Deleted",
        message: "Your farm listing has been deleted successfully.",
        type: "success",
        onConfirm: () => router.back(),
      });
    } catch (error: any) {
      console.log("DELETE STOCK ERROR:", error);

      showMessage(
        "Delete Failed",
        error?.message || "Unable to delete this listing.",
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  // ===================================================
  // LOADING SCREEN
  // ===================================================

  if (loading) {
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
          color={GOLD}
          size="large"
          style={{ marginTop: 22 }}
        />

        <Text style={styles.loadingTitle}>
          Loading Your Listing
        </Text>

        <Text style={styles.loadingSubtitle}>
          Preparing your editing workspace...
        </Text>

        <MessageDialog
          dialog={dialog}
          onClose={closeDialog}
          onConfirm={handleConfirm}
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
                LISTING MANAGEMENT
              </Text>
            </View>

            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>
                EDIT
              </Text>
            </View>
          </View>

          <Text style={styles.headerTitle}>
            Edit Your Listing
          </Text>

          <Text style={styles.headerDescription}>
            Update your farm products, agricultural inputs, services, prices and availability.
          </Text>
        </View>

        {/* LISTING TYPE */}
        <View style={styles.sectionIntro}>
          <View>
            <Text style={styles.sectionTitle}>
              Listing Information
            </Text>
            <Text style={styles.sectionSubtitle}>
              Manage your farm listing details
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.fieldTitle}>
            Listing Type
          </Text>

          <Text style={styles.helperText}>
            Select the type of listing you are managing.
          </Text>

          <View style={styles.typeGrid}>
            {LISTING_TYPES.map((item) => {
              const selected = listingType === item.value;

              return (
                <TouchableOpacity
                  key={item.value}
                  onPress={() => changeListingType(item.value)}
                  style={[
                    styles.typeCard,
                    selected && styles.typeCardSelected,
                  ]}
                >
                  <Text style={styles.typeIcon}>
                    {item.icon}
                  </Text>

                  <Text
                    style={[
                      styles.typeLabel,
                      selected && styles.typeLabelSelected,
                    ]}
                  >
                    {item.label}
                  </Text>

                  {selected && (
                    <Text style={styles.typeCheck}>✓</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* CATEGORY */}
          <Text style={[styles.fieldTitle, { marginTop: 22 }]}>
            Category
          </Text>

          <View style={styles.categoryGrid}>
            {categoryOptions.map((item) => {
              const selected = category === item;

              return (
                <TouchableOpacity
                  key={item}
                  onPress={() => setCategory(item)}
                  style={[
                    styles.categoryChip,
                    selected && styles.categoryChipSelected,
                  ]}
                >
                  {selected && (
                    <Text style={styles.categoryCheck}>✓</Text>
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

        {/* PRODUCT DETAILS */}
        <View style={styles.card}>
          <Text style={styles.fieldTitle}>
            Product or Service Name
          </Text>

          <TextInput
            value={productName}
            onChangeText={setProductName}
            placeholder="Enter product or service name"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            maxLength={120}
          />

          <View style={styles.divider} />

          <Text style={styles.fieldTitle}>
            Description
          </Text>

          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Describe your product or service..."
            placeholderTextColor="#94A3B8"
            multiline
            textAlignVertical="top"
            style={[
              styles.input,
              styles.descriptionInput,
            ]}
          />
        </View>

        {/* QUANTITY AND UNIT */}
        {listingType !== "service" && (
          <View style={styles.card}>
            <Text style={styles.fieldTitle}>
              Stock Quantity
            </Text>

            <Text style={styles.helperText}>
              Update the quantity currently available.
            </Text>

            <TextInput
              value={quantity}
              onChangeText={setQuantity}
              placeholder="Enter quantity"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              style={styles.input}
            />

            <Text style={[styles.fieldTitle, { marginTop: 18 }]}>
              Measurement Unit
            </Text>

            <View style={styles.unitGrid}>
              {STOCK_UNITS
                .filter((item) => item !== "Service")
                .map((item) => {
                  const selected = unit === item;

                  return (
                    <TouchableOpacity
                      key={item}
                      onPress={() => setUnit(item)}
                      style={[
                        styles.unitChip,
                        selected && styles.unitChipSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.unitText,
                          selected && styles.unitTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
            </View>
          </View>
        )}

        {/* PRICE */}
        <View style={styles.card}>
          <Text style={styles.fieldTitle}>
            {listingType === "service" ? "Service Price" : "Selling Price"}
          </Text>

          <Text style={styles.helperText}>
            Enter your price in Ghana cedis.
          </Text>

          <View style={styles.priceInputContainer}>
            <View style={styles.currencyBox}>
              <Text style={styles.currencyText}>GH₵</Text>
            </View>

            <TextInput
              value={price}
              onChangeText={setPrice}
              placeholder="0.00"
              placeholderTextColor="#94A3B8"
              keyboardType="decimal-pad"
              style={styles.priceInput}
            />
          </View>

          {/* RENTAL SETTINGS */}
          {listingType === "service" && (
            <View style={styles.rentalPanel}>
              <View style={styles.rentalHeading}>
                <Text style={{ fontSize: 23, marginRight: 10 }}>
                  🚜
                </Text>

                <View style={{ flex: 1 }}>
                  <Text style={styles.rentalTitle}>
                    Equipment Rental
                  </Text>

                  <Text style={styles.rentalSubtitle}>
                    Enable if this service involves equipment rental.
                  </Text>
                </View>

                <Switch
                  value={isRental}
                  onValueChange={setIsRental}
                  trackColor={{
                    false: "#CBD5E1",
                    true: GREEN,
                  }}
                  thumbColor={WHITE}
                />
              </View>

              {isRental && (
                <>
                  <Text style={styles.fieldTitle}>
                    Rental Period
                  </Text>

                  <View style={styles.unitGrid}>
                    {RENTAL_PERIODS.map((item) => {
                      const selected = rentalPeriod === item;

                      return (
                        <TouchableOpacity
                          key={item}
                          onPress={() => setRentalPeriod(item)}
                          style={[
                            styles.unitChip,
                            selected && styles.unitChipSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.unitText,
                              selected && styles.unitTextSelected,
                            ]}
                          >
                            {item}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={styles.rentalNote}>
                    The entered price will be saved as the rental price for the selected period.
                  </Text>
                </>
              )}
            </View>
          )}
        </View>

        {/* STOCK STATUS */}
        <View style={styles.card}>
          <Text style={styles.fieldTitle}>
            Listing Availability
          </Text>

          <Text style={styles.helperText}>
            Control whether this listing is marked as sold.
          </Text>

          <View style={styles.statusPanel}>
            <View style={{ flex: 1 }}>
              <Text style={styles.statusTitle}>
                {isSold ? "Marked as Sold" : "Available"}
              </Text>

              <Text style={styles.statusSubtitle}>
                {isSold
                  ? "Customers will see that this listing has been sold."
                  : "Customers can discover this available listing."}
              </Text>
            </View>

            <Switch
              value={isSold}
              onValueChange={setIsSold}
              trackColor={{
                false: "#CBD5E1",
                true: GREEN,
              }}
              thumbColor={WHITE}
            />
          </View>
        </View>

        {/* IMAGES */}
        <View style={styles.card}>
          <Text style={styles.fieldTitle}>
            Listing Images
          </Text>

          <Text style={styles.helperText}>
            Change your photos. The first image will be used as the cover image.
          </Text>

          <TouchableOpacity
            onPress={pickImages}
            activeOpacity={0.85}
            style={styles.mediaButton}
          >
            <Text style={styles.mediaButtonIcon}>📸</Text>

            <View style={{ flex: 1 }}>
              <Text style={styles.mediaButtonTitle}>
                Change Images
              </Text>

              <Text style={styles.mediaButtonSubtitle}>
                Select up to 6 photos
              </Text>
            </View>

            <Text style={styles.mediaPlus}>＋</Text>
          </TouchableOpacity>

          {images.length > 0 ? (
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
                    onPress={() => removeImage(index)}
                    style={styles.removeImageButton}
                  >
                    <Text style={styles.removeImageText}>×</Text>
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
          ) : (
            <Text style={styles.emptyMediaText}>
              No images selected.
            </Text>
          )}
        </View>

        {/* VIDEO */}
        <View style={styles.card}>
          <Text style={styles.fieldTitle}>
            Listing Video
          </Text>

          <Text style={styles.helperText}>
            Add or replace a video showcasing your product or service.
          </Text>

          <TouchableOpacity
            onPress={pickVideo}
            activeOpacity={0.85}
            style={styles.mediaButton}
          >
            <Text style={styles.mediaButtonIcon}>🎥</Text>

            <View style={{ flex: 1 }}>
              <Text style={styles.mediaButtonTitle}>
                Change Video
              </Text>

              <Text style={styles.mediaButtonSubtitle}>
                Select one video, up to 2 minutes
              </Text>
            </View>

            <Text style={styles.mediaPlus}>＋</Text>
          </TouchableOpacity>

          {videoUrl ? (
            <View style={styles.videoSelected}>
              <Text style={{ fontSize: 23, marginRight: 10 }}>
                🎬
              </Text>

              <View style={{ flex: 1 }}>
                <Text style={styles.videoSelectedTitle}>
                  Video Selected
                </Text>

                <Text style={styles.videoSelectedSubtitle}>
                  Your video will be saved with this listing.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setVideoUrl("")}
                style={styles.removeVideoButton}
              >
                <Text style={styles.removeVideoText}>
                  Remove
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.emptyMediaText}>
              No video selected.
            </Text>
          )}
        </View>

        {/* SAVE */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={saveStock}
          disabled={saving || deleting}
          style={[
            styles.saveButton,
            (saving || deleting) && styles.disabledButton,
          ]}
        >
          {saving ? (
            <ActivityIndicator color={WHITE} />
          ) : (
            <Text style={styles.saveIcon}>✓</Text>
          )}

          <Text style={styles.saveButtonText}>
            {saving ? "Updating Listing..." : "Save Changes"}
          </Text>
        </TouchableOpacity>

        {/* DELETE */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={deleteStock}
          disabled={saving || deleting}
          style={[
            styles.deleteButton,
            (saving || deleting) && styles.disabledButton,
          ]}
        >
          {deleting ? (
            <ActivityIndicator color={WHITE} />
          ) : (
            <Text style={styles.deleteIcon}>⌫</Text>
          )}

          <Text style={styles.deleteButtonText}>
            {deleting ? "Deleting..." : "Delete Listing"}
          </Text>
        </TouchableOpacity>

        <Text style={styles.footerText}>
          NASARA • Africa's Digital Business Ecosystem
        </Text>

        <View style={{ height: 35 }} />
      </ScrollView>

      <MessageDialog
        dialog={dialog}
        onClose={() => {
          const shouldGoBack =
            dialog.title === "Listing Deleted";

          closeDialog();

          if (shouldGoBack) {
            router.back();
          }
        }}
        onConfirm={handleConfirm}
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

  sectionIntro: {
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

  fieldTitle: {
    color: NAVY,
    fontSize: 15,
    fontWeight: "800",
  },

  helperText: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
    marginBottom: 13,
  },

  typeGrid: {
    flexDirection: "row",
    gap: 8,
  },

  typeCard: {
    flex: 1,
    minHeight: 105,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 13,
    padding: 9,
    position: "relative",
  },

  typeCardSelected: {
    backgroundColor: NAVY,
    borderColor: GOLD,
  },

  typeIcon: {
    fontSize: 24,
    marginBottom: 8,
  },

  typeLabel: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "800",
    textAlign: "center",
  },

  typeLabelSelected: {
    color: WHITE,
  },

  typeCheck: {
    position: "absolute",
    top: 6,
    right: 8,
    color: GOLD,
    fontSize: 12,
    fontWeight: "900",
  },

  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },

  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F4F6FA",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },

  categoryChipSelected: {
    backgroundColor: NAVY,
    borderColor: GOLD,
  },

  categoryCheck: {
    color: GOLD,
    fontSize: 11,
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
    marginTop: 8,
  },

  descriptionInput: {
    minHeight: 115,
    textAlignVertical: "top",
    lineHeight: 21,
  },

  divider: {
    height: 1,
    backgroundColor: BORDER,
    marginVertical: 19,
  },

  unitGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },

  unitChip: {
    backgroundColor: "#F4F6FA",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  unitChipSelected: {
    backgroundColor: NAVY,
    borderColor: GOLD,
  },

  unitText: {
    color: MUTED,
    fontSize: 11,
    fontWeight: "700",
  },

  unitTextSelected: {
    color: WHITE,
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
    marginTop: 18,
  },

  rentalHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },

  rentalTitle: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
  },

  rentalSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 4,
  },

  rentalNote: {
    color: MUTED,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 12,
  },

  statusPanel: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 13,
    padding: 14,
    marginTop: 12,
  },

  statusTitle: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
  },

  statusSubtitle: {
    color: MUTED,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 4,
    paddingRight: 12,
  },

  mediaButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#D7DFEA",
    borderStyle: "dashed",
    borderRadius: 13,
    padding: 14,
    marginTop: 4,
  },

  mediaButtonIcon: {
    fontSize: 25,
    marginRight: 12,
  },

  mediaButtonTitle: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "800",
  },

  mediaButtonSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 4,
  },

  mediaPlus: {
    color: GOLD,
    fontSize: 26,
    fontWeight: "900",
  },

  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
    marginTop: 15,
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

  removeImageButton: {
    position: "absolute",
    top: 5,
    right: 5,
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
  },

  removeImageText: {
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

  emptyMediaText: {
    color: "#94A3B8",
    fontSize: 11,
    marginTop: 13,
  },

  videoSelected: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 12,
    padding: 12,
    marginTop: 13,
  },

  videoSelectedTitle: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "800",
  },

  videoSelectedSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 4,
  },

  removeVideoButton: {
    backgroundColor: "#FEE2E2",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 7,
  },

  removeVideoText: {
    color: "#B91C1C",
    fontSize: 10,
    fontWeight: "800",
  },

  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: NAVY,
    marginHorizontal: 14,
    paddingVertical: 17,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: GOLD,
    gap: 10,
  },

  disabledButton: {
    opacity: 0.55,
  },

  saveIcon: {
    color: GOLD,
    fontSize: 19,
    fontWeight: "900",
  },

  saveButtonText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "900",
  },

  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: RED,
    marginHorizontal: 14,
    marginTop: 12,
    paddingVertical: 16,
    borderRadius: 13,
    gap: 9,
  },

  deleteIcon: {
    color: WHITE,
    fontSize: 18,
    fontWeight: "900",
  },

  deleteButtonText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
  },

  footerText: {
    color: "#94A3B8",
    fontSize: 10,
    textAlign: "center",
    marginTop: 19,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(5,12,27,0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
  },

  dialogCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: WHITE,
    borderRadius: 22,
    padding: 24,
    alignItems: "center",
  },

  dialogIcon: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 15,
  },

  dialogIconText: {
    fontSize: 29,
    fontWeight: "900",
  },

  dialogTitle: {
    color: NAVY,
    fontSize: 19,
    fontWeight: "900",
    textAlign: "center",
  },

  dialogMessage: {
    color: MUTED,
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 10,
  },

  dialogContinueButton: {
    width: "100%",
    backgroundColor: NAVY,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 22,
  },

  dialogContinueText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
  },

  dialogActions: {
    flexDirection: "row",
    width: "100%",
    gap: 10,
    marginTop: 22,
  },

  cancelDialogButton: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    paddingVertical: 14,
    borderRadius: 11,
    alignItems: "center",
  },

  cancelDialogText: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "800",
  },

  confirmDialogButton: {
    flex: 1,
    backgroundColor: RED,
    paddingVertical: 14,
    borderRadius: 11,
    alignItems: "center",
  },

  confirmDialogText: {
    color: WHITE,
    fontSize: 12,
    fontWeight: "900",
  },
});