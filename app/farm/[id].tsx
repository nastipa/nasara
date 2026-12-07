import { useFocusEffect } from "@react-navigation/native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

// ======================================================
// NASARA THEME
// ======================================================

const NAVY = "#101B35";
const NAVY_LIGHT = "#1C2D50";
const GOLD = "#D9A928";
const GOLD_LIGHT = "#FFF5D9";
const WHITE = "#FFFFFF";
const BACKGROUND = "#F4F6FA";
const MUTED = "#718096";
const BORDER = "#E8ECF3";
const GREEN = "#16A34A";
const RED = "#DC2626";
const BLUE = "#2563EB";

// ======================================================
// TYPES
// ======================================================

type DialogState = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
  onConfirm?: () => void;
};

// ======================================================
// FARM CATEGORY ICONS
// ======================================================

const categoryIcons: Record<string, string> = {
  Crops: "🌾",
  Livestock: "🐄",
  Poultry: "🐔",
  Eggs: "🥚",
  Fertilizers: "🧪",
  Fertilizer: "🧪",
  Seeds: "🌱",
  Seedlings: "🌱",
  "Agro Chemicals": "🧴",
  Pesticides: "🧴",
  "Animal Feed": "🌽",
  "Farm Tools": "🛠️",
  "Farm Implements": "🚜",
  Tractors: "🚜",
  "Farm Equipment": "🚜",
  "Irrigation Equipment": "💧",
  "Veterinary Products": "💉",
  "Fish Farming": "🐟",
  "Bee Keeping": "🐝",
  "Farm Services": "👨‍🌾",
  Cocoa: "🍫",
  Cashew: "🥜",
  Maize: "🌽",
  Rice: "🍚",
  Yam: "🍠",
  Cassava: "🥔",
  Vegetables: "🥬",
  Fruits: "🍎",
  "Poultry Products": "🥚",
  "Animal Products": "🐄",
  Services: "👨‍🌾",
};

// ======================================================
// IMAGE URL HELPER
// ======================================================

const getImageUrl = (value: any): string | null => {
  if (!value) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();

    if (!trimmed) return null;

    try {
      const parsed = JSON.parse(trimmed);

      if (Array.isArray(parsed)) {
        return getImageUrl(parsed[0]);
      }

      if (parsed && typeof parsed === "object") {
        return parsed.url || parsed.uri || parsed.path || null;
      }
    } catch {
      // Already a normal URL.
    }

    return trimmed;
  }

  if (Array.isArray(value)) {
    return getImageUrl(value[0]);
  }

  if (typeof value === "object") {
    return value.url || value.uri || value.path || null;
  }

  return null;
};

// ======================================================
// CATEGORY ICON HELPER
// ======================================================

const getCategoryIcon = (category: string) => {
  if (!category) return "📦";

  if (categoryIcons[category]) {
    return categoryIcons[category];
  }

  const value = category.toLowerCase();

  if (value.includes("cocoa")) return "🍫";
  if (value.includes("cashew")) return "🥜";
  if (value.includes("seed")) return "🌱";
  if (value.includes("fertil")) return "🧪";
  if (value.includes("livestock")) return "🐄";
  if (value.includes("poultry")) return "🐔";
  if (value.includes("fish")) return "🐟";
  if (value.includes("fruit")) return "🍎";
  if (value.includes("vegetable")) return "🥬";
  if (value.includes("service")) return "👨‍🌾";
  if (value.includes("equipment")) return "🚜";

  return "📦";
};

// ======================================================
// FORMAT PRICE
// ======================================================

const formatPrice = (value: any) => {
  const amount = Number(value);

  if (!Number.isFinite(amount)) return "0";

  return amount.toLocaleString("en-GH", {
    maximumFractionDigits: 2,
  });
};

// ======================================================
// SHOW MESSAGE MODAL
// ======================================================

function MessageModal({
  dialog,
  onClose,
  onConfirm,
}: {
  dialog: DialogState;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      visible={dialog.visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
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

          <View style={styles.dialogButtons}>
            {dialog.onConfirm && (
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={onClose}
                style={styles.cancelDialogButton}
              >
                <Text style={styles.cancelDialogText}>
                  Cancel
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onConfirm}
              style={[
                styles.confirmDialogButton,
                {
                  backgroundColor: dialog.danger
                    ? RED
                    : NAVY,
                },
                !dialog.onConfirm && { flex: 1 },
              ]}
            >
              <Text style={styles.confirmDialogText}>
                {dialog.confirmLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ======================================================
// FARM PROFILE SCREEN
// ======================================================

export default function FarmProfileScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const farmId = Array.isArray(id) ? id[0] : id;

  const [loading, setLoading] = useState(true);
  const [farm, setFarm] = useState<any>(null);
  const [stocks, setStocks] = useState<any[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [owner, setOwner] = useState<any>(null);

  const [farmRating, setFarmRating] = useState(0);
  const [reviewsCount, setReviewsCount] = useState(0);

  const [dialog, setDialog] = useState<DialogState>({
    visible: false,
    title: "",
    message: "",
    confirmLabel: "OK",
    danger: false,
  });

  // ====================================================
  // SHOW MESSAGE
  // ====================================================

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
      danger,
      onConfirm,
    });
  };

  const closeDialog = () => {
    setDialog((previous) => ({
      ...previous,
      visible: false,
    }));
  };

  const handleDialogConfirm = () => {
    const callback = dialog.onConfirm;

    closeDialog();

    if (callback) {
      callback();
    }
  };

  // ====================================================
  // LOAD FARM WHEN SCREEN OPENS
  // ====================================================

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const run = async () => {
        await loadFarm(active);
      };

      run();

      return () => {
        active = false;
      };
    }, [farmId])
  );

  // ====================================================
  // LOAD FARM DATA
  // ====================================================

  const loadFarm = async (active = true) => {
    try {
      setLoading(true);

      if (!farmId) {
        if (active) {
          setFarm(null);
          showMessage(
            "Farm Not Found",
            "The farm information could not be located."
          );
        }

        return;
      }

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (!active) return;

      if (authError) {
        console.log("Authentication error:", authError.message);
      }

      setCurrentUser(user || null);

      const { data: farmData, error: farmError } =
        await (supabase as any)
          .from("farm_profiles")
          .select("*")
          .eq("id", farmId)
          .maybeSingle();

      if (!active) return;

      if (farmError || !farmData) {
        console.log("Farm profile error:", farmError?.message);

        setFarm(null);

        showMessage(
          "Farm Not Found",
          "This farm may have been removed or is currently unavailable."
        );

        return;
      }

      setFarm(farmData);

      // LOAD FARM OWNER
      const { data: ownerData, error: ownerError } =
        await (supabase as any)
          .from("profiles")
          .select(`
            id,
            full_name,
            verified,
            rating,
            phone,
            location
          `)
          .eq("id", farmData.user_id)
          .maybeSingle();

      if (!active) return;

      if (ownerError) {
        console.log(
          "Farm owner loading error:",
          ownerError.message
        );
      }

      setOwner(ownerData || null);

      // LOAD FARM INFORMATION
      await Promise.all([
  loadStocks(farmData.id, active),
  loadFollowers(farmData.id, active),
  loadFarmRating(farmData.user_id, active),
]);
    } catch (error: any) {
      console.log("Farm profile loading error:", error);

      if (active) {
        showMessage(
          "Unable to Load Farm",
          error?.message ||
            "Something went wrong while loading this farm. Please try again."
        );
      }
    } finally {
      if (active) {
        setLoading(false);
      }
    }
  };

  // ====================================================
  // LOAD FARM RATING
  // ====================================================

  const loadFarmRating = async (
    farmerId: string,
    active = true
  ) => {
    try {
      if (!farmerId) {
        if (active) {
          setFarmRating(0);
          setReviewsCount(0);
        }

        return;
      }

      const { data, error } = await (supabase as any)
        .from("reviews")
        .select("rating")
        .eq("seller_id", farmerId)
        .eq("platform", "farm");

      if (error) {
        console.log("Farm rating error:", error.message);
        return;
      }

      if (!active) return;

      const validRatings = (data || [])
        .map((review: any) => Number(review.rating))
        .filter(
          (rating: number) =>
            Number.isFinite(rating) &&
            rating >= 1 &&
            rating <= 5
        );

      const total = validRatings.reduce(
        (sum: number, rating: number) => sum + rating,
        0
      );

      const count = validRatings.length;

      setReviewsCount(count);

      setFarmRating(
        count > 0
          ? Number((total / count).toFixed(1))
          : 0
      );
    } catch (error) {
      console.log("Farm rating loading error:", error);
    }
  };

  // ====================================================
  // LOAD FARM STOCK
  // ====================================================

  const loadStocks = async (
    farmIdValue: number,
    active = true
  ) => {
    const { data, error } = await (supabase as any)
      .from("farm_stocks")
      .select("*")
      .eq("farm_id", farmIdValue)
      .order("created_at", {
        ascending: false,
      });

    if (error) {
      console.log("Farm stocks error:", error.message);
      return;
    }

    if (!active) return;

    const fixed = (data || []).map((item: any) => {
      let images = item.images || [];

      if (typeof images === "string") {
        try {
          images = JSON.parse(images);
        } catch {
          images = images ? [images] : [];
        }
      }

      return {
        ...item,
        images: Array.isArray(images) ? images : [],
      };
    });

    setStocks(fixed);
  };

  // ====================================================
  // LOAD FOLLOWERS
  // ====================================================

  const loadFollowers = async (
    farmIdValue: number,
    active = true
  ) => {
    const { count, error } = await (supabase as any)
      .from("farm_followers")
      .select("*", {
        count: "exact",
        head: true,
      })
      .eq("farm_id", farmIdValue);

    if (error) {
      console.log("Farm followers error:", error.message);
    }

    if (active) {
      setFollowers(count || 0);
    }
  };

  // ====================================================
  // CHECK FOLLOW STATUS
  // ====================================================

  const checkFollow = async (
    userId: string,
    farmIdValue: number,
    active = true
  ) => {
    const { data, error } = await (supabase as any)
      .from("farm_followers")
      .select("id")
      .eq("follower_id", userId)
      .eq("farm_id", farmIdValue)
      .maybeSingle();

    if (error) {
      console.log("Follow status error:", error.message);
    }

    if (active) {
      setFollowing(!!data);
    }
  };

  // ====================================================
  // FOLLOW / UNFOLLOW FARM
  // ====================================================

  const toggleFollow = async () => {
    if (!currentUser) {
      router.push("/(auth)/login");
      return;
    }

    if (!farm || followBusy) return;

    if (currentUser.id === farm.user_id) {
      showMessage(
        "Your Farm",
        "You cannot follow your own farm."
      );
      return;
    }

    setFollowBusy(true);

    try {
      if (following) {
        const { error } = await (supabase as any)
          .from("farm_followers")
          .delete()
          .eq("follower_id", currentUser.id)
          .eq("farm_id", farm.id);

        if (error) throw error;

        setFollowing(false);
        setFollowers((previous) => Math.max(0, previous - 1));
      } else {
        const { error } = await (supabase as any)
          .from("farm_followers")
          .insert({
            farm_id: farm.id,
            follower_id: currentUser.id,
          });

        if (error) throw error;

        setFollowing(true);
        setFollowers((previous) => previous + 1);
      }
    } catch (error: any) {
      console.log("Follow error:", error);

      showMessage(
        "Unable to Update Follow Status",
        error?.message || "Please try again."
      );
    } finally {
      setFollowBusy(false);
    }
  };

  // ====================================================
  // OPEN FARM CHAT
  // ====================================================

 const openFarmChat = async () => {
  try {
    const {
      data: { user: currentUser },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !currentUser) {
      router.push("/(auth)/login");
      return;
    }

    const currentUserId = currentUser.id;
    const farmerId = farm?.user_id;

    if (!farmerId) {
      showMessage("Chat unavailable", "We could not identify this farm owner.");
      return;
    }

    if (currentUserId === farmerId) {
      showMessage("Notice", "You cannot chat with yourself.");
      return;
    }

    let room: any = null;

    // 1. FIND EXISTING ROOM: CURRENT USER -> FARM OWNER
    const { data: directRoom, error: directError } =
      await (supabase as any)
        .from("chat_rooms")
        .select("id")
        .eq("buyer_id", currentUserId)
        .eq("seller_id", farmerId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

    if (directError) {
      console.log("Farm direct chat lookup:", directError);
      showMessage("Chat Error", directError.message);
      return;
    }

    room = directRoom;

    // 2. FIND EXISTING ROOM: FARM OWNER -> CURRENT USER
    if (!room) {
      const { data: reverseRoom, error: reverseError } =
        await (supabase as any)
          .from("chat_rooms")
          .select("id")
          .eq("buyer_id", farmerId)
          .eq("seller_id", currentUserId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

      if (reverseError) {
        console.log("Farm reverse chat lookup:", reverseError);
        showMessage("Chat Error", reverseError.message);
        return;
      }

      room = reverseRoom;
    }

    // 3. CREATE A ROOM ONLY WHEN NO EXISTING ROOM IS FOUND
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
        console.log("Farm chat creation error:", createError);

        // Another request may have created the room at the same time.
        // Recover by searching in BOTH directions again.
        if (createError.code === "23505") {
          const { data: retryDirect, error: retryDirectError } =
            await (supabase as any)
              .from("chat_rooms")
              .select("id")
              .eq("buyer_id", currentUserId)
              .eq("seller_id", farmerId)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle();

          if (retryDirectError) {
            console.log("Farm duplicate recovery:", retryDirectError);
            showMessage("Chat Error", retryDirectError.message);
            return;
          }

          room = retryDirect;

          if (!room) {
            const { data: retryReverse, error: retryReverseError } =
              await (supabase as any)
                .from("chat_rooms")
                .select("id")
                .eq("buyer_id", farmerId)
                .eq("seller_id", currentUserId)
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();

            if (retryReverseError) {
              console.log("Farm reverse recovery:", retryReverseError);
              showMessage("Chat Error", retryReverseError.message);
              return;
            }

            room = retryReverse;
          }

          if (!room) {
            showMessage(
              "Chat Error",
              "The existing conversation could not be found. Please try again."
            );
            return;
          }
        } else {
          showMessage("Chat Failed", createError.message);
          return;
        }
      } else {
        room = newRoom;
      }
    }

    // 4. ADD AN OPENING MESSAGE ONLY IF IT DOES NOT ALREADY EXIST
    const openingMessage =
      "Hello, I'm interested in your farm on Nasara. I'd like to know more about your products and services.";

    const { data: existingMessage, error: messageCheckError } =
      await (supabase as any)
        .from("messages")
        .select("id")
        .eq("room_id", room.id)
        .eq("sender_id", currentUserId)
        .eq("text", openingMessage)
        .limit(1)
        .maybeSingle();

    if (messageCheckError) {
      console.log("Farm opening message check:", messageCheckError);
    } else if (!existingMessage) {
      const { error: messageInsertError } =
        await (supabase as any)
          .from("messages")
          .insert({
            room_id: room.id,
            sender_id: currentUserId,
            receiver_id: farmerId,
            text: openingMessage,
          });

      if (messageInsertError) {
        console.log("Farm opening message error:", messageInsertError);
      }
    }

    // 5. OPEN THE EXISTING OR NEW CHAT
    router.push({
      pathname: "/chat/[id]",
      params: { id: String(room.id) },
    });

  } catch (error: any) {
    console.log("Open farm chat error:", error);

    showMessage(
      "Chat Error",
      error?.message || "Could not open the farm conversation."
    );
  }
};

  // ====================================================
  // NAVIGATION HELPERS
  // ====================================================

  const openFarmProduct = (itemId: any) => {
    router.push({
      pathname: "/farm/product",
      params: {
        id: String(itemId),
      },
    });
  };

  const editFarmProduct = (itemId: any) => {
    router.push({
      pathname: "/farm/edit-stock",
      params: {
        id: String(itemId),
      },
    });
  };

  const isOwner =
    !!currentUser?.id &&
    !!farm?.user_id &&
    currentUser.id === farm.user_id;

  // ====================================================
  // LOADING SCREEN
  // ====================================================

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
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
          style={{ marginTop: 20 }}
        />

        <Text style={styles.loadingText}>
          Loading farm...
        </Text>
      </View>
    );
  }

  // ====================================================
  // FARM NOT AVAILABLE
  // ====================================================

  if (!farm) {
    return (
      <View style={styles.emptyContainer}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={NAVY}
        />

        <View style={styles.emptyHero}>
          <Text style={styles.emptyIcon}>🌾</Text>
          <Text style={styles.emptyBrand}>NASARA FARM</Text>
        </View>

        <View style={styles.emptyContent}>
          <Text style={styles.emptyTitle}>
            Farm Unavailable
          </Text>

          <Text style={styles.emptyDescription}>
            This farm profile could not be found or is no longer available.
          </Text>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.back()}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>
              Go Back
            </Text>
          </TouchableOpacity>
        </View>

        <MessageModal
          dialog={dialog}
          onClose={closeDialog}
          onConfirm={handleDialogConfirm}
        />
      </View>
    );
  }

  // ====================================================
  // NORMALIZE FARM IMAGES
  // ====================================================

  const coverImage = getImageUrl(
    farm.cover_photo || farm.farm_cover
  );

  const profileImage = getImageUrl(
    farm.profile_photo || farm.farm_logo
  );

  const isVerified =
    farm.is_verified === true ||
    farm.verified_farm === true;

  const isFeatured = farm.is_featured === true;
  const isBoosted = farm.is_boosted === true;
  const isSupplier = farm.is_supplier === true;
  const isAdvertised = farm.is_advertised === true;

  const farmLocation = [
    farm.district,
    farm.region,
  ]
    .filter(Boolean)
    .join(", ");

  const orderableStockCount = stocks.filter(
    (item) =>
      ["product", "produce", "input"].includes(
        String(item.listing_type || "").toLowerCase()
      )
  ).length;

  const serviceCount = stocks.filter(
    (item) =>
      String(item.listing_type || "").toLowerCase() ===
      "service"
  ).length;

  // ====================================================
  // MAIN SCREEN
  // ====================================================

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={NAVY}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ==========================================
            TOP NAVIGATION
        ========================================== */}

        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.topBackButton}
          >
            <Text style={styles.topBackText}>‹</Text>
          </TouchableOpacity>

          <View style={styles.topTitleContainer}>
            <Text style={styles.topTitle}>
              NASARA FARM
            </Text>

            <Text style={styles.topSubtitle}>
              Agricultural business profile
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => loadFarm(true)}
            style={styles.refreshButton}
          >
            <Text style={styles.refreshText}>↻</Text>
          </TouchableOpacity>
        </View>

        {/* ==========================================
            FARM COVER
        ========================================== */}

        <View style={styles.coverContainer}>
          {coverImage ? (
            <Image
              source={{ uri: coverImage }}
              style={styles.coverImage}
              contentFit="cover"
              transition={250}
            />
          ) : (
            <View style={styles.coverPlaceholder}>
              <Text style={styles.coverPlaceholderIcon}>
                🌳
              </Text>

              <Text style={styles.coverPlaceholderText}>
                NASARA AGRICULTURE
              </Text>
            </View>
          )}

          <View style={styles.coverOverlay} />

          <View style={styles.coverLabel}>
            <Text style={styles.coverLabelText}>
              AGRICULTURAL BUSINESS
            </Text>
          </View>

          {isFeatured && (
            <View style={styles.featuredBadge}>
              <Text style={styles.featuredBadgeText}>
                ⭐ FEATURED FARM
              </Text>
            </View>
          )}

          {isBoosted && (
            <View style={styles.boostedBadge}>
              <Text style={styles.boostedBadgeText}>
                🚀 BOOSTED
              </Text>
            </View>
          )}
        </View>

        {/* ==========================================
            FARM PROFILE
        ========================================== */}

        <View style={styles.profileCard}>
          <View style={styles.profileTopRow}>
            <View style={styles.avatarWrapper}>
              {profileImage ? (
                <Image
                  source={{ uri: profileImage }}
                  style={styles.avatar}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarPlaceholderText}>
                    🌱
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.profileBadges}>
              {isVerified && (
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedBadgeText}>
                    ✓ VERIFIED
                  </Text>
                </View>
              )}

              {isSupplier && (
                <View style={styles.supplierBadge}>
                  <Text style={styles.supplierBadgeText}>
                    ⭐ SUPPLIER
                  </Text>
                </View>
              )}
            </View>
          </View>

          <Text style={styles.farmName}>
            {farm.farm_name || "Unnamed Farm"}
          </Text>

          <Text style={styles.farmType}>
            {farm.farm_type || farm.seller_type || "Agricultural Business"}
          </Text>

          {!!farmLocation && (
            <View style={styles.locationRow}>
              <Text style={styles.locationIcon}>📍</Text>

              <Text style={styles.locationText}>
                {farmLocation}
              </Text>
            </View>
          )}

          {!farmLocation && (
            <Text style={styles.locationText}>
              📍 Location unavailable
            </Text>
          )}

          {isAdvertised && (
            <View style={styles.sponsoredBadge}>
              <Text style={styles.sponsoredBadgeText}>
                📢 SPONSORED FARM
              </Text>
            </View>
          )}

          {!!farm.bio && (
            <View style={styles.bioContainer}>
              <Text style={styles.bioHeading}>
                ABOUT THIS FARM
              </Text>

              <Text style={styles.bioText}>
                {farm.bio}
              </Text>
            </View>
          )}

          {!farm.bio && !!farm.farm_description && (
            <View style={styles.bioContainer}>
              <Text style={styles.bioHeading}>
                ABOUT THIS FARM
              </Text>

              <Text style={styles.bioText}>
                {farm.farm_description}
              </Text>
            </View>
          )}

          {isOwner && (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push("/farm/edit")}
              style={styles.editProfileButton}
            >
              <Text style={styles.editProfileButtonText}>
                ✏️ Edit Farm Profile
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* ==========================================
            FARM STATISTICS
        ========================================== */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Farm Overview
          </Text>

          <Text style={styles.sectionSubtitle}>
            Performance and community engagement
          </Text>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>👥</Text>
            </View>

            <Text style={styles.statValue}>
              {followers.toLocaleString()}
            </Text>

            <Text style={styles.statLabel}>
              Followers
            </Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>⭐</Text>
            </View>

            <Text style={styles.statValue}>
              {reviewsCount > 0
                ? farmRating.toFixed(1)
                : "New"}
            </Text>

            <Text style={styles.statLabel}>
              {reviewsCount} Reviews
            </Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>🛒</Text>
            </View>

            <Text style={styles.statValue}>
              {farm.total_sales || 0}
            </Text>

            <Text style={styles.statLabel}>
              Total Sales
            </Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>📦</Text>
            </View>

            <Text style={styles.statValue}>
              {stocks.length}
            </Text>

            <Text style={styles.statLabel}>
              Listings
            </Text>
          </View>
        </View>

        {/* ==========================================
            FARM ACTIVITY SUMMARY
        ========================================== */}

        <View style={styles.activityCard}>
          <Text style={styles.activityTitle}>
            Farm Activity
          </Text>

          <View style={styles.activityRow}>
            <View style={styles.activityItem}>
              <Text style={styles.activityIcon}>🛍️</Text>

              <View>
                <Text style={styles.activityValue}>
                  {orderableStockCount}
                </Text>

                <Text style={styles.activityLabel}>
                  Products and Inputs
                </Text>
              </View>
            </View>

            <View style={styles.activityDivider} />

            <View style={styles.activityItem}>
              <Text style={styles.activityIcon}>🛠️</Text>

              <View>
                <Text style={styles.activityValue}>
                  {serviceCount}
                </Text>

                <Text style={styles.activityLabel}>
                  Farm Services
                </Text>
              </View>
            </View>
          </View>
        </View>

       {/* ==========================================
    CHAT WITH FARM
========================================== */}

{!isOwner && (
  <View style={styles.actionContainer}>
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={openFarmChat}
      style={styles.chatButton}
    >
      <Text style={styles.chatButtonText}>
        💬 Chat With Farm
      </Text>
    </TouchableOpacity>
  </View>
)}
        {/* ==========================================
    FARM GROWTH OPTIONS
    OWNER ONLY
========================================== */}

{isOwner && (
  <>
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>
        Farm Opportunities
      </Text>

      <Text style={styles.sectionSubtitle}>
        Increase your visibility and credibility
      </Text>
    </View>

    <View style={styles.opportunitiesContainer}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => router.push("/farm/boost")}
        style={styles.opportunityCard}
      >
        <View
          style={[
            styles.opportunityIconBox,
            { backgroundColor: GOLD_LIGHT },
          ]}
        >
          <Text style={styles.opportunityIcon}>🚀</Text>
        </View>

        <View style={styles.opportunityText}>
          <Text style={styles.opportunityTitle}>
            Boost This Farm
          </Text>

          <Text style={styles.opportunityDescription}>
            Increase farm visibility and reach more buyers
          </Text>
        </View>

        <Text style={styles.opportunityArrow}>›</Text>
      </TouchableOpacity>

      {!isVerified && (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() =>
            router.push("/farm/request-verification")
          }
          style={styles.opportunityCard}
        >
          <View
            style={[
              styles.opportunityIconBox,
              { backgroundColor: "#EAF0FF" },
            ]}
          >
            <Text style={styles.opportunityIcon}>✅</Text>
          </View>

          <View style={styles.opportunityText}>
            <Text style={styles.opportunityTitle}>
              Get Farm Verified
            </Text>

            <Text style={styles.opportunityDescription}>
              Build trust and credibility with buyers
            </Text>
          </View>

          <Text style={styles.opportunityArrow}>›</Text>
        </TouchableOpacity>
      )}
    </View>
  </>
)}
        {/* ==========================================
            FARM STOCK
        ========================================== */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Farm Stock
          </Text>

          <Text style={styles.sectionSubtitle}>
            Current products, inputs and services
          </Text>
        </View>

        {stocks.length === 0 ? (
          <View style={styles.emptyStockCard}>
            <Text style={styles.emptyStockIcon}>📦</Text>

            <Text style={styles.emptyStockTitle}>
              No Stock Added Yet
            </Text>

            <Text style={styles.emptyStockDescription}>
              This farm has not listed any products, inputs or services.
            </Text>

            {isOwner && (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push("/farm/add-stock")}
                style={styles.addStockButton}
              >
                <Text style={styles.addStockButtonText}>
                  + Add Farm Stock
                </Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <View style={styles.stockListContainer}>
            {stocks.map((item: any) => {
              const listingType = String(
                item.listing_type || "produce"
              ).toLowerCase();

              const isService = listingType === "service";

              const isInput =
                listingType === "input";

              const isDeal =
                item.is_deal &&
                item.deal_price !== null &&
                item.deal_price !== undefined &&
                Number(item.deal_price) > 0 &&
                (!item.deal_expires_at ||
                  new Date(item.deal_expires_at).getTime() >
                    Date.now());

              return (
                <View
                  key={String(item.id)}
                  style={styles.stockCard}
                >
                  <View style={styles.stockTopRow}>
                    <View style={styles.stockTitleContainer}>
                      <Text style={styles.stockName}>
                        {item.product_name || "Unnamed Listing"}
                      </Text>

                      <Text style={styles.stockCategory}>
                        {getCategoryIcon(item.category)}{" "}
                        {item.category || "Farm Listing"}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.listingTypeBadge,
                        isService && styles.serviceTypeBadge,
                        isInput && styles.inputTypeBadge,
                      ]}
                    >
                      <Text style={styles.listingTypeText}>
                        {isService
                          ? "SERVICE"
                          : isInput
                            ? "INPUT"
                            : "PRODUCE"}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.stockDetailsRow}>
                    <Text style={styles.stockDetailText}>
                      Quantity: {item.quantity ?? "—"}
                      {item.unit ? ` ${item.unit}` : ""}
                    </Text>

                    {item.is_sold && (
                      <View style={styles.soldBadge}>
                        <Text style={styles.soldBadgeText}>
                          SOLD
                        </Text>
                      </View>
                    )}
                  </View>

                  {isDeal ? (
                    <View style={styles.priceRow}>
                      <Text style={styles.oldPrice}>
                        GH₵ {formatPrice(item.price)}
                      </Text>

                      <Text style={styles.dealPrice}>
                        GH₵ {formatPrice(item.deal_price)}
                      </Text>

                      <View style={styles.dealBadge}>
                        <Text style={styles.dealBadgeText}>
                          🔥 DEAL
                        </Text>
                      </View>
                    </View>
                  ) : (
                    item.price !== null &&
                    item.price !== undefined && (
                      <Text style={styles.stockPrice}>
                        GH₵ {formatPrice(item.price)}
                      </Text>
                    )
                  )}

                  {item.is_rental && (
                    <View style={styles.rentalBadge}>
                      <Text style={styles.rentalBadgeText}>
                        🚜 Rental
                        {item.rental_period
                          ? ` • ${item.rental_period}`
                          : ""}
                      </Text>
                    </View>
                  )}

                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => openFarmProduct(item.id)}
                    style={styles.viewStockButton}
                  >
                    <Text style={styles.viewStockButtonText}>
                      View Listing
                    </Text>

                    <Text style={styles.viewStockArrow}>
                      ›
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}

        {/* ==========================================
            FARM OWNER
        ========================================== */}

        {owner && (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Farm Owner
              </Text>

              <Text style={styles.sectionSubtitle}>
                Meet the person behind this farm
              </Text>
            </View>

            <View style={styles.ownerCard}>
              <View style={styles.ownerAvatar}>
                <Text style={styles.ownerAvatarText}>
                  👤
                </Text>
              </View>

              <View style={styles.ownerInfo}>
                <View style={styles.ownerNameRow}>
                  <Text style={styles.ownerName}>
                    {owner.full_name || "Farm Owner"}
                  </Text>

                  {owner.verified && (
                    <Text style={styles.ownerVerified}>
                      ✓
                    </Text>
                  )}
                </View>

                {!!owner.location && (
                  <Text style={styles.ownerLocation}>
                    📍 {owner.location}
                  </Text>
                )}

                {owner.verified && (
                  <Text style={styles.ownerVerifiedLabel}>
                    Verified Nasara User
                  </Text>
                )}
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                  router.push({
                    pathname: "/profile/[id]",
                    params: {
                      id: owner.id,
                    },
                  })
                }
                style={styles.ownerProfileButton}
              >
                <Text style={styles.ownerProfileButtonText}>
                  View
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* ==========================================
            FARM PRODUCTS GRID
        ========================================== */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Farm Products & Services
          </Text>

          <Text style={styles.sectionSubtitle}>
            Explore everything this farm has listed
          </Text>
        </View>

        {stocks.length === 0 ? (
          <View style={styles.emptyProductsCard}>
            <Text style={styles.emptyProductsText}>
              No farm listings are currently available.
            </Text>
          </View>
        ) : (
          <View style={styles.productsGrid}>
            {stocks.map((item: any) => {
              const productImages = Array.isArray(item.images)
                ? item.images
                : [];

              const firstImage =
                getImageUrl(productImages[0]) ||
                getImageUrl(item.image_url);

              const listingType = String(
                item.listing_type || "produce"
              ).toLowerCase();

              const isService = listingType === "service";

              const isInput = listingType === "input";

              const isDeal =
                item.is_deal &&
                item.deal_price !== null &&
                item.deal_price !== undefined &&
                Number(item.deal_price) > 0 &&
                (!item.deal_expires_at ||
                  new Date(item.deal_expires_at).getTime() >
                    Date.now());

              return (
                <View
                  key={`product-${item.id}`}
                  style={styles.productCard}
                >
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() => openFarmProduct(item.id)}
                  >
                    <View style={styles.productImageContainer}>
                      {item.video_url ? (
                        <View style={styles.videoPlaceholder}>
                          <Text style={styles.videoPlayIcon}>
                            ▶️
                          </Text>

                          <Text style={styles.videoPlaceholderText}>
                            Video Listing
                          </Text>
                        </View>
                      ) : firstImage ? (
                        <Image
                          source={{ uri: firstImage }}
                          style={styles.productImage}
                          contentFit="cover"
                          transition={200}
                        />
                      ) : (
                        <View style={styles.noMediaPlaceholder}>
                          <Text style={styles.noMediaIcon}>
                            {getCategoryIcon(item.category)}
                          </Text>

                          <Text style={styles.noMediaText}>
                            No Media
                          </Text>
                        </View>
                      )}

                      {item.is_sold && (
                        <View style={styles.productSoldBadge}>
                          <Text style={styles.productSoldText}>
                            SOLD
                          </Text>
                        </View>
                      )}

                      {item.video_url && (
                        <View style={styles.productVideoBadge}>
                          <Text style={styles.productVideoText}>
                            🎥 VIDEO
                          </Text>
                        </View>
                      )}

                      {isDeal && (
                        <View style={styles.productDealBadge}>
                          <Text style={styles.productDealText}>
                            🔥 DEAL
                          </Text>
                        </View>
                      )}
                    </View>

                    <View style={styles.productContent}>
                      <Text style={styles.productCategory}>
                        {getCategoryIcon(item.category)}{" "}
                        {item.category || "Farm Listing"}
                      </Text>

                      <View
                        style={[
                          styles.productTypeBadge,
                          isService && styles.serviceTypeBadge,
                          isInput && styles.inputTypeBadge,
                        ]}
                      >
                        <Text style={styles.productTypeText}>
                          {isService
                            ? "FARM SERVICE"
                            : isInput
                              ? "AGRICULTURAL INPUT"
                              : "FARM PRODUCE"}
                        </Text>
                      </View>

                      <Text
                        numberOfLines={2}
                        style={styles.productName}
                      >
                        {item.product_name || "Unnamed Listing"}
                      </Text>

                      <Text style={styles.productQuantity}>
                        Qty: {item.quantity ?? "—"}{" "}
                        {item.unit || ""}
                      </Text>

                      {isDeal ? (
                        <View style={styles.productPriceContainer}>
                          <Text style={styles.productOldPrice}>
                            GH₵ {formatPrice(item.price)}
                          </Text>

                          <Text style={styles.productDealPrice}>
                            GH₵ {formatPrice(item.deal_price)}
                          </Text>
                        </View>
                      ) : (
                        item.price !== null &&
                        item.price !== undefined && (
                          <Text style={styles.productPrice}>
                            GH₵ {formatPrice(item.price)}
                          </Text>
                        )
                      )}

                      {item.is_rental && (
                        <Text style={styles.productRental}>
                          🚜 Rental Available
                        </Text>
                      )}

                      {productImages.length > 1 && (
                        <Text style={styles.productPhotos}>
                          📷 {productImages.length} Photos
                        </Text>
                      )}

                      {isVerified && (
                        <Text style={styles.productVerified}>
                          ✓ Verified Farm
                        </Text>
                      )}

                      <View style={styles.productViewRow}>
                        <Text style={styles.productViewText}>
                          View Details
                        </Text>

                        <Text style={styles.productViewArrow}>
                          →
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>

                  {isOwner && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => editFarmProduct(item.id)}
                      style={styles.editProductButton}
                    >
                      <Text style={styles.editProductButtonText}>
                        ✏️ Edit Listing
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
        )}

        {/* ==========================================
            FOOTER
        ========================================== */}

        <View style={styles.footer}>
          <View style={styles.footerLogo}>
            <Text style={styles.footerLogoText}>N</Text>
          </View>

          <Text style={styles.footerBrand}>
            NASARA FARM
          </Text>

          <Text style={styles.footerText}>
            Africa's Digital Business Ecosystem
          </Text>
        </View>
      </ScrollView>

      {/* ==========================================
          SHOW MESSAGE
      ========================================== */}

      <MessageModal
        dialog={dialog}
        onClose={closeDialog}
        onConfirm={handleDialogConfirm}
      />
    </View>
  );
}

// ======================================================
// STYLES
// ======================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  scrollContent: {
    paddingBottom: 35,
  },

  // LOADING

  loadingContainer: {
    flex: 1,
    backgroundColor: NAVY,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingLogo: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: GOLD,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingLogoText: {
    fontSize: 38,
    fontWeight: "900",
    color: NAVY,
  },

  loadingText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 15,
  },

  // EMPTY SCREEN

  emptyContainer: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  emptyHero: {
    height: 250,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
    borderBottomLeftRadius: 35,
    borderBottomRightRadius: 35,
  },

  emptyIcon: {
    fontSize: 70,
  },

  emptyBrand: {
    color: GOLD,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 3,
    marginTop: 10,
  },

  emptyContent: {
    padding: 25,
    alignItems: "center",
    marginTop: 25,
  },

  emptyTitle: {
    color: NAVY,
    fontSize: 25,
    fontWeight: "900",
    textAlign: "center",
  },

  emptyDescription: {
    color: MUTED,
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 12,
    marginBottom: 25,
  },

  primaryButton: {
    width: "100%",
    backgroundColor: NAVY,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    borderBottomWidth: 4,
    borderBottomColor: GOLD,
  },

  primaryButtonText: {
    color: WHITE,
    fontWeight: "900",
    fontSize: 15,
  },

  // TOP BAR

  topBar: {
    backgroundColor: NAVY,
    paddingTop: 12,
    paddingHorizontal: 17,
    paddingBottom: 19,
    flexDirection: "row",
    alignItems: "center",
  },

  topBackButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: NAVY_LIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  topBackText: {
    color: WHITE,
    fontSize: 32,
    lineHeight: 35,
  },

  topTitleContainer: {
    flex: 1,
    marginLeft: 12,
  },

  topTitle: {
    color: WHITE,
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: 1.3,
  },

  topSubtitle: {
    color: "#B7C3D9",
    fontSize: 11,
    marginTop: 3,
  },

  refreshButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: NAVY_LIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  refreshText: {
    color: GOLD,
    fontSize: 28,
    fontWeight: "700",
  },

  // COVER

  coverContainer: {
    height: 215,
    backgroundColor: NAVY_LIGHT,
    position: "relative",
  },

  coverImage: {
    width: "100%",
    height: "100%",
  },

  coverPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: NAVY_LIGHT,
  },

  coverPlaceholderIcon: {
    fontSize: 53,
  },

  coverPlaceholderText: {
    color: GOLD,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 8,
  },

  coverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(8, 18, 39, 0.18)",
  },

  coverLabel: {
    position: "absolute",
    bottom: 13,
    right: 14,
    backgroundColor: "rgba(16, 27, 53, 0.88)",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
  },

  coverLabelText: {
    color: GOLD,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },

  featuredBadge: {
    position: "absolute",
    top: 13,
    left: 13,
    backgroundColor: GOLD,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
  },

  featuredBadgeText: {
    color: NAVY,
    fontWeight: "900",
    fontSize: 10,
  },

  boostedBadge: {
    position: "absolute",
    top: 13,
    right: 13,
    backgroundColor: "#EA8B17",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
  },

  boostedBadgeText: {
    color: WHITE,
    fontWeight: "900",
    fontSize: 10,
  },

  // PROFILE

  profileCard: {
    backgroundColor: WHITE,
    marginHorizontal: 15,
    marginTop: -26,
    borderRadius: 21,
    padding: 18,
    elevation: 4,
    shadowColor: NAVY,
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },

  profileTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  avatarWrapper: {
    width: 91,
    height: 91,
    borderRadius: 25,
    backgroundColor: WHITE,
    padding: 4,
    marginTop: -46,
    borderWidth: 1,
    borderColor: BORDER,
  },

  avatar: {
    width: "100%",
    height: "100%",
    borderRadius: 21,
  },

  avatarPlaceholder: {
    width: "100%",
    height: "100%",
    borderRadius: 21,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarPlaceholderText: {
    fontSize: 37,
  },

  profileBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: 6,
  },

  verifiedBadge: {
    backgroundColor: "#E6F7EE",
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 20,
  },

  verifiedBadgeText: {
    color: GREEN,
    fontSize: 9,
    fontWeight: "900",
  },

  supplierBadge: {
    backgroundColor: GOLD_LIGHT,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 20,
  },

  supplierBadgeText: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "900",
  },

  farmName: {
    color: NAVY,
    fontSize: 24,
    fontWeight: "900",
    marginTop: 15,
  },

  farmType: {
    color: GOLD,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 5,
  },

  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 11,
  },

  locationIcon: {
    fontSize: 14,
    marginRight: 6,
  },

  locationText: {
    color: MUTED,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 8,
  },

  sponsoredBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    marginTop: 12,
  },

  sponsoredBadgeText: {
    color: RED,
    fontSize: 10,
    fontWeight: "900",
  },

  bioContainer: {
    borderTopWidth: 1,
    borderTopColor: BORDER,
    marginTop: 17,
    paddingTop: 15,
  },

  bioHeading: {
    color: MUTED,
    fontWeight: "900",
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 8,
  },

  bioText: {
    color: "#475569",
    fontSize: 13,
    lineHeight: 22,
  },

  editProfileButton: {
    backgroundColor: NAVY,
    borderRadius: 11,
    padding: 12,
    alignItems: "center",
    marginTop: 17,
    borderBottomWidth: 3,
    borderBottomColor: GOLD,
  },

  editProfileButtonText: {
    color: WHITE,
    fontWeight: "900",
    fontSize: 12,
  },

  // SECTION HEADERS

  sectionHeader: {
    marginTop: 27,
    marginHorizontal: 17,
    marginBottom: 13,
  },

  sectionTitle: {
    color: NAVY,
    fontSize: 19,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: MUTED,
    fontSize: 12,
    marginTop: 4,
  },

  // STATISTICS

  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: 11,
  },

  statCard: {
    width: "46.5%",
    backgroundColor: WHITE,
    marginHorizontal: "1.75%",
    marginBottom: 12,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },

  statIconBox: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: GOLD_LIGHT,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 11,
  },

  statIcon: {
    fontSize: 19,
  },

  statValue: {
    color: NAVY,
    fontSize: 23,
    fontWeight: "900",
  },

  statLabel: {
    color: MUTED,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
  },

  // ACTIVITY

  activityCard: {
    backgroundColor: NAVY,
    marginHorizontal: 15,
    marginTop: 8,
    padding: 17,
    borderRadius: 17,
    borderBottomWidth: 4,
    borderBottomColor: GOLD,
  },

  activityTitle: {
    color: GOLD,
    fontSize: 15,
    fontWeight: "900",
    marginBottom: 16,
  },

  activityRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  activityItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },

  activityIcon: {
    fontSize: 26,
    marginRight: 11,
  },

  activityValue: {
    color: WHITE,
    fontSize: 21,
    fontWeight: "900",
  },

  activityLabel: {
    color: "#B7C3D9",
    fontSize: 10,
    marginTop: 3,
  },

  activityDivider: {
    width: 1,
    height: 43,
    backgroundColor: "#46536D",
    marginHorizontal: 12,
  },

  // FOLLOW / CHAT

  actionContainer: {
    marginHorizontal: 15,
    marginTop: 21,
    gap: 10,
  },

  followButton: {
    backgroundColor: NAVY,
    borderRadius: 13,
    paddingVertical: 16,
    alignItems: "center",
    borderBottomWidth: 4,
    borderBottomColor: GOLD,
  },

  followButtonText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "900",
  },

  followingButton: {
    backgroundColor: GOLD_LIGHT,
    borderWidth: 1,
    borderColor: GOLD,
    borderBottomWidth: 3,
  },

  followingButtonText: {
    color: NAVY,
  },

  chatButton: {
    backgroundColor: WHITE,
    borderRadius: 13,
    paddingVertical: 15,
    alignItems: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },

  chatButtonText: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
  },

  // OPPORTUNITIES

  opportunitiesContainer: {
    marginHorizontal: 15,
    gap: 10,
  },

  opportunityCard: {
    backgroundColor: WHITE,
    borderRadius: 15,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },

  opportunityIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  opportunityIcon: {
    fontSize: 23,
  },

  opportunityText: {
    flex: 1,
    marginLeft: 12,
  },

  opportunityTitle: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
  },

  opportunityDescription: {
    color: MUTED,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },

  opportunityArrow: {
    color: GOLD,
    fontSize: 27,
    fontWeight: "700",
    marginLeft: 7,
  },

  // STOCK LIST

  stockListContainer: {
    marginHorizontal: 15,
  },

  stockCard: {
    backgroundColor: WHITE,
    borderRadius: 16,
    padding: 15,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: BORDER,
  },

  stockTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },

  stockTitleContainer: {
    flex: 1,
    paddingRight: 10,
  },

  stockName: {
    color: NAVY,
    fontSize: 15,
    fontWeight: "900",
  },

  stockCategory: {
    color: MUTED,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 5,
  },

  listingTypeBadge: {
    backgroundColor: "#E6F7EE",
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
  },

  serviceTypeBadge: {
    backgroundColor: GOLD_LIGHT,
  },

  inputTypeBadge: {
    backgroundColor: "#EAF0FF",
  },

  listingTypeText: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "900",
  },

  stockDetailsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },

  stockDetailText: {
    color: MUTED,
    fontSize: 12,
    fontWeight: "600",
  },

  soldBadge: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },

  soldBadgeText: {
    color: RED,
    fontSize: 9,
    fontWeight: "900",
  },

  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 11,
  },

  oldPrice: {
    color: MUTED,
    fontSize: 12,
    textDecorationLine: "line-through",
  },

  dealPrice: {
    color: RED,
    fontSize: 17,
    fontWeight: "900",
  },

  dealBadge: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },

  dealBadgeText: {
    color: RED,
    fontSize: 9,
    fontWeight: "900",
  },

  stockPrice: {
    color: GREEN,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 11,
  },

  rentalBadge: {
    alignSelf: "flex-start",
    backgroundColor: GOLD_LIGHT,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 7,
    marginTop: 9,
  },

  rentalBadgeText: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "800",
  },

  viewStockButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: NAVY,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 13,
  },

  viewStockButtonText: {
    color: WHITE,
    fontSize: 12,
    fontWeight: "900",
  },

  viewStockArrow: {
    color: GOLD,
    fontSize: 20,
    fontWeight: "900",
  },

  // EMPTY STOCK

  emptyStockCard: {
    backgroundColor: WHITE,
    marginHorizontal: 15,
    padding: 23,
    borderRadius: 17,
    alignItems: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },

  emptyStockIcon: {
    fontSize: 40,
  },

  emptyStockTitle: {
    color: NAVY,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 10,
  },

  emptyStockDescription: {
    color: MUTED,
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 7,
  },

  addStockButton: {
    backgroundColor: NAVY,
    borderRadius: 11,
    paddingHorizontal: 20,
    paddingVertical: 12,
    marginTop: 16,
  },

  addStockButtonText: {
    color: WHITE,
    fontSize: 12,
    fontWeight: "900",
  },

  // OWNER

  ownerCard: {
    backgroundColor: WHITE,
    marginHorizontal: 15,
    padding: 15,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },

  ownerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
  },

  ownerAvatarText: {
    fontSize: 23,
  },

  ownerInfo: {
    flex: 1,
    marginLeft: 11,
  },

  ownerNameRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  ownerName: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
  },

  ownerVerified: {
    color: GREEN,
    fontWeight: "900",
    marginLeft: 5,
  },

  ownerLocation: {
    color: MUTED,
    fontSize: 11,
    marginTop: 5,
  },

  ownerVerifiedLabel: {
    color: GREEN,
    fontSize: 10,
    fontWeight: "800",
    marginTop: 5,
  },

  ownerProfileButton: {
    backgroundColor: NAVY,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
  },

  ownerProfileButtonText: {
    color: WHITE,
    fontSize: 11,
    fontWeight: "900",
  },

  // PRODUCT GRID

  productsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginHorizontal: 12,
  },

  productCard: {
    width: "48.2%",
    backgroundColor: WHITE,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 13,
    borderWidth: 1,
    borderColor: BORDER,
  },

  productImageContainer: {
    width: "100%",
    height: 155,
    backgroundColor: NAVY_LIGHT,
    position: "relative",
  },

  productImage: {
    width: "100%",
    height: "100%",
  },

  videoPlaceholder: {
    flex: 1,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
  },

  videoPlayIcon: {
    color: GOLD,
    fontSize: 42,
    fontWeight: "900",
  },

  videoPlaceholderText: {
    color: WHITE,
    fontSize: 11,
    fontWeight: "800",
    marginTop: 6,
  },

  noMediaPlaceholder: {
    flex: 1,
    backgroundColor: "#EAF0FF",
    justifyContent: "center",
    alignItems: "center",
  },

  noMediaIcon: {
    fontSize: 39,
  },

  noMediaText: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "700",
    marginTop: 7,
  },

  productSoldBadge: {
    position: "absolute",
    top: 9,
    right: 9,
    backgroundColor: RED,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },

  productSoldText: {
    color: WHITE,
    fontSize: 9,
    fontWeight: "900",
  },

  productVideoBadge: {
    position: "absolute",
    top: 9,
    left: 9,
    backgroundColor: "rgba(0,0,0,0.8)",
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },

  productVideoText: {
    color: WHITE,
    fontSize: 9,
    fontWeight: "900",
  },
    productDealBadge: {
    position: "absolute",
    bottom: 9,
    left: 9,
    backgroundColor: RED,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
  },

  productDealText: {
    color: WHITE,
    fontSize: 9,
    fontWeight: "900",
  },

  productContent: {
    padding: 11,
  },

  productCategory: {
    color: GREEN,
    fontSize: 10,
    fontWeight: "900",
    marginBottom: 7,
  },

  productTypeBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#E6F7EE",
    paddingHorizontal: 7,
    paddingVertical: 5,
    borderRadius: 6,
    marginBottom: 7,
  },

  productTypeText: {
    color: NAVY,
    fontSize: 8,
    fontWeight: "900",
  },

  productName: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
    lineHeight: 18,
  },

  productQuantity: {
    color: MUTED,
    fontSize: 10,
    marginTop: 6,
  },

  productPriceContainer: {
    marginTop: 7,
  },

  productOldPrice: {
    color: MUTED,
    fontSize: 10,
    textDecorationLine: "line-through",
  },

  productDealPrice: {
    color: RED,
    fontSize: 15,
    fontWeight: "900",
    marginTop: 2,
  },

  productPrice: {
    color: GREEN,
    fontSize: 14,
    fontWeight: "900",
    marginTop: 7,
  },

  productRental: {
    color: "#B7791F",
    fontSize: 10,
    fontWeight: "800",
    marginTop: 6,
  },

  productPhotos: {
    color: BLUE,
    fontSize: 10,
    marginTop: 6,
  },

  productVerified: {
    color: GREEN,
    fontSize: 10,
    fontWeight: "800",
    marginTop: 6,
  },

  productViewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: BORDER,
    marginTop: 10,
    paddingTop: 9,
  },

  productViewText: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "900",
  },

  productViewArrow: {
    color: GOLD,
    fontSize: 16,
    fontWeight: "900",
  },

  editProductButton: {
    backgroundColor: NAVY,
    marginHorizontal: 9,
    marginBottom: 10,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: "center",
  },

  editProductButtonText: {
    color: WHITE,
    fontSize: 10,
    fontWeight: "900",
  },

  emptyProductsCard: {
    backgroundColor: WHITE,
    marginHorizontal: 15,
    padding: 20,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: BORDER,
  },

  emptyProductsText: {
    color: MUTED,
    textAlign: "center",
    fontSize: 12,
  },

  // FOOTER

  footer: {
    backgroundColor: NAVY,
    marginTop: 20,
    paddingVertical: 25,
    alignItems: "center",
    borderTopWidth: 4,
    borderTopColor: GOLD,
  },

  footerLogo: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: GOLD,
    alignItems: "center",
    justifyContent: "center",
  },

  footerLogoText: {
    color: NAVY,
    fontSize: 24,
    fontWeight: "900",
  },

  footerBrand: {
    color: GOLD,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 9,
  },

  footerText: {
    color: "#B7C3D9",
    fontSize: 10,
    marginTop: 5,
  },

  // SHOW MESSAGE MODAL

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 18, 39, 0.68)",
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
    width: 55,
    height: 55,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
  },

  dialogIconText: {
    fontSize: 25,
    fontWeight: "900",
    color: NAVY,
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

  dialogButtons: {
    flexDirection: "row",
    width: "100%",
    gap: 10,
    marginTop: 23,
  },

  cancelDialogButton: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },

  cancelDialogText: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "800",
  },

  confirmDialogButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },

  confirmDialogText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
  },
});