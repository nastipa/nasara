import * as ImagePicker from "expo-image-picker";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

// ======================================================
// NASARA FARM — ADD STOCK
// Farm Produce | Farm Inputs | Farm Services
// ======================================================

const COLORS = {
  navy: "#102A43",
  navyLight: "#193D5C",
  green: "#16834A",
  greenLight: "#E8F5ED",
  gold: "#D9A441",
  background: "#F5F7F9",
  white: "#FFFFFF",
  text: "#172B3A",
  muted: "#718096",
  border: "#E2E8F0",
  input: "#F8FAFC",
  red: "#DC2626",
};

type ListingType = "produce" | "input" | "service";

const LISTING_TYPES: {
  id: ListingType;
  title: string;
  subtitle: string;
  icon: string;
}[] = [
  {
    id: "produce",
    title: "Farm Produce",
    subtitle: "Crops, livestock and harvested products",
    icon: "🌾",
  },
  {
    id: "input",
    title: "Farm Inputs",
    subtitle: "Seeds, fertilisers, tools and supplies",
    icon: "🧑‍🌾",
  },
  {
    id: "service",
    title: "Farm Services",
    subtitle: "Agricultural services and expertise",
    icon: "🚜",
  },
];

// ======================================================
// FARM PRODUCE CATEGORIES
// ======================================================

const PRODUCE_CATEGORIES: Record<string, string[]> = {
  "Cereals & Grains": [
    "Maize",
    "White Maize",
    "Yellow Maize",
    "Rice",
    "Local Rice",
    "Imported Rice",
    "Millet",
    "Pearl Millet",
    "Sorghum",
    "Wheat",
    "Fonio",
    "Barley",
    "Oats",
  ],

  "Roots & Tubers": [
    "Yam",
    "White Yam",
    "Water Yam",
    "Cassava",
    "Sweet Potato",
    "Cocoyam",
    "Irish Potato",
    "Ginger",
    "Turmeric",
  ],

  "Legumes & Nuts": [
    "Groundnuts",
    "Cowpea",
    "Black-eyed Beans",
    "Soybeans",
    "Bambara Beans",
    "Pigeon Peas",
    "Common Beans",
    "Cashew Nuts",
    "Shea Nuts",
  ],

  "Vegetables": [
    "Tomatoes",
    "Fresh Pepper",
    "Chilli Pepper",
    "Bell Pepper",
    "Onions",
    "Okra",
    "Garden Eggs",
    "Cabbage",
    "Carrots",
    "Lettuce",
    "Cucumber",
    "Eggplant",
    "Kontomire",
    "Spinach",
    "Green Beans",
    "Pumpkin",
    "Garlic",
    "Spring Onions",
    "Bitter Leaf",
  ],

  "Fruits": [
    "Mango",
    "Orange",
    "Banana",
    "Plantain",
    "Pineapple",
    "Watermelon",
    "Pawpaw",
    "Avocado",
    "Coconut",
    "Lemon",
    "Lime",
    "Guava",
    "Passion Fruit",
    "Cashew Apple",
    "Tangerine",
  ],

  "Cash & Industrial Crops": [
    "Cocoa",
    "Cotton",
    "Oil Palm",
    "Rubber",
    "Tobacco",
    "Sugarcane",
    "Kenaf",
    "Shea",
  ],

  "Other Crops": [
    "Mushrooms",
    "Moringa",
    "Aloe Vera",
    "Bamboo",
    "Other Crop",
  ],

  "Livestock": [
    "Cattle",
    "Cow",
    "Bull",
    "Calf",
    "Goat",
    "Sheep",
    "Pig",
    "Rabbit",
    "Donkey",
    "Other Livestock",
  ],

  "Poultry": [
    "Chicken",
    "Broiler Chicken",
    "Layer Chicken",
    "Turkey",
    "Duck",
    "Guinea Fowl",
    "Quail",
    "Eggs",
    "Hatching Eggs",
    "Other Poultry",
  ],

  "Fish & Aquaculture": [
    "Tilapia",
    "Catfish",
    "Fresh Fish",
    "Smoked Fish",
    "Fingerlings",
    "Other Fish",
  ],

  "Processed Farm Products": [
    "Shea Butter",
    "Groundnut Paste",
    "Cassava Flour",
    "Gari",
    "Palm Oil",
    "Honey",
    "Dried Pepper",
    "Dried Fish",
    "Processed Rice",
    "Maize Flour",
    "Other Processed Product",
  ],
};

// ======================================================
// FARM INPUT CATEGORIES
// ======================================================

const INPUT_CATEGORIES: Record<string, string[]> = {
  "Seeds & Seedlings": [
    "Maize Seeds",
    "Rice Seeds",
    "Tomato Seeds",
    "Pepper Seeds",
    "Onion Seeds",
    "Vegetable Seeds",
    "Soybean Seeds",
    "Cowpea Seeds",
    "Groundnut Seeds",
    "Yam Seedlings",
    "Cassava Stems",
    "Plantain Suckers",
    "Fruit Seedlings",
    "Improved Seeds",
    "Other Seeds",
  ],

  "Fertilizers & Soil Products": [
    "NPK Fertilizer",
    "Urea",
    "Ammonium Sulphate",
    "Organic Fertilizer",
    "Compost",
    "Manure",
    "Foliar Fertilizer",
    "Soil Conditioner",
    "Other Fertilizer",
  ],

  "Crop Protection": [
    "Insecticide",
    "Herbicide",
    "Fungicide",
    "Pesticide",
    "Weedicide",
    "Rodenticide",
    "Biopesticide",
    "Other Crop Protection Product",
  ],

  "Farm Tools": [
    "Hoe",
    "Cutlass",
    "Shovel",
    "Spade",
    "Rake",
    "Watering Can",
    "Wheelbarrow",
    "Pruning Shears",
    "Hand Sprayer",
    "Knapsack Sprayer",
    "Other Farm Tool",
  ],

  "Farm Machinery & Equipment": [
    "Tractor",
    "Plough",
    "Harvester",
    "Planter",
    "Thresher",
    "Sheller",
    "Water Pump",
    "Generator",
    "Motorized Sprayer",
    "Maize Sheller",
    "Other Farm Equipment",
  ],

  "Irrigation Equipment": [
    "Drip Irrigation Kit",
    "Sprinkler",
    "Irrigation Pipes",
    "Water Pump",
    "Water Tank",
    "Irrigation Hose",
    "Other Irrigation Equipment",
  ],

  "Animal & Poultry Feed": [
    "Broiler Feed",
    "Layer Feed",
    "Chick Mash",
    "Grower Feed",
    "Pig Feed",
    "Cattle Feed",
    "Goat Feed",
    "Sheep Feed",
    "Fish Feed",
    "Poultry Supplements",
    "Other Animal Feed",
  ],

  "Veterinary Products": [
    "Vaccines",
    "Dewormer",
    "Animal Supplements",
    "Veterinary Medicine",
    "Disinfectants",
    "Other Veterinary Product",
  ],

  "Farm Packaging & Storage": [
    "Grain Bags",
    "Sacks",
    "Crates",
    "Storage Containers",
    "Tarpaulins",
    "Hermetic Bags",
    "Other Packaging Material",
  ],

  "Other Agricultural Supplies": [
    "Beekeeping Equipment",
    "Protective Clothing",
    "Farm Boots",
    "Gloves",
    "Other Agricultural Supply",
  ],
};

// ======================================================
// FARM SERVICES
// ======================================================

const SERVICE_CATEGORIES: Record<string, string[]> = {
  "Land Preparation": [
    "Tractor Ploughing",
    "Land Clearing",
    "Ridging",
    "Harrowing",
  ],

  "Crop Management": [
    "Crop Spraying",
    "Weed Control",
    "Fertilizer Application",
    "Pruning",
  ],

  "Harvesting & Post-Harvest": [
    "Harvesting",
    "Threshing",
    "Maize Shelling",
    "Crop Processing",
    "Grain Drying",
  ],

  "Animal Services": [
    "Veterinary Service",
    "Animal Vaccination",
    "Artificial Insemination",
    "Animal Health Consultation",
  ],

  "Transport & Logistics": [
    "Farm Produce Transportation",
    "Tractor Transportation",
    "Farm Input Delivery",
  ],

  "Other Farm Services": [
    "Farm Consultancy",
    "Irrigation Installation",
    "Soil Testing",
    "Farm Training",
    "Other Farm Service",
  ],
};

const STOCK_UNITS = [
  "Kg",
  "Grams",
  "Bags",
  "Tonnes",
  "Crates",
  "Pieces",
  "Bundles",
  "Boxes",
  "Litres",
  "Gallons",
  "Animals",
  "Birds",
  "Ponds",
  "Acres",
  "Hectares",
  "Hours",
  "Days",
  "Trips",
  "Other",
];

const getCategoryOptions = (type: ListingType) => {
  if (type === "produce") return PRODUCE_CATEGORIES;
  if (type === "input") return INPUT_CATEGORIES;
  return SERVICE_CATEGORIES;
};

// ======================================================
// FILE UPLOAD
// ======================================================

const uploadFile = async (uri: string): Promise<string> => {
  const formData = new FormData();

  if (Platform.OS === "web") {
    const response = await fetch(uri);
    const blob = await response.blob();

    formData.append(
      "file",
      new File([blob], "farm-stock.jpg", {
        type: blob.type || "image/jpeg",
      })
    );
  } else {
    formData.append(
      "file",
      {
        uri,
        name: "farm-stock.jpg",
        type: "image/jpeg",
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
    throw new Error("Media upload failed");
  }

  const data = await upload.json();

  if (!data?.url) {
    throw new Error("Upload did not return a media URL");
  }

  return data.url;
};

// ======================================================
// MAIN SCREEN
// ======================================================

export default function AddStockScreen() {
  const [farmId, setFarmId] = useState<number | null>(null);
  const [userId, setUserId] = useState("");

  const [listingType, setListingType] =
    useState<ListingType>("produce");

  const [category, setCategory] = useState("");
  const [productName, setProductName] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [customProduct, setCustomProduct] = useState("");

  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("");
  const [price, setPrice] = useState("");

  const [images, setImages] = useState<string[]>([]);
  const [videoUri, setVideoUri] = useState("");

  const [saving, setSaving] = useState(false);
  const [loadingFarm, setLoadingFarm] = useState(true);

  const [categorySearch, setCategorySearch] = useState("");

  const categoryOptions = useMemo(
    () => getCategoryOptions(listingType),
    [listingType]
  );

   // ============================================================
      // 🔔 CROSS-PLATFORM MESSAGE
      // ============================================================
      
      const showMessage = (
        title: string,
        message?: string
      ) => {
        if (Platform.OS === "web") {
          if (typeof window !== "undefined") {
            window.alert(
              message ? `${title}\n\n${message}` : title
            );
          }
          return;
        }
      
        Alert.alert(title, message || "");
      };
  

  const productOptions = useMemo(
    () => categoryOptions[category] || [],
    [categoryOptions, category]
  );

  const filteredProducts = useMemo(() => {
    const search = productSearch.trim().toLowerCase();

    if (!search) return productOptions;

    return productOptions.filter((item) =>
      item.toLowerCase().includes(search)
    );
  }, [productOptions, productSearch]);

  const filteredCategories = useMemo(() => {
    const search = categorySearch.trim().toLowerCase();

    return Object.keys(categoryOptions).filter((item) =>
      item.toLowerCase().includes(search)
    );
  }, [categoryOptions, categorySearch]);

  const finalProductName = customProduct.trim() || productName.trim();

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

      if (authError || !user) {
        showMessage("Login required", "Please log in to add farm stock.");
        return;
      }

      setUserId(user.id);

      const { data, error } = await (supabase as any)
        .from("farm_profiles")
        .select("id")
        .eq("user_id", user.id)
        .single();

      if (error || !data) {
       showMessage(
          "Farm profile not found",
          "Please create your farm profile before adding stock."
        );
        return;
      }

      setFarmId(data.id);
    } catch (error) {
      console.log("LOAD FARM ERROR:", error);
      showMessage("Error", "Unable to load your farm profile.");
    } finally {
      setLoadingFarm(false);
    }
  };

  // ====================================================
  // CHANGE LISTING TYPE
  // ====================================================

  const changeListingType = (type: ListingType) => {
    setListingType(type);
    setCategory("");
    setCategorySearch("");
    setProductName("");
    setProductSearch("");
    setCustomProduct("");
    setUnit("");
  };

  // ====================================================
  // SELECT MEDIA
  // ====================================================

  const pickMedia = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
      showMessage(
          "Permission required",
          "Please allow access to your photos and videos."
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.All,
          allowsMultipleSelection: true,
          quality: 0.7,
        });

      if (result.canceled) return;

      const video = result.assets.find(
        (asset) => asset.type === "video"
      );

      if (video) {
        setVideoUri(video.uri);
        setImages([]);
        return;
      }

      const newUris = result.assets.map((asset) => asset.uri);

      setVideoUri("");
      setImages((previous) => [
        ...previous,
        ...newUris,
      ]);
    } catch (error) {
      console.log("MEDIA PICKER ERROR:", error);
     showMessage("Error", "Unable to select media.");
    }
  };

  const removeImage = (index: number) => {
    setImages((previous) =>
      previous.filter((_, i) => i !== index)
    );
  };

  // ====================================================
  // SAVE STOCK
  // ====================================================

  const saveStock = async () => {
    if (saving) return;

    try {
      if (!farmId || !userId) {
       showMessage("Farm profile required");
        return;
      }

      if (!category) {
        showMessage("Select category", "Choose a category first.");
        return;
      }

      if (!finalProductName) {
        showMessage(
          "Product name required",
          "Select a product or enter its name."
        );
        return;
      }

      if (!quantity.trim() || Number(quantity) <= 0) {
        showMessage("Invalid quantity", "Enter a valid quantity.");
        return;
      }

      if (!unit.trim()) {
       showMessage("Select unit", "Choose the product unit.");
        return;
      }

      if (
        price.trim() &&
        (!Number.isFinite(Number(price)) || Number(price) < 0)
      ) {
        showMessage("Invalid price", "Enter a valid price.");
        return;
      }

      setSaving(true);

      let uploadedVideo: string | null = null;

      if (videoUri) {
        uploadedVideo = await uploadFile(videoUri);
      }

      const uploadedImages = await Promise.all(
        images.map((img) => uploadFile(img))
      );

      // -----------------------------------------------
      // SAVE FARM STOCK
      // -----------------------------------------------

      const { data: savedStock, error } = await (
        supabase as any
      )
        .from("farm_stocks")
        .insert({
          farm_id: farmId,
          user_id: userId,

          listing_type: listingType,

          category,
          product_name: finalProductName,

          description: description.trim() || null,

          quantity: Number(quantity),
          unit: unit.trim(),
          price: Number(price || 0),

          image_url: uploadedImages[0] || null,
          images: uploadedImages,
          video_url: uploadedVideo,
        })
        .select("id")
        .single();

      if (error) throw error;

      // -----------------------------------------------
      // BROWSER PUSH NOTIFICATION
      // -----------------------------------------------

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session?.access_token) {
          const notificationResponse = await fetch(
            "https://nasara-upload-server.onrender.com/farm-stock-browser-push",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                stock_id: savedStock.id,
              }),
            }
          );

          if (!notificationResponse.ok) {
            console.error(
              "Farm stock notification request failed:",
              notificationResponse.status
            );
          } else {
            const notificationResult =
              await notificationResponse.json();

            console.log(
              "Farm stock notification result:",
              notificationResult
            );
          }
        }
      } catch (notificationError) {
        console.error(
          "Farm stock notification error:",
          notificationError
        );
      }

      showMessage(
        "Stock added successfully",
        `${finalProductName} has been added to your farm listings.`
      );

      // -----------------------------------------------
      // RESET FORM
      // -----------------------------------------------

      setCategory("");
      setProductName("");
      setProductSearch("");
      setCustomProduct("");
      setCategorySearch("");
      setDescription("");
      setQuantity("");
      setUnit("");
      setPrice("");
      setImages([]);
      setVideoUri("");
    } catch (error: any) {
      console.log("SAVE FARM STOCK ERROR:", error);

     showMessage(
        "Unable to save stock",
        error?.message || "Something went wrong. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  // ====================================================
  // LOADING SCREEN
  // ====================================================

  if (loadingFarm) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={COLORS.green} />
        <Text style={styles.loadingText}>
          Preparing your farm workspace...
        </Text>
      </View>
    );
  }

  // ====================================================
  // MAIN UI
  // ====================================================

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {/* HEADER */}

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <Text style={styles.heroIconText}>🌱</Text>
            </View>

            <View style={styles.heroTag}>
              <View style={styles.heroDot} />
              <Text style={styles.heroTagText}>FARM CENTRE</Text>
            </View>
          </View>

          <Text style={styles.heroTitle}>Add Farm Stock</Text>

          <Text style={styles.heroSubtitle}>
            List your produce, agricultural inputs or services
            and connect with customers on Nasara.
          </Text>

          <View style={styles.heroFooter}>
            <Text style={styles.heroFooterText}>
              GROW YOUR FARM BUSINESS
            </Text>
            <Text style={styles.heroFooterIcon}>✦</Text>
          </View>
        </View>

        {/* LISTING TYPE */}

        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <View>
              <Text style={styles.sectionTitle}>
                What are you listing?
              </Text>
              <Text style={styles.sectionSubtitle}>
                Select the type of listing
              </Text>
            </View>

            <Text style={styles.stepNumber}>01</Text>
          </View>

          <View style={styles.typeContainer}>
            {LISTING_TYPES.map((item) => {
              const selected = listingType === item.id;

              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.85}
                  onPress={() => changeListingType(item.id)}
                  style={[
                    styles.typeCard,
                    selected && styles.typeCardSelected,
                  ]}
                >
                  <View
                    style={[
                      styles.typeIcon,
                      selected && styles.typeIconSelected,
                    ]}
                  >
                    <Text style={styles.typeEmoji}>
                      {item.icon}
                    </Text>
                  </View>

                  <View style={styles.typeTextContainer}>
                    <Text
                      style={[
                        styles.typeTitle,
                        selected && styles.typeTitleSelected,
                      ]}
                    >
                      {item.title}
                    </Text>

                    <Text style={styles.typeSubtitle}>
                      {item.subtitle}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.radioOuter,
                      selected && styles.radioOuterSelected,
                    ]}
                  >
                    {selected && <View style={styles.radioInner} />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* CATEGORY */}

        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <View>
              <Text style={styles.sectionTitle}>
                Choose a category
              </Text>
              <Text style={styles.sectionSubtitle}>
                Find the category that best describes your listing
              </Text>
            </View>

            <Text style={styles.stepNumber}>02</Text>
          </View>

          <View style={styles.searchBox}>
            <Text style={styles.searchIcon}>⌕</Text>
            <TextInput
              value={categorySearch}
              onChangeText={setCategorySearch}
              placeholder="Search categories..."
              placeholderTextColor={COLORS.muted}
              style={styles.searchInput}
            />
          </View>

          <View style={styles.chipContainer}>
            {filteredCategories.map((item) => {
              const selected = category === item;

              return (
                <TouchableOpacity
                  key={item}
                  activeOpacity={0.8}
                  onPress={() => {
                    setCategory(item);
                    setProductName("");
                    setProductSearch("");
                    setCustomProduct("");
                  }}
                  style={[
                    styles.categoryChip,
                    selected && styles.categoryChipSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      selected && styles.categoryChipTextSelected,
                    ]}
                  >
                    {item}
                  </Text>

                  {selected && (
                    <Text style={styles.chipCheck}>✓</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* PRODUCT */}

        {category !== "" && (
          <View style={styles.section}>
            <View style={styles.sectionHeading}>
              <View>
                <Text style={styles.sectionTitle}>
                  Product or item name
                </Text>
                <Text style={styles.sectionSubtitle}>
                  Select from the list or enter your own
                </Text>
              </View>

              <Text style={styles.stepNumber}>03</Text>
            </View>

            <View style={styles.searchBox}>
              <Text style={styles.searchIcon}>⌕</Text>

              <TextInput
                value={productSearch}
                onChangeText={(value) => {
                  setProductSearch(value);
                  setProductName("");
                  setCustomProduct("");
                }}
                placeholder="Search products..."
                placeholderTextColor={COLORS.muted}
                style={styles.searchInput}
              />
            </View>

            <View style={styles.chipContainer}>
              {filteredProducts.map((item) => {
                const selected = productName === item;

                return (
                  <TouchableOpacity
                    key={item}
                    activeOpacity={0.8}
                    onPress={() => {
                      setProductName(item);
                      setCustomProduct("");
                      setProductSearch(item);
                    }}
                    style={[
                      styles.productChip,
                      selected && styles.productChipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.productChipText,
                        selected && styles.productChipTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.customProductBox}>
              <Text style={styles.fieldLabel}>
                Can't find your product?
              </Text>

              <TextInput
                value={customProduct}
                onChangeText={(value) => {
                  setCustomProduct(value);
                  setProductName("");
                }}
                placeholder="Enter any crop, product or item name"
                placeholderTextColor={COLORS.muted}
                style={styles.input}
              />

              <Text style={styles.helperText}>
                You can add products that are not yet in our catalogue.
              </Text>
            </View>
          </View>
        )}

        {/* DESCRIPTION */}

        {category !== "" && (
          <>
            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionTitle}>
                    Product description
                  </Text>
                  <Text style={styles.sectionSubtitle}>
                    Give buyers more information
                  </Text>
                </View>

                <Text style={styles.stepNumber}>04</Text>
              </View>

              <TextInput
                placeholder={
                  listingType === "service"
                    ? "Describe your service, experience, coverage area and what customers should expect..."
                    : "Describe the product, quality, variety, condition, location or other useful details..."
                }
                placeholderTextColor={COLORS.muted}
                value={description}
                onChangeText={setDescription}
                multiline
                textAlignVertical="top"
                style={[styles.input, styles.descriptionInput]}
              />
            </View>

            {/* QUANTITY AND UNIT */}

            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionTitle}>
                    Quantity and measurement
                  </Text>
                  <Text style={styles.sectionSubtitle}>
                    Specify how much is available
                  </Text>
                </View>

                <Text style={styles.stepNumber}>05</Text>
              </View>

              <Text style={styles.fieldLabel}>Available quantity</Text>

              <TextInput
                placeholder="e.g. 100"
                placeholderTextColor={COLORS.muted}
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="decimal-pad"
                style={styles.input}
              />

              <Text style={[styles.fieldLabel, styles.fieldTop]}>
                Measurement unit
              </Text>

              <View style={styles.chipContainer}>
                {STOCK_UNITS.map((item) => {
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
                          styles.unitChipText,
                          selected && styles.unitChipTextSelected,
                        ]}
                      >
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* PRICE */}

            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionTitle}>
                    Selling price
                  </Text>
                  <Text style={styles.sectionSubtitle}>
                    Set your price in Ghana cedis
                  </Text>
                </View>

                <Text style={styles.stepNumber}>06</Text>
              </View>

              <View style={styles.priceInputContainer}>
                <View style={styles.currencyBox}>
                  <Text style={styles.currencyText}>GH₵</Text>
                </View>

                <TextInput
                  placeholder="Enter price"
                  placeholderTextColor={COLORS.muted}
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="decimal-pad"
                  style={styles.priceInput}
                />
              </View>

              <Text style={styles.helperText}>
                Enter the price for the selected measurement unit.
                You can enter 0 if the price is negotiable or needs to
                be discussed.
              </Text>
            </View>

            {/* MEDIA */}

            <View style={styles.section}>
              <View style={styles.sectionHeading}>
                <View>
                  <Text style={styles.sectionTitle}>
                    Product photos and video
                  </Text>
                  <Text style={styles.sectionSubtitle}>
                    Good media helps customers trust your listing
                  </Text>
                </View>

                <Text style={styles.stepNumber}>07</Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={pickMedia}
                style={styles.mediaButton}
              >
                <View style={styles.mediaIcon}>
                  <Text style={styles.mediaIconText}>＋</Text>
                </View>

                <View style={styles.mediaTextContainer}>
                  <Text style={styles.mediaButtonTitle}>
                    Add photos or video
                  </Text>

                  <Text style={styles.mediaButtonSubtitle}>
                    Select images or a video from your device
                  </Text>
                </View>

                <Text style={styles.mediaArrow}>›</Text>
              </TouchableOpacity>

              {videoUri !== "" && (
                <View style={styles.videoSelected}>
                  <Text style={styles.videoIcon}>🎥</Text>
                  <Text style={styles.videoText}>
                    Video selected successfully
                  </Text>

                  <TouchableOpacity onPress={() => setVideoUri("")}>
                    <Text style={styles.removeText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              )}

              {images.length > 0 && (
                <View style={styles.imageGrid}>
                  {images.map((uri, index) => (
                    <View key={`${uri}-${index}`} style={styles.imageWrapper}>
                      <Image
                        source={{ uri }}
                        style={styles.previewImage}
                      />

                      <TouchableOpacity
                        style={styles.removeImageButton}
                        onPress={() => removeImage(index)}
                      >
                        <Text style={styles.removeImageText}>×</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* PREVIEW SUMMARY */}

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>
                Listing summary
              </Text>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Listing type</Text>
                <Text style={styles.summaryValue}>
                  {LISTING_TYPES.find(
                    (item) => item.id === listingType
                  )?.title}
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Category</Text>
                <Text style={styles.summaryValue}>
                  {category}
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Product</Text>
                <Text style={styles.summaryValue}>
                  {finalProductName || "Not selected"}
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Quantity</Text>
                <Text style={styles.summaryValue}>
                  {quantity && unit
                    ? `${quantity} ${unit}`
                    : "Not entered"}
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Price</Text>
                <Text style={styles.summaryPrice}>
                  GH₵ {price || "0"}
                </Text>
              </View>
            </View>

            {/* SAVE BUTTON */}

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={saveStock}
              disabled={saving}
              style={[
                styles.saveButton,
                saving && styles.saveButtonDisabled,
              ]}
            >
              {saving ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <>
                  <Text style={styles.saveButtonText}>
                    Add to Farm Marketplace
                  </Text>
                  <Text style={styles.saveButtonArrow}>→</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.bottomNote}>
              By adding this listing, you make it available for customers
              to discover on Nasara Farm.
            </Text>
          </>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ======================================================
// STYLES
// ======================================================

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  scrollContent: {
    padding: 16,
    paddingBottom: 30,
  },

  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    marginTop: 14,
    color: COLORS.muted,
    fontSize: 13,
  },

  hero: {
    backgroundColor: COLORS.navy,
    borderRadius: 24,
    padding: 22,
    marginBottom: 24,
    overflow: "hidden",
  },

  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 25,
  },

  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },

  heroIconText: {
    fontSize: 25,
  },

  heroTag: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },

  heroDot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: "#55D68B",
    marginRight: 7,
  },

  heroTagText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },

  heroTitle: {
    color: COLORS.white,
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.7,
  },

  heroSubtitle: {
    color: "#D5E0E9",
    fontSize: 13,
    lineHeight: 21,
    marginTop: 9,
    maxWidth: 300,
  },

  heroFooter: {
    marginTop: 23,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.15)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  heroFooterText: {
    color: "#D9B45C",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.4,
  },

  heroFooterIcon: {
    color: COLORS.gold,
    fontSize: 20,
  },

  section: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 17,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#EDF0F3",
  },

  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 17,
  },

  sectionTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
    lineHeight: 17,
  },

  stepNumber: {
    color: COLORS.gold,
    fontSize: 15,
    fontWeight: "900",
  },

  typeContainer: {
    gap: 10,
  },

  typeCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },

  typeCardSelected: {
    borderColor: COLORS.green,
    backgroundColor: "#F1FAF4",
  },

  typeIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },

  typeIconSelected: {
    backgroundColor: "#DDF2E4",
  },

  typeEmoji: {
    fontSize: 23,
  },

  typeTextContainer: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },

  typeTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "900",
  },

  typeTitleSelected: {
    color: COLORS.green,
  },

  typeSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
    lineHeight: 15,
  },

  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
  },

  radioOuterSelected: {
    borderColor: COLORS.green,
  },

  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.green,
  },

  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.input,
    borderRadius: 13,
    paddingHorizontal: 13,
    height: 48,
    marginBottom: 14,
  },

  searchIcon: {
    fontSize: 26,
    color: COLORS.muted,
    marginRight: 9,
  },

  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 13,
    paddingVertical: 8,
  },

  chipContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  categoryChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#E8EDF2",
  },

  categoryChipSelected: {
    backgroundColor: COLORS.greenLight,
    borderColor: COLORS.green,
  },

  categoryChipText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: "700",
  },

  categoryChipTextSelected: {
    color: COLORS.green,
  },

  chipCheck: {
    color: COLORS.green,
    fontSize: 12,
    fontWeight: "900",
    marginLeft: 6,
  },

  productChip: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },

  productChipSelected: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },

  productChipText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: "700",
  },

  productChipTextSelected: {
    color: COLORS.white,
  },

  customProductBox: {
    backgroundColor: "#FFFBF0",
    borderWidth: 1,
    borderColor: "#F4E6C3",
    padding: 13,
    borderRadius: 13,
    marginTop: 17,
  },

  fieldLabel: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 9,
  },

  fieldTop: {
    marginTop: 19,
  },

  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    backgroundColor: COLORS.input,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 13,
  },

  descriptionInput: {
    minHeight: 115,
    textAlignVertical: "top",
  },

  helperText: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 8,
  },

  unitChip: {
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },

  unitChipSelected: {
    backgroundColor: "#FFF7E5",
    borderColor: COLORS.gold,
  },

  unitChipText: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: "700",
  },

  unitChipTextSelected: {
    color: "#94630D",
  },

  priceInputContainer: {
    height: 53,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    backgroundColor: COLORS.input,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },

  currencyBox: {
    height: "100%",
    paddingHorizontal: 17,
    justifyContent: "center",
    backgroundColor: "#EAF4ED",
    borderRightWidth: 1,
    borderRightColor: "#D7E9DD",
  },

  currencyText: {
    color: COLORS.green,
    fontSize: 15,
    fontWeight: "900",
  },

  priceInput: {
    flex: 1,
    paddingHorizontal: 14,
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "700",
  },

  mediaButton: {
    borderWidth: 1,
    borderColor: "#CFE1F1",
    borderStyle: "dashed",
    backgroundColor: "#F5F9FD",
    padding: 14,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
  },

  mediaIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: "#E0ECF8",
    alignItems: "center",
    justifyContent: "center",
  },

  mediaIconText: {
    fontSize: 25,
    color: COLORS.navy,
    fontWeight: "500",
  },

  mediaTextContainer: {
    flex: 1,
    marginLeft: 12,
  },

  mediaButtonTitle: {
    color: COLORS.navy,
    fontSize: 13,
    fontWeight: "900",
  },

  mediaButtonSubtitle: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },

  mediaArrow: {
    color: COLORS.navy,
    fontSize: 27,
  },

  videoSelected: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.greenLight,
    borderRadius: 10,
    padding: 11,
    marginTop: 12,
  },

  videoIcon: {
    fontSize: 18,
    marginRight: 9,
  },

  videoText: {
    color: COLORS.green,
    fontSize: 11,
    fontWeight: "800",
    flex: 1,
  },

  removeText: {
    color: COLORS.red,
    fontSize: 11,
    fontWeight: "800",
  },

  imageGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 12,
    gap: 9,
  },

  imageWrapper: {
    width: 82,
    height: 82,
    position: "relative",
  },

  previewImage: {
    width: "100%",
    height: "100%",
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
  },

  removeImageButton: {
    position: "absolute",
    right: -5,
    top: -5,
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: COLORS.red,
    alignItems: "center",
    justifyContent: "center",
  },

  removeImageText: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: "900",
    lineHeight: 20,
  },

  summaryCard: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 17,
    marginBottom: 18,
  },

  summaryTitle: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 15,
  },

  summaryRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F3F6",
    gap: 12,
  },

  summaryLabel: {
    color: COLORS.muted,
    fontSize: 11,
    flex: 1,
  },

  summaryValue: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: "800",
    flex: 1.3,
    textAlign: "right",
  },

  summaryPrice: {
    color: COLORS.green,
    fontSize: 13,
    fontWeight: "900",
  },

  saveButton: {
    backgroundColor: COLORS.green,
    borderRadius: 15,
    minHeight: 57,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
    shadowColor: COLORS.green,
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },

  saveButtonDisabled: {
    opacity: 0.65,
  },

  saveButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: "900",
  },

  saveButtonArrow: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: "700",
    marginLeft: 12,
  },

  bottomNote: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    textAlign: "center",
    marginTop: 13,
    paddingHorizontal: 12,
  },
});