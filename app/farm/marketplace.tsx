import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";

import { supabase } from "../../lib/supabase";

// =====================================================
// COLOURS
// =====================================================

const NAVY = "#101D38";
const NAVY_LIGHT = "#1E3A63";
const GOLD = "#D9AD55";
const GOLD_LIGHT = "#FFF6E4";
const WHITE = "#FFFFFF";
const BACKGROUND = "#F5F6FA";
const TEXT = "#17243A";
const MUTED = "#7A8495";
const BORDER = "#E7EAF0";
const GREEN = "#07865B";
const RED = "#DC2626";

// =====================================================
// CROSS-PLATFORM MESSAGE HELPER
// =====================================================

type MessageButton = {
  text: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
};

const showMessage = (
  title: string,
  message?: string,
  buttons?: MessageButton[]
) => {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") {
      if (buttons && buttons.length > 0) {
        const confirmed = window.confirm(
          `${title}\n\n${message || ""}`
        );

        if (confirmed) {
          const actionButton = buttons.find(
            (button) => button.style !== "cancel"
          );

          actionButton?.onPress?.();
        }
      } else {
        window.alert(
          message ? `${title}\n\n${message}` : title
        );
      }
    }

    return;
  }

  Alert.alert(title, message || "", buttons);
};

// =====================================================
// LISTING TYPE FILTERS
// =====================================================

type ListingFilter = "all" | "produce" | "input" | "service";

const LISTING_FILTERS: {
  id: ListingFilter;
  title: string;
  icon: string;
}[] = [
  {
    id: "all",
    title: "All",
    icon: "🌾",
  },
  {
    id: "produce",
    title: "Farm Produce",
    icon: "🥬",
  },
  {
    id: "input",
    title: "Farm Inputs",
    icon: "🧑🏾‍🌾",
  },
  {
    id: "service",
    title: "Farm Services",
    icon: "🚜",
  },
];

// =====================================================
// CATEGORY ICONS
// =====================================================

const CATEGORY_ICONS: Record<string, string> = {
  "Cereals & Grains": "🌽",
  "Roots & Tubers": "🥔",
  "Legumes & Nuts": "🥜",
  Vegetables: "🥬",
  Fruits: "🍊",
  "Cash & Industrial Crops": "🌱",
  "Other Crops": "🌿",
  Livestock: "🐄",
  Poultry: "🐔",
  "Fish & Aquaculture": "🐟",
  "Processed Farm Products": "🧈",

  "Seeds & Seedlings": "🌱",
  "Fertilizers & Soil Products": "🧪",
  "Crop Protection": "🛡️",
  "Farm Tools": "🔧",
  "Farm Machinery & Equipment": "🚜",
  "Irrigation Equipment": "💧",
  "Animal & Poultry Feed": "🌿",
  "Veterinary Products": "🩺",
  "Farm Packaging & Storage": "📦",
  "Other Agricultural Supplies": "🧰",

  "Land Preparation": "🚜",
  "Crop Management": "🌱",
  "Harvesting & Post-Harvest": "🌾",
  "Animal Services": "🐄",
  "Transport & Logistics": "🚚",
  "Other Farm Services": "👨🏾‍🌾",
};
// =====================================================
// TYPES
// =====================================================

type FarmStock = {
  id: number;
  farm_id?: number | null;
  user_id?: string | null;
  category?: string | null;
  product_name?: string | null;
  quantity?: number | null;
  unit?: string | null;
  price?: number | null;
  image_url?: string | null;
  images?: unknown;
  video_url?: string | null;
  description?: string | null;
  is_sold?: boolean | null;
  featured?: boolean | null;
  boosted?: boolean | null;
  listing_type?: string | null;
  pricing_unit?: string | null;
  is_rental?: boolean | null;
  rental_price?: number | null;
  rental_period?: string | null;
  is_deal?: boolean | null;
  deal_price?: number | null;
  deal_expires_at?: string | null;
  is_boosted?: boolean | null;
  boost_expires_at?: string | null;
  created_at?: string | null;
  [key: string]: any;
};

type FarmProfile = {
  id: number;
  user_id?: string | null;
  farm_name?: string | null;
  name?: string | null;
  location?: string | null;
  region?: string | null;
  district?: string | null;
  image_url?: string | null;
  logo_url?: string | null;
  [key: string]: any;
};

type MarketplaceProduct = FarmStock & {
  farm?: FarmProfile | null;
  farmer_id?: string | null;
};

function getListingType(
  product: FarmStock
): "produce" | "input" | "service" {
  const value = String(product.listing_type || "").toLowerCase();

  // Respect explicitly selected listing types.
  if (value === "input" || value === "service") {
    return value;
  }

  const category = String(product.category || "").toLowerCase();

  // Identify farm services.
  if (category.includes("service")) {
    return "service";
  }

  // Identify farm inputs, including older listings.
  const inputKeywords = [
    "seed",
    "fertilizer",
    "fertiliser",
    "pesticide",
    "agro chemical",
    "crop protection",
    "farm tool",
    "farm equipment",
    "farm implement",
    "tractor",
    "irrigation",
    "animal feed",
    "veterinary",
    "machinery",
    "packaging",
    "storage",
    "agricultural supplies",
  ];

  if (inputKeywords.some((word) => category.includes(word))) {
    return "input";
  }

  return "produce";
}
// =====================================================
// HELPERS
// =====================================================

function getProductImages(product: FarmStock): string[] {
  const storedImages = product.images;

  let images: string[] = [];

  if (Array.isArray(storedImages)) {
    images = storedImages.filter(
      (image): image is string =>
        typeof image === "string" && image.trim().length > 0
    );
  } else if (typeof storedImages === "string") {
    try {
      const parsed = JSON.parse(storedImages);

      if (Array.isArray(parsed)) {
        images = parsed.filter(
          (image): image is string =>
            typeof image === "string" && image.trim().length > 0
        );
      }
    } catch {
      images = [];
    }
  }

  if (images.length > 0) {
    return Array.from(new Set(images));
  }

  if (product.image_url) {
    return [product.image_url];
  }

  return [];
}

function formatMoney(value: number | string | null | undefined) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "Price on request";
  }

  return `GH₵ ${amount.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getFarmName(farm?: FarmProfile | null) {
  return (
    farm?.farm_name ||
    farm?.name ||
    "Nasara Farmer"
  );
}

function getFarmLocation(farm?: FarmProfile | null) {
  const parts = [
    farm?.district,
    farm?.region,
    farm?.location,
  ].filter(
    (value, index, array): value is string =>
      typeof value === "string" &&
      value.trim().length > 0 &&
      array.indexOf(value) === index
  );

  return parts.length > 0
    ? parts.join(", ")
    : "Location not specified";
}

function isDealActive(product: FarmStock) {
  if (!product.is_deal || !product.deal_price) {
    return false;
  }

  if (Number(product.deal_price) <= 0) {
    return false;
  }

  if (product.deal_expires_at) {
    const expiry = new Date(product.deal_expires_at).getTime();

    if (Number.isFinite(expiry) && expiry < Date.now()) {
      return false;
    }
  }

  return Number(product.deal_price) < Number(product.price || 0);
}

function getProductType(product: FarmStock) {
  if (product.is_rental) {
    return "RENTAL";
  }

  const listingType = String(
    product.listing_type || ""
  ).toLowerCase();

  if (
    listingType.includes("service") ||
    product.category?.toLowerCase().includes("service")
  ) {
    return "SERVICE";
  }

  if (product.featured) {
    return "FEATURED";
  }

  if (product.boosted || product.is_boosted) {
    return "BOOSTED";
  }

  return "AVAILABLE";
}

// =====================================================
// MAIN SCREEN
// =====================================================

export default function FarmMarketplaceScreen() {
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();

  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");

const [selectedListingType, setSelectedListingType] =
  useState<ListingFilter>("all");

const [selectedCategory, setSelectedCategory] = useState("All");

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [chatLoadingId, setChatLoadingId] = useState<number | null>(null);

  const cardWidth = (screenWidth - 42) / 2;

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

  // ---------------------------------------------------
  // LOAD CURRENT USER
  // ---------------------------------------------------

  const loadCurrentUser = useCallback(async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error) {
      console.log("Farm marketplace user error:", error.message);
    }

    setCurrentUserId(user?.id || null);
  }, []);

  // ---------------------------------------------------
  // FETCH FARM PRODUCTS AND FARM PROFILES
  // ---------------------------------------------------

  const fetchProducts = useCallback(async () => {
    try {
      const { data: stockData, error: stockError } =
        await supabase
          .from("farm_stocks")
          .select("*")
          .or("is_sold.is.null,is_sold.eq.false")
          .order("created_at", { ascending: false });

      if (stockError) {
        console.log("Farm stocks error:", stockError.message);
        throw stockError;
      }

      const stocks = (stockData || []) as FarmStock[];

      if (stocks.length === 0) {
        setProducts([]);
        return;
      }

      // Get all farm IDs without duplicates.
      const farmIds = Array.from(
        new Set(
          stocks
            .map((stock) => stock.farm_id)
            .filter(
              (id): id is number =>
                typeof id === "number"
            )
        )
      );

      let farms: FarmProfile[] = [];

      if (farmIds.length > 0) {
        const { data: farmData, error: farmError } =
          await supabase
            .from("farm_profiles")
            .select("*")
            .in("id", farmIds);

        if (farmError) {
          console.log(
            "Farm profiles error:",
            farmError.message
          );
        } else {
          farms = (farmData || []) as FarmProfile[];
        }
      }

      const farmMap = new Map<number, FarmProfile>();

      farms.forEach((farm) => {
        farmMap.set(Number(farm.id), farm);
      });

      const mappedProducts: MarketplaceProduct[] =
        stocks.map((stock) => ({
          ...stock,
          farm: stock.farm_id
            ? farmMap.get(Number(stock.farm_id)) || null
            : null,
          farmer_id:
            stock.user_id ||
            (stock.farm_id
              ? farmMap.get(Number(stock.farm_id))?.user_id
              : null) ||
            null,
        }));

      setProducts(mappedProducts);
    } catch (error: any) {
      console.log("Farm marketplace error:", error);

     showMessage(
        "Unable to load products",
        error?.message ||
          "Please check your connection and try again."
      );
    }
  }, []);

  // ---------------------------------------------------
  // INITIAL LOAD
  // ---------------------------------------------------

  useEffect(() => {
    loadCurrentUser();
    fetchProducts().finally(() => setLoading(false));
  }, [loadCurrentUser, fetchProducts]);

  // ---------------------------------------------------
  // REFRESH
  // ---------------------------------------------------

  const onRefresh = useCallback(async () => {
    setRefreshing(true);

    await Promise.all([
      fetchProducts(),
      loadCurrentUser(),
    ]);

    setRefreshing(false);
  }, [fetchProducts, loadCurrentUser]);

 // ---------------------------------------------------
// FILTER PRODUCTS BY LISTING TYPE AND CATEGORY
// ---------------------------------------------------

const listingTypeProducts = useMemo(() => {
  if (selectedListingType === "all") {
    return products;
  }

  return products.filter(
    (product) =>
      getListingType(product) === selectedListingType
  );
}, [products, selectedListingType]);

// Build categories from the listings currently selected.
// This supports both the new catalogue and older records.
const availableCategories = useMemo(() => {
  const categories = Array.from(
    new Set(
      listingTypeProducts
        .map((product) => String(product.category || "").trim())
        .filter(Boolean)
    )
  );

  return ["All", ...categories.sort((a, b) => a.localeCompare(b))];
}, [listingTypeProducts]);

const filteredProducts = useMemo(() => {
  let result = [...listingTypeProducts];

  if (selectedCategory !== "All") {
    result = result.filter(
      (product) =>
        String(product.category || "").toLowerCase() ===
        selectedCategory.toLowerCase()
    );
  }

  const query = search.trim().toLowerCase();

  if (query) {
    result = result.filter((product) => {
      const farmName = getFarmName(product.farm);
      const location = getFarmLocation(product.farm);

      return (
        String(product.product_name || "")
          .toLowerCase()
          .includes(query) ||
        String(product.category || "")
          .toLowerCase()
          .includes(query) ||
        String(product.description || "")
          .toLowerCase()
          .includes(query) ||
        farmName.toLowerCase().includes(query) ||
        location.toLowerCase().includes(query)
      );
    });
  }

  return result;
}, [
  listingTypeProducts,
  selectedCategory,
  search,
]);

  // ---------------------------------------------------
  // OPEN PRODUCT
  // ---------------------------------------------------

  const openProduct = useCallback(
    (product: MarketplaceProduct) => {
      router.push({
        pathname: "/farm/product",
        params: {
          id: String(product.id),
        },
      });
    },
    [router]
  );

  // ---------------------------------------------------
  // CHAT FARMER
  // ---------------------------------------------------

  const openFarmerChat = useCallback(
    async (product: MarketplaceProduct) => {
      try {
        if (!currentUserId) {
          Alert.alert(
            "Login required",
            "Please log in to chat with this farmer.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Log in",
                onPress: () => router.push("/(auth)/login"),
              },
            ]
          );

          return;
        }

        const farmerId = product.farmer_id;

        if (!farmerId) {
         showMessage(
            "Farmer unavailable",
            "We could not identify the farmer for this product."
          );

          return;
        }

        if (farmerId === currentUserId) {
         showMessage(
            "Your product",
            "You cannot start a chat with yourself."
          );

          return;
        }

        setChatLoadingId(product.id);

        // Find an existing Farm chat in either direction.
        let room: { id: string } | null = null;

        const { data: firstRoom, error: firstError } =
          await (supabase as any)
            .from("chat_rooms")
            .select("id")
            .eq("buyer_id", currentUserId)
            .eq("seller_id", farmerId)
            .is("item_id", null)
            .maybeSingle();

        if (firstError) {
          console.log("Chat lookup error:", firstError.message);
        }

        if (firstRoom) {
          room = firstRoom;
        } else {
          const { data: reverseRoom, error: reverseError } =
            await (supabase as any)
              .from("chat_rooms")
              .select("id")
              .eq("buyer_id", farmerId)
              .eq("seller_id", currentUserId)
              .is("item_id", null)
              .maybeSingle();

          if (reverseError) {
            console.log(
              "Reverse chat lookup error:",
              reverseError.message
            );
          }

          if (reverseRoom) {
            room = reverseRoom;
          }
        }

        // Create a new Farm chat if none exists.
        if (!room) {
          const { data: newRoom, error: createError } =
            await (supabase as any)
              .from("chat_rooms")
              .insert({
                buyer_id: currentUserId,
                seller_id: farmerId,
              })
              .select("id")
              .single();

          if (createError) {
            throw createError;
          }

          room = newRoom;
        }

       // Ensure a chat room was successfully found or created.
        if (!room?.id) {
          throw new Error("Could not find or create a chat room.");
        }

        const roomId = room.id;

        const productName =
          product.product_name || "farm product";

        const openingMessage =
          `Hello, I'm interested in your ${productName} ` +
          `listed on Nasara Farm Marketplace. Is it available?`;

        // Avoid sending the same opening message repeatedly.
        const { data: existingMessage, error: messageCheckError } =
          await (supabase as any)
            .from("messages")
            .select("id")
            .eq("room_id", roomId)
            .eq("sender_id", currentUserId)
            .eq("text", openingMessage)
            .limit(1)
            .maybeSingle();

        if (messageCheckError) {
          console.log(
            "Opening message check:",
            messageCheckError.message
          );
        }

        if (!existingMessage) {
          const { error: sendError } = await (supabase as any)
            .from("messages")
            .insert({
              room_id: roomId,
              sender_id: currentUserId,
              receiver_id: farmerId,
              text: openingMessage,
            });

          if (sendError) {
            console.log(
              "Opening message error:",
              sendError.message
            );
          }
        }

        router.push({
          pathname: "/chat/[id]",
          params: {
            id: String(roomId),
          },
        });
      } catch (error: any) {
        console.log("Farm chat error:", error);

        showMessage(
          "Chat unavailable",
          error?.message ||
            "We could not open a chat with this farmer. Please try again."
        );
      } finally {
        setChatLoadingId(null);
      }
    },
    [currentUserId, router]
  );

  // ---------------------------------------------------
  // HEADER
  // ---------------------------------------------------

  const ListHeader = (
    <View>
      <LinearGradient
        colors={[NAVY, NAVY_LIGHT]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.header}
      >
        <View style={styles.headerTop}>
          <View style={styles.brandRow}>
            <View style={styles.brandIcon}>
              <Text style={styles.brandIconText}>🌾</Text>
            </View>

            <View>
              <Text style={styles.brandName}>NASARA FARM</Text>
              <Text style={styles.headerTagline}>
                Ghana's agricultural marketplace
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
  <TouchableOpacity
    activeOpacity={0.85}
    onPress={() => router.push("/farm/orders" as any)}
    style={styles.ordersHeaderButton}
  >
    <Text style={styles.ordersHeaderIcon}>📋</Text>
    <Text style={styles.ordersHeaderText}>My Orders</Text>
  </TouchableOpacity>

  <TouchableOpacity
    activeOpacity={0.8}
    onPress={onRefresh}
    style={styles.headerIconButton}
  >
    <Text style={styles.headerIcon}>↻</Text>
  </TouchableOpacity>
</View>
        </View>

        <View style={styles.headerDivider} />

        <Text style={styles.headerWelcome}>
          Discover farm
        </Text>

        <Text style={styles.headerWelcomeGold}>
          products & supplies.
        </Text>

        <Text style={styles.headerDescription}>
          Connect directly with farmers, discover fresh
          produce, compare supplies and grow your business.
        </Text>

        <View style={styles.headerStats}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>
              {products.length}
            </Text>
            <Text style={styles.statLabel}>
              Available listings
            </Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statItem}>
            <Text style={styles.statNumber}>
              {new Set(
                products
                  .map((item) => item.farmer_id)
                  .filter(Boolean)
              ).size}
            </Text>
            <Text style={styles.statLabel}>
              Farmers
            </Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statItem}>
            <Text style={styles.statNumber}>GH</Text>
            <Text style={styles.statLabel}>
              Local marketplace
            </Text>
          </View>
        </View>
      </LinearGradient>

      {/* BUYER REQUESTS ENTRY */}
<TouchableOpacity
  activeOpacity={0.9}
  onPress={() => router.push("/farm/requests")}
  style={{
    backgroundColor: "#EAF4EC",
    borderWidth: 1,
    borderColor: "#C9E3CF",
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  }}
>
  <View style={{ flex: 1 }}>
    <Text
      style={{
        color: "#07865B",
        fontSize: 10,
        fontWeight: "900",
      }}
    >
      BUYER REQUESTS
    </Text>

    <Text
      style={{
        color: "#101D38",
        fontSize: 14,
        fontWeight: "900",
        marginTop: 4,
      }}
    >
      Find what buyers need
    </Text>

    <Text
      style={{
        color: "#657466",
        fontSize: 10,
        marginTop: 4,
      }}
    >
      Browse requests and connect with buyers directly.
    </Text>
  </View>

  <View
    style={{
      backgroundColor: "#07865B",
      paddingHorizontal: 13,
      paddingVertical: 10,
      borderRadius: 9,
      marginLeft: 10,
    }}
  >
    <Text
      style={{
        color: "#FFFFFF",
        fontSize: 10,
        fontWeight: "900",
      }}
    >
      EXPLORE →
    </Text>
  </View>
</TouchableOpacity>

      {/* SEARCH */}
      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>⌕</Text>

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search crops, livestock, seeds..."
          placeholderTextColor="#9AA3B2"
          style={styles.searchInput}
          returnKeyType="search"
        />

        {search.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearch("")}
            style={styles.clearSearch}
          >
            <Text style={styles.clearSearchText}>×</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* FARM MARKETPLACE LISTING TYPES */}

<View style={styles.listingTypeHeading}>
  <Text style={styles.listingTypeTitle}>
    Explore Farm Marketplace
  </Text>

  <Text style={styles.listingTypeSubtitle}>
    Choose what you want to discover
  </Text>
</View>

<ScrollView
  horizontal
  showsHorizontalScrollIndicator={false}
  style={styles.listingTypeScroll}
  contentContainerStyle={styles.listingTypeContent}
>
  {LISTING_FILTERS.map((item) => {
    const active = selectedListingType === item.id;

    const count =
      item.id === "all"
        ? products.length
        : products.filter(
            (product) => getListingType(product) === item.id
          ).length;

    return (
      <TouchableOpacity
        key={item.id}
        activeOpacity={0.85}
        onPress={() => {
          setSelectedListingType(item.id);
          setSelectedCategory("All");
        }}
        style={[
          styles.listingTypeButton,
          active && styles.listingTypeButtonActive,
        ]}
      >
        <Text style={styles.listingTypeIcon}>
          {item.icon}
        </Text>

        <View>
          <Text
            style={[
              styles.listingTypeButtonText,
              active && styles.listingTypeButtonTextActive,
            ]}
          >
            {item.title}
          </Text>

          <Text
            style={[
              styles.listingTypeCount,
              active && styles.listingTypeCountActive,
            ]}
          >
            {count} listings
          </Text>
        </View>
      </TouchableOpacity>
    );
  })}
</ScrollView>

      {/* CATEGORY HEADING */}
      <View style={styles.categoryHeading}>
        <View>
          <Text style={styles.sectionTitle}>
            Explore categories
          </Text>

          <Text style={styles.sectionSubtitle}>
           Filter listings by product category
          </Text>
        </View>

        <Text style={styles.categorySparkle}>✦</Text>
      </View>

      {/* HORIZONTAL CATEGORY ROW */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.categoryScroll}
        contentContainerStyle={styles.categoryContent}
      >
        {availableCategories.map((category) => {
          const active = selectedCategory === category;

          return (
            <TouchableOpacity
              key={category}
              activeOpacity={0.8}
              onPress={() => setSelectedCategory(category)}
              style={[
                styles.categoryButton,
                active && styles.categoryButtonActive,
              ]}
            >
              <Text
                style={[
                  styles.categoryIcon,
                  active && styles.categoryIconActive,
                ]}
              >
                {CATEGORY_ICONS[category] || "🌱"}
              </Text>

              <Text
                style={[
                  styles.categoryText,
                  active && styles.categoryTextActive,
                ]}
              >
                {category}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* PRODUCT SECTION HEADING */}
      <View style={styles.feedHeading}>
        <View>
          <Text style={styles.feedTitle}>
            Farm Marketplace
          </Text>

          <Text style={styles.feedSubtitle}>
           {filteredProducts.length} listing
{filteredProducts.length === 1 ? "" : "s"} available
          </Text>
        </View>

        <View style={styles.feedIcon}>
          <Text style={styles.feedIconText}>🌾</Text>
        </View>
      </View>
    </View>
  );

  // ---------------------------------------------------
  // LOADING SCREEN
  // ---------------------------------------------------

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={NAVY}
        />

        <View style={styles.loadingLogo}>
          <Text style={styles.loadingLogoText}>🌾</Text>
        </View>

        <Text style={styles.loadingTitle}>
          NASARA FARM
        </Text>

        <ActivityIndicator
          size="large"
          color={GOLD}
          style={{ marginTop: 20 }}
        />

        <Text style={styles.loadingSubtitle}>
          Discovering farm products...
        </Text>
      </View>
    );
  }

  // ---------------------------------------------------
  // MAIN PRODUCT LIST
  // ---------------------------------------------------

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={BACKGROUND}
      />

      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        ListHeaderComponent={ListHeader}
        columnWrapperStyle={styles.productRow}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={NAVY}
            colors={[NAVY, GOLD]}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🌱</Text>

            <Text style={styles.emptyTitle}>
              No farm products found
            </Text>

            <Text style={styles.emptyDescription}>
              {search || selectedCategory !== "All"
                ? "Try another search or choose a different category."
                : "Farm products will appear here when farmers add their listings."}
            </Text>

            {(search || selectedCategory !== "All") && (
              <TouchableOpacity
                onPress={() => {
                  setSearch("");
                  setSelectedCategory("All");
                }}
                style={styles.resetButton}
              >
                <Text style={styles.resetButtonText}>
                  Clear filters
                </Text>
              </TouchableOpacity>
            )}
          </View>
        }
        renderItem={({ item }) => {
          const images = getProductImages(item);
          const farmName = getFarmName(item.farm);
          const location = getFarmLocation(item.farm);
          const dealActive = isDealActive(item);
          const productType = getProductType(item);
          const isOwnProduct =
            !!currentUserId &&
            item.farmer_id === currentUserId;

          return (
            <View style={[styles.productCard, { width: cardWidth }]}>
              {/* PRODUCT IMAGE */}
              <TouchableOpacity
                activeOpacity={0.92}
                onPress={() => openProduct(item)}
                style={styles.productImageContainer}
              >
                {images.length > 0 ? (
                  <ProductImageGallery
                    images={images}
                    width={cardWidth}
                  />
                ) : (
                  <View style={styles.noMedia}>
                    <Text style={styles.noMediaIcon}>🌾</Text>
                    <Text style={styles.noMediaText}>
                      No product image
                    </Text>
                  </View>
                )}

                {/* PRODUCT BADGES */}
                <View style={styles.badgeContainer}>
                  {dealActive && (
                    <Badge label="🔥 FARM DEAL" />
                  )}

                  {!dealActive && productType !== "AVAILABLE" && (
                    <Badge label={productType} />
                  )}

                  {item.is_rental && (
                    <Badge label="RENTAL" />
                  )}
                </View>
              </TouchableOpacity>

              {/* PRODUCT DETAILS */}
              <View style={styles.productDetails}>
                <Text
                  numberOfLines={1}
                  style={styles.productCategory}
                >
                  {item.category || "Farm product"}
                </Text>

                <Text
                  numberOfLines={2}
                  style={styles.productTitle}
                >
                  {item.product_name || "Untitled product"}
                </Text>

                {/* PRICE */}
                {item.is_rental ? (
                  <View style={styles.priceContainer}>
                    <Text style={styles.productPrice}>
                      {formatMoney(item.rental_price || item.price)}
                    </Text>

                    <Text style={styles.priceUnit}>
                      / {item.rental_period || "rental period"}
                    </Text>
                  </View>
                ) : dealActive ? (
                  <View style={styles.priceContainer}>
                    <Text style={styles.originalPrice}>
                      {formatMoney(item.price)}
                    </Text>

                    <Text style={styles.dealPrice}>
                      {formatMoney(item.deal_price)}
                    </Text>

                    <Text style={styles.savingText}>
                      Save{" "}
                      {formatMoney(
                        Number(item.price || 0) -
                          Number(item.deal_price || 0)
                      )}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.priceContainer}>
                    <Text style={styles.productPrice}>
                      {Number(item.price) > 0
                        ? formatMoney(item.price)
                        : "Price on request"}
                    </Text>
                  </View>
                )}

                {/* QUANTITY */}
                {item.quantity !== null &&
                  item.quantity !== undefined && (
                    <View style={styles.quantityRow}>
                      <Text style={styles.quantityIcon}>📦</Text>

                      <Text
                        numberOfLines={1}
                        style={styles.quantityText}
                      >
                        {Number(item.quantity).toLocaleString()}{" "}
                        {item.unit || "units"} available
                      </Text>
                    </View>
                  )}

                {/* FARMER */}
                <View style={styles.farmerRow}>
                  <View style={styles.farmerAvatar}>
                    <Text style={styles.farmerAvatarText}>
                      {farmName.charAt(0).toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.farmerInfo}>
                    <Text
                      numberOfLines={1}
                      style={styles.farmerName}
                    >
                      {farmName}
                    </Text>

                    <Text style={styles.farmerCaption}>
                      Farm seller
                    </Text>
                  </View>
                </View>

                {/* LOCATION */}
                <View style={styles.locationRow}>
                  <Text style={styles.locationIcon}>⌖</Text>

                  <Text
                    numberOfLines={1}
                    style={styles.locationText}
                  >
                    {location}
                  </Text>
                </View>

                {/* VIEW PRODUCT */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => openProduct(item)}
                  style={styles.viewProductButton}
                >
                  <Text style={styles.viewProductText}>
                    View Product
                  </Text>

                  <Text style={styles.viewProductArrow}>
                    →
                  </Text>
                </TouchableOpacity>

                {/* CHAT FARMER */}
                <TouchableOpacity
                  activeOpacity={0.85}
                  disabled={
                    chatLoadingId === item.id ||
                    isOwnProduct ||
                    !item.farmer_id
                  }
                  onPress={() => openFarmerChat(item)}
                  style={[
                    styles.chatButton,
                    (isOwnProduct || !item.farmer_id) &&
                      styles.chatButtonDisabled,
                  ]}
                >
                  {chatLoadingId === item.id ? (
                    <ActivityIndicator
                      size="small"
                      color={GOLD}
                    />
                  ) : (
                    <>
                      <Text style={styles.chatButtonIcon}>
                        💬
                      </Text>

                      <Text style={styles.chatButtonText}>
                        {isOwnProduct
                          ? "Your Product"
                          : "Chat Farmer"}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

// =====================================================
// PRODUCT IMAGE GALLERY
// AUTOMATIC SLIDESHOW + MANUAL SWIPING
// =====================================================

function ProductImageGallery({
  images,
  width,
}: {
  images: string[];
  width: number;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  const galleryRef = useRef<FlatList<string>>(null);

  useEffect(() => {
    setActiveIndex(0);

    galleryRef.current?.scrollToOffset({
      offset: 0,
      animated: false,
    });
  }, [images.length, width]);

  useEffect(() => {
    if (images.length <= 1) {
      return;
    }

    const timer = setTimeout(() => {
      const nextIndex = (activeIndex + 1) % images.length;

      galleryRef.current?.scrollToIndex({
        index: nextIndex,
        animated: true,
      });

      setActiveIndex(nextIndex);
    }, 3000);

    return () => clearTimeout(timer);
  }, [activeIndex, images.length]);

  const handleScrollEnd = (event: any) => {
    const index = Math.round(
      event.nativeEvent.contentOffset.x / width
    );

    const safeIndex = Math.max(
      0,
      Math.min(index, images.length - 1)
    );

    setActiveIndex(safeIndex);
  };

  return (
    <View style={styles.galleryContainer}>
      <FlatList
        ref={galleryRef}
        data={images}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        keyExtractor={(image, index) =>
          `${index}-${image}`
        }
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        onMomentumScrollEnd={handleScrollEnd}
        onScrollToIndexFailed={(info) => {
          galleryRef.current?.scrollToOffset({
            offset: info.index * width,
            animated: true,
          });
        }}
        renderItem={({ item }) => (
          <Image
            source={{ uri: item }}
            style={{
              width,
              height: width * 1.05,
            }}
            contentFit="cover"
            transition={200}
            cachePolicy="memory-disk"
          />
        )}
      />

      {images.length > 1 && (
        <View style={styles.galleryCounter}>
          <Text style={styles.galleryCounterText}>
            {activeIndex + 1} / {images.length}
          </Text>
        </View>
      )}

      {images.length > 1 && (
        <View style={styles.galleryDots}>
          {images.slice(0, 6).map((_, index) => (
            <View
              key={index}
              style={[
                styles.galleryDot,
                activeIndex === index &&
                  styles.galleryDotActive,
              ]}
            />
          ))}

          {images.length > 6 && (
            <Text style={styles.galleryMore}>
              +{images.length - 6}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

// =====================================================
// PRODUCT BADGE
// =====================================================

function Badge({ label }: { label: string }) {
  let backgroundColor = NAVY;

  if (label.includes("DEAL")) {
    backgroundColor = "#DC2626";
  } else if (label.includes("FEATURED")) {
    backgroundColor = "#C18428";
  } else if (label.includes("BOOSTED")) {
    backgroundColor = "#07865B";
  } else if (label.includes("RENTAL")) {
    backgroundColor = "#7C3AED";
  } else if (label.includes("SERVICE")) {
    backgroundColor = "#2563EB";
  }

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor },
      ]}
    >
      <Text style={styles.badgeText}>
        {label}
      </Text>
    </View>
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

  listContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 30,
  },

  // HEADER

  header: {
    padding: 16,
    borderRadius: 20,
    marginBottom: 14,
    overflow: "hidden",
  },

  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  brandRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: GOLD,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },

  brandIconText: {
    fontSize: 20,
  },

  brandName: {
    color: WHITE,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 1.2,
  },

  headerTagline: {
    color: "#D7DFEB",
    fontSize: 9,
    marginTop: 3,
  },

  headerIconButton: {
    width: 35,
    height: 35,
    borderRadius: 11,
    backgroundColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
  },

  headerIcon: {
    color: WHITE,
    fontSize: 21,
    fontWeight: "700",
  },

  headerDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.16)",
    marginVertical: 13,
  },

  headerWelcome: {
    color: WHITE,
    fontSize: 21,
    fontWeight: "900",
  },

  headerWelcomeGold: {
    color: GOLD,
    fontSize: 21,
    fontWeight: "900",
    marginTop: 2,
  },

  headerDescription: {
    color: "#D6DFEC",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 7,
  },

  headerStats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.15)",
  },

  statItem: {
    flex: 1,
    alignItems: "center",
  },

  statNumber: {
    color: GOLD,
    fontSize: 15,
    fontWeight: "900",
  },

  statLabel: {
    color: "#D6DFEC",
    fontSize: 8,
    marginTop: 3,
    textAlign: "center",
  },

  statDivider: {
    width: 1,
    height: 25,
    backgroundColor: "rgba(255,255,255,0.18)",
  },

  // SEARCH

  searchContainer: {
    backgroundColor: WHITE,
    minHeight: 45,
    borderRadius: 12,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 15,
    shadowColor: NAVY,
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },

  searchIcon: {
    color: GOLD,
    fontSize: 22,
    marginRight: 8,
  },

  searchInput: {
    flex: 1,
    color: TEXT,
    fontSize: 11,
    paddingVertical: 8,
  },

  clearSearch: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "#F1F3F7",
    alignItems: "center",
    justifyContent: "center",
  },

  clearSearchText: {
    color: MUTED,
    fontSize: 18,
  },

  // CATEGORY HEADING

  categoryHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },

  sectionTitle: {
    color: TEXT,
    fontSize: 14,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: MUTED,
    fontSize: 9,
    marginTop: 3,
  },

  categorySparkle: {
    color: GOLD,
    fontSize: 22,
    fontWeight: "900",
  },

  // HORIZONTAL CATEGORIES

  categoryScroll: {
    marginHorizontal: -14,
    marginBottom: 15,
  },

  categoryContent: {
    paddingHorizontal: 14,
    paddingRight: 20,
  },

  categoryButton: {
    backgroundColor: WHITE,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    marginRight: 7,
    borderWidth: 1,
    borderColor: BORDER,
    flexDirection: "row",
    alignItems: "center",
  },

  categoryButtonActive: {
    backgroundColor: NAVY,
    borderColor: NAVY,
  },

  categoryIcon: {
    fontSize: 12,
    marginRight: 5,
  },

  categoryIconActive: {
    color: GOLD,
  },

  categoryText: {
    color: "#455268",
    fontSize: 9,
    fontWeight: "800",
  },

  categoryTextActive: {
    color: WHITE,
  },

  // FEED HEADING

  feedHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
    paddingTop: 2,
  },

  feedTitle: {
    color: NAVY,
    fontSize: 17,
    fontWeight: "900",
  },

  feedSubtitle: {
    color: MUTED,
    fontSize: 9,
    marginTop: 3,
  },

  feedIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: GOLD_LIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  feedIconText: {
    color: GOLD,
    fontSize: 19,
  },

  // PRODUCT GRID

  productRow: {
    justifyContent: "space-between",
  },

  productCard: {
    backgroundColor: WHITE,
    borderRadius: 13,
    overflow: "hidden",
    marginBottom: 10,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: NAVY,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },

  // PRODUCT IMAGE

  productImageContainer: {
    width: "100%",
    aspectRatio: 1.25,
    backgroundColor: "#EEF1F5",
    overflow: "hidden",
    position: "relative",
  },

  galleryContainer: {
    width: "100%",
    height: "100%",
    backgroundColor: "#EEF1F5",
  },

  galleryCounter: {
    position: "absolute",
    right: 6,
    bottom: 7,
    backgroundColor: "rgba(16,29,56,0.8)",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
  },

  galleryCounterText: {
    color: WHITE,
    fontSize: 8,
    fontWeight: "900",
  },

  galleryDots: {
    position: "absolute",
    bottom: 9,
    left: 7,
    flexDirection: "row",
    alignItems: "center",
  },

  galleryDot: {
    width: 4,
    height: 4,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.65)",
    marginRight: 3,
  },

  galleryDotActive: {
    width: 11,
    backgroundColor: GOLD,
  },

  galleryMore: {
    color: WHITE,
    fontSize: 8,
    fontWeight: "900",
    marginLeft: 2,
  },

  noMedia: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#EDF0F5",
  },

  noMediaIcon: {
    fontSize: 30,
  },

  noMediaText: {
    color: MUTED,
    fontSize: 9,
    marginTop: 5,
  },

  badgeContainer: {
    position: "absolute",
    top: 6,
    left: 6,
    right: 6,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    gap: 4,
  },

  badge: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },

  badgeText: {
    color: WHITE,
    fontSize: 7,
    fontWeight: "900",
    letterSpacing: 0.1,
  },

  // PRODUCT DETAILS

  productDetails: {
    padding: 8,
  },

  productCategory: {
    color: "#A4772D",
    fontSize: 8,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    marginBottom: 3,
  },

  productTitle: {
    color: TEXT,
    fontSize: 11,
    fontWeight: "900",
    lineHeight: 15,
    minHeight: 30,
  },

  // PRICE

  priceContainer: {
    marginTop: 4,
    minHeight: 23,
  },

  productPrice: {
    color: GREEN,
    fontSize: 13,
    fontWeight: "900",
  },

  priceUnit: {
    color: MUTED,
    fontSize: 8,
    marginTop: 1,
  },

  originalPrice: {
    color: "#9CA3AF",
    fontSize: 8,
    textDecorationLine: "line-through",
  },

  dealPrice: {
    color: RED,
    fontSize: 14,
    fontWeight: "900",
    marginTop: 1,
  },

  savingText: {
    color: RED,
    fontSize: 8,
    fontWeight: "900",
    marginTop: 2,
  },

  // QUANTITY

  quantityRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 5,
  },

  quantityIcon: {
    fontSize: 10,
    marginRight: 4,
  },

  quantityText: {
    color: MUTED,
    fontSize: 8,
    flex: 1,
  },

  // FARMER

  farmerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 7,
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: "#F0F2F5",
  },

  farmerAvatar: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: GOLD_LIGHT,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 6,
  },

  farmerAvatarText: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "900",
  },

  farmerInfo: {
    flex: 1,
  },

  farmerName: {
    color: TEXT,
    fontSize: 8,
    fontWeight: "900",
  },

  farmerCaption: {
    color: MUTED,
    fontSize: 7,
    marginTop: 1,
  },

  // LOCATION

  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 5,
  },

  locationIcon: {
    color: GOLD,
    fontSize: 13,
    marginRight: 3,
  },

  locationText: {
    color: MUTED,
    fontSize: 8,
    flex: 1,
  },

  // VIEW PRODUCT

  viewProductButton: {
    marginTop: 7,
    backgroundColor: GOLD_LIGHT,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#F0DDB8",
  },

  viewProductText: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "900",
  },

  viewProductArrow: {
    color: "#A4772D",
    fontSize: 14,
    fontWeight: "900",
  },

  // CHAT FARMER

  chatButton: {
    marginTop: 5,
    backgroundColor: NAVY,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 31,
  },

  chatButtonIcon: {
    fontSize: 10,
    marginRight: 5,
  },

  chatButtonText: {
    color: GOLD,
    fontSize: 9,
    fontWeight: "900",
  },

  chatButtonDisabled: {
    backgroundColor: "#7D8798",
    opacity: 0.75,
  },

  // EMPTY STATE

  emptyState: {
    backgroundColor: WHITE,
    padding: 20,
    borderRadius: 15,
    alignItems: "center",
    marginTop: 5,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: BORDER,
  },

  emptyIcon: {
    fontSize: 36,
  },

  emptyTitle: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
    marginTop: 9,
  },

  emptyDescription: {
    color: MUTED,
    fontSize: 10,
    textAlign: "center",
    lineHeight: 16,
    marginTop: 6,
  },

  resetButton: {
    backgroundColor: NAVY,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 9,
    marginTop: 12,
  },

  resetButtonText: {
    color: WHITE,
    fontSize: 9,
    fontWeight: "900",
  },

  // LOADING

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
    fontSize: 33,
  },

  loadingTitle: {
    color: WHITE,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 14,
  },

  loadingSubtitle: {
    color: "#D6DFEC",
    fontSize: 10,
    marginTop: 10,
  },
  headerActions: {
  flexDirection: "row",
  alignItems: "center",
  gap: 7,
},

ordersHeaderButton: {
  minHeight: 35,
  paddingHorizontal: 9,
  borderRadius: 10,
  backgroundColor: "rgba(217,173,85,0.16)",
  borderWidth: 1,
  borderColor: GOLD,
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
},

ordersHeaderIcon: {
  fontSize: 11,
  marginRight: 5,
},

ordersHeaderText: {
  color: GOLD,
  fontSize: 9,
  fontWeight: "900",
},
// LISTING TYPE SELECTOR

  listingTypeHeading: {
    marginBottom: 9,
    marginTop: 3,
  },

  listingTypeTitle: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
  },

  listingTypeSubtitle: {
    color: MUTED,
    fontSize: 9,
    marginTop: 3,
  },

  listingTypeScroll: {
    marginHorizontal: -14,
    marginBottom: 15,
  },

  listingTypeContent: {
    paddingHorizontal: 14,
    paddingRight: 20,
    gap: 8,
  },

  listingTypeButton: {
    minWidth: 118,
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 13,
    paddingHorizontal: 11,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
  },

  listingTypeButtonActive: {
    backgroundColor: NAVY,
    borderColor: NAVY,
  },

  listingTypeIcon: {
    fontSize: 21,
    marginRight: 8,
  },

  listingTypeButtonText: {
    color: TEXT,
    fontSize: 9,
    fontWeight: "900",
  },

  listingTypeButtonTextActive: {
    color: WHITE,
  },

  listingTypeCount: {
    color: MUTED,
    fontSize: 8,
    marginTop: 3,
  },

  listingTypeCountActive: {
    color: GOLD,
  },
});