import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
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
// NASARA COLOURS
// =====================================================

const NAVY = "#101B35";
const NAVY_LIGHT = "#1C2D50";
const GOLD = "#D9A928";
const GOLD_LIGHT = "#FFF5D9";
const WHITE = "#FFFFFF";
const BACKGROUND = "#F4F6FA";
const MUTED = "#718096";
const BORDER = "#E8ECF3";

// =====================================================
// FARM TYPES
// Keep category names consistent with Create Farm
// =====================================================

const FARM_TYPES = [
  { name: "Crop Farming", icon: "🌾" },
  { name: "Mixed Farming", icon: "🚜" },
  { name: "Poultry Farming", icon: "🐔" },
  { name: "Livestock Farming", icon: "🐄" },
  { name: "Cattle Farming", icon: "🐂" },
  { name: "Goat Farming", icon: "🐐" },
  { name: "Sheep Farming", icon: "🐑" },
  { name: "Pig Farming", icon: "🐖" },
  { name: "Dairy Farming", icon: "🥛" },
  { name: "Fish Farming", icon: "🐟" },
  { name: "Bee Keeping", icon: "🐝" },
  { name: "Vegetable Farming", icon: "🥬" },
  { name: "Fruit Farming", icon: "🍎" },
  { name: "Horticulture", icon: "🌺" },
  { name: "Greenhouse Farming", icon: "🏡" },
  { name: "Hydroponic Farming", icon: "💧" },
  { name: "Root and Tuber Farming", icon: "🍠" },
  { name: "Cereal Farming", icon: "🌽" },
  { name: "Legume Farming", icon: "🫘" },
  { name: "Cash Crop Farming", icon: "💰" },
  { name: "Cocoa Farming", icon: "🍫" },
  { name: "Cashew Farming", icon: "🥜" },
  { name: "Shea Nut Farming", icon: "🌰" },
  { name: "Oil Palm Farming", icon: "🌴" },
  { name: "Coconut Farming", icon: "🥥" },
  { name: "Rubber Farming", icon: "🌳" },
  { name: "Coffee Farming", icon: "☕" },
  { name: "Cotton Farming", icon: "🧶" },
  { name: "Tobacco Farming", icon: "🌿" },
  { name: "Kola Nut Farming", icon: "🌰" },
  { name: "Plantation Farming", icon: "🌴" },
  { name: "Agroforestry", icon: "🌳" },
  { name: "Organic Farming", icon: "♻️" },
  { name: "Seed Production", icon: "🌱" },
  { name: "Nursery and Seedling Production", icon: "🪴" },
  { name: "Mushroom Farming", icon: "🍄" },
  { name: "Snail Farming", icon: "🐌" },
  { name: "Grasscutter Farming", icon: "🐀" },
  { name: "Rabbit Farming", icon: "🐇" },
  { name: "Other Agricultural Production", icon: "🌾" },
];

// =====================================================
// DIALOG TYPE
// =====================================================

type DialogState = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm?: () => void;
  danger?: boolean;
};

export default function EditFarmScreen() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [farmId, setFarmId] = useState<number | null>(null);

  const [farmName, setFarmName] = useState("");
  const [farmType, setFarmType] = useState("");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [bio, setBio] = useState("");

  const [farmLogo, setFarmLogo] = useState("");
  const [farmCover, setFarmCover] = useState("");

  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);

  const [dialog, setDialog] = useState<DialogState>({
    visible: false,
    title: "",
    message: "",
    confirmLabel: "OK",
  });

  useEffect(() => {
    loadFarm();
  }, []);

  // =====================================================
  // SHOW MESSAGE
  // =====================================================

  const showMessage = (
    title: string,
    message: string,
    onConfirm?: () => void,
    confirmLabel = "OK",
    danger = false
  ) => {
    setDialog({
      visible: true,
      title,
      message,
      confirmLabel,
      onConfirm,
      danger,
    });
  };

  const closeDialog = () => {
    setDialog((prev) => ({
      ...prev,
      visible: false,
    }));
  };

  const handleDialogConfirm = () => {
    const callback = dialog.onConfirm;
    closeDialog();

    if (callback) {
      setTimeout(callback, 150);
    }
  };

  // =====================================================
  // LOAD FARM
  // =====================================================

  const loadFarm = async () => {
    setLoading(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/(auth)/login");
        return;
      }

      const { data, error } = await (supabase as any)
        .from("farm_profiles")
        .select("*")
        .eq("user_id", user.id)
        .single();

      if (error) {
        console.log("LOAD FARM ERROR:", error);

        showMessage(
          "Unable to Load Farm",
          error.message || "Please try again."
        );

        return;
      }

      if (!data) {
        showMessage(
          "Farm Not Found",
          "We couldn't find your farm profile."
        );

        return;
      }

      setFarmId(data.id);
      setFarmName(data.farm_name || "");
      setFarmType(data.farm_type || "");
      setRegion(data.region || "");
      setDistrict(data.district || "");
      setBio(data.bio || "");

      setFarmLogo(
        data.profile_photo ||
          data.farm_logo ||
          ""
      );

      setFarmCover(
        data.cover_photo ||
          data.farm_cover ||
          ""
      );
    } catch (error: any) {
      console.log("LOAD FARM ERROR:", error);

      showMessage(
        "Something Went Wrong",
        error?.message || "Unable to load your farm."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // IMAGE UPLOAD
  // =====================================================

  const uploadFile = async (uri: string): Promise<string> => {
    const formData = new FormData();

    if (Platform.OS === "web") {
      const response = await fetch(uri);

      if (!response.ok) {
        throw new Error("Unable to prepare selected image.");
      }

      const blob = await response.blob();

      formData.append(
        "file",
        blob,
        "farm-image.jpg"
      );
    } else {
      formData.append(
        "file",
        {
          uri,
          name: "farm-image.jpg",
          type: "image/jpeg",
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

    const data = await response.json();

    if (!response.ok || !data?.url) {
      throw new Error(
        data?.error || "Image upload failed. Please try again."
      );
    }

    return data.url;
  };

  // =====================================================
  // PICK FARM LOGO
  // =====================================================

  const pickLogo = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        showMessage(
          "Permission Required",
          "Please allow photo library access to select your farm logo."
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.7,
          allowsEditing: true,
          aspect: [1, 1],
        });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setLogoUri(result.assets[0].uri);
      }
    } catch (error) {
      console.log("LOGO PICKER ERROR:", error);

      showMessage(
        "Image Selection Failed",
        "Unable to select your farm logo."
      );
    }
  };

  // =====================================================
  // PICK FARM COVER
  // =====================================================

  const pickCover = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        showMessage(
          "Permission Required",
          "Please allow photo library access to select your farm cover."
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.7,
          allowsEditing: true,
          aspect: [16, 9],
        });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setCoverUri(result.assets[0].uri);
      }
    } catch (error) {
      console.log("COVER PICKER ERROR:", error);

      showMessage(
        "Image Selection Failed",
        "Unable to select your farm cover."
      );
    }
  };

  // =====================================================
  // SAVE FARM
  // =====================================================

  const saveFarm = async () => {
    if (saving) return;

    if (!farmId) {
      showMessage(
        "Farm Not Found",
        "Your farm profile could not be identified. Please reload the page."
      );
      return;
    }

    if (!farmName.trim()) {
      showMessage(
        "Farm Name Required",
        "Please enter your farm or agricultural business name."
      );
      return;
    }

    if (!farmType.trim()) {
      showMessage(
        "Farm Type Required",
        "Please select your farm type."
      );
      return;
    }

    if (!region.trim()) {
      showMessage(
        "Region Required",
        "Please enter your region."
      );
      return;
    }

    if (!district.trim()) {
      showMessage(
        "District Required",
        "Please enter your district."
      );
      return;
    }

    setSaving(true);

    try {
      let logoUrl = farmLogo;
      let coverUrl = farmCover;

      if (logoUri) {
        logoUrl = await uploadFile(logoUri);
      }

      if (coverUri) {
        coverUrl = await uploadFile(coverUri);
      }

      const { data, error } = await (supabase as any)
        .from("farm_profiles")
        .update({
          farm_name: farmName.trim(),
          farm_type: farmType.trim(),
          region: region.trim(),
          district: district.trim(),
          bio: bio.trim(),

          profile_photo: logoUrl,
          farm_logo: logoUrl,

          cover_photo: coverUrl,
          farm_cover: coverUrl,
        })
        .eq("id", farmId)
        .select();

      console.log("UPDATE DATA:", data);
      console.log("UPDATE ERROR:", error);

      if (error) {
        throw error;
      }

      if (!data || data.length === 0) {
        throw new Error(
          "No farm profile was updated. Please check your permissions."
        );
      }

      setFarmLogo(logoUrl);
      setFarmCover(coverUrl);
      setLogoUri(null);
      setCoverUri(null);

      showMessage(
        "Farm Updated Successfully",
        "Your farm profile has been updated successfully.",
        () => router.back()
      );
    } catch (error: any) {
      console.log("SAVE FARM ERROR:", error);

      showMessage(
        "Update Failed",
        error?.message || "Failed to update your farm. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // LOADING SCREEN
  // =====================================================

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="light-content" backgroundColor={NAVY} />

        <Text style={styles.loadingLogo}>N</Text>

        <ActivityIndicator
          size="large"
          color={GOLD}
          style={{ marginTop: 20 }}
        />

        <Text style={styles.loadingText}>
          Loading your farm...
        </Text>
      </View>
    );
  }

  // =====================================================
  // MAIN SCREEN
  // =====================================================

  const selectedFarmType = FARM_TYPES.find(
    (item) => item.name === farmType
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={NAVY} />

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>‹</Text>
        </TouchableOpacity>

        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>
            EDIT MY FARM
          </Text>
          <Text style={styles.headerSubtitle}>
            Keep your agricultural profile up to date
          </Text>
        </View>

        <View style={styles.headerBadge}>
          <Text style={styles.headerBadgeText}>🌾</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* INTRODUCTION */}

        <View style={styles.introCard}>
          <Text style={styles.introTitle}>
            Build Your Farm Identity
          </Text>

          <Text style={styles.introText}>
            Update your farm information, images and location
            so buyers and agricultural businesses can discover you.
          </Text>
        </View>

        {/* FARM LOGO */}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            01. Farm Logo
          </Text>

          <Text style={styles.sectionDescription}>
            Choose a clear image that represents your farm.
          </Text>

          <View style={styles.logoPreviewContainer}>
            {(logoUri || farmLogo) ? (
              <Image
                source={{ uri: logoUri || farmLogo }}
                style={styles.logoPreview}
                contentFit="cover"
              />
            ) : (
              <View style={styles.logoPlaceholder}>
                <Text style={styles.logoPlaceholderIcon}>🌱</Text>
              </View>
            )}
          </View>

          <TouchableOpacity
            onPress={pickLogo}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              📷 Change Farm Logo
            </Text>
          </TouchableOpacity>
        </View>

        {/* FARM COVER */}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            02. Farm Cover Photo
          </Text>

          <Text style={styles.sectionDescription}>
            Showcase your farm, crops, animals or agricultural business.
          </Text>

          {(coverUri || farmCover) ? (
            <Image
              source={{ uri: coverUri || farmCover }}
              style={styles.coverPreview}
              contentFit="cover"
            />
          ) : (
            <View style={styles.coverPlaceholder}>
              <Text style={styles.coverPlaceholderIcon}>🌾</Text>
              <Text style={styles.coverPlaceholderText}>
                Your Farm Cover
              </Text>
            </View>
          )}

          <TouchableOpacity
            onPress={pickCover}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>
              🖼️ Change Farm Cover
            </Text>
          </TouchableOpacity>
        </View>

        {/* FARM INFORMATION */}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            03. Farm Information
          </Text>

          <Text style={styles.sectionDescription}>
            Tell people about your agricultural business.
          </Text>

          <Text style={styles.inputLabel}>
            Farm or Business Name *
          </Text>

          <TextInput
            placeholder="Enter your farm name"
            placeholderTextColor="#94A3B8"
            value={farmName}
            onChangeText={setFarmName}
            style={styles.input}
          />

          <Text style={styles.inputLabel}>
            Farm Type *
          </Text>

          <View style={styles.selectedTypeBox}>
            <Text style={styles.selectedTypeIcon}>
              {selectedFarmType?.icon || "🌱"}
            </Text>

            <Text style={styles.selectedTypeText}>
              {farmType || "Select a farm type below"}
            </Text>
          </View>

          <Text style={styles.categoryHeading}>
            SELECT FARM TYPE
          </Text>

          <View style={styles.categoryGrid}>
            {FARM_TYPES.map((item) => {
              const selected = farmType === item.name;

              return (
                <TouchableOpacity
                  key={item.name}
                  activeOpacity={0.8}
                  onPress={() => setFarmType(item.name)}
                  style={[
                    styles.categoryChip,
                    selected && styles.categoryChipSelected,
                  ]}
                >
                  <Text style={styles.categoryIcon}>
                    {item.icon}
                  </Text>

                  <Text
                    style={[
                      styles.categoryText,
                      selected && styles.categoryTextSelected,
                    ]}
                  >
                    {item.name}
                  </Text>

                  {selected && (
                    <Text style={styles.categoryCheck}>✓</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* LOCATION */}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            04. Farm Location
          </Text>

          <Text style={styles.sectionDescription}>
            Help buyers and suppliers find your farm.
          </Text>

          <Text style={styles.inputLabel}>
            Region *
          </Text>

          <TextInput
            placeholder="Enter your region"
            placeholderTextColor="#94A3B8"
            value={region}
            onChangeText={setRegion}
            style={styles.input}
          />

          <Text style={styles.inputLabel}>
            District *
          </Text>

          <TextInput
            placeholder="Enter your district"
            placeholderTextColor="#94A3B8"
            value={district}
            onChangeText={setDistrict}
            style={styles.input}
          />
        </View>

        {/* BIO */}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            05. About Your Farm
          </Text>

          <Text style={styles.sectionDescription}>
            Describe your products, services, experience or operations.
          </Text>

          <TextInput
            placeholder="Tell buyers about your farm..."
            placeholderTextColor="#94A3B8"
            value={bio}
            onChangeText={setBio}
            multiline
            textAlignVertical="top"
            style={styles.bioInput}
          />

          <Text style={styles.characterCount}>
            {bio.length} characters
          </Text>
        </View>

        {/* SAVE BUTTON */}

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={saveFarm}
          disabled={saving}
          style={[
            styles.saveButton,
            saving && styles.saveButtonDisabled,
          ]}
        >
          {saving ? (
            <View style={styles.savingRow}>
              <ActivityIndicator color={WHITE} />

              <Text style={styles.saveButtonText}>
                Saving Changes...
              </Text>
            </View>
          ) : (
            <Text style={styles.saveButtonText}>
              ✓ Save Farm Changes
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.cancelButton}
          disabled={saving}
        >
          <Text style={styles.cancelButtonText}>
            Cancel
          </Text>
        </TouchableOpacity>

        <Text style={styles.footerText}>
          NASARA • Growing Agricultural Businesses Across Africa
        </Text>
      </ScrollView>

      {/* =================================================
          SHOW MESSAGE MODAL
      ================================================= */}

      <Modal
        visible={dialog.visible}
        transparent
        animationType="fade"
        onRequestClose={closeDialog}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.dialogCard}>
            <View
              style={[
                styles.dialogIcon,
                {
                  backgroundColor: dialog.danger
                    ? "#FEE2E2"
                    : GOLD_LIGHT,
                },
              ]}
            >
              <Text style={styles.dialogIconText}>
                {dialog.danger ? "⚠️" : "✓"}
              </Text>
            </View>

            <Text style={styles.dialogTitle}>
              {dialog.title}
            </Text>

            <Text style={styles.dialogMessage}>
              {dialog.message}
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleDialogConfirm}
              style={styles.dialogButton}
            >
              <Text style={styles.dialogButtonText}>
                {dialog.confirmLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  scrollContent: {
    paddingBottom: 35,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: NAVY,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingLogo: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: GOLD,
    color: NAVY,
    fontSize: 38,
    fontWeight: "900",
    textAlign: "center",
    textAlignVertical: "center",
    overflow: "hidden",
  },

  loadingText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 15,
  },

  // HEADER

  header: {
    backgroundColor: NAVY,
    paddingHorizontal: 17,
    paddingTop: 12,
    paddingBottom: 20,
    flexDirection: "row",
    alignItems: "center",
  },

  backButton: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: NAVY_LIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  backButtonText: {
    color: WHITE,
    fontSize: 32,
    lineHeight: 36,
  },

  headerTextContainer: {
    flex: 1,
    marginLeft: 12,
  },

  headerTitle: {
    color: WHITE,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 1,
  },

  headerSubtitle: {
    color: "#B7C3D9",
    fontSize: 10,
    marginTop: 4,
  },

  headerBadge: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
  },

  headerBadgeText: {
    fontSize: 22,
  },

  // INTRO

  introCard: {
    backgroundColor: NAVY,
    margin: 15,
    padding: 19,
    borderRadius: 17,
    borderBottomWidth: 4,
    borderBottomColor: GOLD,
  },

  introTitle: {
    color: GOLD,
    fontSize: 18,
    fontWeight: "900",
  },

  introText: {
    color: "#D5DDED",
    fontSize: 12,
    lineHeight: 20,
    marginTop: 8,
  },

  // SECTION

  sectionCard: {
    backgroundColor: WHITE,
    marginHorizontal: 15,
    marginBottom: 14,
    borderRadius: 17,
    padding: 17,
    borderWidth: 1,
    borderColor: BORDER,
  },

  sectionTitle: {
    color: NAVY,
    fontSize: 16,
    fontWeight: "900",
  },

  sectionDescription: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 18,
    marginTop: 5,
    marginBottom: 17,
  },

  // LOGO

  logoPreviewContainer: {
    alignItems: "center",
    marginVertical: 12,
  },

  logoPreview: {
    width: 115,
    height: 115,
    borderRadius: 30,
    borderWidth: 3,
    borderColor: GOLD,
  },

  logoPlaceholder: {
    width: 115,
    height: 115,
    borderRadius: 30,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
  },

  logoPlaceholderIcon: {
    fontSize: 48,
  },

  secondaryButton: {
    backgroundColor: NAVY,
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
  },

  secondaryButtonText: {
    color: WHITE,
    fontWeight: "800",
    fontSize: 12,
  },

  // COVER

  coverPreview: {
    width: "100%",
    height: 180,
    borderRadius: 13,
    backgroundColor: BACKGROUND,
  },

  coverPlaceholder: {
    width: "100%",
    height: 180,
    borderRadius: 13,
    backgroundColor: NAVY_LIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  coverPlaceholderIcon: {
    fontSize: 42,
  },

  coverPlaceholderText: {
    color: GOLD,
    fontWeight: "900",
    marginTop: 8,
  },

  // INPUTS

  inputLabel: {
    color: NAVY,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 8,
    marginTop: 13,
  },

  input: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FAFBFD",
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 14,
    fontSize: 13,
    color: NAVY,
  },

  // CATEGORY

  selectedTypeBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: GOLD_LIGHT,
    borderWidth: 1,
    borderColor: "#F0D98D",
    padding: 13,
    borderRadius: 11,
    marginBottom: 16,
  },

  selectedTypeIcon: {
    fontSize: 23,
    marginRight: 10,
  },

  selectedTypeText: {
    flex: 1,
    color: NAVY,
    fontWeight: "800",
    fontSize: 12,
  },

  categoryHeading: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
    marginBottom: 10,
  },

  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    maxWidth: "100%",
  },

  categoryChipSelected: {
    backgroundColor: NAVY,
    borderColor: GOLD,
  },

  categoryIcon: {
    fontSize: 15,
    marginRight: 6,
  },

  categoryText: {
    color: "#475569",
    fontSize: 10,
    fontWeight: "700",
    flexShrink: 1,
  },

  categoryTextSelected: {
    color: WHITE,
  },

  categoryCheck: {
    color: GOLD,
    fontWeight: "900",
    marginLeft: 6,
  },

  // BIO

  bioInput: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FAFBFD",
    borderRadius: 11,
    padding: 13,
    minHeight: 125,
    color: NAVY,
    fontSize: 13,
    lineHeight: 21,
  },

  characterCount: {
    textAlign: "right",
    color: MUTED,
    fontSize: 10,
    marginTop: 7,
  },

  // SAVE

  saveButton: {
    backgroundColor: NAVY,
    marginHorizontal: 15,
    padding: 17,
    borderRadius: 14,
    alignItems: "center",
    borderBottomWidth: 4,
    borderBottomColor: GOLD,
  },

  saveButtonDisabled: {
    opacity: 0.7,
  },

  savingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  saveButtonText: {
    color: WHITE,
    fontWeight: "900",
    fontSize: 14,
  },

  cancelButton: {
    alignItems: "center",
    padding: 15,
    marginTop: 5,
  },

  cancelButtonText: {
    color: MUTED,
    fontWeight: "800",
    fontSize: 13,
  },

  footerText: {
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 9,
    marginTop: 15,
    marginHorizontal: 20,
  },

  // MESSAGE MODAL

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 18, 39, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
  },

  dialogCard: {
    width: "100%",
    backgroundColor: WHITE,
    borderRadius: 22,
    padding: 23,
    alignItems: "center",
  },

  dialogIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: GOLD_LIGHT,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
  },

  dialogIconText: {
    color: NAVY,
    fontSize: 25,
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

  dialogButton: {
    width: "100%",
    backgroundColor: NAVY,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 22,
  },

  dialogButtonText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
  },
});