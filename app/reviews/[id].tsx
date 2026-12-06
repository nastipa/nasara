import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
    Image,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

import { supabase } from "../../lib/supabase";

const COLORS = {
  navy: "#101D38",
  navyLight: "#1E3A63",
  gold: "#D9AD55",
  background: "#F5F6FA",
  white: "#FFFFFF",
  text: "#17243B",
  muted: "#7B8799",
  border: "#E9EDF3",
};

export default function ItemReviewsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [item, setItem] = useState<any>(null);
  const [seller, setSeller] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [averageRating, setAverageRating] = useState(0);
  const [itemChecked, setItemChecked] = useState(false);

  useEffect(() => {
    if (id) {
      loadReviews();
    }
  }, [id]);

  const loadReviews = async () => {
    try {
      setItemChecked(false);

      // LOAD ITEM
      const { data: itemData, error: itemError } =
        await (supabase as any)
          .from("items_live")
          .select("id, title, user_id")
          .eq("id", Number(id))
          .single();

      if (itemError || !itemData) {
        console.log("ITEM ERROR:", itemError?.message);
        setItem(null);
        setItemChecked(true);
        return;
      }

      setItem(itemData);
      setItemChecked(true);

      // LOAD SELLER PROFILE
      const { data: sellerData, error: sellerError } =
        await (supabase as any)
          .from("profiles")
          .select("id, full_name, avatar_url, verified")
          .eq("id", itemData.user_id)
          .single();

      if (sellerError) {
        console.log("SELLER ERROR:", sellerError.message);
      }

      setSeller(sellerData || null);

      // LOAD MARKETPLACE REVIEWS
      const { data: reviewData, error: reviewError } =
        await (supabase as any)
          .from("reviews")
          .select("id, buyer_id, rating, comment, created_at")
          .eq("seller_id", itemData.user_id)
          .eq("platform", "marketplace")
          .order("created_at", { ascending: false });

      if (reviewError) {
        console.log("REVIEWS ERROR:", reviewError.message);
        setReviews([]);
        setAverageRating(0);
        return;
      }

      const rows = reviewData || [];

      if (rows.length === 0) {
        setReviews([]);
        setAverageRating(0);
        return;
      }

      // CALCULATE AVERAGE RATING
      const total = rows.reduce(
        (sum: number, review: any) =>
          sum + Number(review.rating || 0),
        0
      );

      setAverageRating(total / rows.length);

      // LOAD BUYER PROFILES
      const buyerIds = [
        ...new Set(rows.map((review: any) => review.buyer_id)),
      ];

      let buyers: any[] = [];

      if (buyerIds.length > 0) {
        const { data: buyerProfiles, error: buyerError } =
          await (supabase as any)
            .from("profiles")
            .select("id, full_name, avatar_url")
            .in("id", buyerIds);

        if (buyerError) {
          console.log("BUYER PROFILES ERROR:", buyerError.message);
        } else {
          buyers = buyerProfiles || [];
        }
      }

      // ENRICH REVIEWS
      const enriched = rows.map((review: any) => {
        const buyer = buyers.find(
          (profile: any) => profile.id === review.buyer_id
        );

        return {
          ...review,
          buyer_name: buyer?.full_name || "Nasara Customer",
          buyer_avatar: buyer?.avatar_url || null,
        };
      });

      setReviews(enriched);
    } catch (error) {
      console.log("LOAD REVIEWS FAILED:", error);
      setItemChecked(true);
    }
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.screen}>
        {/* HEADER */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Text style={styles.backText}>‹</Text>
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>
              Customer Reviews
            </Text>

            <Text style={styles.headerSubtitle}>
              Nasara Marketplace
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >
          {/* ITEM INFORMATION */}
          {item && (
            <View style={styles.itemCard}>
              <Text style={styles.itemLabel}>ITEM</Text>

              <Text style={styles.itemTitle}>
                {item.title}
              </Text>

              {seller && (
                <View style={styles.sellerRow}>
                  <Image
                    source={{
                      uri:
                        seller.avatar_url ||
                        "https://ui-avatars.com/api/?name=Seller",
                    }}
                    style={styles.sellerAvatar}
                  />

                  <View style={{ flex: 1 }}>
                    <Text style={styles.sellerName}>
                      {seller.full_name || "Nasara Seller"}
                      {seller.verified ? " ✓" : ""}
                    </Text>

                    <Text style={styles.sellerLabel}>
                      Seller marketplace feedback
                    </Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* ITEM NOT FOUND */}
          {itemChecked && !item && (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyIcon}>🛍️</Text>

              <Text style={styles.emptyTitle}>
                Item not found
              </Text>

              <Text style={styles.emptyText}>
                This item may have been removed.
              </Text>
            </View>
          )}

          {/* REVIEWS */}
          {item && (
            <>
              {/* RATING SUMMARY */}
              <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>
                  SELLER MARKETPLACE RATING
                </Text>

                <View style={styles.summaryRow}>
                  <Text style={styles.averageRating}>
                    {reviews.length > 0
                      ? averageRating.toFixed(1)
                      : "—"}
                  </Text>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.stars}>
                      {reviews.length > 0
                        ? "★".repeat(
                            Math.round(averageRating)
                          ) +
                          "☆".repeat(
                            5 - Math.round(averageRating)
                          )
                        : "☆☆☆☆☆"}
                    </Text>

                    <Text style={styles.reviewTotal}>
                      {reviews.length}{" "}
                      {reviews.length === 1
                        ? "review"
                        : "reviews"}
                    </Text>
                  </View>
                </View>
              </View>

              {/* EMPTY REVIEWS */}
              {reviews.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyIcon}>⭐</Text>

                  <Text style={styles.emptyTitle}>
                    No customer reviews yet
                  </Text>

                  <Text style={styles.emptyText}>
                    Reviews will appear here after buyers
                    complete purchases and submit their feedback.
                  </Text>
                </View>
              ) : (
                /* CUSTOMER REVIEW LIST */
                reviews.map((review: any) => (
                  <View
                    key={review.id}
                    style={styles.reviewCard}
                  >
                    <View style={styles.reviewHeader}>
                      <Image
                        source={{
                          uri:
                            review.buyer_avatar ||
                            "https://ui-avatars.com/api/?name=Customer",
                        }}
                        style={styles.buyerAvatar}
                      />

                      <View style={{ flex: 1 }}>
                        <Text style={styles.buyerName}>
                          {review.buyer_name}
                        </Text>

                        <Text style={styles.reviewDate}>
                          {review.created_at
                            ? new Date(
                                review.created_at
                              ).toLocaleDateString("en-GB", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })
                            : ""}
                        </Text>
                      </View>

                      <View style={styles.ratingBadge}>
                        <Text style={styles.ratingBadgeText}>
                          ★{" "}
                          {Number(review.rating || 0).toFixed(1)}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.reviewComment}>
                      {review.comment?.trim()
                        ? review.comment
                        : "This customer left a rating without a written comment."}
                    </Text>
                  </View>
                ))
              )}
            </>
          )}

          {/* BACK BUTTON */}
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backToItemButton}
          >
            <Text style={styles.backToItemText}>
              Back to Item
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </>
  );
}


const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  header: {
    backgroundColor: COLORS.navy,
    paddingTop: 52,
    paddingBottom: 18,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: COLORS.navyLight,
    alignItems: "center",
    justifyContent: "center",
  },

  backText: {
    color: COLORS.white,
    fontSize: 32,
    lineHeight: 36,
  },

  headerTitle: {
    color: COLORS.white,
    fontSize: 19,
    fontWeight: "900",
  },

  headerSubtitle: {
    color: COLORS.gold,
    fontSize: 11,
    marginTop: 3,
    fontWeight: "700",
  },

  content: {
    padding: 16,
    paddingBottom: 40,
  },

  itemCard: {
    backgroundColor: COLORS.white,
    padding: 17,
    borderRadius: 18,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  itemLabel: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },

  itemTitle: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "900",
    marginTop: 5,
  },

  sellerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 15,
    gap: 11,
  },

  sellerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.background,
  },

  sellerName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },

  sellerLabel: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 3,
  },

  summaryCard: {
    backgroundColor: COLORS.navy,
    padding: 20,
    borderRadius: 18,
    marginBottom: 15,
  },

  summaryLabel: {
    color: COLORS.gold,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },

  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 17,
    marginTop: 12,
  },

  averageRating: {
    color: COLORS.white,
    fontSize: 42,
    fontWeight: "900",
  },

  stars: {
    color: COLORS.gold,
    fontSize: 20,
    letterSpacing: 2,
  },

  reviewTotal: {
    color: "#D6DCE8",
    fontSize: 12,
    marginTop: 4,
  },

  reviewCard: {
    backgroundColor: COLORS.white,
    padding: 16,
    borderRadius: 17,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  reviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  buyerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.background,
  },

  buyerName: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },

  reviewDate: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  ratingBadge: {
    backgroundColor: "#FFF6E4",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },

  ratingBadgeText: {
    color: "#A87821",
    fontWeight: "900",
    fontSize: 12,
  },

  reviewComment: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 21,
    marginTop: 14,
  },

  emptyCard: {
    backgroundColor: COLORS.white,
    padding: 28,
    borderRadius: 18,
    alignItems: "center",
    marginTop: 10,
  },

  emptyIcon: {
    fontSize: 34,
  },

  emptyTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 12,
  },

  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 7,
  },

  backToItemButton: {
    backgroundColor: COLORS.navy,
    padding: 16,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 15,
  },

  backToItemText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: "900",
  },
});