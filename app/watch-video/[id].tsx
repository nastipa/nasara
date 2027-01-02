
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";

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
  // ==================================================
// 🛒 LIVE SHOPPING CART
// ==================================================

const [cartItems, setCartItems] = useState<any[]>([]);
const [cartVisible, setCartVisible] = useState(false);
const [cartLoading, setCartLoading] = useState(false);

// ==================================================
// 💳 LIVE CHECKOUT
// ==================================================

const [checkoutVisible, setCheckoutVisible] = useState(false);
const [deliveryAddress, setDeliveryAddress] = useState("");
const [deliveryLocation, setDeliveryLocation] = useState("");
const [buyerPhone, setBuyerPhone] = useState("");
const [transactionReferences, setTransactionReferences] =
  useState<Record<string, string>>({});
const [orders, setOrders] = useState<any[]>([]);
const [ordersCreated, setOrdersCreated] = useState(false);
const [declaringOrder, setDeclaringOrder] = useState<string | null>(null);

const [sellerProfiles, setSellerProfiles] = useState<any[]>([]);
const [checkoutLoading, setCheckoutLoading] = useState(false);
const [orderSubmitting, setOrderSubmitting] = useState(false);
const [copyingSeller, setCopyingSeller] = useState<string | null>(null);

// ================= LIVE AUCTION STATE =================

const [liveAuction, setLiveAuction] = useState<any>(null);
const [liveAuctionBids, setLiveAuctionBids] = useState<any[]>([]);
const [liveAuctionBidAmount, setLiveAuctionBidAmount] = useState("");
const [liveAuctionUserId, setLiveAuctionUserId] = useState("");
const [liveAuctionTimeLeft, setLiveAuctionTimeLeft] = useState(0);
const [liveAuctionSubmitting, setLiveAuctionSubmitting] = useState(false);

const auctionExpiryInProgress = useRef(false);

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

  useEffect(() => {
  const loadAuctionUser = async () => {
    const { data } = await supabase.auth.getUser();
    setLiveAuctionUserId(data.user?.id || "");
  };

  void loadAuctionUser();
}, []);

  // ==================================================
// 🛒 LOAD NASARA MARKETPLACE CART
// ==================================================

const loadCartItems = async () => {
  try {
    const stored = await AsyncStorage.getItem(
      "NASARA_MARKETPLACE_CART"
    );

    const cart = stored ? JSON.parse(stored) : [];
    const validCart = Array.isArray(cart) ? cart : [];

    setCartItems(validCart);

    const quantity = validCart.reduce(
      (total: number, item: any) =>
        total + Number(item.quantity || 1),
      0
    );

    setCartCount(quantity);
  } catch (error) {
    console.log("Cart loading error:", error);
  }
};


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

  // ================= LIVE AUCTION DATA + REALTIME =================

useEffect(() => {
  const auctionId = live?.auction_id;

  if (
    live?.live_type !== "auction" ||
    !auctionId
  ) {
    setLiveAuction(null);
    setLiveAuctionBids([]);
    setLiveAuctionTimeLeft(0);
    return;
  }

  let mounted = true;

  const loadAuctionData = async () => {
    const { data, error } = await (supabase as any)
      .from("auctions")
      .select("*")
      .eq("id", auctionId)
      .single();

    if (!mounted) return;

    if (error || !data) {
      console.log("Live auction load error:", error?.message);
      return;
    }

    setLiveAuction(data);
  };

  const loadAuctionBids = async () => {
    const { data, error } = await (supabase as any)
      .from("auction_bids")
      .select("*")
      .eq("auction_id", auctionId)
      .order("bid_amount", { ascending: false })
      .order("created_at", { ascending: true });

    if (!mounted) return;

    if (error) {
      console.log("Live auction bids error:", error.message);
      return;
    }

    setLiveAuctionBids(data || []);
  };

  void loadAuctionData();
  void loadAuctionBids();

  const channel = supabase
    .channel(`live-auction-${auctionId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "auctions",
        filter: `id=eq.${auctionId}`,
      },
      () => {
        void loadAuctionData();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "auction_bids",
        filter: `auction_id=eq.${auctionId}`,
      },
      () => {
        void loadAuctionData();
        void loadAuctionBids();
      }
    )
    .subscribe();

  return () => {
    mounted = false;
    void supabase.removeChannel(channel);
  };
}, [live?.auction_id, live?.live_type]);

// ================= LIVE AUCTION COUNTDOWN =================

useEffect(() => {
  if (!liveAuction || liveAuction.status !== "live") {
    setLiveAuctionTimeLeft(0);
    return;
  }

  const getEndTime = () => {
    if (liveAuction.ends_at) {
      return new Date(liveAuction.ends_at).getTime();
    }

    if (
      liveAuction.created_at &&
      liveAuction.duration_minutes
    ) {
      return (
        new Date(liveAuction.created_at).getTime() +
        Number(liveAuction.duration_minutes) * 60 * 1000
      );
    }

    return 0;
  };

  const updateCountdown = async () => {
    const endTime = getEndTime();

    const remaining = endTime
      ? Math.max(0, Math.ceil((endTime - Date.now()) / 1000))
      : 0;

    setLiveAuctionTimeLeft(remaining);

    if (
      remaining <= 0 &&
      !auctionExpiryInProgress.current
    ) {
      auctionExpiryInProgress.current = true;

      try {
        const { error } = await (supabase as any).rpc(
          "nasara_finalize_auction",
          {
            p_auction_id: liveAuction.id,
          }
        );

        if (error) throw error;

        const { data } = await (supabase as any)
          .from("auctions")
          .select("*")
          .eq("id", liveAuction.id)
          .single();

        if (data) setLiveAuction(data);
      } catch (error: any) {
        console.log(
          "Live auction expiry error:",
          error?.message
        );
      } finally {
        auctionExpiryInProgress.current = false;
      }
    }
  };

  void updateCountdown();

  const timer = setInterval(() => {
    void updateCountdown();
  }, 1000);

  return () => clearInterval(timer);
}, [
  liveAuction?.id,
  liveAuction?.status,
  liveAuction?.ends_at,
  liveAuction?.created_at,
  liveAuction?.duration_minutes,
]);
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

  // Change the buyer's selected product only.
  // Keep pinnedProductId controlled by the host's live stream.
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
// 📦 LIVE PRODUCT STOCK STATUS
// ==================================================

const getStockStatus = (item: any) => {
  if (item?.stock === null || item?.stock === undefined) {
    return null;
  }

  const stock = Number(item.stock);

  if (!Number.isFinite(stock)) return null;

  if (stock <= 0) {
    return {
      label: "❌ SOLD OUT",
      color: "#FCA5A5",
    };
  }

  if (stock <= 5) {
    return {
      label: `🔥 ONLY ${stock} LEFT`,
      color: "#FBBF24",
    };
  }

  return {
    label: `📦 ${stock} AVAILABLE`,
    color: "#86EFAC",
  };
};

 // ==================================================
// 🛒 ADD PRODUCT TO NASARA MARKETPLACE CART
// ==================================================

const addToCart = async () => {
  if (!product) {
    showMessage("Product unavailable", "This product is not available.");
    return;
  }

  if (!product.user_id) {
    showMessage("Seller unavailable", "Seller information is missing.");
    return;
  }

  try {
    const CART_STORAGE_KEY = "NASARA_MARKETPLACE_CART";

    const stored = await AsyncStorage.getItem(CART_STORAGE_KEY);
    const cart = stored ? JSON.parse(stored) : [];

    const safeCart = Array.isArray(cart) ? cart : [];

    const productId = String(product.id);
    const sellerId = String(product.user_id);
    const stock =
      product.stock === null || product.stock === undefined
        ? null
        : Number(product.stock);

    if (stock !== null && (!Number.isFinite(stock) || stock < 0)) {
      throw new Error("This product has invalid stock information.");
    }

    if (stock !== null && stock <= 0) {
      showMessage("Sold Out", "This product is currently out of stock.");
      return;
    }

    const existingIndex = safeCart.findIndex(
      (item: any) => String(item.id) === productId
    );

    const existingQuantity =
      existingIndex >= 0
        ? Number(safeCart[existingIndex].quantity || 1)
        : 0;

    if (stock !== null && existingQuantity + 1 > stock) {
      showMessage(
        "Stock Limit Reached",
        `Only ${stock} units of ${product.title} are available.`
      );
      return;
    }

    const finalPrice = getEffectivePrice(product);

    if (existingIndex >= 0) {
      safeCart[existingIndex] = {
        ...safeCart[existingIndex],
        id: productId,
        seller_id: sellerId,
        title: product.title,
        price: finalPrice,
        stock,
        quantity: existingQuantity + 1,
      };
    } else {
      safeCart.push({
        id: productId,
        title: product.title,
        price: finalPrice,
        quantity: 1,
        stock,
        image_url: product.image_url || null,
        seller_id: sellerId,
        seller_phone: product.seller_phone || product.phone || null,
        category: product.category || null,
        location: product.location || null,
      });
    }

    await AsyncStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify(safeCart)
    );

    await loadCartItems();

    // Open the cart directly over the live stream.
    setCheckoutVisible(false);
    setCartVisible(true);

  } catch (error: any) {
    console.error("Live Shopping cart error:", error);

    showMessage(
      "Cart Error",
      error?.message || "Could not add this product."
    );
  }
};
// ==================================================
// 💳 LIVE CHECKOUT API
// ==================================================

const API_BASE_URL =
  "https://nasara-upload-server.onrender.com";

const getAccessToken = async () => {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    throw new Error("Please sign in again before checking out.");
  }

  return session.access_token;
};

const apiRequest = async (
  path: string,
  method: string,
  body?: any
) => {
  const token = await getAccessToken();

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const responseText = await response.text();

  let result: any = {};

  try {
    result = responseText ? JSON.parse(responseText) : {};
  } catch {
    result = { message: responseText };
  }

  if (!response.ok || result.success === false) {
    throw new Error(
      result.error ||
      result.message ||
      result.details ||
      `Server request failed (${response.status}).`
    );
  }

  return result;
};

// ==================================================
// 🛒 UPDATE LIVE CART QUANTITY
// ==================================================

const updateCartQuantity = async (
  productId: string,
  change: number
) => {
  try {
    const stored = await AsyncStorage.getItem(
      "NASARA_MARKETPLACE_CART"
    );

    const cart = stored ? JSON.parse(stored) : [];

    if (!Array.isArray(cart)) {
      throw new Error("Your cart could not be read.");
    }

    const updatedCart = cart.map((item: any) => {
      if (String(item.id) !== String(productId)) {
        return item;
      }

      const currentQuantity = Number(item.quantity || 1);
      const nextQuantity = currentQuantity + change;

      if (nextQuantity < 1) return item;

      const stock =
        item.stock === null || item.stock === undefined
          ? null
          : Number(item.stock);

      if (stock !== null && nextQuantity > stock) {
        throw new Error(
          `Only ${stock} units of ${item.title} are available.`
        );
      }

      return {
        ...item,
        quantity: nextQuantity,
      };
    });

    await AsyncStorage.setItem(
      "NASARA_MARKETPLACE_CART",
      JSON.stringify(updatedCart)
    );

    await loadCartItems();
  } catch (error: any) {
    showMessage(
      "Cart Update",
      error?.message || "Could not update your cart."
    );
  }
};

// ==================================================
// 🗑️ REMOVE PRODUCT FROM LIVE CART
// ==================================================

const removeCartProduct = async (productId: string) => {
  try {
    const stored = await AsyncStorage.getItem(
      "NASARA_MARKETPLACE_CART"
    );

    const cart = stored ? JSON.parse(stored) : [];

    const updatedCart = Array.isArray(cart)
      ? cart.filter(
          (item: any) => String(item.id) !== String(productId)
        )
      : [];

    await AsyncStorage.setItem(
      "NASARA_MARKETPLACE_CART",
      JSON.stringify(updatedCart)
    );

    await loadCartItems();
  } catch (error: any) {
    showMessage(
      "Remove Product",
      error?.message || "Could not remove this product."
    );
  }
};

// ==================================================
// 🏪 VERIFY SELLERS AND LOAD THEIR MOMO DETAILS
// ==================================================

const prepareLiveCheckout = async () => {
  try {
    setCheckoutLoading(true);

    const stored = await AsyncStorage.getItem(
      "NASARA_MARKETPLACE_CART"
    );

    const parsed = stored ? JSON.parse(stored) : [];

    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error("Your cart is empty.");
    }

    const validItems = parsed.filter(
      (item: any) =>
        item &&
        item.id &&
        Number(item.price) > 0 &&
        Number(item.quantity) > 0
    );

    if (validItems.length === 0) {
      throw new Error("Your cart has no valid products.");
    }

    const {
      data: { user: buyer },
      error: buyerError,
    } = await supabase.auth.getUser();

    if (buyerError || !buyer) {
      throw new Error("Please sign in again.");
    }

    const { data: productOwners, error: ownersError } =
      await (supabase as any)
        .from("items_live")
        .select("id,user_id,stock,status,deleted_at")
        .in(
          "id",
          validItems.map((item: any) => String(item.id))
        );

    if (ownersError) throw ownersError;

    const ownerMap = new Map<string, any>();

    (productOwners || []).forEach((item: any) => {
      ownerMap.set(String(item.id), item);
    });

    const correctedItems = validItems.map((item: any) => {
      const owner = ownerMap.get(String(item.id));

      if (!owner || !owner.user_id) {
        throw new Error(
          `Seller information is missing for ${item.title}.`
        );
      }

      if (owner.status !== "active" || owner.deleted_at) {
        throw new Error(
          `${item.title} is no longer available.`
        );
      }

      const availableStock =
        owner.stock === null || owner.stock === undefined
          ? null
          : Number(owner.stock);

      if (
        availableStock !== null &&
        (
          !Number.isFinite(availableStock) ||
          availableStock < Number(item.quantity)
        )
      ) {
        throw new Error(
          `${item.title} has only ${availableStock} unit(s) remaining.`
        );
      }

      return {
        ...item,
        seller_id: String(owner.user_id),
        stock: availableStock,
      };
    });

    const sellerIds = [
      ...new Set(
        correctedItems.map((item: any) => item.seller_id)
      ),
    ];

    const { data: sellers, error: sellerError } =
      await (supabase as any)
        .from("profiles")
        .select(
          "id,momo_name,momo_number,business_name,full_name,username"
        )
        .in("id", sellerIds);

    if (sellerError) throw sellerError;

    const sellerMap = new Map<string, any>();

    (sellers || []).forEach((seller: any) => {
      sellerMap.set(String(seller.id), seller);
    });

    for (const sellerId of sellerIds) {
      const seller = sellerMap.get(String(sellerId));

      if (!seller) {
        throw new Error("A seller profile could not be found.");
      }

      if (!seller.momo_name || !seller.momo_number) {
        throw new Error(
          `${seller.business_name || seller.full_name || seller.username || "A seller"} has not completed their MoMo details.`
        );
      }
    }

    await AsyncStorage.setItem(
      "NASARA_MARKETPLACE_CART",
      JSON.stringify(correctedItems)
    );

    setCartItems(correctedItems);
    setSellerProfiles(sellers || []);

    setCartVisible(false);
    setCheckoutVisible(true);
  } catch (error: any) {
    showMessage(
      "Checkout Error",
      error?.message || "Could not prepare checkout."
    );
  } finally {
    setCheckoutLoading(false);
  }
};

// ==================================================
// 💰 LIVE CHECKOUT TOTALS
// ==================================================

const liveCartTotal = cartItems.reduce(
  (total, item) =>
    total + Number(item.price) * Number(item.quantity || 1),
  0
);

const liveCartQuantity = cartItems.reduce(
  (total, item) =>
    total + Number(item.quantity || 1),
  0
);

const liveSellerGroups = Object.values(
  cartItems.reduce((groups: any, item: any) => {
    const sellerId = String(item.seller_id || "");

    if (!groups[sellerId]) {
      groups[sellerId] = {
        sellerId,
        items: [],
        subtotal: 0,
        seller: sellerProfiles.find(
          (profile: any) => String(profile.id) === sellerId
        ) || null,
      };
    }

    groups[sellerId].items.push(item);

    groups[sellerId].subtotal +=
      Number(item.price) * Number(item.quantity || 1);

    return groups;
  }, {})
) as any[];

// ==================================================
// 📋 COPY SELLER MOMO NUMBER
// ==================================================

const copyLiveMomoNumber = async (
  sellerId: string,
  momoNumber: string
) => {
  try {
    setCopyingSeller(sellerId);

    await Clipboard.setStringAsync(String(momoNumber));

    showMessage(
      "MoMo Number Copied",
      "The seller's Mobile Money number has been copied."
    );
  } catch {
    showMessage(
      "Copy Failed",
      "Please copy the number manually."
    );
  } finally {
    setCopyingSeller(null);
  }
};

// ==================================================
// 🧾 CREATE MARKETPLACE ORDERS
// ==================================================

const placeLiveOrder = async () => {
  if (orderSubmitting) return;

  if (!deliveryAddress.trim()) {
    showMessage("Delivery Address", "Enter your delivery address.");
    return;
  }

  if (!deliveryLocation.trim()) {
    showMessage("Delivery Location", "Enter your town or community.");
    return;
  }

  if (!buyerPhone.trim()) {
    showMessage("Phone Number", "Enter your contact phone number.");
    return;
  }

  if (cartItems.length === 0) {
    showMessage("Empty Cart", "Add products before checking out.");
    return;
  }

  try {
    setOrderSubmitting(true);

    // Recheck stock immediately before submitting.


    const latestStored = await AsyncStorage.getItem(
      "NASARA_MARKETPLACE_CART"
    );

    const latestCart = latestStored
      ? JSON.parse(latestStored)
      : [];

    if (!Array.isArray(latestCart) || latestCart.length === 0) {
      throw new Error("Your cart is empty.");
    }

    const result = await apiRequest(
      "/marketplace/orders/create",
      "POST",
      {
        items: latestCart.map((item: any) => ({
          product_id: item.id,
          quantity: item.quantity,
        })),
        delivery_address: deliveryAddress.trim(),
        delivery_location: deliveryLocation.trim(),
        buyer_phone: buyerPhone.trim(),
      }
    );

    const createdOrders = Array.isArray(result.orders)
      ? result.orders
      : [];

    if (createdOrders.length === 0) {
      throw new Error(
        "The server did not return any created orders."
      );
    }

    setOrders(createdOrders);
    setOrdersCreated(true);

    await AsyncStorage.removeItem("NASARA_MARKETPLACE_CART");

    setCartItems([]);
    setCartCount(0);
    setCheckoutVisible(false);
    setCartVisible(false);

    showMessage(
      "Orders Created",
      `Your ${createdOrders.length} seller order(s) have been created. Pay each seller separately and declare your payment below.`
    );
  } catch (error: any) {
    showMessage(
      "Order Failed",
      error?.message || "Could not create your order."
    );
  } finally {
    setOrderSubmitting(false);
  }
};

// ==================================================
// 💳 BUYER DECLARES PAYMENT
// ==================================================

const declareLivePayment = async (order: any) => {
  if (declaringOrder) return;

  const reference =
    transactionReferences[order.id]?.trim() || "";

  if (reference.length < 4) {
    showMessage(
      "Transaction Reference",
      "Enter the Mobile Money transaction reference."
    );
    return;
  }

  try {
    setDeclaringOrder(order.id);

    await apiRequest(
      `/marketplace/orders/${order.id}/payment-declared`,
      "POST",
      {
        transaction_reference: reference,
      }
    );

    setOrders((previous) =>
      previous.map((item) =>
        item.id === order.id
          ? {
              ...item,
              payment_status: "buyer_declared",
            }
          : item
      )
    );

    showMessage(
      "Payment Submitted",
      "The seller and Nasara Admin have been notified. Wait for the seller to confirm receipt."
    );
  } catch (error: any) {
    showMessage(
      "Payment Declaration Failed",
      error?.message || "Could not submit your payment declaration."
    );
  } finally {
    setDeclaringOrder(null);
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
// 🛒 INITIAL MARKETPLACE CART LOAD
// ==================================================

useEffect(() => {
  void loadCartItems();
}, []);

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

  // ================= PLACE LIVE AUCTION BID =================

const placeLiveAuctionBid = async () => {
  if (!liveAuction || !liveAuctionUserId) {
    showMessage(
      "Login Required",
      "Please sign in to place a bid."
    );
    return;
  }

  if (liveAuction.seller_id === liveAuctionUserId) {
    showMessage(
      "Not Allowed",
      "You cannot bid on your own auction."
    );
    return;
  }

  if (
    liveAuction.status !== "live" ||
    liveAuctionTimeLeft <= 0
  ) {
    showMessage(
      "Bidding Closed",
      "This auction is no longer accepting bids."
    );
    return;
  }

  const validBids = liveAuctionBids.filter(
    (bid: any) =>
      bid.status === "pending" ||
      bid.status === "accepted"
  );

  const highestBid =
    validBids.length > 0
      ? Math.max(
          ...validBids.map((bid: any) =>
            Number(bid.bid_amount)
          )
        )
      : Number(
          liveAuction.highest_bid ||
          liveAuction.starting_price ||
          0
        );

  const minimumBid = highestBid + 10;
  const numericAmount = Number(liveAuctionBidAmount);

  if (
    !Number.isFinite(numericAmount) ||
    numericAmount < minimumBid
  ) {
    showMessage(
      "Bid Too Low",
      `Minimum bid is GH₵ ${minimumBid.toFixed(2)}.`
    );
    return;
  }

  if (liveAuctionSubmitting) return;

  setLiveAuctionSubmitting(true);

  try {
    // Verify the latest auction state before submitting.
    const { data: currentAuction, error: checkError } =
      await (supabase as any)
        .from("auctions")
        .select("status, ends_at, created_at, duration_minutes")
        .eq("id", liveAuction.id)
        .single();

    if (checkError || !currentAuction) {
      throw new Error("Could not verify auction status.");
    }

    let endTime = 0;

    if (currentAuction.ends_at) {
      endTime = new Date(currentAuction.ends_at).getTime();
    } else if (
      currentAuction.created_at &&
      currentAuction.duration_minutes
    ) {
      endTime =
        new Date(currentAuction.created_at).getTime() +
        Number(currentAuction.duration_minutes) * 60 * 1000;
    }

    if (
      currentAuction.status !== "live" ||
      !endTime ||
      endTime <= Date.now()
    ) {
      setLiveAuctionTimeLeft(0);

      const { error: expiryError } = await (supabase as any).rpc(
        "nasara_finalize_auction",
        {
          p_auction_id: liveAuction.id,
        }
      );

      if (expiryError) {
        console.log("Auction finalization:", expiryError.message);
      }

      const { data: refreshedAuction } = await (supabase as any)
        .from("auctions")
        .select("*")
        .eq("id", liveAuction.id)
        .single();

      if (refreshedAuction) {
        setLiveAuction(refreshedAuction);
      }

      throw new Error(
        "The auction countdown has expired. No more bids are allowed."
      );
    }

    const { error } = await (supabase as any).rpc(
      "nasara_place_auction_bid",
      {
        p_auction_id: liveAuction.id,
        p_bid_amount: numericAmount,
      }
    );

    if (error) throw error;

    setLiveAuctionBidAmount("");

    const [{ data: refreshedBids }, { data: refreshedAuction }] =
      await Promise.all([
        (supabase as any)
          .from("auction_bids")
          .select("*")
          .eq("auction_id", liveAuction.id)
          .order("bid_amount", { ascending: false })
          .order("created_at", { ascending: true }),

        (supabase as any)
          .from("auctions")
          .select("*")
          .eq("id", liveAuction.id)
          .single(),
      ]);

    if (refreshedBids) {
      setLiveAuctionBids(refreshedBids);
    }

    if (refreshedAuction) {
      setLiveAuction(refreshedAuction);
    }

    showMessage(
      "Bid Submitted",
      "Your bid has been placed successfully."
    );
  } catch (error: any) {
    showMessage(
      "Bid Failed",
      error?.message || "Could not submit your bid."
    );
  } finally {
    setLiveAuctionSubmitting(false);
  }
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

  // ================= LIVE AUCTION PANEL =================

const renderLiveAuctionPanel = () => {
  if (live?.live_type !== "auction" || !liveAuction) {
    return null;
  }

  const validBids = liveAuctionBids.filter(
    (bid: any) =>
      bid.status === "pending" ||
      bid.status === "accepted"
  );

  const highestBid =
    validBids.length > 0
      ? Math.max(
          ...validBids.map((bid: any) =>
            Number(bid.bid_amount)
          )
        )
      : Number(
          liveAuction.highest_bid ||
          liveAuction.starting_price ||
          0
        );

  const isSeller =
    liveAuction.seller_id === liveAuctionUserId;

  const isActive =
    liveAuction.status === "live" &&
    liveAuctionTimeLeft > 0;

  const minutes = Math.floor(liveAuctionTimeLeft / 60);
  const seconds = liveAuctionTimeLeft % 60;

  const awaitingDecision =
    liveAuction.status === "awaiting_seller_decision";

  return (
    <View
      style={{
        marginTop: 18,
        padding: 16,
        backgroundColor: NAVY_LIGHT,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: "rgba(232,184,74,0.55)",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text
          style={{
            color: GOLD,
            fontSize: 16,
            fontWeight: "900",
          }}
        >
          🔨 LIVE AUCTION
        </Text>

        <View
          style={{
            backgroundColor: isActive ? "#991B1B" : "#475569",
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 9,
          }}
        >
          <Text
            style={{
              color: WHITE,
              fontSize: 10,
              fontWeight: "900",
            }}
          >
            {isActive ? "● BIDDING OPEN" : "BIDDING CLOSED"}
          </Text>
        </View>
      </View>

      <Text
        style={{
          color: WHITE,
          fontSize: 17,
          fontWeight: "900",
          marginTop: 13,
        }}
      >
        {liveAuction.title}
      </Text>

      <View
        style={{
          backgroundColor: "#07111F",
          borderRadius: 14,
          padding: 14,
          marginTop: 13,
        }}
      >
        <Text
          style={{
            color: MUTED,
            fontSize: 11,
            fontWeight: "700",
          }}
        >
          CURRENT HIGHEST BID
        </Text>

        <Text
          style={{
            color: GOLD,
            fontSize: 29,
            fontWeight: "900",
            marginTop: 5,
          }}
        >
          {formatPrice(highestBid)}
        </Text>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            marginTop: 12,
          }}
        >
          <Text style={{ color: MUTED, fontSize: 11 }}>
            Starting: {formatPrice(liveAuction.starting_price || 0)}
          </Text>

          <Text style={{ color: "#93C5FD", fontSize: 11, fontWeight: "800" }}>
            Next bid: {formatPrice(highestBid + 10)}
          </Text>
        </View>
      </View>

      {isActive ? (
        <View
          style={{
            backgroundColor: "#3B1118",
            padding: 12,
            borderRadius: 11,
            marginTop: 12,
            alignItems: "center",
          }}
        >
          <Text style={{ color: WHITE, fontSize: 11, fontWeight: "800" }}>
            AUCTION COUNTDOWN
          </Text>

          <Text
            style={{
              color: "#FCA5A5",
              fontSize: 25,
              fontWeight: "900",
              marginTop: 3,
            }}
          >
            {minutes}:{seconds < 10 ? `0${seconds}` : seconds}
          </Text>
        </View>
      ) : awaitingDecision ? (
        <View
          style={{
            backgroundColor: "#422006",
            padding: 12,
            borderRadius: 11,
            marginTop: 12,
          }}
        >
          <Text style={{ color: "#FDE68A", fontWeight: "900" }}>
            ⏳ Awaiting Seller Decision
          </Text>
          <Text style={{ color: "#FDE68A", fontSize: 11, marginTop: 5 }}>
            Bidding has closed. The seller can still accept or decline the highest pending bid.
          </Text>
        </View>
      ) : (
        <View
          style={{
            backgroundColor: "#3B1118",
            padding: 12,
            borderRadius: 11,
            marginTop: 12,
          }}
        >
          <Text style={{ color: "#FCA5A5", fontWeight: "900" }}>
            ⛔ AUCTION ENDED
          </Text>
        </View>
      )}

      {!isSeller && isActive && (
        <View style={{ marginTop: 14 }}>
          <Text
            style={{
              color: WHITE,
              fontWeight: "800",
              fontSize: 12,
              marginBottom: 7,
            }}
          >
            ENTER YOUR BID (GH₵)
          </Text>

          <TextInput
            value={liveAuctionBidAmount}
            onChangeText={setLiveAuctionBidAmount}
            keyboardType="numeric"
            editable={!liveAuctionSubmitting}
            placeholder={`Minimum GH₵ ${highestBid + 10}`}
            placeholderTextColor="#94A3B8"
            style={{
              backgroundColor: WHITE,
              borderRadius: 11,
              padding: 14,
              color: NAVY,
              fontSize: 15,
              fontWeight: "800",
            }}
          />

          <TouchableOpacity
            onPress={() => void placeLiveAuctionBid()}
            disabled={liveAuctionSubmitting}
            activeOpacity={0.85}
            style={{
              backgroundColor: GOLD,
              padding: 15,
              borderRadius: 11,
              alignItems: "center",
              marginTop: 10,
              opacity: liveAuctionSubmitting ? 0.6 : 1,
            }}
          >
            <Text
              style={{
                color: NAVY,
                fontSize: 13,
                fontWeight: "900",
              }}
            >
              {liveAuctionSubmitting
                ? "SUBMITTING BID..."
                : "🔨 PLACE BID"}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {isSeller && (
        <Text
          style={{
            color: GOLD,
            fontSize: 11,
            fontWeight: "800",
            marginTop: 13,
            textAlign: "center",
          }}
        >
          You are hosting this auction. You cannot bid on your own auction.
        </Text>
      )}

      <View style={{ marginTop: 17 }}>
        <Text
          style={{
            color: WHITE,
            fontWeight: "900",
            fontSize: 13,
            marginBottom: 9,
          }}
        >
          LIVE BIDS ({liveAuctionBids.length})
        </Text>

        {liveAuctionBids.length === 0 ? (
          <Text style={{ color: MUTED, fontSize: 12 }}>
            No bids yet. Be the first to bid!
          </Text>
        ) : (
          liveAuctionBids.slice(0, 5).map((bid: any) => (
            <View
              key={bid.id}
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                paddingVertical: 9,
                borderBottomWidth: 1,
                borderBottomColor: "rgba(255,255,255,0.1)",
              }}
            >
              <Text style={{ color: WHITE, fontWeight: "800" }}>
                {formatPrice(bid.bid_amount)}
              </Text>

              <Text
                style={{
                  color:
                    bid.status === "accepted"
                      ? "#86EFAC"
                      : bid.status === "rejected"
                        ? "#FCA5A5"
                        : GOLD,
                  fontSize: 10,
                  fontWeight: "900",
                }}
              >
                {bid.status === "accepted"
                  ? "🏆 ACCEPTED"
                  : bid.status === "rejected"
                    ? "REJECTED"
                    : "PENDING"}
              </Text>
            </View>
          ))
        )}
      </View>
    </View>
  );
};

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
    

          {/* Expanded buy button */}

         {live?.live_type !== "auction" && product && (
            <TouchableOpacity
             onPress={addToCart}
disabled={
  product?.stock !== null &&
  product?.stock !== undefined &&
  Number(product.stock) <= 0
}
              activeOpacity={0.85}
              style={{
                position: "absolute",
                right: 14,
                bottom: 230,
                zIndex: 25,
                opacity:
  product?.stock !== null &&
  product?.stock !== undefined &&
  Number(product.stock) <= 0
    ? 0.45
    : 1,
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
    🛍️ EXPANDED LIVE PRODUCT PINS
========================================= */}

{live?.live_type !== "auction" && liveProducts.length > 0 && (
  <View
  style={{
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 150,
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
        right: 14,
        bottom: 165,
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
      right: 14,
      bottom: 165,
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
{renderLiveAuctionPanel()}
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
             onPress={async () => {
  await loadCartItems();
  setCartVisible(true);
}}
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
{renderLiveAuctionPanel()}


          {/* ==================================================
              🛍️ LIVE PRODUCT SELECTION
          ================================================== */}

         {live?.live_type !== "auction" && (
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
         )}

          {/* ==================================================
              🛒 SELECTED PRODUCT DETAILS
          ================================================== */}

          {live?.live_type !== "auction" && product && (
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
               {/* 📦 PRODUCT STOCK STATUS */}

{(() => {
  const stockStatus = getStockStatus(product);

  if (!stockStatus) return null;

  return (
    <Text
      style={{
        color: stockStatus.color,
        fontSize: 11,
        fontWeight: "900",
        marginTop: 5,
      }}
    >
      {stockStatus.label}
    </Text>
  );
})()}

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
  disabled={
    product?.stock != null &&
    Number(product.stock) <= 0
  }
  activeOpacity={0.85}
  style={{
    backgroundColor: GOLD,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    opacity:
      product?.stock != null &&
      Number(product.stock) <= 0
        ? 0.45
        : 1,
  }}
>
  <Text
    style={{
      color: NAVY,
      fontWeight: "900",
      fontSize: 11,
    }}
  >
    {product?.stock != null &&
    Number(product.stock) <= 0
      ? "❌ SOLD OUT"
      : "🛒 ADD"}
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
      {/* ==================================================
          🛒 LIVE CART OVERLAY
      ================================================== */}

      {cartVisible && !checkoutVisible && !ordersCreated && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 1000,
            elevation: 1000,
            backgroundColor: "rgba(0,0,0,0.78)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              maxHeight: "88%",
              backgroundColor: "#F4F6FA",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 16,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 15,
              }}
            >
              <View>
                <Text style={{ color: NAVY, fontSize: 19, fontWeight: "900" }}>
                  🛒 Your Live Cart
                </Text>
                <Text style={{ color: "#758096", fontSize: 11, marginTop: 3 }}>
                  {liveCartQuantity} product(s) selected
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setCartVisible(false)}
                style={{
                  backgroundColor: NAVY,
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 11,
                }}
              >
                <Text style={{ color: GOLD, fontWeight: "900" }}>
                  ✕ CLOSE
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {cartItems.length === 0 ? (
                <View style={{ padding: 30, alignItems: "center" }}>
                  <Text style={{ fontSize: 42 }}>🛒</Text>
                  <Text style={{ color: NAVY, fontWeight: "900", marginTop: 10 }}>
                    Your cart is empty
                  </Text>
                </View>
              ) : (
                cartItems.map((item: any) => (
                  <View
                    key={String(item.id)}
                    style={{
                      backgroundColor: WHITE,
                      borderRadius: 15,
                      padding: 12,
                      marginBottom: 10,
                      flexDirection: "row",
                      alignItems: "center",
                      borderWidth: 1,
                      borderColor: "#E5E9F0",
                    }}
                  >
                    {item.image_url ? (
                      <Image
                        source={{ uri: item.image_url }}
                        style={{
                          width: 65,
                          height: 65,
                          borderRadius: 10,
                          backgroundColor: "#E5E9F0",
                        }}
                      />
                    ) : (
                      <View
                        style={{
                          width: 65,
                          height: 65,
                          borderRadius: 10,
                          backgroundColor: "#E5E9F0",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Text style={{ fontSize: 26 }}>📦</Text>
                      </View>
                    )}

                    <View style={{ flex: 1, marginLeft: 11 }}>
                      <Text
                        numberOfLines={2}
                        style={{ color: NAVY, fontSize: 13, fontWeight: "900" }}
                      >
                        {item.title}
                      </Text>

                      <Text style={{ color: "#16834A", fontWeight: "900", marginTop: 4 }}>
                        {formatPrice(Number(item.price) * Number(item.quantity || 1))}
                      </Text>

                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          marginTop: 8,
                        }}
                      >
                        <TouchableOpacity
                          onPress={() => {
                            if (Number(item.quantity || 1) <= 1) {
                              void removeCartProduct(String(item.id));
                            } else {
                              void updateCartQuantity(String(item.id), -1);
                            }
                          }}
                          style={{
                            width: 29,
                            height: 29,
                            borderRadius: 8,
                            backgroundColor: "#E9EDF4",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: NAVY, fontWeight: "900", fontSize: 17 }}>−</Text>
                        </TouchableOpacity>

                        <Text style={{ color: NAVY, fontWeight: "900", marginHorizontal: 13 }}>
                          {item.quantity || 1}
                        </Text>

                        <TouchableOpacity
                          onPress={() => void updateCartQuantity(String(item.id), 1)}
                          style={{
                            width: 29,
                            height: 29,
                            borderRadius: 8,
                            backgroundColor: GOLD,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text style={{ color: NAVY, fontWeight: "900", fontSize: 17 }}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <TouchableOpacity
                      onPress={() => void removeCartProduct(String(item.id))}
                      style={{ padding: 8, marginLeft: 4 }}
                    >
                      <Text style={{ color: "#DC2626", fontSize: 18 }}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}

              <View
                style={{
                  backgroundColor: WHITE,
                  borderRadius: 14,
                  padding: 15,
                  marginTop: 4,
                  marginBottom: 12,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ color: "#758096", fontWeight: "700" }}>
                    Total payable
                  </Text>
                  <Text style={{ color: "#16834A", fontSize: 18, fontWeight: "900" }}>
                    {formatPrice(liveCartTotal)}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                disabled={cartItems.length === 0 || checkoutLoading}
                onPress={() => void prepareLiveCheckout()}
                style={{
                  backgroundColor: GOLD,
                  padding: 16,
                  borderRadius: 13,
                  alignItems: "center",
                  marginBottom: 12,
                  opacity: cartItems.length === 0 || checkoutLoading ? 0.5 : 1,
                }}
              >
                {checkoutLoading ? (
                  <ActivityIndicator color={NAVY} />
                ) : (
                  <Text style={{ color: NAVY, fontWeight: "900", fontSize: 14 }}>
                    CONTINUE TO CHECKOUT →
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setCartVisible(false)}
                style={{ padding: 12, alignItems: "center", marginBottom: 10 }}
              >
                <Text style={{ color: NAVY, fontWeight: "800" }}>
                  Continue Watching Live
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      )}

      {/* ==================================================
          💳 LIVE CHECKOUT OVERLAY
      ================================================== */}

      {checkoutVisible && !ordersCreated && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 1001,
            elevation: 1001,
            backgroundColor: "rgba(0,0,0,0.82)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              maxHeight: "94%",
              backgroundColor: "#F4F6FA",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 16,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <View>
                <Text style={{ color: NAVY, fontSize: 19, fontWeight: "900" }}>
                  💳 Checkout
                </Text>
                <Text style={{ color: "#758096", fontSize: 11, marginTop: 3 }}>
                  Complete your purchase without leaving the live.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => {
                  setCheckoutVisible(false);
                  setCartVisible(true);
                }}
                style={{
                  backgroundColor: NAVY,
                  paddingHorizontal: 13,
                  paddingVertical: 9,
                  borderRadius: 11,
                }}
              >
                <Text style={{ color: GOLD, fontWeight: "900" }}>
                  ← CART
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View
                style={{
                  backgroundColor: WHITE,
                  borderRadius: 14,
                  padding: 14,
                  marginBottom: 12,
                }}
              >
                <Text style={{ color: NAVY, fontWeight: "900", fontSize: 14 }}>
                  Order Summary
                </Text>

                {cartItems.map((item: any) => (
                  <View
                    key={String(item.id)}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      paddingVertical: 9,
                      borderBottomWidth: 1,
                      borderBottomColor: "#E5E9F0",
                    }}
                  >
                    <Text numberOfLines={2} style={{ flex: 1, color: "#172033", fontSize: 12 }}>
                      {item.title} × {item.quantity}
                    </Text>
                    <Text style={{ color: NAVY, fontWeight: "800", marginLeft: 8 }}>
                      {formatPrice(Number(item.price) * Number(item.quantity))}
                    </Text>
                  </View>
                ))}

                <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12 }}>
                  <Text style={{ color: NAVY, fontWeight: "900" }}>
                    Total payable
                  </Text>
                  <Text style={{ color: "#16834A", fontSize: 18, fontWeight: "900" }}>
                    {formatPrice(liveCartTotal)}
                  </Text>
                </View>
              </View>

              {liveSellerGroups.map((group: any, index: number) => (
                <View
                  key={group.sellerId}
                  style={{
                    backgroundColor: WHITE,
                    borderRadius: 14,
                    padding: 14,
                    marginBottom: 12,
                  }}
                >
                  <Text style={{ color: "#758096", fontSize: 10, fontWeight: "900" }}>
                    SELLER {index + 1}
                  </Text>

                  <Text style={{ color: NAVY, fontWeight: "900", fontSize: 14, marginTop: 4 }}>
                    {group.seller?.business_name ||
                      group.seller?.full_name ||
                      group.seller?.username ||
                      "Nasara Seller"}
                  </Text>

                  <Text style={{ color: "#16834A", fontWeight: "900", marginTop: 7 }}>
                    {formatPrice(group.subtotal)}
                  </Text>

                  <View
                    style={{
                      backgroundColor: "#F4F6FA",
                      borderRadius: 10,
                      padding: 11,
                      marginTop: 11,
                    }}
                  >
                    <Text style={{ color: NAVY, fontWeight: "900", marginBottom: 8 }}>
                      Seller Mobile Money
                    </Text>

                    <Text style={{ color: "#758096", fontSize: 11 }}>
                      Account name
                    </Text>
                    <Text style={{ color: NAVY, fontWeight: "800", marginBottom: 8 }}>
                      {group.seller?.momo_name || "Not available"}
                    </Text>

                    <Text style={{ color: "#758096", fontSize: 11 }}>
                      MoMo number
                    </Text>
                    <Text style={{ color: NAVY, fontWeight: "900", fontSize: 16 }}>
                      {group.seller?.momo_number || "Not available"}
                    </Text>

                    <TouchableOpacity
                      disabled={!group.seller?.momo_number}
                      onPress={() =>
                        void copyLiveMomoNumber(
                          group.sellerId,
                          group.seller.momo_number
                        )
                      }
                      style={{
                        backgroundColor: NAVY,
                        borderRadius: 9,
                        padding: 11,
                        alignItems: "center",
                        marginTop: 10,
                      }}
                    >
                      <Text style={{ color: GOLD, fontWeight: "900", fontSize: 11 }}>
                        {copyingSeller === group.sellerId
                          ? "COPYING..."
                          : "COPY SELLER MOMO NUMBER"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <View
                style={{
                  backgroundColor: WHITE,
                  borderRadius: 14,
                  padding: 14,
                  marginBottom: 12,
                }}
              >
                <Text style={{ color: NAVY, fontWeight: "900", fontSize: 15 }}>
                  Delivery Details
                </Text>

                <Text style={{ color: NAVY, fontWeight: "800", fontSize: 11, marginTop: 13, marginBottom: 6 }}>
                  Delivery address
                </Text>
                <TextInput
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                  placeholder="House number, street or landmark"
                  placeholderTextColor="#758096"
                  style={{
                    backgroundColor: "#F4F6FA",
                    borderWidth: 1,
                    borderColor: "#E5E9F0",
                    borderRadius: 10,
                    padding: 12,
                    color: NAVY,
                  }}
                />

                <Text style={{ color: NAVY, fontWeight: "800", fontSize: 11, marginTop: 13, marginBottom: 6 }}>
                  Town or community
                </Text>
                <TextInput
                  value={deliveryLocation}
                  onChangeText={setDeliveryLocation}
                  placeholder="e.g. Tamale"
                  placeholderTextColor="#758096"
                  style={{
                    backgroundColor: "#F4F6FA",
                    borderWidth: 1,
                    borderColor: "#E5E9F0",
                    borderRadius: 10,
                    padding: 12,
                    color: NAVY,
                  }}
                />

                <Text style={{ color: NAVY, fontWeight: "800", fontSize: 11, marginTop: 13, marginBottom: 6 }}>
                  Contact phone number
                </Text>
                <TextInput
                  value={buyerPhone}
                  onChangeText={setBuyerPhone}
                  placeholder="Your phone number"
                  placeholderTextColor="#758096"
                  keyboardType="phone-pad"
                  style={{
                    backgroundColor: "#F4F6FA",
                    borderWidth: 1,
                    borderColor: "#E5E9F0",
                    borderRadius: 10,
                    padding: 12,
                    color: NAVY,
                  }}
                />
              </View>

              <View
                style={{
                  backgroundColor: "#FFF9ED",
                  borderRadius: 12,
                  padding: 13,
                  marginBottom: 12,
                  borderWidth: 1,
                  borderColor: "#F1E2C2",
                }}
              >
                <Text style={{ color: NAVY, fontWeight: "900", fontSize: 12 }}>
                  How payment works
                </Text>
                <Text style={{ color: "#172033", fontSize: 11, lineHeight: 18, marginTop: 6 }}>
                  Each seller receives a separate order. Send payment directly to each seller's MoMo account after your orders are created. Then submit each transaction reference.
                </Text>
              </View>

              <TouchableOpacity
                disabled={orderSubmitting || cartItems.length === 0}
                onPress={() => void placeLiveOrder()}
                style={{
                  backgroundColor: GOLD,
                  borderRadius: 13,
                  padding: 16,
                  alignItems: "center",
                  marginBottom: 10,
                  opacity: orderSubmitting || cartItems.length === 0 ? 0.5 : 1,
                }}
              >
                {orderSubmitting ? (
                  <ActivityIndicator color={NAVY} />
                ) : (
                  <Text style={{ color: NAVY, fontWeight: "900", fontSize: 14 }}>
                    PLACE ORDER · {formatPrice(liveCartTotal)}
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setCheckoutVisible(false)}
                style={{ padding: 12, alignItems: "center", marginBottom: 12 }}
              >
                <Text style={{ color: NAVY, fontWeight: "800" }}>
                  Continue Watching Live
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      )}

      {/* ==================================================
          🧾 ORDERS CREATED — SELLER PAYMENT INSTRUCTIONS
      ================================================== */}

      {ordersCreated && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 1002,
            elevation: 1002,
            backgroundColor: "rgba(0,0,0,0.86)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              maxHeight: "94%",
              backgroundColor: "#F4F6FA",
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 16,
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <View>
                <Text style={{ color: NAVY, fontSize: 18, fontWeight: "900" }}>
                  Your Orders Are Ready
                </Text>
                <Text style={{ color: "#758096", fontSize: 11, marginTop: 3 }}>
                  Pay each seller separately.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setOrdersCreated(false)}
                style={{ backgroundColor: NAVY, padding: 10, borderRadius: 10 }}
              >
                <Text style={{ color: GOLD, fontWeight: "900" }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              {orders.map((order: any, index: number) => {
                const alreadyDeclared =
                  order.payment_status === "buyer_declared" ||
                  order.payment_status === "seller_confirmed";

                return (
                  <View
                    key={String(order.id)}
                    style={{
                      backgroundColor: WHITE,
                      borderRadius: 14,
                      padding: 14,
                      marginBottom: 12,
                    }}
                  >
                    <Text style={{ color: "#758096", fontSize: 10, fontWeight: "900" }}>
                      ORDER {order.order_number || index + 1}
                    </Text>

                    <Text style={{ color: NAVY, fontWeight: "900", fontSize: 14, marginTop: 5 }}>
                      {order.seller_momo_name || "Seller"}
                    </Text>

                    <Text style={{ color: "#16834A", fontSize: 18, fontWeight: "900", marginTop: 8 }}>
                      {formatPrice(order.total_amount || order.subtotal)}
                    </Text>

                    <View style={{ backgroundColor: "#F4F6FA", borderRadius: 10, padding: 12, marginTop: 10 }}>
                      <Text style={{ color: "#758096", fontSize: 11 }}>Seller MoMo number</Text>
                      <Text style={{ color: NAVY, fontWeight: "900", fontSize: 17, marginTop: 4 }}>
                        {order.seller_momo_number}
                      </Text>

                      <TouchableOpacity
                        onPress={() =>
                          void copyLiveMomoNumber(
                            String(order.seller_id),
                            String(order.seller_momo_number)
                          )
                        }
                        style={{ backgroundColor: NAVY, padding: 10, borderRadius: 9, marginTop: 9, alignItems: "center" }}
                      >
                        <Text style={{ color: GOLD, fontWeight: "900", fontSize: 11 }}>
                          COPY MOMO NUMBER
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {alreadyDeclared ? (
                      <View style={{ backgroundColor: "#EAF7EF", borderRadius: 10, padding: 12, marginTop: 12 }}>
                        <Text style={{ color: "#16834A", fontWeight: "900", textAlign: "center", fontSize: 12 }}>
                          {order.payment_status === "seller_confirmed"
                            ? "Payment confirmed by seller"
                            : "Payment submitted — waiting for seller"}
                        </Text>
                      </View>
                    ) : (
                      <>
                        <Text style={{ color: NAVY, fontWeight: "800", fontSize: 11, marginTop: 13, marginBottom: 6 }}>
                          MoMo transaction reference
                        </Text>

                        <TextInput
                          value={transactionReferences[order.id] || ""}
                          onChangeText={(value) =>
                            setTransactionReferences((previous) => ({
                              ...previous,
                              [order.id]: value,
                            }))
                          }
                          placeholder="Enter transaction reference"
                          placeholderTextColor="#758096"
                          autoCapitalize="characters"
                          style={{
                            backgroundColor: "#F4F6FA",
                            borderWidth: 1,
                            borderColor: "#E5E9F0",
                            borderRadius: 10,
                            padding: 12,
                            color: NAVY,
                          }}
                        />

                        <TouchableOpacity
                          disabled={!!declaringOrder}
                          onPress={() => void declareLivePayment(order)}
                          style={{
                            backgroundColor: NAVY,
                            borderRadius: 11,
                            padding: 14,
                            alignItems: "center",
                            marginTop: 10,
                            opacity: declaringOrder ? 0.5 : 1,
                          }}
                        >
                          {declaringOrder === order.id ? (
                            <ActivityIndicator color={GOLD} />
                          ) : (
                            <Text style={{ color: GOLD, fontWeight: "900" }}>
                              I HAVE PAID
                            </Text>
                          )}
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                );
              })}

              <View style={{ backgroundColor: "#FFF9ED", padding: 13, borderRadius: 12, marginBottom: 12 }}>
                <Text style={{ color: NAVY, fontWeight: "900", fontSize: 12 }}>
                  What happens next?
                </Text>
                <Text style={{ color: "#172033", fontSize: 11, lineHeight: 18, marginTop: 6 }}>
                  The seller and Nasara Admin receive your payment declaration. The seller must confirm receipt before preparing your order.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setOrdersCreated(false)}
                style={{ backgroundColor: GOLD, padding: 15, borderRadius: 12, alignItems: "center", marginBottom: 14 }}
              >
                <Text style={{ color: NAVY, fontWeight: "900" }}>
                  RETURN TO LIVE SHOPPING
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      )}
    </View>
  );
}