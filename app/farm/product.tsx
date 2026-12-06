import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

const sellerIcons: any = {
  Farmer: "🌾",
  "Livestock Farmer": "🐄",
  "Poultry Farmer": "🐔",
  "Fertilizer Dealer": "🧪",
  "Seed Dealer": "🌱",
  "Implement Dealer": "🚜",
  "Veterinary Supplier": "💉",
  "Farm Service Provider": "👨‍🌾",
};

const categoryIcons: any = {
  Crops: "🌾",
  Livestock: "🐄",
  Poultry: "🐔",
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

export default function FarmProductScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();

  const [loading, setLoading] = useState(true);
  const [replyingTo, setReplyingTo] = useState<any>(null);
  const [product, setProduct] = useState<any>(null);
  const [likes, setLikes] = useState(0);
  const [liked, setLiked] = useState(false);
  const [comments, setComments] = useState<any[]>([]);
  const [commentText, setCommentText] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [saved, setSaved] = useState(false);
  const [saveCount, setSaveCount] = useState(0);
  const isOrderableListing = ["product", "produce", "input"].includes(
  product?.listing_type
);
 

  // ------------------------------------------------------------
  // FARM ORDER CHECKOUT STATE
  // ------------------------------------------------------------

  const [orderQuantity, setOrderQuantity] = useState("1");
  const [agreedUnitPrice, setAgreedUnitPrice] = useState("");
  const [deliveryFee, setDeliveryFee] = useState("0");
  const [buyerOrderNote, setBuyerOrderNote] = useState("");
  const [orderPaymentMethod, setOrderPaymentMethod] =
    useState("mobile_money");
  const [placingOrder, setPlacingOrder] = useState(false);


  const player = useVideoPlayer(
    product?.video_url || "",
    (player) => {
      player.loop = false;
    }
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

  useEffect(() => {
    loadProduct();
  }, [id]);

  // ------------------------------------------------------------
  // LOAD PRODUCT
  // ------------------------------------------------------------

  const loadProduct = async () => {
    try {
      setLoading(true);

      const { data, error } = await (supabase as any)
        .from("farm_stocks")
        .select("*")
        .eq("id", id)
        .single();

      if (error) {
        console.log(error);
        return;
      }

      let parsedImages: any[] = [];

      try {
        parsedImages = Array.isArray(data?.images)
          ? data.images
          : typeof data?.images === "string"
          ? JSON.parse(data.images)
          : [];
      } catch {
        parsedImages = [];
      }

      setProduct({
        ...data,
        images: parsedImages,
      });
      console.log("FARM ORDER PRODUCT CHECK:", {
  listing_type: data.listing_type,
  is_sold: data.is_sold,
  user_id: data.user_id,
  farm_id: data.farm_id,
});

      // Use the listing price as the initial negotiated price.
      setAgreedUnitPrice(
        data.price != null ? String(data.price) : ""
      );

      loadComments(data.id);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      setCurrentUser(user);

      const { count } = await (supabase as any)
        .from("farm_stock_likes")
        .select("*", {
          count: "exact",
          head: true,
        })
        .eq("stock_id", data.id);

      setLikes(count || 0);

      if (user) {
        const { data: likedData } = await (supabase as any)
          .from("farm_stock_likes")
          .select("id")
          .eq("stock_id", data.id)
          .eq("user_id", user.id)
          .maybeSingle();

        setLiked(!!likedData);
      }

      const { count: favoriteCount } = await (supabase as any)
        .from("farm_stock_favorites")
        .select("*", {
          count: "exact",
          head: true,
        })
        .eq("stock_id", data.id);

      setSaveCount(favoriteCount || 0);

      if (user) {
        const { data: favoriteData } = await (supabase as any)
          .from("farm_stock_favorites")
          .select("id")
          .eq("stock_id", data.id)
          .eq("user_id", user.id)
          .maybeSingle();

        setSaved(!!favoriteData);
      }

      // PRODUCT VIEW
      await (supabase as any)
        .from("farm_stocks")
        .update({
          views: (data.views || 0) + 1,
        })
        .eq("id", data.id);
    } catch (e) {
      console.log(e);
    } finally {
      setLoading(false);
    }
  };

  // ------------------------------------------------------------
  // LOAD COMMENTS
  // ------------------------------------------------------------

  const loadComments = async (stockId: number) => {
    const { data, error } = await (supabase as any)
      .from("farm_stock_comments")
      .select(`
        *,
        profiles (
          full_name,
          avatar_url
        )
      `)
      .eq("stock_id", stockId)
      .order("created_at", {
        ascending: false,
      });

    console.log("COMMENTS", data, error);

    setComments(data || []);
  };

  // ------------------------------------------------------------
  // SUBMIT COMMENT
  // ------------------------------------------------------------

  const submitComment = async () => {
    if (!currentUser || !product || !commentText.trim()) {
      return;
    }

    setPostingComment(true);

    try {
      const { error } = await (supabase as any)
        .from("farm_stock_comments")
        .insert({
          stock_id: product.id,
          user_id: currentUser.id,
          comment: commentText.trim(),
          parent_comment_id: replyingTo?.id || null,
        });

      if (error) throw error;

      setReplyingTo(null);
      setCommentText("");

      await loadComments(product.id);
    } catch (error: any) {
     showMessage(
        "Comment Failed",
        error?.message || "Could not post your comment."
      );
    } finally {
      setPostingComment(false);
    }
  };

  // ------------------------------------------------------------
  // RENDER COMMENT REPLIES
  // ------------------------------------------------------------

  const renderReplies = (parentId: number, level = 1) => {
    return comments
      .filter((c) => c.parent_comment_id === parentId)
      .map((c) => (
        <View
          key={c.id}
          style={{
            marginLeft: level * 20,
            marginTop: 10,
            backgroundColor: "#1f2937",
            padding: 10,
            borderRadius: 10,
          }}
        >
          <Text
            style={{
              color: "#22c55e",
              fontWeight: "bold",
            }}
          >
            {c.profiles?.full_name}
          </Text>

          <Text
            style={{
              color: "#fff",
            }}
          >
            {c.comment}
          </Text>

          <TouchableOpacity onPress={() => setReplyingTo(c)}>
            <Text
              style={{
                color: "#38bdf8",
                marginTop: 6,
              }}
            >
              Reply
            </Text>
          </TouchableOpacity>

          {renderReplies(c.id, level + 1)}
        </View>
      ));
  };

  // ------------------------------------------------------------
  // LIKE PRODUCT
  // ------------------------------------------------------------

  const toggleLike = async () => {
  if (!currentUser || !product) {
    if (!currentUser) {
      showMessage("Login Required", "Please log in to like this product.");
    }
    return;
  }

  try {
    if (liked) {
      const { error } = await (supabase as any)
        .from("farm_stock_likes")
        .delete()
        .eq("stock_id", product.id)
        .eq("user_id", currentUser.id);

      if (error) throw error;

      setLiked(false);
      setLikes((count) => Math.max(0, count - 1));
    } else {
      const { error } = await (supabase as any)
        .from("farm_stock_likes")
        .insert({
          stock_id: product.id,
          user_id: currentUser.id,
        });

      if (error) throw error;

      setLiked(true);
      setLikes((count) => count + 1);
    }
  } catch (error: any) {
    console.error("FARM PRODUCT LIKE ERROR:", error);

    showMessage(
      "Like Failed",
      error?.message || "Could not update product like."
    );
  }
};
  // ------------------------------------------------------------
  // SAVE PRODUCT
  // ------------------------------------------------------------

  const toggleSave = async () => {
  if (!currentUser || !product) {
    if (!currentUser) {
      showMessage("Login Required", "Please log in to save this product.");
    }
    return;
  }

  try {
    if (saved) {
      const { error } = await (supabase as any)
        .from("farm_stock_favorites")
        .delete()
        .eq("stock_id", product.id)
        .eq("user_id", currentUser.id);

      if (error) throw error;

      setSaved(false);
      setSaveCount((count) => Math.max(0, count - 1));
    } else {
      const { error } = await (supabase as any)
        .from("farm_stock_favorites")
        .insert({
          stock_id: product.id,
          user_id: currentUser.id,
        });

      if (error) throw error;

      setSaved(true);
      setSaveCount((count) => count + 1);
    }
  } catch (error: any) {
    console.error("FARM PRODUCT SAVE ERROR:", error);

    showMessage(
      "Save Failed",
      error?.message || "Could not update saved product."
    );
  }
};
  // ------------------------------------------------------------
  // PLACE FARM ORDER
  // ------------------------------------------------------------

  const placeFarmOrder = async () => {
    if (!currentUser) {
     showMessage(
        "Login Required",
        "Please log in before placing a Farm Order."
      );
      return;
    }

   if (!product || !["product", "produce", "input"].includes(product.listing_type)) {
    showMessage(
        "Unavailable",
        "Only listed farm products can be ordered."
      );
      return;
    }

    if (product.is_sold) {
     showMessage("Unavailable", "This product is sold out.");
      return;
    }

    if (String(product.user_id) === String(currentUser.id)) {
    showMessage(
        "Your Own Product",
        "You cannot place an order for your own product."
      );
      return;
    }

    if (!product.farm_id) {
     showMessage(
        "Farm Information Missing",
        "This listing is not linked to a farm profile. Please contact the farmer."
      );
      return;
    }

    const quantity = Number(orderQuantity);
    const unitPrice = Number(agreedUnitPrice);
    const delivery = Number(deliveryFee);

    if (!Number.isFinite(quantity) || quantity <= 0) {
     showMessage(
        "Invalid Quantity",
        "Enter a quantity greater than zero."
      );
      return;
    }

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
     showMessage(
        "Invalid Price",
        "Enter the unit price you negotiated with the farmer."
      );
      return;
    }

    if (!Number.isFinite(delivery) || delivery < 0) {
      Alert.alert(
        "Invalid Delivery Fee",
        "Enter a valid delivery fee. Use 0 if delivery is free or not yet agreed."
      );
      return;
    }

    if (
      product.quantity != null &&
      quantity > Number(product.quantity)
    ) {
      Alert.alert(
        "Quantity Unavailable",
        `The listed quantity is ${product.quantity} ${product.unit || "units"}.`
      );
      return;
    }

    try {
      setPlacingOrder(true);

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      if (!session?.access_token) {
       showMessage(
          "Session Expired",
          "Please log in again before placing your order."
        );
        return;
      }

      const response = await fetch(
        "https://nasara-upload-server.onrender.com/farm/orders/create",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            farm_id: product.farm_id,
            items: [
  {
    farm_stock_id: product.id,
    product_name: product.product_name,
    unit: product.unit || "unit",
    quantity,
    unit_price: unitPrice,
  },
],
            delivery_fee: delivery,
            buyer_note: buyerOrderNote.trim() || null,
            payment_method: orderPaymentMethod,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Could not place your Farm Order."
        );
      }

      showMessage(
        "Farm Order Submitted",
        "Your order has been sent to the farmer. It will remain awaiting the farmer's response until accepted or rejected."
      );

      setBuyerOrderNote("");
    } catch (error: any) {
      console.error("Place Farm Order error:", error);

     showMessage(
        "Order Failed",
        error?.message || "Something went wrong while placing your order."
      );
    } finally {
      setPlacingOrder(false);
    }
  };

  // ------------------------------------------------------------
  // LOADING SCREEN
  // ------------------------------------------------------------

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
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  }

  // ------------------------------------------------------------
  // PRODUCT NOT FOUND
  // ------------------------------------------------------------

  if (!product) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#0f172a",
        }}
      >
        <Text
          style={{
            color: "#fff",
          }}
        >
          Product not found
        </Text>
      </View>
    );
  }

  // ------------------------------------------------------------
  // MAIN PRODUCT SCREEN
  // ------------------------------------------------------------

  return (
    <ScrollView
      style={{
        flex: 1,
        backgroundColor: "#0f172a",
      }}
    >
      {product.video_url ? (
        <VideoView
          player={player}
          nativeControls
          style={{
            width: "100%",
            height: 350,
          }}
        />
      ) : product.images?.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
        >
          {product.images.map((img: string, index: number) => (
            <Image
              key={index}
              source={{ uri: img }}
              style={{
                width: 350,
                height: 350,
                borderRadius: 12,
                marginRight: 8,
              }}
              contentFit="cover"
            />
          ))}
        </ScrollView>
      ) : product.image_url ? (
        <Image
          source={{
            uri: product.image_url,
          }}
          style={{
            width: "100%",
            aspectRatio: 1,
          }}
          contentFit="cover"
        />
      ) : null}

      <View
        style={{
          padding: 16,
        }}
      >
        {product.listing_type === "service" && (
          <Text
            style={{
              color: "#f59e0b",
              fontWeight: "bold",
              marginBottom: 6,
            }}
          >
            🛠️ Agricultural Service
          </Text>
        )}

        <Text
          style={{
            color: "#22c55e",
            fontSize: 14,
            fontWeight: "bold",
          }}
        >
          {categoryIcons[product.category] || "🌾"} {product.category}
        </Text>

        {product.seller_type && (
          <Text
            style={{
              color: "#38bdf8",
              marginTop: 4,
              fontWeight: "bold",
            }}
          >
            {sellerIcons[product.seller_type] || "🌾"}{" "}
            {product.seller_type}
          </Text>
        )}

        <Text
          style={{
            color: "#fff",
            fontSize: 24,
            fontWeight: "bold",
            marginTop: 6,
          }}
        >
          {product.product_name}
        </Text>

        <Text
          style={{
            color: "#94a3b8",
            marginTop: 4,
          }}
        >
          👀 {product.views || 0} Views
        </Text>

        <Text
          style={{
            color: "#94a3b8",
            marginTop: 4,
          }}
        >
          ❤️ {likes} Likes
        </Text>

        <Text
          style={{
            color: "#94a3b8",
            marginTop: 4,
          }}
        >
          ⭐ {saveCount} Saves
        </Text>

        {product.is_sold && (
          <Text
            style={{
              color: "#ef4444",
              fontWeight: "bold",
              fontSize: 18,
              marginTop: 8,
            }}
          >
            SOLD OUT
          </Text>
        )}

       {isOrderableListing ? (
          <Text
            style={{
              color: "#cbd5e1",
              marginTop: 10,
            }}
          >
            Quantity: {product.quantity} {product.unit}
          </Text>
        ) : (
          <Text
            style={{
              color: "#f59e0b",
              marginTop: 10,
              fontWeight: "bold",
            }}
          >
            🛠️ Service Available
          </Text>
        )}

        {product.price ? (
          <Text
            style={{
              color: "#22c55e",
              fontSize: 22,
              fontWeight: "bold",
              marginTop: 10,
            }}
          >
            GH₵ {Number(product.price).toLocaleString()}
          </Text>
        ) : null}

        {product.is_rental && (
          <Text
            style={{
              color: "#facc15",
              fontWeight: "bold",
              marginTop: 6,
            }}
          >
            🚜 Rental Service • {product.rental_period}
          </Text>
        )}

        {/* -------------------------------------------------- */}
        {/* FARM ORDER CHECKOUT */}
        {/* -------------------------------------------------- */}

       {isOrderableListing &&
  !product.is_sold &&
  currentUser?.id !== product.user_id && (
            <View
              style={{
                backgroundColor: "#1e293b",
                padding: 16,
                borderRadius: 14,
                marginTop: 24,
                borderWidth: 1,
                borderColor: "#d4a017",
              }}
            >
              <Text
                style={{
                  color: "#facc15",
                  fontSize: 20,
                  fontWeight: "bold",
                  marginBottom: 6,
                }}
              >
                🛒 Place Farm Order
              </Text>

              <Text
                style={{
                  color: "#cbd5e1",
                  marginBottom: 16,
                  lineHeight: 21,
                }}
              >
                Enter the quantity and price agreed with the farmer.
                The farmer must accept your order before you proceed.
              </Text>

              <Text
                style={{
                  color: "#fff",
                  fontWeight: "bold",
                }}
              >
                Quantity ({product.unit || "units"})
              </Text>

              <TextInput
                value={orderQuantity}
                onChangeText={setOrderQuantity}
                keyboardType="decimal-pad"
                placeholder="Enter quantity"
                placeholderTextColor="#94a3b8"
                style={{
                  backgroundColor: "#0f172a",
                  color: "#fff",
                  padding: 13,
                  borderRadius: 9,
                  marginTop: 7,
                  marginBottom: 14,
                }}
              />

              <Text
                style={{
                  color: "#fff",
                  fontWeight: "bold",
                }}
              >
                Agreed Unit Price (GH₵)
              </Text>

              <TextInput
                value={agreedUnitPrice}
                onChangeText={setAgreedUnitPrice}
                keyboardType="decimal-pad"
                placeholder="Enter negotiated unit price"
                placeholderTextColor="#94a3b8"
                style={{
                  backgroundColor: "#0f172a",
                  color: "#fff",
                  padding: 13,
                  borderRadius: 9,
                  marginTop: 7,
                  marginBottom: 14,
                }}
              />

              <Text
                style={{
                  color: "#fff",
                  fontWeight: "bold",
                }}
              >
                Delivery Fee (GH₵)
              </Text>

              <TextInput
                value={deliveryFee}
                onChangeText={setDeliveryFee}
                keyboardType="decimal-pad"
                placeholder="Enter delivery fee"
                placeholderTextColor="#94a3b8"
                style={{
                  backgroundColor: "#0f172a",
                  color: "#fff",
                  padding: 13,
                  borderRadius: 9,
                  marginTop: 7,
                  marginBottom: 14,
                }}
              />

              <Text
                style={{
                  color: "#fff",
                  fontWeight: "bold",
                }}
              >
                Payment Method
              </Text>

              {[
                { label: "Mobile Money", value: "mobile_money" },
                { label: "Cash", value: "cash" },
                { label: "Bank Transfer", value: "bank_transfer" },
                { label: "Deposit", value: "deposit" },
                {
                  label: "Payment on Delivery",
                  value: "payment_on_delivery",
                },
                { label: "Other", value: "other" },
              ].map((method) => (
                <TouchableOpacity
                  key={method.value}
                  onPress={() =>
                    setOrderPaymentMethod(method.value)
                  }
                  style={{
                    padding: 11,
                    borderRadius: 8,
                    marginTop: 7,
                    backgroundColor:
                      orderPaymentMethod === method.value
                        ? "#854d0e"
                        : "#0f172a",
                    borderWidth: 1,
                    borderColor:
                      orderPaymentMethod === method.value
                        ? "#facc15"
                        : "#475569",
                  }}
                >
                  <Text
                    style={{
                      color: "#fff",
                      fontWeight:
                        orderPaymentMethod === method.value
                          ? "bold"
                          : "normal",
                    }}
                  >
                    {orderPaymentMethod === method.value ? "✓ " : ""}
                    {method.label}
                  </Text>
                </TouchableOpacity>
              ))}

              <Text
                style={{
                  color: "#fff",
                  fontWeight: "bold",
                  marginTop: 16,
                }}
              >
                Note to Farmer (Optional)
              </Text>

              <TextInput
                value={buyerOrderNote}
                onChangeText={setBuyerOrderNote}
                placeholder="Add delivery instructions or other details..."
                placeholderTextColor="#94a3b8"
                multiline
                style={{
                  backgroundColor: "#0f172a",
                  color: "#fff",
                  padding: 13,
                  borderRadius: 9,
                  marginTop: 7,
                  minHeight: 85,
                  textAlignVertical: "top",
                }}
              />

              <View
                style={{
                  backgroundColor: "#0f172a",
                  padding: 12,
                  borderRadius: 9,
                  marginTop: 16,
                }}
              >
                <Text
                  style={{
                    color: "#cbd5e1",
                  }}
                >
                  Produce Subtotal: GH₵{" "}
                  {(
                    Number(orderQuantity || 0) *
                    Number(agreedUnitPrice || 0)
                  ).toLocaleString()}
                </Text>

                <Text
                  style={{
                    color: "#cbd5e1",
                    marginTop: 5,
                  }}
                >
                  Delivery Fee: GH₵{" "}
                  {Number(deliveryFee || 0).toLocaleString()}
                </Text>

                <Text
                  style={{
                    color: "#facc15",
                    fontSize: 18,
                    fontWeight: "bold",
                    marginTop: 9,
                  }}
                >
                  Estimated Total: GH₵{" "}
                  {(
                    Number(orderQuantity || 0) *
                      Number(agreedUnitPrice || 0) +
                    Number(deliveryFee || 0)
                  ).toLocaleString()}
                </Text>
              </View>

              <TouchableOpacity
                onPress={placeFarmOrder}
                disabled={placingOrder}
                style={{
                  backgroundColor: placingOrder
                    ? "#64748b"
                    : "#d4a017",
                  padding: 15,
                  borderRadius: 10,
                  marginTop: 16,
                  alignItems: "center",
                }}
              >
                {placingOrder ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text
                    style={{
                      color: "#0f172a",
                      fontWeight: "bold",
                      fontSize: 16,
                    }}
                  >
                    SUBMIT FARM ORDER
                  </Text>
                )}
              </TouchableOpacity>

              <Text
                style={{
                  color: "#94a3b8",
                  fontSize: 12,
                  marginTop: 10,
                  textAlign: "center",
                }}
              >
                Your order is not confirmed until the farmer accepts it.
              </Text>
            </View>
          )}

        {/* -------------------------------------------------- */}
        {/* LIKE PRODUCT */}
        {/* -------------------------------------------------- */}

        <TouchableOpacity
          onPress={toggleLike}
          style={{
            backgroundColor: liked ? "#ef4444" : "#2563eb",
            padding: 12,
            borderRadius: 10,
            marginTop: 16,
          }}
        >
          <Text
            style={{
              color: "#fff",
              textAlign: "center",
              fontWeight: "bold",
            }}
          >
            {liked ? "❤️ Liked" : "🤍 Like Product"}
          </Text>
        </TouchableOpacity>

        {/* -------------------------------------------------- */}
        {/* SAVE PRODUCT */}
        {/* -------------------------------------------------- */}

        <TouchableOpacity
          onPress={toggleSave}
          style={{
            backgroundColor: saved ? "#f59e0b" : "#475569",
            padding: 12,
            borderRadius: 10,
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
            {saved ? "⭐ Saved" : "☆ Save Product"}
          </Text>
        </TouchableOpacity>

        {/* -------------------------------------------------- */}
        {/* COMMENTS */}
        {/* -------------------------------------------------- */}

        <View
          style={{
            marginTop: 24,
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
            Comments ({comments.length})
          </Text>

          {replyingTo && (
            <View
              style={{
                backgroundColor: "#1f2937",
                padding: 10,
                borderRadius: 10,
                marginBottom: 10,
              }}
            >
              <Text
                style={{
                  color: "#38bdf8",
                }}
              >
                Replying to:
              </Text>

              <Text
                style={{
                  color: "#fff",
                  marginTop: 4,
                }}
              >
                {replyingTo.comment}
              </Text>

              <TouchableOpacity
                onPress={() => setReplyingTo(null)}
              >
                <Text
                  style={{
                    color: "#ef4444",
                    marginTop: 6,
                    fontWeight: "bold",
                  }}
                >
                  Cancel Reply
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <TextInput
            value={commentText}
            onChangeText={setCommentText}
            placeholder="Write a comment..."
            placeholderTextColor="#94a3b8"
            style={{
              backgroundColor: "#1f2937",
              color: "#fff",
              borderRadius: 10,
              padding: 12,
            }}
          />

          <TouchableOpacity
            onPress={submitComment}
            disabled={postingComment}
            style={{
              backgroundColor: "#22c55e",
              padding: 12,
              borderRadius: 10,
              marginTop: 10,
            }}
          >
            {postingComment ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text
                style={{
                  color: "#fff",
                  textAlign: "center",
                  fontWeight: "bold",
                }}
              >
                Post Comment
              </Text>
            )}
          </TouchableOpacity>

          {comments
            .filter((item) => !item.parent_comment_id)
            .map((item: any) => (
              <View
                key={item.id}
                style={{
                  backgroundColor: "#111827",
                  padding: 12,
                  borderRadius: 10,
                  marginTop: 10,
                }}
              >
                <Text
                  style={{
                    color: "#22c55e",
                    fontWeight: "bold",
                  }}
                >
                  {item.profiles?.full_name || "User"}
                </Text>

                <Text
                  style={{
                    color: "#fff",
                    marginTop: 4,
                  }}
                >
                  {item.comment}
                </Text>

                <TouchableOpacity
                  onPress={() => setReplyingTo(item)}
                >
                  <Text
                    style={{
                      color: "#38bdf8",
                      marginTop: 6,
                    }}
                  >
                    Reply to {item.profiles?.full_name}
                  </Text>
                </TouchableOpacity>

                {renderReplies(item.id)}
              </View>
            ))}
        </View>

        {product.images?.length > 1 && (
          <Text
            style={{
              color: "#38bdf8",
              marginTop: 10,
            }}
          >
            {product.images.length} Photos
          </Text>
        )}
      </View>
    </ScrollView>
  );
}