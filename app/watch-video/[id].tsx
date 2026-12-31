
  import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";

import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Platform,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import LiveKitViewer from "../../components/LiveKitViewer";
import { fetchLiveKitToken } from "../../lib/livekit";
import { supabase } from "../../lib/supabase";

// ==================================================
// ⚙️ LIVEKIT SERVER
// ==================================================

const LIVEKIT_SERVER =
  "https://livekit-server-c0z9.onrender.com";

const NAVY = "#07111F";
const NAVY_LIGHT = "#102238";
const GOLD = "#E8B84A";
const WHITE = "#FFFFFF";
const MUTED = "#94A3B8";

// ==================================================
// 🎥 WATCH VIDEO SCREEN
// ==================================================

export default function WatchVideoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [live, setLive] = useState<any>(null);
  const [product, setProduct] = useState<any>(null);
  const [liveProducts, setLiveProducts] = useState<any[]>([]);
  const [pinnedProductId, setPinnedProductId] =
    useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [viewer, setViewer] = useState<any>(null);
  const [viewerError, setViewerError] = useState("");
  const [viewerCount, setViewerCount] = useState(0);
  const [cartCount, setCartCount] = useState(0);

  const [expandedVideo, setExpandedVideo] = useState(false);

  // ==================================================
  // 🎤 GUEST SPEAKER STATES
  // ==================================================

  const [speakerStatus, setSpeakerStatus] = useState<
    "none" | "pending" | "approved" | "rejected"
  >("none");

  const [speakerBusy, setSpeakerBusy] = useState(false);
  const [speakerMessage, setSpeakerMessage] = useState("");

  const speakerCheckingRef = useRef(false);

  const [hostMuted, setHostMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);

  // ==================================================
  // 💬 CHAT STATES
  // ==================================================

  const [messages, setMessages] = useState<any[]>([]);
  const [chatText, setChatText] = useState("");
  const [lastSent, setLastSent] = useState(0);

  const screenWidth = Dimensions.get("window").width;

  // ==================================================
  // 💬 NASARA MESSAGE HELPER
  // ==================================================

  const showMessage = (title: string, message?: string) => {
    if (Platform.OS === "web") {
      window.alert(message ? `${title}\n\n${message}` : title);
    } else {
      Alert.alert(title, message || "");
    }
  };

  // ==================================================
  // 🛒 LOAD NASARA CART COUNT
  // ==================================================

  const loadCartCount = async () => {
    try {
      const stored = await AsyncStorage.getItem(
        "NASARA_MARKETPLACE_CART"
      );

      const cart = stored ? JSON.parse(stored) : [];

      const quantity = Array.isArray(cart)
        ? cart.reduce(
            (total: number, item: any) =>
              total + Number(item.quantity || 1),
            0
          )
        : 0;

      setCartCount(quantity);
    } catch (error) {
      console.log("Cart count error:", error);
    }
  };

  useEffect(() => {
    void loadCartCount();
  }, []);

  // ==================================================
  // 🛍️ LOAD ALL LIVE SHOPPING PRODUCTS
  // ==================================================

  const loadProducts = async (
    productIds: (string | number)[],
    activePinnedId?: string | number | null,
    fallbackProductId?: string | number | null
  ) => {
    const ids = Array.from(
      new Set(
        (productIds || [])
          .filter(
            (value) => value !== null && value !== undefined
          )
          .map((value) => String(value))
      )
    );

    // Support older streams that only have product_id.
    if (ids.length === 0 && fallbackProductId != null) {
      ids.push(String(fallbackProductId));
    }

    if (ids.length === 0) {
      setLiveProducts([]);
      setProduct(null);
      setPinnedProductId(null);
      return;
    }

    const { data, error } = await (supabase as any)
      .from("items_live")
      .select(`
        id,
        title,
        price,
        image_url,
        image_urls,
        description,
        stock,
        category,
        status,
        deleted_at,
        user_id,
        seller_phone,
        phone,
        location,
        is_deal,
        deal_price,
        deal_start,
        deal_end,
        discount_enabled,
        discount_price,
        discount_expires_at
      `)
      .in("id", ids)
      .eq("status", "active")
      .is("deleted_at", null);

    if (error) {
      console.log("Live products load error:", error.message);
      return;
    }

    const loadedProducts = data ?? [];

    // Preserve the order in which the host selected products.
    const orderedProducts = ids
      .map((productId) =>
        loadedProducts.find(
          (item: any) => String(item.id) === productId
        )
      )
      .filter(Boolean);

    setLiveProducts(orderedProducts);

    const requestedPinnedId =
      activePinnedId != null
        ? String(activePinnedId)
        : ids[0];

    const activeProduct =
      orderedProducts.find(
        (item: any) =>
          String(item.id) === requestedPinnedId
      ) ||
      orderedProducts[0] ||
      null;

    setPinnedProductId(
      activeProduct ? String(activeProduct.id) : null
    );

    setProduct(activeProduct);
  };

  // ==================================================
  // 🟡 LOAD LIVE STREAM
  // ==================================================

  const loadLive = async () => {
    if (!id) {
      setLoading(false);
      return;
    }

    try {
      const { data, error } = await (supabase as any)
        .from("live_streams")
        .select("*")
        .eq("id", String(id))
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        setLive(null);
        return;
      }

      setLive(data);

      const savedProductIds = Array.isArray(data.product_ids)
        ? data.product_ids
        : [];

      await loadProducts(
        savedProductIds,
        data.pinned_product_id ?? null,
        data.product_id ?? null
      );

      // Connect to LiveKit only for an active live stream.
      if (
        data.status === "live" &&
        data.is_active === true
      ) {
        try {
          setViewerError("");

          const tokenData = await fetchLiveKitToken(
            String(data.id)
          );

          setViewer(tokenData);
          setHostMuted(tokenData.hostMuted === true);

          if (
            tokenData.role === "speaker" ||
            (tokenData.canPublish === true &&
              tokenData.role !== "host")
          ) {
            setSpeakerStatus("approved");
          }
        } catch (error: any) {
          console.log("LiveKit viewer error:", error);

          setViewerError(
            error?.message ||
              "Unable to connect to this live stream."
          );
        }
      } else {
        setViewerError("This live stream has ended.");
      }
    } catch (error: any) {
      console.log("Load live error:", error);

      setViewerError(
        error?.message || "Unable to load live stream."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==================================================
  // 🛍️ SELECT A LIVE PRODUCT
  // ==================================================

  const updatePinnedProduct = (
    nextPinnedId: string | number | null,
    products: any[] = liveProducts
  ) => {
    if (nextPinnedId == null) return;

    const nextProduct = products.find(
      (item: any) =>
        String(item.id) === String(nextPinnedId)
    );

    if (!nextProduct) return;

    setPinnedProductId(String(nextProduct.id));
    setProduct(nextProduct);
  };

  // ==================================================
  // 💰 EFFECTIVE LIVE SHOPPING PRICE
  // Friday Deal > Seller Discount > Regular Price
  // ==================================================

  const getEffectivePrice = (item: any) => {
    const now = Date.now();
    const regularPrice = Number(item?.price ?? 0);

    const dealStarted =
      !item?.deal_start ||
      new Date(item.deal_start).getTime() <= now;

    const dealNotExpired =
      !item?.deal_end ||
      new Date(item.deal_end).getTime() >= now;

    if (
      item?.is_deal === true &&
      item?.deal_price != null &&
      dealStarted &&
      dealNotExpired
    ) {
      return Number(item.deal_price);
    }

    const discountNotExpired =
      !item?.discount_expires_at ||
      new Date(item.discount_expires_at).getTime() >= now;

    if (
      item?.discount_enabled === true &&
      item?.discount_price != null &&
      discountNotExpired
    ) {
      return Number(item.discount_price);
    }

    return regularPrice;
  };

  // ==================================================
  // 🛒 ADD PRODUCT TO NASARA CART
  // ==================================================

  const addToCart = async () => {
    if (!product) {
      showMessage(
        "Product unavailable",
        "This product is not available."
      );
      return;
    }

    if (!product.user_id) {
      showMessage(
        "Unable to add product",
        "Seller information is missing."
      );
      return;
    }

    try {
      const finalPrice = getEffectivePrice(product);
      const CART_STORAGE_KEY = "NASARA_MARKETPLACE_CART";

      const storedCart = await AsyncStorage.getItem(
        CART_STORAGE_KEY
      );

      const legacyCart =
        storedCart === null
          ? await AsyncStorage.getItem(
              "@nasara_shopping_cart"
            )
          : null;

      const cartSource = storedCart ?? legacyCart;

      let cart = cartSource
        ? JSON.parse(cartSource)
        : [];

      if (!Array.isArray(cart)) {
        cart = [];
      }

      const productId = String(product.id);
      const sellerId = String(product.user_id);

      const existingIndex = cart.findIndex(
        (item: any) =>
          String(item.id) === productId
      );

      if (existingIndex >= 0) {
        cart[existingIndex] = {
          ...cart[existingIndex],
          id: productId,
          seller_id: sellerId,
          price: finalPrice,
          quantity:
            Number(cart[existingIndex].quantity || 1) + 1,
        };
      } else {
        cart.push({
          id: productId,
          title: product.title,
          price: finalPrice,
          quantity: 1,
          image_url: product.image_url || null,
          seller_id: sellerId,
          seller_phone:
            product.seller_phone ||
            product.phone ||
            null,
          category: product.category || null,
          location: product.location || null,
        });
      }

      await AsyncStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify(cart)
      );

      const totalQuantity = cart.reduce(
        (total: number, item: any) =>
          total + Number(item.quantity || 1),
        0
      );

      setCartCount(totalQuantity);

      showMessage(
        "Added to Cart",
        `${product.title} has been added to your shopping cart.`
      );
    } catch (error: any) {
      console.error("Live Shopping cart error:", error);

      showMessage(
        "Cart Error",
        error?.message ||
          "Could not add this product to your cart."
      );
    }
  };

  // ==================================================
  // 💬 LOAD LIVE CHAT
  // ==================================================

  const loadMessages = async () => {
    if (!id) return;

    const { data, error } = await (supabase as any)
      .from("live_chat_messages")
      .select("*")
      .eq("stream_id", String(id))
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      console.log("Live chat load error:", error.message);
      return;
    }

    setMessages(data ?? []);
  };

  // ==================================================
  // 🔄 INITIAL LOAD + LIVE CHAT REALTIME
  // ==================================================

  useEffect(() => {
    if (!id) return;

    setLoading(true);
    setViewer(null);
    setCameraEnabled(false);
    setSpeakerStatus("none");
    setSpeakerMessage("");
    setViewerError("");
    setHostMuted(false);
    setExpandedVideo(false);

    speakerCheckingRef.current = false;

    setLiveProducts([]);
    setProduct(null);
    setPinnedProductId(null);

    void loadLive();
    void loadMessages();

    const channel = supabase
      .channel("live-chat-" + String(id))
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "live_chat_messages",
          filter: `stream_id=eq.${String(id)}`,
        },
        (payload: any) => {
          setMessages((previous) => {
            const incoming = payload.new;

            if (
              previous.some(
                (message) => message.id === incoming.id
              )
            ) {
              return previous;
            }

            return [incoming, ...previous].slice(0, 50);
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  // ==================================================
  // 🛍️ LIVE PRODUCT REALTIME
  // ==================================================

  useEffect(() => {
    if (!id) return;

    const channel = supabase
      .channel("live-shopping-" + String(id))
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "live_streams",
          filter: `id=eq.${String(id)}`,
        },
        async (payload: any) => {
          const updatedStream = payload.new;

          setLive((previous: any) => ({
            ...previous,
            ...updatedStream,
          }));

          const updatedProductIds = Array.isArray(
            updatedStream.product_ids
          )
            ? updatedStream.product_ids
            : [];

          await loadProducts(
            updatedProductIds,
            updatedStream.pinned_product_id ?? null,
            updatedStream.product_id ?? null
          );
        }
      )
      .subscribe((status) => {
        console.log(
          "Live shopping subscription:",
          status
        );
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id]);

  // ==================================================
  // 💬 SEND LIVE CHAT MESSAGE
  // ==================================================

  const sendMessage = async () => {
    const now = Date.now();

    if (now - lastSent < 1000) return;
    if (!chatText.trim() || !id) return;

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error(
          "Please log in to send a message."
        );
      }

      const textValue = chatText.trim();

      const { data: insertedMessage, error } = await (
        supabase as any
      )
        .from("live_chat_messages")
        .insert({
          stream_id: String(id),
          sender_id: user.id,
          text: textValue,
        })
        .select("*")
        .single();

      if (error) throw error;

      setLastSent(now);
      setChatText("");

      setMessages((previous) => {
        if (
          previous.some(
            (message) =>
              message.id === insertedMessage.id
          )
        ) {
          return previous;
        }

        return [insertedMessage, ...previous].slice(0, 50);
      });
    } catch (error: any) {
      console.error("Viewer chat error:", error);

      showMessage(
        "Message failed",
        error?.message || "Could not send your message."
      );
    }
  };

  // ==================================================
  // 🎤 REQUEST TO SPEAK
  // ==================================================

  const requestToSpeak = async () => {
    if (!id || speakerBusy) return;

    setSpeakerBusy(true);
    setSpeakerMessage("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error(
          "Please log in to request to speak."
        );
      }

      const response = await fetch(
        `${LIVEKIT_SERVER}/speaker/request`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            streamId: String(id),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error || "Unable to send request."
        );
      }

      const status = result.request?.status;

      if (status === "approved") {
        setSpeakerStatus("approved");

        setSpeakerMessage(
          "You are approved! Preparing your microphone..."
        );

        const newToken = await fetchLiveKitToken(
          String(id)
        );

        setViewer(newToken);
        setHostMuted(newToken.hostMuted === true);
        setCameraEnabled(false);

        if (newToken.canPublish === true) {
          setSpeakerMessage(
            newToken.hostMuted === true
              ? "You are approved, but the host has temporarily muted your microphone."
              : "You are now approved to speak. Your camera is off."
          );
        } else {
          setSpeakerMessage(
            "Your approval is being processed. Please wait."
          );
        }
      } else {
        setSpeakerStatus("pending");

        setSpeakerMessage(
          "Your request has been sent. Waiting for the host."
        );
      }
    } catch (error: any) {
      setSpeakerMessage(
        error?.message || "Could not request to speak."
      );
    } finally {
      setSpeakerBusy(false);
    }
  };

  // ==================================================
  // 🎤 CHECK SPEAKER APPROVAL + MUTE STATUS
  // ==================================================

  const checkSpeakerStatus = async () => {
    if (!id || speakerCheckingRef.current) return;

    speakerCheckingRef.current = true;

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) return;

      const response = await fetch(
        `${LIVEKIT_SERVER}/speaker/status?streamId=${encodeURIComponent(
          String(id)
        )}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 404) {
          setSpeakerMessage(
            "This live stream has ended."
          );
        }

        return;
      }

      const request = result.request;
      const status = request?.status;

      if (!request) {
        setSpeakerStatus((previous) =>
          previous === "pending" ? "none" : previous
        );
        return;
      }

      if (status === "pending") {
        setSpeakerStatus("pending");
        setHostMuted(false);

        setSpeakerMessage(
          "Waiting for the host to approve your request."
        );
        return;
      }

      if (status === "rejected") {
        setSpeakerStatus("rejected");
        setHostMuted(false);
        setCameraEnabled(false);

        setSpeakerMessage(
          "Your speaker permission has been revoked. You can still watch the live stream and request to speak again."
        );

        if (viewer?.canPublish === true) {
          const viewerToken = await fetchLiveKitToken(
            String(id)
          );

          if (viewerToken.canPublish === false) {
            setViewer(viewerToken);
            setHostMuted(false);
          } else {
            console.warn(
              "NASARA: Removed speaker still received publishing permission."
            );
          }
        }

        return;
      }

      if (status === "approved") {
        setSpeakerStatus("approved");

        const currentHostMuted =
          request.host_muted === true;

        setHostMuted(currentHostMuted);

        if (viewer?.canPublish === true) {
          setSpeakerMessage(
            currentHostMuted
              ? "The host has muted your microphone. You can still watch the broadcast."
              : "You are approved to speak. Your microphone is ready."
          );
          return;
        }

        setSpeakerMessage(
          "The host approved you! Preparing your microphone..."
        );

        const newToken = await fetchLiveKitToken(
          String(id)
        );

        if (newToken.canPublish === true) {
          setViewer(newToken);

          setHostMuted(
            newToken.hostMuted === true ||
              currentHostMuted
          );

          setCameraEnabled(false);

          setSpeakerMessage(
            newToken.hostMuted === true ||
              currentHostMuted
              ? "You are approved, but the host has muted your microphone."
              : "You are now approved to speak. Your camera is off."
          );
        } else {
          setSpeakerMessage(
            "Approval received. Please wait while your speaking access is prepared."
          );
        }
      }
    } catch (error) {
      console.log("Speaker status check error:", error);
    } finally {
      speakerCheckingRef.current = false;
    }
  };

  // ==================================================
  // 🔄 AUTOMATIC SPEAKER STATUS CHECK
  // ==================================================

  useEffect(() => {
    if (
      !id ||
      !live ||
      live.status !== "live" ||
      live.is_active !== true ||
      !viewer ||
      viewer.role === "host"
    ) {
      return;
    }

    void checkSpeakerStatus();

    const interval = setInterval(() => {
      void checkSpeakerStatus();
    }, 5000);

    return () => clearInterval(interval);
  }, [id, live, viewer]);

  // ==================================================
  // 📷 CAMERA CONTROL
  // ==================================================

  const toggleCamera = () => {
    if (viewer?.canPublish !== true) return;

    setCameraEnabled((previous) => !previous);
  };

  // ==================================================
  // ⏳ LOADING SCREEN
  // ==================================================

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: NAVY,
          justifyContent: "center",
          alignItems: "center",
          padding: 24,
        }}
      >
        <StatusBar barStyle="light-content" />

        <View
          style={{
            width: 76,
            height: 76,
            borderRadius: 24,
            backgroundColor: NAVY_LIGHT,
            borderWidth: 1,
            borderColor: GOLD,
            justifyContent: "center",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <Text style={{ fontSize: 34 }}>📡</Text>
        </View>

        <ActivityIndicator size="large" color={GOLD} />

        <Text
          style={{
            color: WHITE,
            fontSize: 16,
            fontWeight: "900",
            marginTop: 16,
          }}
        >
          Connecting to Nasara Live
        </Text>

        <Text
          style={{
            color: MUTED,
            fontSize: 12,
            marginTop: 6,
          }}
        >
          Please wait while we connect you.
        </Text>
      </View>
    );
  }

  // ==================================================
  // ❌ STREAM NOT FOUND
  // ==================================================

  if (!live) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: NAVY,
          justifyContent: "center",
          alignItems: "center",
          padding: 24,
        }}
      >
        <StatusBar barStyle="light-content" />

        <Text style={{ fontSize: 54 }}>📺</Text>

        <Text
          style={{
            color: WHITE,
            fontSize: 20,
            fontWeight: "900",
            marginTop: 16,
          }}
        >
          Live Video Not Found
        </Text>

        <Text
          style={{
            color: MUTED,
            textAlign: "center",
            marginTop: 8,
          }}
        >
          This live stream may have ended or is no longer available.
        </Text>

        <TouchableOpacity
          onPress={() => router.replace("/browse")}
          activeOpacity={0.85}
          style={{
            marginTop: 24,
            paddingHorizontal: 26,
            paddingVertical: 14,
            backgroundColor: GOLD,
            borderRadius: 14,
          }}
        >
          <Text
            style={{
              color: NAVY,
              fontWeight: "900",
            }}
          >
            BACK TO NASARA
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ==================================================
  // 🎥 MAIN WATCH SCREEN
  // ==================================================

  const effectivePrice = product
    ? getEffectivePrice(product)
    : 0;

  const formatPrice = (value: number) =>
    `GH₵ ${Number(value || 0).toFixed(2)}`;

  const renderLiveComments = () => (
    <View
      style={{
       position: expandedVideo ? "absolute" : "relative",
left: expandedVideo ? 10 : undefined,
right: expandedVideo ? 10 : undefined,
bottom: expandedVideo ? 10 : undefined,
marginTop: expandedVideo ? 0 : 12,
        padding: 10,
        borderRadius: 16,
        backgroundColor: "rgba(7,17,31,0.88)",
        borderWidth: 1,
        borderColor: "rgba(232,184,74,0.35)",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 5,
        }}
      >
        <Text
          style={{
            color: GOLD,
            fontSize: 11,
            fontWeight: "900",
            letterSpacing: 1,
          }}
        >
          💬 LIVE COMMENTS
        </Text>

        <Text
          style={{
            color: MUTED,
            fontSize: 10,
          }}
        >
          {messages.length} messages
        </Text>
      </View>

      <FlatList
        data={messages.slice(0, 5).reverse()}
        inverted={false}
        keyExtractor={(item, index) =>
          String(item.id ?? index)
        }
        style={{
          maxHeight: expandedVideo ? 105 : 72,
        }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Text
            numberOfLines={2}
            style={{
              color: WHITE,
              fontSize: 12,
              paddingVertical: 2,
            }}
          >
            {item.text}
          </Text>
        )}
        ListEmptyComponent={
          <Text
            style={{
              color: MUTED,
              fontSize: 11,
              paddingVertical: 5,
            }}
          >
            Be the first to comment.
          </Text>
        }
      />

      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          marginTop: 7,
          gap: 7,
        }}
      >
        <TextInput
          value={chatText}
          onChangeText={setChatText}
          placeholder="Write a comment..."
          placeholderTextColor="#94A3B8"
          returnKeyType="send"
          onSubmitEditing={sendMessage}
          style={{
            flex: 1,
            minHeight: 40,
            color: WHITE,
            backgroundColor: "rgba(255,255,255,0.10)",
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.15)",
            borderRadius: 12,
            paddingHorizontal: 12,
            paddingVertical: 8,
            fontSize: 12,
          }}
        />

        <TouchableOpacity
          onPress={sendMessage}
          activeOpacity={0.8}
          style={{
            minHeight: 40,
            paddingHorizontal: 14,
            backgroundColor: GOLD,
            borderRadius: 12,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              color: NAVY,
              fontWeight: "900",
              fontSize: 12,
            }}
          >
            SEND
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: NAVY,
        ...(expandedVideo
          ? {
              position: "absolute" as const,
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 999,
            }
          : {}),
      }}
    >
      <StatusBar
        hidden={expandedVideo}
        barStyle="light-content"
        backgroundColor={NAVY}
      />

      {/* ==================================================
          🎥 EXPANDED VIDEO VIEW
      ================================================== */}

      {expandedVideo ? (
        <View
          style={{
            flex: 1,
            backgroundColor: "#000000",
          }}
        >
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: "#000000",
            }}
          >
            {viewer ? (
              <LiveKitViewer
                key={String(viewer.token)}
                serverUrl={viewer.url}
                token={viewer.token}
                canPublish={viewer.canPublish === true}
                cameraEnabled={cameraEnabled}
                hostMuted={hostMuted}
                onParticipantCountChange={setViewerCount}
              />
            ) : (
              <View
                style={{
                  flex: 1,
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 25,
                }}
              >
                <Text
                  style={{
                    color: WHITE,
                    textAlign: "center",
                    fontSize: 15,
                    fontWeight: "700",
                  }}
                >
                  {viewerError || "Stream not available"}
                </Text>

                <TouchableOpacity
                  onPress={() => {
                    setLoading(true);
                    void loadLive();
                  }}
                  style={{
                    marginTop: 18,
                    backgroundColor: GOLD,
                    borderRadius: 12,
                    paddingHorizontal: 20,
                    paddingVertical: 12,
                  }}
                >
                  <Text
                    style={{
                      color: NAVY,
                      fontWeight: "900",
                    }}
                  >
                    TRY AGAIN
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Expanded header */}

          <View
            style={{
              position: "absolute",
              top: Platform.OS === "ios" ? 42 : 16,
              left: 12,
              right: 12,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              zIndex: 20,
            }}
          >
            <View
              style={{
                flex: 1,
                marginRight: 10,
                backgroundColor: "rgba(7,17,31,0.82)",
                borderRadius: 14,
                paddingHorizontal: 12,
                paddingVertical: 9,
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: WHITE,
                  fontSize: 14,
                  fontWeight: "900",
                }}
              >
                {live.title || "Nasara Live"}
              </Text>

              <Text
                style={{
                  color: GOLD,
                  fontSize: 10,
                  fontWeight: "900",
                  marginTop: 3,
                }}
              >
                ● LIVE  ·  👁️ {viewerCount} WATCHING
              </Text>
            </View>

            <TouchableOpacity
              onPress={() =>
                setExpandedVideo(false)
              }
              activeOpacity={0.85}
              style={{
                backgroundColor: GOLD,
                paddingHorizontal: 15,
                paddingVertical: 12,
                borderRadius: 13,
              }}
            >
              <Text
                style={{
                  color: NAVY,
                  fontWeight: "900",
                  fontSize: 12,
                }}
              >
                ✕ CLOSE
              </Text>
            </TouchableOpacity>
          </View>
          {/* =========================================
    🛍️ EXPANDED LIVE PRODUCT PINS
========================================= */}

{liveProducts.length > 0 && (
  <View
    style={{
      position: "absolute",
      top: Platform.OS === "ios" ? 105 : 75,
      left: 10,
      right: 10,
      zIndex: 30,
    }}
  >
    <FlatList
      horizontal
      data={liveProducts}
      keyExtractor={(item) => String(item.id)}
      showsHorizontalScrollIndicator={false}
      renderItem={({ item }) => {
        const selected =
          String(product?.id) === String(item.id);

        return (
          <TouchableOpacity
            onPress={() => setProduct(item)}
            activeOpacity={0.85}
            style={{
              width: 125,
              marginRight: 8,
              padding: 8,
              borderRadius: 13,
              backgroundColor: "rgba(7,17,31,0.92)",
              borderWidth: selected ? 2 : 1,
              borderColor: selected
                ? GOLD
                : "rgba(255,255,255,0.35)",
            }}
          >
            {item.image_url ? (
              <Image
                source={{ uri: item.image_url }}
                style={{
                  width: "100%",
                  height: 65,
                  borderRadius: 8,
                }}
                resizeMode="cover"
              />
            ) : (
              <Text style={{ fontSize: 25 }}>📦</Text>
            )}

            <Text
              numberOfLines={1}
              style={{
                color: WHITE,
                fontSize: 11,
                fontWeight: "800",
                marginTop: 5,
              }}
            >
              {item.title}
            </Text>

            <Text
              style={{
                color: GOLD,
                fontSize: 11,
                fontWeight: "900",
                marginTop: 3,
              }}
            >
              {formatPrice(getEffectivePrice(item))}
            </Text>
          </TouchableOpacity>
        );
      }}
    />
  </View>
)}

          {/* Expanded buy button */}

          {product && (
            <TouchableOpacity
              onPress={addToCart}
              activeOpacity={0.85}
              style={{
                position: "absolute",
                right: 14,
                bottom: 230,
                zIndex: 25,
                backgroundColor: GOLD,
                paddingHorizontal: 18,
                paddingVertical: 13,
                borderRadius: 15,
                borderWidth: 1,
                borderColor: "#FFFFFF",
              }}
            >
              <Text
                style={{
                  color: NAVY,
                  fontWeight: "900",
                  fontSize: 13,
                }}
              >
                🛒 BUY NOW · {formatPrice(effectivePrice)}
              </Text>
            </TouchableOpacity>
          )}
          {/* =========================================
    🎤 EXPANDED SPEAKER CONTROLS
========================================= */}

{viewer?.canPublish !== true &&
  live.status === "live" &&
  live.is_active === true && (
    <TouchableOpacity
      onPress={requestToSpeak}
      disabled={
        speakerBusy ||
        speakerStatus === "pending"
      }
      activeOpacity={0.85}
      style={{
        position: "absolute",
        left: 12,
        bottom: 205,
        zIndex: 30,
        backgroundColor:
          speakerStatus === "pending"
            ? "#475569"
            : GOLD,
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderRadius: 13,
        borderWidth: 1,
        borderColor: WHITE,
      }}
    >
      <Text
        style={{
          color:
            speakerStatus === "pending"
              ? WHITE
              : NAVY,
          fontSize: 11,
          fontWeight: "900",
        }}
      >
        {speakerBusy
          ? "PLEASE WAIT..."
          : speakerStatus === "pending"
            ? "REQUEST PENDING"
            : "🎤 REQUEST TO SPEAK"}
      </Text>
    </TouchableOpacity>
  )}

{viewer?.canPublish === true && (
  <TouchableOpacity
    onPress={toggleCamera}
    activeOpacity={0.85}
    style={{
      position: "absolute",
      left: 12,
      bottom: 205,
      zIndex: 30,
      backgroundColor: cameraEnabled
        ? "#DC2626"
        : GOLD,
      paddingHorizontal: 15,
      paddingVertical: 12,
      borderRadius: 13,
    }}
  >
    <Text
      style={{
        color: cameraEnabled ? WHITE : NAVY,
        fontSize: 11,
        fontWeight: "900",
      }}
    >
      {cameraEnabled
        ? "📷 TURN CAMERA OFF"
        : "📷 TURN CAMERA ON"}
    </Text>
  </TouchableOpacity>
)}
          {renderLiveComments()}
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 14,
            paddingTop: Platform.OS === "ios" ? 48 : 16,
            paddingBottom: 35,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ==================================================
              🟡 PREMIUM HEADER
          ================================================== */}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <TouchableOpacity
              onPress={() => router.back()}
              activeOpacity={0.8}
              style={{
                width: 42,
                height: 42,
                borderRadius: 14,
                backgroundColor: NAVY_LIGHT,
                borderWidth: 1,
                borderColor: "rgba(232,184,74,0.35)",
                justifyContent: "center",
                alignItems: "center",
                marginRight: 10,
              }}
            >
              <Text
                style={{
                  color: GOLD,
                  fontSize: 22,
                  fontWeight: "900",
                }}
              >
                ‹
              </Text>
            </TouchableOpacity>

            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={{
                  color: WHITE,
                  fontSize: 17,
                  fontWeight: "900",
                }}
              >
                {live.title || "Nasara Live"}
              </Text>

              <Text
                style={{
                  color: GOLD,
                  fontSize: 10,
                  fontWeight: "900",
                  marginTop: 3,
                  letterSpacing: 1,
                }}
              >
                NASARA LIVE SHOPPING
              </Text>
            </View>

            <View
              style={{
                backgroundColor: "#7F1D1D",
                borderRadius: 10,
                paddingHorizontal: 9,
                paddingVertical: 7,
                marginRight: 7,
              }}
            >
              <Text
                style={{
                  color: WHITE,
                  fontSize: 10,
                  fontWeight: "900",
                }}
              >
                ● LIVE
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => router.push("/cart" as any)}
              activeOpacity={0.85}
              style={{
                backgroundColor: GOLD,
                borderRadius: 12,
                paddingHorizontal: 11,
                paddingVertical: 9,
              }}
            >
              <Text
                style={{
                  color: NAVY,
                  fontSize: 12,
                  fontWeight: "900",
                }}
              >
                🛒 {cartCount}
              </Text>
            </TouchableOpacity>
          </View>

          {/* ==================================================
              🎥 LIVE VIDEO PLAYER
          ================================================== */}

          <View
            style={{
              width: "100%",
              aspectRatio: 16 / 9,
              borderRadius: 20,
              overflow: "hidden",
              backgroundColor: "#000000",
              borderWidth: 1,
              borderColor: "rgba(232,184,74,0.5)",
              position: "relative",
            }}
          >
            {viewer ? (
              <LiveKitViewer
                key={String(viewer.token)}
                serverUrl={viewer.url}
                token={viewer.token}
                canPublish={viewer.canPublish === true}
                cameraEnabled={cameraEnabled}
                hostMuted={hostMuted}
                onParticipantCountChange={setViewerCount}
              />
            ) : (
              <View
                style={{
                  flex: 1,
                  justifyContent: "center",
                  alignItems: "center",
                  padding: 20,
                }}
              >
                <Text
                  style={{
                    color: WHITE,
                    textAlign: "center",
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  {viewerError || "Stream not available"}
                </Text>

                <TouchableOpacity
                  onPress={() => {
                    setLoading(true);
                    void loadLive();
                  }}
                  style={{
                    marginTop: 14,
                    backgroundColor: GOLD,
                    paddingHorizontal: 18,
                    paddingVertical: 10,
                    borderRadius: 10,
                  }}
                >
                  <Text
                    style={{
                      color: NAVY,
                      fontWeight: "900",
                    }}
                  >
                    TRY AGAIN
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Video status */}

            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: 10,
                left: 10,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <View
                style={{
                  backgroundColor: "#991B1B",
                  borderRadius: 8,
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                }}
              >
                <Text
                  style={{
                    color: WHITE,
                    fontSize: 10,
                    fontWeight: "900",
                  }}
                >
                  ● LIVE
                </Text>
              </View>

              <View
                style={{
                  backgroundColor: "rgba(7,17,31,0.8)",
                  borderRadius: 8,
                  paddingHorizontal: 9,
                  paddingVertical: 5,
                }}
              >
                <Text
                  style={{
                    color: WHITE,
                    fontSize: 10,
                    fontWeight: "800",
                  }}
                >
                  👁️ {viewerCount}
                </Text>
              </View>
            </View>

            {/* Expand video */}

            <TouchableOpacity
              onPress={() => setExpandedVideo(true)}
              activeOpacity={0.85}
              style={{
                position: "absolute",
                top: 10,
                right: 10,
                backgroundColor: "rgba(7,17,31,0.88)",
                borderWidth: 1,
                borderColor: "rgba(232,184,74,0.5)",
                paddingHorizontal: 11,
                paddingVertical: 8,
                borderRadius: 10,
                zIndex: 20,
              }}
            >
              <Text
                style={{
                  color: GOLD,
                  fontWeight: "900",
                  fontSize: 11,
                }}
              >
                ⛶ EXPAND
              </Text>
            </TouchableOpacity>

            
          </View>
         {/* COMMENTS BELOW VIDEO — DO NOT COVER SELLER */}

{renderLiveComments()}
          {/* ==================================================
              🛍️ LIVE PRODUCT SELECTION
          ================================================== */}

          <View style={{ marginTop: 20 }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 10,
              }}
            >
              <View>
                <Text
                  style={{
                    color: WHITE,
                    fontSize: 16,
                    fontWeight: "900",
                  }}
                >
                  Shop This Live
                </Text>

                <Text
                  style={{
                    color: MUTED,
                    fontSize: 11,
                    marginTop: 3,
                  }}
                >
                  Select a product to view its price.
                </Text>
              </View>

              <View
                style={{
                  backgroundColor: NAVY_LIGHT,
                  borderRadius: 9,
                  paddingHorizontal: 9,
                  paddingVertical: 6,
                }}
              >
                <Text
                  style={{
                    color: GOLD,
                    fontSize: 10,
                    fontWeight: "900",
                  }}
                >
                  {liveProducts.length} PRODUCTS
                </Text>
              </View>
            </View>

            {liveProducts.length > 0 ? (
              <FlatList
                horizontal
                data={liveProducts}
                keyExtractor={(item) => String(item.id)}
                showsHorizontalScrollIndicator={false}
                nestedScrollEnabled
                contentContainerStyle={{
                  paddingRight: 8,
                }}
                renderItem={({ item }) => {
                  const isSelected =
                    String(item.id) ===
                    String(product?.id);

                  const isPinned =
                    String(item.id) ===
                    String(pinnedProductId);

                  return (
                    <TouchableOpacity
                      onPress={() =>
                        updatePinnedProduct(item.id)
                      }
                      activeOpacity={0.85}
                      style={{
                        width: 142,
                        marginRight: 10,
                        padding: 9,
                        borderRadius: 15,
                        backgroundColor: NAVY_LIGHT,
                        borderWidth: isSelected ? 2 : 1,
                        borderColor: isSelected
                          ? GOLD
                          : "rgba(255,255,255,0.12)",
                      }}
                    >
                      {item.image_url ? (
                        <Image
                          source={{ uri: item.image_url }}
                          style={{
                            width: "100%",
                            height: 88,
                            borderRadius: 10,
                            backgroundColor: "#243449",
                          }}
                          resizeMode="cover"
                        />
                      ) : (
                        <View
                          style={{
                            height: 88,
                            borderRadius: 10,
                            backgroundColor: "#243449",
                            justifyContent: "center",
                            alignItems: "center",
                          }}
                        >
                          <Text style={{ fontSize: 30 }}>
                            📦
                          </Text>
                        </View>
                      )}

                      <Text
                        numberOfLines={2}
                        style={{
                          color: WHITE,
                          fontSize: 12,
                          fontWeight: "800",
                          marginTop: 8,
                          minHeight: 32,
                        }}
                      >
                        {item.title}
                      </Text>

                      <Text
                        style={{
                          color: GOLD,
                          fontSize: 12,
                          fontWeight: "900",
                          marginTop: 5,
                        }}
                      >
                        {formatPrice(
                          getEffectivePrice(item)
                        )}
                      </Text>

                      {isPinned && (
                        <Text
                          style={{
                            color: GOLD,
                            fontSize: 9,
                            fontWeight: "900",
                            marginTop: 5,
                          }}
                        >
                          ★ HOST PINNED
                        </Text>
                      )}

                      {isSelected && (
                        <Text
                          style={{
                            color: "#86EFAC",
                            fontSize: 9,
                            fontWeight: "900",
                            marginTop: 4,
                          }}
                        >
                          SELECTED
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                }}
              />
            ) : (
              <View
                style={{
                  backgroundColor: NAVY_LIGHT,
                  padding: 18,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: "rgba(255,255,255,0.08)",
                }}
              >
                <Text
                  style={{
                    color: MUTED,
                    textAlign: "center",
                    fontSize: 12,
                  }}
                >
                  No products have been added to this live stream yet.
                </Text>
              </View>
            )}
          </View>

          {/* ==================================================
              🛒 SELECTED PRODUCT DETAILS
          ================================================== */}

          {product && (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginTop: 16,
                padding: 12,
                backgroundColor: NAVY_LIGHT,
                borderRadius: 17,
                borderWidth: 1,
                borderColor: "rgba(232,184,74,0.35)",
              }}
            >
              {product.image_url ? (
                <Image
                  source={{ uri: product.image_url }}
                  style={{
                    width: 82,
                    height: 82,
                    borderRadius: 12,
                    backgroundColor: "#243449",
                  }}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={{
                    width: 82,
                    height: 82,
                    borderRadius: 12,
                    backgroundColor: "#243449",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Text style={{ fontSize: 30 }}>📦</Text>
                </View>
              )}

              <View
                style={{
                  flex: 1,
                  marginLeft: 12,
                  marginRight: 8,
                }}
              >
                <Text
                  numberOfLines={2}
                  style={{
                    color: WHITE,
                    fontWeight: "900",
                    fontSize: 14,
                  }}
                >
                  {product.title}
                </Text>

                <Text
                  style={{
                    color: GOLD,
                    fontSize: 16,
                    fontWeight: "900",
                    marginTop: 6,
                  }}
                >
                  {formatPrice(effectivePrice)}
                </Text>

                <TouchableOpacity
                  onPress={() =>
                    router.push(
                      `/itemdetail/${product.id}` as any
                    )
                  }
                  activeOpacity={0.8}
                  style={{
                    alignSelf: "flex-start",
                    marginTop: 7,
                  }}
                >
                  <Text
                    style={{
                      color: "#93C5FD",
                      fontSize: 11,
                      fontWeight: "800",
                    }}
                  >
                    VIEW PRODUCT DETAILS →
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={addToCart}
                activeOpacity={0.85}
                style={{
                  backgroundColor: GOLD,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 13,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    color: NAVY,
                    fontWeight: "900",
                    fontSize: 11,
                  }}
                >
                  🛒 ADD
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ==================================================
              🎤 REQUEST TO SPEAK
          ================================================== */}

          {live.status === "live" &&
            live.is_active === true &&
            viewer &&
            viewer.canPublish !== true && (
              <View
                style={{
                  marginTop: 18,
                  padding: 16,
                  backgroundColor: NAVY_LIGHT,
                  borderRadius: 17,
                  borderWidth: 1,
                  borderColor: "rgba(232,184,74,0.4)",
                }}
              >
                <Text
                  style={{
                    color: GOLD,
                    fontWeight: "900",
                    fontSize: 15,
                    marginBottom: 7,
                  }}
                >
                  🎤 Join the Conversation
                </Text>

                <Text
                  style={{
                    color: "#CBD5E1",
                    fontSize: 12,
                    lineHeight: 19,
                    marginBottom: 13,
                  }}
                >
                  Request permission from the host to join this live session as an audio speaker. You can choose whether to turn on your camera after approval.
                </Text>

                <TouchableOpacity
                  onPress={requestToSpeak}
                  disabled={
                    speakerBusy ||
                    speakerStatus === "pending"
                  }
                  activeOpacity={0.85}
                  style={{
                    backgroundColor:
                      speakerStatus === "pending"
                        ? "#475569"
                        : GOLD,
                    padding: 13,
                    borderRadius: 12,
                    alignItems: "center",
                    opacity: speakerBusy ? 0.65 : 1,
                  }}
                >
                  {speakerBusy ? (
                    <ActivityIndicator color={NAVY} />
                  ) : (
                    <Text
                      style={{
                        color:
                          speakerStatus === "pending"
                            ? WHITE
                            : NAVY,
                        fontWeight: "900",
                        fontSize: 12,
                      }}
                    >
                      {speakerStatus === "pending"
                        ? "REQUEST PENDING..."
                        : speakerStatus === "rejected"
                          ? "REQUEST TO SPEAK AGAIN"
                          : "REQUEST TO SPEAK"}
                    </Text>
                  )}
                </TouchableOpacity>

                {speakerMessage ? (
                  <Text
                    style={{
                      color:
                        speakerStatus === "rejected"
                          ? "#FCA5A5"
                          : GOLD,
                      marginTop: 10,
                      textAlign: "center",
                      fontSize: 11,
                      lineHeight: 17,
                    }}
                  >
                    {speakerMessage}
                  </Text>
                ) : null}
              </View>
            )}

          {/* ==================================================
              🎤 APPROVED SPEAKER CONTROLS
          ================================================== */}

          {viewer?.canPublish === true && (
            <View
              style={{
                marginTop: 18,
                padding: 16,
                backgroundColor: NAVY_LIGHT,
                borderRadius: 17,
                borderWidth: 1,
                borderColor: "rgba(232,184,74,0.4)",
              }}
            >
              <Text
                style={{
                  color: GOLD,
                  fontWeight: "900",
                  textAlign: "center",
                  marginBottom: 10,
                  fontSize: 14,
                }}
              >
                🎤 You Are an Approved Guest Speaker
              </Text>

              <Text
                style={{
                  color: hostMuted ? "#FCA5A5" : WHITE,
                  textAlign: "center",
                  fontSize: 12,
                  lineHeight: 18,
                  marginBottom: 13,
                }}
              >
                {hostMuted
                  ? "The host has muted your microphone. You can still watch the broadcast. Your microphone will be restored when the host unmutes you."
                  : "Your microphone is enabled. You can speak with your camera off or turn it on below."}
              </Text>

              <TouchableOpacity
                onPress={toggleCamera}
                activeOpacity={0.85}
                style={{
                  backgroundColor: cameraEnabled
                    ? "#DC2626"
                    : GOLD,
                  padding: 13,
                  borderRadius: 12,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: cameraEnabled ? WHITE : NAVY,
                    fontWeight: "900",
                    fontSize: 12,
                  }}
                >
                  {cameraEnabled
                    ? "📷 TURN CAMERA OFF"
                    : "📷 TURN CAMERA ON"}
                </Text>
              </TouchableOpacity>

              <Text
                style={{
                  color: MUTED,
                  fontSize: 11,
                  textAlign: "center",
                  marginTop: 10,
                }}
              >
                Camera: {cameraEnabled ? "ON" : "OFF"}
                {"  •  "}
                Microphone:{" "}
                {hostMuted ? "MUTED BY HOST" : "READY"}
              </Text>

              {speakerMessage ? (
                <Text
                  style={{
                    color: GOLD,
                    fontSize: 11,
                    textAlign: "center",
                    marginTop: 8,
                  }}
                >
                  {speakerMessage}
                </Text>
              ) : null}
            </View>
          )}

          {/* ==================================================
              🏠 BACK TO NASARA
          ================================================== */}

          <TouchableOpacity
            onPress={() => router.replace("/browse")}
            activeOpacity={0.85}
            style={{
              marginTop: 20,
              padding: 15,
              backgroundColor: NAVY_LIGHT,
              borderRadius: 13,
              borderWidth: 1,
              borderColor: "rgba(232,184,74,0.3)",
              alignItems: "center",
            }}
          >
            <Text
              style={{
                color: GOLD,
                fontWeight: "900",
                fontSize: 12,
              }}
            >
              ← BACK TO NASARA
            </Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}