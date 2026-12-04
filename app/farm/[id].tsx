import { useFocusEffect } from "@react-navigation/native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

// ======================================================
// FARM CATEGORY ICONS
// ======================================================

const categoryIcons: any = {
  Crops: "🌾",
  Livestock: "🐄",
  Poultry: "🐔",
  Eggs: "🥚",
  Fertilizers: "🧪",
  Seeds: "🌱",
  "Agro Chemicals": "🧴",
  "Animal Feed": "🌽",
  "Farm Tools": "🛠️",
  "Farm Implements": "🚜",
  Tractors: "🚜",
  "Irrigation Equipment": "💧",
  "Veterinary Products": "💉",
  "Fish Farming": "🐟",
  "Bee Keeping": "🐝",
  "Farm Services": "👨‍🌾",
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
        return (
          parsed.url ||
          parsed.uri ||
          parsed.path ||
          null
        );
      }
    } catch {
      // The value is already a normal URL.
    }

    return trimmed;
  }

  if (Array.isArray(value)) {
    return getImageUrl(value[0]);
  }

  if (typeof value === "object") {
    return (
      value.url ||
      value.uri ||
      value.path ||
      null
    );
  }

  return null;
};

// ======================================================
// FARM PROFILE SCREEN
// ======================================================

export default function FarmProfileScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [farm, setFarm] = useState<any>(null);
  const [stocks, setStocks] = useState<any[]>([]);
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [owner, setOwner] = useState<any>(null);

  const [farmRating, setFarmRating] = useState(0);
  const [reviewsCount, setReviewsCount] = useState(0);

  // ======================================================
  // LOAD FARM WHEN SCREEN OPENS
  // ======================================================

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
    }, [id])
  );

  // ======================================================
  // LOAD FARM DATA
  // ======================================================

  const loadFarm = async (active = true) => {
    try {
      setLoading(true);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!active) return;

      setCurrentUser(user);

      const { data: farmData, error: farmError } =
        await (supabase as any)
          .from("farm_profiles")
          .select("*")
          .eq("id", id)
          .single();

      if (farmError || !farmData) {
        console.log("Farm profile error:", farmError?.message);

        Alert.alert("Farm not found");
        router.back();
        return;
      }

      if (!active) return;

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

      if (ownerError) {
        console.log("Farm owner loading error:", ownerError.message);
      }

      if (!active) return;

      setOwner(ownerData || null);

      // LOAD OTHER FARM DATA
      await Promise.all([
        loadStocks(farmData.id, active),
        loadFollowers(farmData.id, active),
        loadFarmRating(farmData.user_id, active),
        user
          ? checkFollow(user.id, farmData.id, active)
          : Promise.resolve(),
      ]);
    } catch (error) {
      console.log("Farm profile loading error:", error);
    } finally {
      if (active) setLoading(false);
    }
  };

  // ======================================================
  // LOAD FARM RATING FROM REVIEWS TABLE
  // ======================================================

  const loadFarmRating = async (
    farmerId: string,
    active = true
  ) => {
    try {
      if (!farmerId) {
        setFarmRating(0);
        setReviewsCount(0);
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

  // ======================================================
  // LOAD FARM STOCK
  // ======================================================

  const loadStocks = async (
    farmId: number,
    active = true
  ) => {
    const { data, error } = await (supabase as any)
      .from("farm_stocks")
      .select("*")
      .eq("farm_id", farmId)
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
        images: Array.isArray(images)
          ? images
          : [],
      };
    });

    setStocks(fixed);
  };

  // ======================================================
  // LOAD FOLLOWERS
  // ======================================================

  const loadFollowers = async (
    farmId: number,
    active = true
  ) => {
    const { count, error } = await (supabase as any)
      .from("farm_followers")
      .select("*", {
        count: "exact",
        head: true,
      })
      .eq("farm_id", farmId);

    if (error) {
      console.log("Farm followers error:", error.message);
    }

    if (active) setFollowers(count || 0);
  };

  // ======================================================
  // CHECK FOLLOW STATUS
  // ======================================================

  const checkFollow = async (
    userId: string,
    farmId: number,
    active = true
  ) => {
    const { data, error } = await (supabase as any)
      .from("farm_followers")
      .select("id")
      .eq("follower_id", userId)
      .eq("farm_id", farmId)
      .maybeSingle();

    if (error) {
      console.log("Follow status error:", error.message);
    }

    if (active) setFollowing(!!data);
  };

  // ======================================================
  // FOLLOW / UNFOLLOW FARM
  // ======================================================

  const toggleFollow = async () => {
    if (!currentUser) {
      router.push("/(auth)/login");
      return;
    }

    if (!farm) return;

    try {
      if (following) {
        const { error } = await (supabase as any)
          .from("farm_followers")
          .delete()
          .eq("follower_id", currentUser.id)
          .eq("farm_id", farm.id);

        if (error) throw error;

        setFollowing(false);
        setFollowers((x) => Math.max(0, x - 1));
      } else {
        const { error } = await (supabase as any)
          .from("farm_followers")
          .insert({
            farm_id: farm.id,
            follower_id: currentUser.id,
          });

        if (error) throw error;

        setFollowing(true);
        setFollowers((x) => x + 1);
      }
    } catch (error: any) {
      console.log("Follow error:", error);
      Alert.alert(
        "Unable to update follow status",
        error?.message || "Please try again."
      );
    }
  };

  // ======================================================
  // OPEN FARM CHAT
  // ======================================================

  const openChat = async () => {
    if (!currentUser) {
      router.push("/(auth)/login");
      return;
    }

    if (currentUser.id === farm.user_id) {
      Alert.alert("This is your farm");
      return;
    }

    try {
      const { data: existing, error: existingError } =
        await (supabase as any)
          .from("chat_rooms")
          .select("*")
          .eq("seller_id", farm.user_id)
          .eq("buyer_id", currentUser.id)
          .is("item_id", null)
          .maybeSingle();

      if (existingError) throw existingError;

      let roomId = existing?.id;

      if (!roomId) {
        const { data: room, error: roomError } =
          await (supabase as any)
            .from("chat_rooms")
            .insert({
              seller_id: farm.user_id,
              buyer_id: currentUser.id,
            })
            .select()
            .single();

        if (roomError) throw roomError;

        roomId = room.id;
      }

      router.push({
        pathname: "/chat/[id]",
        params: {
          id: String(roomId),
        },
      });
    } catch (error: any) {
      console.log("Open farm chat error:", error);
      Alert.alert(
        "Could not open chat",
        error?.message || "Please try again."
      );
    }
  };

  // ======================================================
  // LOADING SCREEN
  // ======================================================

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#0f172a",
        }}
      >
        <ActivityIndicator size="large" color="#22c55e" />
        <Text
          style={{
            color: "#cbd5e1",
            marginTop: 12,
          }}
        >
          Loading farm...
        </Text>
      </View>
    );
  }

  if (!farm) return null;

  // ======================================================
  // NORMALIZE FARM IMAGES
  // ======================================================

  const coverImage = getImageUrl(
    farm.cover_photo || farm.farm_cover
  );

  const profileImage = getImageUrl(
    farm.profile_photo || farm.farm_logo
  );

  // ======================================================
  // MAIN SCREEN
  // ======================================================

  return (
    <ScrollView
      style={{
        flex: 1,
        backgroundColor: "#0f172a",
      }}
      showsVerticalScrollIndicator={false}
    >
    {/* FARM COVER PHOTO */}

      <View
        style={{
          width: "100%",
          height: 200,
          backgroundColor: "#E5F0E6",
          justifyContent: "center",
          alignItems: "center",
          overflow: "hidden",
        }}
      >
        {coverImage ? (
          <Image
            source={{ uri: coverImage }}
            style={{
              width: "100%",
              height: "100%",
            }}
            contentFit="contain"
            transition={200}
          />
        ) : (
          <View
            style={{
              flex: 1,
              width: "100%",
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: "#E7F2E8",
            }}
          >
            <Text style={{ fontSize: 55 }}>🌳</Text>

            <Text
              style={{
                color: "#22c55e",
                fontWeight: "700",
                marginTop: 5,
              }}
            >
              NASARA FARMS
            </Text>
          </View>
        )}

        {farm.is_featured && (
          <View
            style={{
              position: "absolute",
              top: 12,
              left: 12,
              backgroundColor: "#eab308",
              paddingHorizontal: 11,
              paddingVertical: 6,
              borderRadius: 20,
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontWeight: "900",
                fontSize: 10,
              }}
            >
              ⭐ FEATURED FARM
            </Text>
          </View>
        )}

        {farm.is_boosted && (
          <View
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              backgroundColor: "#f59e0b",
              paddingHorizontal: 11,
              paddingVertical: 6,
              borderRadius: 20,
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontWeight: "900",
                fontSize: 10,
              }}
            >
              🚀 BOOSTED
            </Text>
          </View>
        )}
      </View>

      {/* FARM HEADER */}

      <View
        style={{
          marginTop: 0,
          paddingHorizontal: 16,
        }}
      >
        {profileImage ? (
          <Image
            source={{ uri: profileImage }}
            style={{
              width: 100,
              height: 100,
              borderRadius: 50,
              borderWidth: 4,
              borderColor: "#0f172a",
              backgroundColor: "#fff",
            }}
            contentFit="cover"
          />
        ) : (
          <View
            style={{
              width: 100,
              height: 100,
              borderRadius: 50,
              borderWidth: 4,
              borderColor: "#0f172a",
              backgroundColor: "#dcfce7",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={{ fontSize: 42 }}>🌾</Text>
          </View>
        )}

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            marginTop: 10,
          }}
        >
          <Text
            style={{
              fontSize: 24,
              fontWeight: "bold",
              color: "#fff",
            }}
          >
            {farm.farm_name || "Unnamed Farm"}
          </Text>

          {(farm.is_verified || farm.verified_farm) && (
            <Text
              style={{
                marginLeft: 6,
                fontSize: 18,
              }}
            >
              ✅
            </Text>
          )}
        </View>

        {farm.is_boosted && (
          <View
            style={{
              backgroundColor: "#f59e0b",
              alignSelf: "flex-start",
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 20,
              marginTop: 7,
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontWeight: "bold",
              }}
            >
              🚀 Boosted Farm
            </Text>
          </View>
        )}

        <Text
          style={{
            color: "#38bdf8",
            fontWeight: "bold",
            marginTop: 7,
          }}
        >
          {farm.seller_type || "Agricultural Farm"}
        </Text>

        {farm.is_verified && (
          <Text
            style={{
              color: "#22c55e",
              marginTop: 5,
              fontWeight: "bold",
            }}
          >
            ✅ Verified Farm
          </Text>
        )}

        {farm.is_supplier && (
          <Text
            style={{
              color: "#facc15",
              fontWeight: "bold",
              marginTop: 5,
            }}
          >
            ⭐ Certified Supplier
          </Text>
        )}

        {farm.is_advertised && (
          <View
            style={{
              backgroundColor: "#dc2626",
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 20,
              alignSelf: "flex-start",
              marginTop: 8,
            }}
          >
            <Text
              style={{
                color: "#fff",
                fontWeight: "bold",
              }}
            >
              📢 Sponsored Farm
            </Text>
          </View>
        )}

        <Text
          style={{
            color: "#cbd5e1",
            marginTop: 8,
          }}
        >
          📍 {farm.region || "Location unavailable"}
          {farm.district ? ` • ${farm.district}` : ""}
        </Text>

        <Text
          style={{
            color: "#cbd5e1",
            marginTop: 8,
            lineHeight: 22,
          }}
        >
          {farm.bio || farm.farm_description || ""}
        </Text>
      </View>

      {/* FARM STATISTICS */}

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-around",
          marginTop: 20,
          marginHorizontal: 16,
          backgroundColor: "#111827",
          padding: 16,
          borderRadius: 16,
        }}
      >
        <View style={{ alignItems: "center" }}>
          <Text
            style={{
              color: "#fff",
              fontWeight: "bold",
              fontSize: 18,
            }}
          >
            {followers}
          </Text>
          <Text style={{ color: "#94a3b8", marginTop: 4 }}>
            Followers
          </Text>
        </View>

        <View style={{ alignItems: "center" }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            <Text
              style={{
                color: "#fbbf24",
                fontWeight: "900",
                fontSize: 18,
              }}
            >
              {reviewsCount > 0
                ? farmRating.toFixed(1)
                : "New"}
            </Text>

            {reviewsCount > 0 && (
              <Text style={{ marginLeft: 4 }}>⭐</Text>
            )}
          </View>

          <Text style={{ color: "#94a3b8", marginTop: 4 }}>
            {reviewsCount} Reviews
          </Text>
        </View>

        <View style={{ alignItems: "center" }}>
          <Text
            style={{
              color: "#fff",
              fontWeight: "bold",
              fontSize: 18,
            }}
          >
            {farm.total_sales || 0}
          </Text>
          <Text style={{ color: "#94a3b8", marginTop: 4 }}>
            Sales
          </Text>
        </View>
      </View>

      {/* ACTION BUTTONS */}

      <View style={{ padding: 16 }}>
        <TouchableOpacity
          onPress={toggleFollow}
          style={{
            backgroundColor: following ? "#475569" : "#16a34a",
            padding: 15,
            borderRadius: 12,
            marginBottom: 10,
          }}
        >
          <Text
            style={{
              color: "#fff",
              textAlign: "center",
              fontWeight: "bold",
            }}
          >
            {following ? "Following" : "Follow Farm"}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={openChat}
          style={{
            backgroundColor: "#2563eb",
            padding: 15,
            borderRadius: 12,
          }}
        >
          <Text
            style={{
              color: "#fff",
              textAlign: "center",
              fontWeight: "bold",
            }}
          >
            💬 Chat Farm
          </Text>
        </TouchableOpacity>

        <View
          style={{
            flexDirection: "row",
            marginTop: 15,
          }}
        >
          <TouchableOpacity
            onPress={() => router.push("/farm/boost")}
            style={{
              flex: 1,
              backgroundColor: "#f59e0b",
              padding: 12,
              borderRadius: 10,
              marginRight: 8,
            }}
          >
            <Text
              style={{
                color: "#fff",
                textAlign: "center",
                fontWeight: "bold",
              }}
            >
              🚀 Boost Farm
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              router.push("/farm/request-verification")
            }
            style={{
              flex: 1,
              backgroundColor: "#2563eb",
              padding: 12,
              borderRadius: 10,
            }}
          >
            <Text
              style={{
                color: "#fff",
                textAlign: "center",
                fontWeight: "bold",
              }}
            >
              ✅ Get Verified
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* FARM STOCK */}

      <View
        style={{
          marginHorizontal: 16,
          backgroundColor: "#111827",
          borderRadius: 16,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <Text
          style={{
            color: "#fff",
            fontWeight: "bold",
            fontSize: 18,
            marginBottom: 14,
          }}
        >
          Farm Stock
        </Text>

        {stocks.length === 0 ? (
          <Text style={{ color: "#94a3b8" }}>
            No stock added yet
          </Text>
        ) : (
          stocks.map((item: any) => (
            <View
              key={item.id}
              style={{
                backgroundColor: "#1f2937",
                padding: 12,
                borderRadius: 12,
                marginBottom: 10,
              }}
            >
              {item.listing_type === "service" && (
                <Text
                  style={{
                    color: "#f59e0b",
                    fontWeight: "bold",
                    marginBottom: 4,
                  }}
                >
                  🛠️ SERVICE
                </Text>
              )}

              <Text
                style={{
                  color: "#fff",
                  fontWeight: "bold",
                  fontSize: 16,
                }}
              >
                {item.product_name}
              </Text>

              <Text
                style={{
                  color: "#cbd5e1",
                  marginTop: 4,
                }}
              >
                Quantity: {item.quantity}
                {item.unit ? ` ${item.unit}` : ""}
              </Text>

              {item.is_deal && item.deal_price ? (
                <>
                  <Text
                    style={{
                      textDecorationLine: "line-through",
                      color: "#6b7280",
                    }}
                  >
                    GH₵ {item.price}
                  </Text>

                  <Text
                    style={{
                      color: "#dc2626",
                      fontWeight: "bold",
                      fontSize: 18,
                    }}
                  >
                    GH₵ {item.deal_price}
                  </Text>
                </>
              ) : (
                <Text
                  style={{
                    color: "#22c55e",
                    fontWeight: "bold",
                  }}
                >
                  GH₵ {item.price}
                </Text>
              )}

              {item.is_deal &&
                item.deal_price &&
                (!item.deal_expires_at ||
                  new Date(item.deal_expires_at) > new Date()) && (
                  <View
                    style={{
                      backgroundColor: "#dc2626",
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 20,
                      alignSelf: "flex-start",
                      marginBottom: 6,
                    }}
                  >
                    <Text
                      style={{
                        color: "#fff",
                        fontWeight: "bold",
                      }}
                    >
                      🔥 DEAL
                    </Text>
                  </View>
                )}

              {item.is_rental && (
                <Text
                  style={{
                    color: "#facc15",
                    fontWeight: "bold",
                    marginTop: 4,
                  }}
                >
                  🚜 Rental • {item.rental_period}
                </Text>
              )}
            </View>
          ))
        )}
      </View>

      {/* FARM OWNER */}

      {owner && (
        <View
          style={{
            marginHorizontal: 16,
            backgroundColor: "#111827",
            borderRadius: 16,
            padding: 16,
            marginBottom: 16,
          }}
        >
          <Text
            style={{
              color: "#fff",
              fontWeight: "bold",
              fontSize: 18,
              marginBottom: 10,
            }}
          >
            Farm Owner
          </Text>

          <Text
            style={{
              color: "#fff",
              fontWeight: "bold",
            }}
          >
            {owner.full_name}
          </Text>

          <Text
            style={{
              color: "#cbd5e1",
              marginTop: 6,
            }}
          >
            {owner.location}
          </Text>

          {owner.verified && (
            <Text
              style={{
                color: "#22c55e",
                marginTop: 6,
              }}
            >
              Verified User
            </Text>
          )}

          <TouchableOpacity
            onPress={() =>
              router.push({
                pathname: "/profile/[id]",
                params: {
                  id: owner.id,
                },
              })
            }
            style={{
              marginTop: 12,
              backgroundColor: "#0ea5e9",
              padding: 12,
              borderRadius: 10,
            }}
          >
            <Text
              style={{
                color: "#fff",
                textAlign: "center",
                fontWeight: "bold",
              }}
            >
              View Profile
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* FARM PRODUCTS */}

      <View
        style={{
          marginHorizontal: 16,
          marginBottom: 30,
        }}
      >
        <Text
          style={{
            color: "#fff",
            fontSize: 20,
            fontWeight: "bold",
            marginBottom: 16,
          }}
        >
          Farm Products
        </Text>

        {stocks.length === 0 ? (
          <View
            style={{
              backgroundColor: "#111827",
              padding: 20,
              borderRadius: 16,
            }}
          >
            <Text
              style={{
                color: "#94a3b8",
                textAlign: "center",
              }}
            >
              No Farm Products available.
            </Text>
          </View>
        ) : (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              justifyContent: "space-between",
            }}
          >
            {stocks.map((item: any) => {
              const productImages = Array.isArray(item.images)
                ? item.images
                : [];

              const firstImage =
                getImageUrl(productImages[0]) ||
                getImageUrl(item.image_url);

              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() =>
                    router.push({
                      pathname: "/farm/product",
                      params: {
                        id: String(item.id),
                      },
                    })
                  }
                  style={{
                    width: "48%",
                    backgroundColor: "#111827",
                    borderRadius: 16,
                    overflow: "hidden",
                    marginBottom: 16,
                  }}
                >
                  {item.is_sold && (
                    <View
                      style={{
                        position: "absolute",
                        top: 10,
                        right: 10,
                        backgroundColor: "#ef4444",
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 20,
                        zIndex: 100,
                      }}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontWeight: "bold",
                        }}
                      >
                        SOLD
                      </Text>
                    </View>
                  )}

                  {item.video_url && (
                    <View
                      style={{
                        position: "absolute",
                        top: 10,
                        left: 10,
                        backgroundColor: "#000",
                        paddingHorizontal: 8,
                        paddingVertical: 4,
                        borderRadius: 12,
                        zIndex: 100,
                      }}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontWeight: "bold",
                        }}
                      >
                        🎥 VIDEO
                      </Text>
                    </View>
                  )}

                  {item.video_url ? (
                    <View
                      style={{
                        width: "100%",
                        height: 180,
                        backgroundColor: "#000",
                        justifyContent: "center",
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ fontSize: 50 }}>▶️</Text>
                      <Text
                        style={{
                          color: "#fff",
                          fontWeight: "bold",
                        }}
                      >
                        Tap to watch video
                      </Text>
                    </View>
                  ) : firstImage ? (
                    <Image
                      source={{ uri: firstImage }}
                      style={{
                        width: "100%",
                        height: 180,
                      }}
                      contentFit="cover"
                    />
                  ) : (
                    <View
                      style={{
                        width: "100%",
                        height: 180,
                        backgroundColor: "#1f2937",
                        justifyContent: "center",
                        alignItems: "center",
                      }}
                    >
                      <Text style={{ color: "#94a3b8" }}>
                        No Media
                      </Text>
                    </View>
                  )}

                  <View style={{ padding: 12 }}>
                    <Text
                      style={{
                        color: "#22c55e",
                        fontSize: 12,
                        fontWeight: "bold",
                        marginBottom: 4,
                      }}
                    >
                      {categoryIcons[item.category] || "📦"}{" "}
                      {item.category}
                    </Text>

                    {[
                      "Seeds",
                      "Fertilizer",
                      "Pesticides",
                      "Farm Tools",
                      "Farm Equipment",
                      "Animal Feed",
                      "Veterinary Products",
                    ].includes(item.category) && (
                      <Text
                        style={{
                          color: "#facc15",
                          fontWeight: "bold",
                          marginTop: 4,
                        }}
                      >
                        🏪 Farm Input Shop
                      </Text>
                    )}

                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#fff",
                        fontWeight: "bold",
                        fontSize: 15,
                      }}
                    >
                      {item.product_name}
                    </Text>

                    <Text
                      style={{
                        color: "#cbd5e1",
                        marginTop: 4,
                        fontSize: 12,
                      }}
                    >
                      Qty: {item.quantity} {item.unit || ""}
                    </Text>

                    {item.price ? (
                      <Text
                        style={{
                          color: "#22c55e",
                          fontWeight: "bold",
                          marginTop: 6,
                        }}
                      >
                        GH₵ {Number(item.price).toLocaleString()}
                      </Text>
                    ) : null}

                    {productImages.length > 1 && (
                      <Text
                        style={{
                          color: "#38bdf8",
                          marginTop: 4,
                          fontSize: 12,
                        }}
                      >
                        {productImages.length} Photos
                      </Text>
                    )}

                    {farm.is_verified && (
                      <Text
                        style={{
                          color: "#22c55e",
                          marginTop: 6,
                          fontSize: 12,
                          fontWeight: "bold",
                        }}
                      >
                        ✅ Verified Farm
                      </Text>
                    )}

                    {currentUser?.id === farm?.user_id && (
                      <TouchableOpacity
                        onPress={() =>
                          router.push({
                            pathname: "/farm/edit-stock",
                            params: {
                              id: String(item.id),
                            },
                          })
                        }
                        style={{
                          backgroundColor: "#2563eb",
                          padding: 8,
                          borderRadius: 8,
                          marginTop: 10,
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            textAlign: "center",
                            fontWeight: "bold",
                          }}
                        >
                          Edit Product
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}