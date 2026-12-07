import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

// ============================================================
// 🌾 NASARA FARM TYPES
// ============================================================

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

// ============================================================
// 👨‍🌾 NASARA SELLER / AGRICULTURAL BUSINESS TYPES
// ============================================================

const SELLER_TYPES = [
  { name: "Farmer", icon: "👨‍🌾" },
  { name: "Crop Farmer", icon: "🌾" },
  { name: "Vegetable Farmer", icon: "🥬" },
  { name: "Fruit Farmer", icon: "🍎" },
  { name: "Cash Crop Farmer", icon: "💰" },
  { name: "Cocoa Farmer", icon: "🍫" },
  { name: "Cashew Farmer", icon: "🥜" },
  { name: "Shea Nut Producer", icon: "🌰" },
  { name: "Oil Palm Producer", icon: "🌴" },
  { name: "Coconut Farmer", icon: "🥥" },
  { name: "Rubber Producer", icon: "🌳" },
  { name: "Coffee Farmer", icon: "☕" },
  { name: "Cotton Farmer", icon: "🧶" },
  { name: "Tobacco Farmer", icon: "🌿" },
  { name: "Kola Nut Producer", icon: "🌰" },
  { name: "Organic Farmer", icon: "♻️" },
  { name: "Greenhouse Farmer", icon: "🏡" },
  { name: "Livestock Farmer", icon: "🐄" },
  { name: "Cattle Farmer", icon: "🐂" },
  { name: "Goat Farmer", icon: "🐐" },
  { name: "Sheep Farmer", icon: "🐑" },
  { name: "Pig Farmer", icon: "🐖" },
  { name: "Dairy Farmer", icon: "🥛" },
  { name: "Poultry Farmer", icon: "🐔" },
  { name: "Fish Farmer", icon: "🐟" },
  { name: "Bee Keeper", icon: "🐝" },
  { name: "Snail Farmer", icon: "🐌" },
  { name: "Mushroom Farmer", icon: "🍄" },
  { name: "Seed Producer", icon: "🌱" },
  { name: "Nursery Operator", icon: "🪴" },
  { name: "Fertilizer Dealer", icon: "🧪" },
  { name: "Seed Dealer", icon: "🌱" },
  { name: "Agrochemical Dealer", icon: "🧴" },
  { name: "Animal Feed Supplier", icon: "🌽" },
  { name: "Veterinary Supplier", icon: "🩺" },
  { name: "Veterinary Service Provider", icon: "🐾" },
  { name: "Farm Equipment Dealer", icon: "🚜" },
  { name: "Farm Machinery Operator", icon: "⚙️" },
  { name: "Irrigation Specialist", icon: "💧" },
  { name: "Farm Tools Dealer", icon: "🛠️" },
  { name: "Agricultural Input Supplier", icon: "📦" },
  { name: "Farm Service Provider", icon: "🤝" },
  { name: "Agricultural Consultant", icon: "📊" },
  { name: "Agricultural Extension Officer", icon: "🎓" },
  { name: "Farm Manager", icon: "👨‍💼" },
  { name: "Agricultural Processor", icon: "🏭" },
  { name: "Food Processor", icon: "🥫" },
  { name: "Agricultural Aggregator", icon: "📦" },
  { name: "Cash Crop Aggregator", icon: "🚛" },
  { name: "Cocoa Buyer", icon: "🍫" },
  { name: "Cashew Buyer", icon: "🥜" },
  { name: "Agricultural Trader", icon: "🤝" },
  { name: "Produce Wholesaler", icon: "🏬" },
  { name: "Agricultural Retailer", icon: "🛒" },
  { name: "Agricultural Transporter", icon: "🚚" },
  { name: "Cold Storage Provider", icon: "❄️" },
  { name: "Grain Storage Provider", icon: "🏚️" },
  { name: "Agricultural Cooperative", icon: "👥" },
  { name: "Other Agricultural Business", icon: "🏢" },
];
// ============================================================
// 📤 IMAGE UPLOAD
// ============================================================

const uploadFile = async (uri: string): Promise<string> => {
  const formData = new FormData();

  if (Platform.OS === "web") {
    const response = await fetch(uri);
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

  const res = await fetch(
    "https://nasara-upload-server.onrender.com/upload",
    {
      method: "POST",
      body: formData,
    }
  );

  const data = await res.json();

  if (!res.ok || !data?.url) {
    throw new Error(
      data?.error || "Image upload failed."
    );
  }

  return data.url;
};

// ============================================================
// 🌾 CREATE FARM SCREEN
// ============================================================

export default function CreateFarmScreen() {
  const router = useRouter();

  const [farmName, setFarmName] = useState("");
  const [farmType, setFarmType] = useState("");
  const [sellerType, setSellerType] = useState("");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [bio, setBio] = useState("");

  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [coverUri, setCoverUri] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);

  // ==========================================================
  // 🔔 CROSS-PLATFORM MESSAGE
  // ==========================================================

  const showMessage = (
    title: string,
    message?: string,
    onClose?: () => void
  ) => {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.alert(
          message ? `${title}\n\n${message}` : title
        );
      }

      onClose?.();
      return;
    }

    Alert.alert(
      title,
      message || "",
      [
        {
          text: "OK",
          onPress: onClose,
        },
      ]
    );
  };

  // ==========================================================
  // 🖼️ IMAGE PICKER
  // ==========================================================

  const pickLogo = async () => {
    try {
      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.8,
        });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setLogoUri(result.assets[0].uri);
      }
    } catch (error) {
      showMessage(
        "Image Selection Failed",
        "Could not select your farm logo."
      );
    }
  };

  const pickCover = async () => {
    try {
      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 0.8,
        });

      if (!result.canceled && result.assets?.[0]?.uri) {
        setCoverUri(result.assets[0].uri);
      }
    } catch (error) {
      showMessage(
        "Image Selection Failed",
        "Could not select your farm cover."
      );
    }
  };

  // ==========================================================
  // 📸 COMPRESS IMAGE
  // ==========================================================

  const compressImage = async (uri: string) => {
    const compressed =
      await ImageManipulator.manipulateAsync(
        uri,
        [
          {
            resize: {
              width: 1200,
            },
          },
        ],
        {
          compress: 0.7,
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

    return compressed.uri;
  };

  // ==========================================================
  // 🚀 CREATE FARM
  // ==========================================================

  const createFarm = async () => {
    if (loading) return;

    try {
      if (!farmName.trim()) {
        showMessage(
          "Farm Name Required",
          "Please enter your farm name."
        );
        return;
      }

      if (!farmType) {
        showMessage(
          "Farm Type Required",
          "Please select the type of farming you operate."
        );
        return;
      }

      if (!sellerType) {
        showMessage(
          "Seller Type Required",
          "Please select your farmer or agricultural business category."
        );
        return;
      }

      setLoading(true);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        showMessage(
          "Login Required",
          "Please log in before creating your farm."
        );
        return;
      }

      // Check whether the user already has a farm.

      const {
        data: existingFarm,
        error: existingFarmError,
      } = await (supabase as any)
        .from("farm_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      if (existingFarmError) throw existingFarmError;

      if (existingFarm) {
        showMessage(
          "Farm Already Exists",
          "You can only create one farm with your account."
        );
        return;
      }

      let logoUrl: string | null = null;
      let coverUrl: string | null = null;

      // Upload farm logo.

      if (logoUri) {
        const compressedLogo = await compressImage(logoUri);
        logoUrl = await uploadFile(compressedLogo);
      }

      // Upload farm cover.

      if (coverUri) {
        const compressedCover = await compressImage(coverUri);
        coverUrl = await uploadFile(compressedCover);
      }

      // Create farm profile.

      const { data, error } = await (supabase as any)
        .from("farm_profiles")
        .insert({
          user_id: user.id,

          farm_name: farmName.trim(),

          farm_type: farmType,

          seller_type: sellerType,

          region: region.trim(),

          district: district.trim(),

          bio: bio.trim(),

          farm_logo: logoUrl,

          profile_photo: logoUrl,

          farm_cover: coverUrl,

          cover_photo: coverUrl,

          is_verified: false,

          verified_farm: false,

          rating: 0,

          reviews_count: 0,

          total_sales: 0,

          total_animals_sold: 0,

          poultry_count: 0,

          goat_count: 0,

          sheep_count: 0,

          cow_count: 0,
        })
        .select()
        .single();

      if (error) throw error;

      showMessage(
        "Farm Created Successfully 🎉",
        "Welcome to Nasara Farm! Your agricultural business profile is ready.",
        () => {
          router.push({
            pathname: "/farm/[id]",
            params: {
              id: data.id,
            },
          });
        }
      );
    } catch (err: any) {
      console.log("CREATE FARM ERROR:", err);

      showMessage(
        "Farm Creation Failed",
        err?.message || "Could not create your farm. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================
  // 🧩 REUSABLE SECTION HEADER
  // ==========================================================

  const SectionHeader = ({
    number,
    title,
    description,
  }: {
    number: string;
    title: string;
    description: string;
  }) => (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionNumber}>
        <Text style={styles.sectionNumberText}>
          {number}
        </Text>
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>
          {title}
        </Text>

        <Text style={styles.sectionDescription}>
          {description}
        </Text>
      </View>
    </View>
  );

  // ==========================================================
  // 🏷️ FARM TYPE SELECTOR
  // ==========================================================

  const renderFarmTypes = () => (
    <View style={styles.optionsContainer}>
      {FARM_TYPES.map((item) => {
        const selected = farmType === item.name;

        return (
          <TouchableOpacity
            key={item.name}
            activeOpacity={0.8}
            onPress={() => setFarmType(item.name)}
            style={[
              styles.optionCard,
              selected && styles.optionCardSelected,
            ]}
          >
            <Text style={styles.optionIcon}>
              {item.icon}
            </Text>

            <Text
              style={[
                styles.optionText,
                selected && styles.optionTextSelected,
              ]}
            >
              {item.name}
            </Text>

            {selected && (
              <Text style={styles.optionCheck}>
                ✓
              </Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  // ==========================================================
  // 👨‍🌾 SELLER TYPE SELECTOR
  // ==========================================================

  const renderSellerTypes = () => (
    <View style={styles.optionsContainer}>
      {SELLER_TYPES.map((item) => {
        const selected = sellerType === item.name;

        return (
          <TouchableOpacity
            key={item.name}
            activeOpacity={0.8}
            onPress={() => setSellerType(item.name)}
            style={[
              styles.optionCard,
              selected && styles.optionCardSelected,
            ]}
          >
            <Text style={styles.optionIcon}>
              {item.icon}
            </Text>

            <Text
              style={[
                styles.optionText,
                selected && styles.optionTextSelected,
              ]}
            >
              {item.name}
            </Text>

            {selected && (
              <Text style={styles.optionCheck}>
                ✓
              </Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );

  // ==========================================================
  // 🎨 MAIN UI
  // ==========================================================

  return (
    <View style={styles.screen}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* HERO HEADER */}

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.backButton}
            >
              <Text style={styles.backButtonText}>
                ‹
              </Text>
            </TouchableOpacity>

            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>
                NASARA FARM
              </Text>
            </View>
          </View>

          <Text style={styles.heroIcon}>
            🌾
          </Text>

          <Text style={styles.heroTitle}>
            Create Your Farm
          </Text>

          <Text style={styles.heroDescription}>
            Build your agricultural business presence on Nasara.
            Connect with buyers, showcase your products and grow
            your farming business.
          </Text>

          <View style={styles.heroFeatures}>
            <View style={styles.heroFeature}>
              <Text style={styles.heroFeatureIcon}>🛒</Text>
              <Text style={styles.heroFeatureText}>
                Sell Products
              </Text>
            </View>

            <View style={styles.heroFeature}>
              <Text style={styles.heroFeatureIcon}>🤝</Text>
              <Text style={styles.heroFeatureText}>
                Find Buyers
              </Text>
            </View>

            <View style={styles.heroFeature}>
              <Text style={styles.heroFeatureIcon}>📈</Text>
              <Text style={styles.heroFeatureText}>
                Grow Business
              </Text>
            </View>
          </View>
        </View>

        {/* FORM */}

        <View style={styles.formContainer}>
          {/* SECTION 1 */}

          <SectionHeader
            number="01"
            title="Farm Information"
            description="Tell customers about your agricultural business."
          />

          <View style={styles.field}>
            <Text style={styles.label}>
              Farm / Business Name *
            </Text>

            <TextInput
              placeholder="e.g. Northern Star Farms"
              placeholderTextColor="#64748b"
              value={farmName}
              onChangeText={setFarmName}
              style={styles.input}
              maxLength={100}
            />
          </View>

          {/* SECTION 2 */}

          <View style={styles.sectionDivider} />

          <SectionHeader
            number="02"
            title="Farm Type"
            description="Select the main agricultural activities of your farm."
          />

          {renderFarmTypes()}

          {farmType !== "" && (
            <View style={styles.selectedInfo}>
              <Text style={styles.selectedInfoText}>
                ✓ Selected: {farmType}
              </Text>
            </View>
          )}

          {/* SECTION 3 */}

          <View style={styles.sectionDivider} />

          <SectionHeader
            number="03"
            title="Farmer / Seller Category"
            description="Choose the category that best describes your role."
          />

          {renderSellerTypes()}

          {sellerType !== "" && (
            <View style={styles.selectedInfo}>
              <Text style={styles.selectedInfoText}>
                ✓ Selected: {sellerType}
              </Text>
            </View>
          )}

          {/* SECTION 4 */}

          <View style={styles.sectionDivider} />

          <SectionHeader
            number="04"
            title="Location"
            description="Help buyers discover your farm and business."
          />

          <View style={styles.field}>
            <Text style={styles.label}>
              Region
            </Text>

            <TextInput
              placeholder="Enter your region"
              placeholderTextColor="#64748b"
              value={region}
              onChangeText={setRegion}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              District
            </Text>

            <TextInput
              placeholder="Enter your district"
              placeholderTextColor="#64748b"
              value={district}
              onChangeText={setDistrict}
              style={styles.input}
            />
          </View>

          {/* SECTION 5 */}

          <View style={styles.sectionDivider} />

          <SectionHeader
            number="05"
            title="About Your Farm"
            description="Introduce your farm, products and services to customers."
          />

          <View style={styles.field}>
            <Text style={styles.label}>
              Farm Bio
            </Text>

            <TextInput
              placeholder="Tell buyers about your farm, what you produce, your experience and the services you offer..."
              placeholderTextColor="#64748b"
              value={bio}
              onChangeText={setBio}
              multiline
              textAlignVertical="top"
              style={[
                styles.input,
                styles.bioInput,
              ]}
              maxLength={1000}
            />

            <Text style={styles.characterCount}>
              {bio.length}/1000 characters
            </Text>
          </View>

          {/* SECTION 6 */}

          <View style={styles.sectionDivider} />

          <SectionHeader
            number="06"
            title="Farm Branding"
            description="Give your farm a professional identity on Nasara."
          />

          {/* LOGO */}

          <View style={styles.uploadCard}>
            <View style={styles.uploadHeader}>
              <View style={styles.uploadIconBox}>
                <Text style={styles.uploadIcon}>
                  🏷️
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.uploadTitle}>
                  Farm Logo
                </Text>

                <Text style={styles.uploadDescription}>
                  Upload your farm or business logo.
                </Text>
              </View>
            </View>

            {logoUri ? (
              <View style={styles.logoPreviewContainer}>
                <Image
                  source={{ uri: logoUri }}
                  style={styles.logoPreview}
                />

                <TouchableOpacity
                  onPress={() => setLogoUri(null)}
                  style={styles.removeImageButton}
                >
                  <Text style={styles.removeImageText}>
                    Remove Logo
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={pickLogo}
                activeOpacity={0.8}
                style={styles.uploadButton}
              >
                <Text style={styles.uploadButtonText}>
                  ＋ Select Farm Logo
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* COVER */}

          <View style={styles.uploadCard}>
            <View style={styles.uploadHeader}>
              <View style={styles.uploadIconBox}>
                <Text style={styles.uploadIcon}>
                  🖼️
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.uploadTitle}>
                  Farm Cover Photo
                </Text>

                <Text style={styles.uploadDescription}>
                  Showcase your farm, crops or facilities.
                </Text>
              </View>
            </View>

            {coverUri ? (
              <View>
                <Image
                  source={{ uri: coverUri }}
                  style={styles.coverPreview}
                />

                <TouchableOpacity
                  onPress={() => setCoverUri(null)}
                  style={styles.removeImageButton}
                >
                  <Text style={styles.removeImageText}>
                    Remove Cover
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={pickCover}
                activeOpacity={0.8}
                style={styles.uploadButton}
              >
                <Text style={styles.uploadButtonText}>
                  ＋ Select Cover Photo
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* INFORMATION NOTE */}

          <View style={styles.infoCard}>
            <Text style={styles.infoIcon}>
              💡
            </Text>

            <View style={{ flex: 1 }}>
              <Text style={styles.infoTitle}>
                Grow with Nasara
              </Text>

              <Text style={styles.infoDescription}>
                After creating your farm, you can showcase
                agricultural products, connect with buyers,
                manage orders and grow your agricultural
                business through Nasara.
              </Text>
            </View>
          </View>

          {/* SUBMIT */}

          <TouchableOpacity
            disabled={loading}
            activeOpacity={0.85}
            onPress={createFarm}
            style={[
              styles.createButton,
              loading && styles.createButtonDisabled,
            ]}
          >
            {loading ? (
              <View style={styles.loadingContent}>
                <ActivityIndicator color="#0B1730" />

                <Text style={styles.createButtonText}>
                  Creating Your Farm...
                </Text>
              </View>
            ) : (
              <Text style={styles.createButtonText}>
                🌾 CREATE MY FARM
              </Text>
            )}
          </TouchableOpacity>

          <Text style={styles.footerText}>
            Powered by NASARA • Africa's Digital Business Ecosystem
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

// ============================================================
// 🎨 NASARA NAVY / GOLD / WHITE DESIGN
// ============================================================

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0B1730",
  },

  scrollContent: {
    paddingBottom: 45,
  },

  hero: {
    backgroundColor: "#101F3D",
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 25,
    borderBottomWidth: 1,
    borderBottomColor: "#D4A62A",
  },

  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#1E3152",
    alignItems: "center",
    justifyContent: "center",
  },

  backButtonText: {
    color: "#FFFFFF",
    fontSize: 32,
    lineHeight: 36,
  },

  heroBadge: {
    backgroundColor: "#D4A62A",
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
  },

  heroBadgeText: {
    color: "#0B1730",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
  },

  heroIcon: {
    fontSize: 48,
    marginTop: 25,
  },

  heroTitle: {
    color: "#FFFFFF",
    fontSize: 29,
    fontWeight: "900",
    marginTop: 10,
  },

  heroDescription: {
    color: "#CBD5E1",
    fontSize: 14,
    lineHeight: 22,
    marginTop: 9,
    maxWidth: 520,
  },

  heroFeatures: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
    marginTop: 23,
  },

  heroFeature: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1E3152",
    borderWidth: 1,
    borderColor: "#344765",
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: 10,
  },

  heroFeatureIcon: {
    fontSize: 14,
    marginRight: 6,
  },

  heroFeatureText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },

  formContainer: {
    paddingHorizontal: 17,
    paddingTop: 25,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
  },

  sectionNumber: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: "#D4A62A",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  sectionNumberText: {
    color: "#0B1730",
    fontSize: 14,
    fontWeight: "900",
  },

  sectionTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
  },

  sectionDescription: {
    color: "#94A3B8",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 3,
  },

  sectionDivider: {
    height: 1,
    backgroundColor: "#293B59",
    marginVertical: 25,
  },

  field: {
    marginBottom: 17,
  },

  label: {
    color: "#F8FAFC",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 9,
  },

  input: {
    backgroundColor: "#142541",
    borderWidth: 1,
    borderColor: "#344765",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: "#FFFFFF",
    fontSize: 14,
  },

  bioInput: {
    minHeight: 125,
    paddingTop: 14,
    lineHeight: 21,
  },

  characterCount: {
    color: "#94A3B8",
    fontSize: 11,
    textAlign: "right",
    marginTop: 6,
  },

  optionsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
  },

  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#142541",
    borderWidth: 1,
    borderColor: "#344765",
    borderRadius: 11,
    paddingHorizontal: 11,
    paddingVertical: 10,
    maxWidth: "100%",
  },

  optionCardSelected: {
    backgroundColor: "#3B321C",
    borderColor: "#D4A62A",
  },

  optionIcon: {
    fontSize: 16,
    marginRight: 7,
  },

  optionText: {
    color: "#CBD5E1",
    fontSize: 11,
    fontWeight: "600",
    flexShrink: 1,
  },

  optionTextSelected: {
    color: "#FACC15",
    fontWeight: "900",
  },

  optionCheck: {
    color: "#FACC15",
    fontSize: 13,
    fontWeight: "900",
    marginLeft: 7,
  },

  selectedInfo: {
    backgroundColor: "#1D382D",
    borderWidth: 1,
    borderColor: "#287A4A",
    borderRadius: 9,
    padding: 11,
    marginTop: 13,
  },

  selectedInfoText: {
    color: "#86EFAC",
    fontSize: 12,
    fontWeight: "800",
  },

  uploadCard: {
    backgroundColor: "#142541",
    borderWidth: 1,
    borderColor: "#344765",
    borderRadius: 15,
    padding: 15,
    marginBottom: 15,
  },

  uploadHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },

  uploadIconBox: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: "#293B59",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  uploadIcon: {
    fontSize: 20,
  },

  uploadTitle: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "800",
  },

  uploadDescription: {
    color: "#94A3B8",
    fontSize: 11,
    marginTop: 4,
  },

  uploadButton: {
    backgroundColor: "#253958",
    borderWidth: 1,
    borderColor: "#D4A62A",
    borderStyle: "dashed",
    padding: 14,
    borderRadius: 10,
    alignItems: "center",
  },

  uploadButtonText: {
    color: "#FACC15",
    fontSize: 13,
    fontWeight: "800",
  },

  logoPreviewContainer: {
    alignItems: "center",
  },

  logoPreview: {
    width: 115,
    height: 115,
    borderRadius: 58,
    borderWidth: 3,
    borderColor: "#D4A62A",
    backgroundColor: "#FFFFFF",
  },

  coverPreview: {
    width: "100%",
    height: 180,
    borderRadius: 11,
    backgroundColor: "#253958",
  },

  removeImageButton: {
    alignSelf: "center",
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 7,
  },

  removeImageText: {
    color: "#FCA5A5",
    fontSize: 12,
    fontWeight: "800",
  },

  infoCard: {
    flexDirection: "row",
    backgroundColor: "#1C2D49",
    borderWidth: 1,
    borderColor: "#A98225",
    borderRadius: 13,
    padding: 15,
    marginTop: 10,
  },

  infoIcon: {
    fontSize: 23,
    marginRight: 12,
  },

  infoTitle: {
    color: "#FACC15",
    fontSize: 14,
    fontWeight: "900",
  },

  infoDescription: {
    color: "#CBD5E1",
    fontSize: 12,
    lineHeight: 20,
    marginTop: 6,
  },

  createButton: {
    backgroundColor: "#D4A62A",
    paddingVertical: 17,
    paddingHorizontal: 15,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 25,
    shadowColor: "#000000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: {
      width: 0,
      height: 4,
    },
    elevation: 4,
  },

  createButtonDisabled: {
    opacity: 0.65,
  },

  createButtonText: {
    color: "#0B1730",
    fontSize: 15,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  loadingContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  footerText: {
    color: "#64748B",
    textAlign: "center",
    fontSize: 10,
    marginTop: 20,
    lineHeight: 17,
  },
});