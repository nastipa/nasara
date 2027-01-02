import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../lib/supabase";

/* ================= TYPES ================= */

type AuctionRoom = {
  id: string;
  title: string;
  seller_id: string;
  status: string;
  starting_price?: number;
  highest_bid?: number | null;
  highest_bidder?: string | null;
  duration_minutes?: number;
  created_at?: string;
  ends_at?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  winner_id?: string | null;
  final_price?: number | null;
};

type Bid = {
  id: string;
  auction_id: string;
  bidder_id: string;
  bidder_name?: string;
  bid_amount: number;
  status: "pending" | "accepted" | "rejected";
  commission?: number;
  created_at?: string;
};

/* ================= MAIN SCREEN ================= */

export default function AuctionRoomScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();

  const [room, setRoom] = useState<AuctionRoom | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [bidAmount, setBidAmount] = useState("");
  const [userId, setUserId] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [processingBid, setProcessingBid] = useState(false);

  const expiryInProgress = useRef(false);

  /* ================= MESSAGE HELPER ================= */

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  /* ================= AUCTION EXPIRY ================= */

  const getAuctionEndTime = (auction: AuctionRoom) => {
    if (auction.ends_at) {
      return new Date(auction.ends_at).getTime();
    }

    if (auction.created_at && auction.duration_minutes) {
      return (
        new Date(auction.created_at).getTime() +
        Number(auction.duration_minutes) * 60 * 1000
      );
    }

    return 0;
  };

  /* ================= VIDEO ================= */

  const videoSource = room?.video_url
    ? { uri: room.video_url }
    : { uri: "" };

  const player = useVideoPlayer(videoSource);

  /* ================= LOAD USER ================= */

  useEffect(() => {
    const loadUser = async () => {
      const { data } = await supabase.auth.getUser();

      if (data.user) {
        setUserId(data.user.id);
      }
    };

    loadUser();
  }, []);

  /* ================= LOAD BIDS + BIDDER NAMES ================= */

const loadBids = useCallback(async () => {
  if (!id || typeof id !== "string") return;

  const { data, error } = await (supabase as any)
    .from("auction_bids")
    .select("*")
    .eq("auction_id", id)
    .order("bid_amount", { ascending: false })
    .order("created_at", { ascending: true });

  if (error) {
    console.log("Auction bids error:", error.message);
    return;
  }

  const bidRows = data || [];

  // Collect unique bidder IDs
  const bidderIds = [
    ...new Set(
      bidRows
        .map((bid: any) => bid.bidder_id)
        .filter(Boolean)
    ),
  ];

  let profileMap: Record<string, string> = {};

  // Fetch only the public display-name fields
  if (bidderIds.length > 0) {
    const { data: profiles, error: profileError } =
      await (supabase as any)
        .from("profiles")
        .select("id, full_name, username")
        .in("id", bidderIds);

    if (profileError) {
      console.log(
        "Bidder profile lookup error:",
        profileError.message
      );
    }

    (profiles || []).forEach((profile: any) => {
      profileMap[profile.id] =
        profile.full_name?.trim() ||
        profile.username?.trim() ||
        "Nasara buyer";
    });
  }

  const bidsWithNames: Bid[] = bidRows.map((bid: any) => ({
    ...bid,
    bidder_name:
      profileMap[bid.bidder_id] || "Nasara buyer",
  }));

  setBids(bidsWithNames);
}, [id]);

  /* ================= EXPIRE AUCTION ================= */

  const expireAuction = useCallback(async (auctionId: string) => {
    if (expiryInProgress.current) return;

    expiryInProgress.current = true;

    try {
      // This stops bidding but does NOT automatically select a winner.
      const { data, error } = await (supabase as any).rpc(
        "nasara_finalize_auction",
        {
          p_auction_id: auctionId,
        }
      );

      if (error) throw error;

      const newStatus = data?.status;

      setTimeLeft(0);

      if (
        newStatus === "awaiting_seller_decision" ||
        newStatus === "ended"
      ) {
        setRoom((previous) =>
          previous
            ? {
                ...previous,
                status: newStatus,
              }
            : previous
        );
      }

      await loadBids();
    } catch (error: any) {
      console.log("Auction expiry error:", error?.message);
    } finally {
      expiryInProgress.current = false;
    }
  }, [loadBids]);

  /* ================= LOAD ROOM ================= */

  const loadRoom = useCallback(async () => {
    if (!id || typeof id !== "string") return;

    const { data, error } = await (supabase as any)
      .from("auctions")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      console.log("Auction room error:", error?.message);
      return;
    }

    const auction = data as AuctionRoom;

    setRoom(auction);

    if (auction.status !== "live") {
      setTimeLeft(0);
      return;
    }

    const endTime = getAuctionEndTime(auction);

    const remaining = Math.max(
      0,
      Math.ceil((endTime - Date.now()) / 1000)
    );

    setTimeLeft(remaining);

    if (!endTime || remaining <= 0) {
      await expireAuction(auction.id);
    }
  }, [id, expireAuction]);

  /* ================= COUNTDOWN ================= */

  useEffect(() => {
    if (!room || room.status !== "live") return;

    const updateCountdown = () => {
      const endTime = getAuctionEndTime(room);

      const remaining = Math.max(
        0,
        Math.ceil((endTime - Date.now()) / 1000)
      );

      setTimeLeft(remaining);

      if (remaining <= 0) {
        expireAuction(room.id);
      }
    };

    updateCountdown();

    const timer = setInterval(updateCountdown, 1000);

    return () => clearInterval(timer);
  }, [
    room?.id,
    room?.status,
    room?.ends_at,
    room?.created_at,
    room?.duration_minutes,
    expireAuction,
  ]);

  /* ================= INITIAL LOAD + REALTIME ================= */

useEffect(() => {
  if (!id || typeof id !== "string") return;

  let mounted = true;

  const refreshAuctionData = async () => {
    if (!mounted) return;

    await Promise.all([
      loadRoom(),
      loadBids(),
    ]);
  };

  // Initial load
  void refreshAuctionData();

  const channel = supabase
    .channel(`auction-viewer-${id}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "auction_bids",
        filter: `auction_id=eq.${id}`,
      },
      (payload) => {
        if (!mounted) return;

        console.log(
          "Auction bid Realtime event:",
          payload.eventType
        );

        // Reload bids and bidder names
        void loadBids();

        // Also refresh the auction's highest-bid information
        void loadRoom();
      }
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "auctions",
        filter: `id=eq.${id}`,
      },
      () => {
        if (!mounted) return;

        void loadRoom();
        void loadBids();
      }
    )
    .subscribe((status, error) => {
      console.log("Viewer auction Realtime:", status);

      if (error) {
        console.log(
          "Viewer auction Realtime error:",
          error
        );
      }

      if (status === "SUBSCRIBED" && mounted) {
        void refreshAuctionData();
      }
    });

  return () => {
    mounted = false;
    void supabase.removeChannel(channel);
  };
}, [id, loadRoom, loadBids]);

  /* ================= BID INFORMATION ================= */

  const pendingBids = bids
    .filter((bid) => bid.status === "pending")
    .sort((a, b) => {
      if (Number(b.bid_amount) !== Number(a.bid_amount)) {
        return Number(b.bid_amount) - Number(a.bid_amount);
      }

      return 0;
    });

  const highestPendingBid = pendingBids[0] || null;

  const validBids = bids.filter(
    (bid) => bid.status === "pending" || bid.status === "accepted"
  );

  const highestBid =
    validBids.length > 0
      ? Math.max(...validBids.map((bid) => Number(bid.bid_amount)))
      : Number(room?.highest_bid || room?.starting_price || 0);

  const isBidAccepted = bids.some(
    (bid) => bid.status === "accepted"
  );

  const isSeller = room?.seller_id === userId;

  const isActive =
    !!room &&
    room.status === "live" &&
    getAuctionEndTime(room) > Date.now();

  const canSellerDecide =
    !!room &&
    isSeller &&
    (room.status === "live" ||
      room.status === "awaiting_seller_decision");

      /* ================= AUCTION DECISION NOTIFICATION ================= */

const sendAuctionDecisionNotification = async (
  decision: "accepted" | "declined"
) => {
  if (!room) return;

  try {
    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!session?.access_token) {
      throw new Error("Authentication token unavailable.");
    }

    const response = await fetch(
      "https://nasara-upload-server.onrender.com/auctions/decision",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          auction_id: room.id,
          decision,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(
        result?.error || "Auction notification request failed."
      );
    }

    console.log("AUCTION DECISION NOTIFICATIONS:", result);
  } catch (notificationError: any) {
    console.error(
      "Auction decision succeeded, but notifications failed:",
      notificationError?.message || notificationError
    );
  }
};

  /* ================= PLACE BID ================= */

  const placeBid = async () => {
    if (!room || !userId) {
      showAlert("Login Required", "Please sign in to place a bid.");
      return;
    }

    if (!isActive) {
      showAlert(
        "Bidding Closed",
        "This auction is no longer accepting bids."
      );
      return;
    }

    if (isBidAccepted) {
      showAlert(
        "Auction Completed",
        "A winning bid has already been accepted."
      );
      return;
    }

    if (isSeller) {
      showAlert(
        "Not Allowed",
        "You cannot bid on your own auction."
      );
      return;
    }

    const numericAmount = Number(bidAmount);
    const minimumBid = highestBid + 10;

    if (
      !Number.isFinite(numericAmount) ||
      numericAmount < minimumBid
    ) {
      showAlert(
        "Bid Too Low",
        `Minimum bid is GH₵ ${minimumBid}.`
      );
      return;
    }

    setProcessingBid(true);

    try {
      // Verify the latest auction state.
      const { data: currentAuction, error: checkError } =
        await (supabase as any)
          .from("auctions")
          .select("status, ends_at, created_at, duration_minutes")
          .eq("id", room.id)
          .single();

      if (checkError || !currentAuction) {
        throw new Error("Could not verify auction status.");
      }

      const currentEndTime = getAuctionEndTime(
        currentAuction as AuctionRoom
      );

      if (
        currentAuction.status !== "live" ||
        !currentEndTime ||
        currentEndTime <= Date.now()
      ) {
        await expireAuction(room.id);

        showAlert(
          "Bidding Closed",
          "The auction countdown has expired. No more bids are allowed."
        );

        return;
      }

      const { error } = await (supabase as any).rpc(
        "nasara_place_auction_bid",
        {
          p_auction_id: room.id,
          p_bid_amount: numericAmount,
        }
      );

     if (error) throw error;

// Notify the seller about the new bid.
// Notification failure must not undo the successful bid.
try {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) throw sessionError;

  if (!session?.access_token) {
    throw new Error("Authentication token unavailable.");
  }

  // Retrieve the newly placed bid belonging to this user.
  const { data: newBid, error: bidLookupError } = await (supabase as any)
    .from("auction_bids")
    .select("id")
    .eq("auction_id", room.id)
    .eq("bidder_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (bidLookupError) throw bidLookupError;

  if (!newBid?.id) {
    throw new Error("Could not find the newly placed bid.");
  }

  const response = await fetch(
    "https://nasara-upload-server.onrender.com/auctions/bid-placed",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        bid_id: newBid.id,
      }),
    }
  );

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result?.error || "Bid notification request failed."
    );
  }

  console.log("NEW BID NOTIFICATION:", result);
} catch (notificationError: any) {
  console.error(
    "Bid placed, but seller notification failed:",
    notificationError?.message || notificationError
  );
}

setBidAmount("");

      await loadBids();
      await loadRoom();

      showAlert(
        "Bid Submitted",
        "Your bid has been placed successfully."
      );
    } catch (error: any) {
      showAlert(
        "Bid Failed",
        error?.message || "Could not submit your bid."
      );
    } finally {
      setProcessingBid(false);
    }
  };

  /* ================= ACCEPT HIGHEST BID ================= */

  const acceptBid = async (bidId: string) => {
    if (!room || processingBid) return;

    if (!isSeller) {
      showAlert(
        "Not Allowed",
        "Only the seller can accept a bid."
      );
      return;
    }

    if (!canSellerDecide) {
      showAlert(
        "Auction Closed",
        "This auction has already received a final decision."
      );
      return;
    }

    if (isBidAccepted) {
      showAlert(
        "Auction Completed",
        "A winning bid has already been accepted."
      );
      return;
    }

    setProcessingBid(true);

    try {
      const { data, error } = await (supabase as any).rpc(
        "nasara_accept_auction_winning_bid",
        {
          p_auction_id: room.id,
          p_bid_id: bidId,
        }
      );

      if (error) throw error;

      if (!data?.success) {
        throw new Error(
          "The winning bid could not be accepted."
        );
      }
// Notify the winning bidder and other rejected bidders.
// Notification failure does not affect the accepted bid.
await sendAuctionDecisionNotification("accepted");
      setTimeLeft(0);

      setRoom((previous) =>
        previous
          ? {
              ...previous,
              status: "ended",
              winner_id: data.winner_id,
              highest_bidder: data.winner_id,
              highest_bid: data.final_price,
              final_price: data.final_price,
            }
          : previous
      );

      await loadBids();
      await loadRoom();

      showAlert(
        "Bid Accepted! 🎉",
        `Winning bid: GH₵ ${Number(data.final_price).toFixed(2)}\n\nThe winner can now proceed to checkout through Nasara.`
      );
    } catch (error: any) {
      console.log("Accept bid error:", error);

      showAlert(
        "Acceptance Failed",
        error?.message || "Could not accept this bid."
      );

      await loadBids();
      await loadRoom();
    } finally {
      setProcessingBid(false);
    }
  };

  /* ================= DECLINE AUCTION ================= */

  const declineBid = async () => {
    if (!room || processingBid) return;

    if (!isSeller || !canSellerDecide) {
      showAlert(
        "Not Allowed",
        "Only the seller can make this decision."
      );
      return;
    }

    if (!highestPendingBid) {
      showAlert(
        "No Pending Bids",
        "There are no pending bids to decline."
      );
      return;
    }

    const performDecline = async () => {
      setProcessingBid(true);

      try {
        const { data, error } = await (supabase as any).rpc(
          "nasara_decline_auction_bid",
          {
            p_auction_id: room.id,
          }
        );

        if (error) throw error;

        if (!data?.success) {
          throw new Error("Could not decline this auction.");
        }
        // Notify all bidders that the auction ended without a winner.
await sendAuctionDecisionNotification("declined")

        setTimeLeft(0);

        setRoom((previous) =>
          previous
            ? {
                ...previous,
                status: "ended",
                winner_id: null,
                final_price: null,
              }
            : previous
        );

        await loadBids();
        await loadRoom();

        showAlert(
          "Auction Closed",
          "You declined the pending bids. This auction has ended without a winner."
        );
      } catch (error: any) {
        console.log("Decline auction error:", error);

        showAlert(
          "Decline Failed",
          error?.message || "Could not decline this auction."
        );

        await loadBids();
        await loadRoom();
      } finally {
        setProcessingBid(false);
      }
    };

    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (window.confirm(
        "Are you sure you want to decline the pending bids and close this auction without a winner?"
      )) {
        await performDecline();
      }

      return;
    }

    Alert.alert(
      "Decline Auction?",
      "This will reject the pending bids and close the auction without a winner.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Decline Auction",
          style: "destructive",
          onPress: performDecline,
        },
      ]
    );
  };

  /* ================= ADD WON AUCTION TO CART ================= */

  const addWonAuctionToCart = async () => {
    if (!room || !userId) {
      showAlert("Login Required", "Please sign in.");
      return;
    }

    if (
      room.status !== "ended" ||
      room.winner_id !== userId
    ) {
      showAlert(
        "Not Eligible",
        "Only the winning bidder can purchase this auction."
      );
      return;
    }

    if (processingBid) return;

    setProcessingBid(true);

    try {
      const { data: productId, error } = await (supabase as any).rpc(
        "nasara_convert_won_auction_to_product",
        {
          p_auction_id: room.id,
        }
      );

      if (error) throw error;

      if (!productId) {
        throw new Error(
          "Could not create the marketplace product for this auction."
        );
      }

      const storageKey = "NASARA_MARKETPLACE_CART";

      const savedCart = await AsyncStorage.getItem(storageKey);
      const cart = savedCart ? JSON.parse(savedCart) : [];

      if (!Array.isArray(cart)) {
        throw new Error("Your shopping cart data is invalid.");
      }

      const productCartId = String(productId);

      const alreadyAdded = cart.some(
        (item: any) => String(item.id) === productCartId
      );

      if (alreadyAdded) {
        showAlert(
          "Already Added",
          "Your won auction is already in the shopping cart."
        );

        router.push("/cart");
        return;
      }

      const auctionProduct = {
        id: productCartId,
        title: room.title,
        price: Number(room.final_price),
        quantity: 1,
        stock: 1,
        image_url: room.image_url || null,
        seller_id: room.seller_id,
        category: "Auction Win",
      };

      if (
        !Number.isFinite(auctionProduct.price) ||
        auctionProduct.price <= 0
      ) {
        throw new Error("The auction final price is invalid.");
      }

      cart.push(auctionProduct);

      await AsyncStorage.setItem(
        storageKey,
        JSON.stringify(cart)
      );

      showAlert(
        "Added to Cart! 🛒",
        `${room.title} has been added to your marketplace cart at GH₵ ${auctionProduct.price.toFixed(2)}.`
      );

      router.push("/cart");
    } catch (error: any) {
      console.log("Auction conversion/cart error:", error);

      showAlert(
        "Cart Error",
        error?.message ||
          "Could not add your won auction to the shopping cart."
      );
    } finally {
      setProcessingBid(false);
    }
  };

  /* ================= LOADING ================= */

  if (!room) {
    return (
      <View style={{ flex: 1, padding: 30, justifyContent: "center" }}>
        <Text>Loading Auction...</Text>
      </View>
    );
  }

  /* ================= DISPLAY ================= */

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  const awaitingDecision =
    room.status === "awaiting_seller_decision";

  return (
    <>
      <Stack.Screen options={{ title: room.title || "Auction" }} />

      <ScrollView
        style={{ flex: 1, backgroundColor: "white" }}
        contentContainerStyle={{ padding: 20, paddingBottom: 60 }}
      >
        <Text style={{ fontSize: 22, fontWeight: "bold" }}>
          🔨 {room.title}
        </Text>

        <Text
          style={{
            marginTop: 10,
            fontWeight: "bold",
            fontSize: 16,
            color: "#16a34a",
          }}
        >
          🏁 Starting Price: GH₵ {Number(room.starting_price || 0)}
        </Text>

        {isActive ? (
          <Text
            style={{
              marginTop: 6,
              color: "red",
              fontWeight: "bold",
            }}
          >
            ⏳ {minutes}:{seconds < 10 ? `0${seconds}` : seconds}
          </Text>
        ) : awaitingDecision ? (
          <View
            style={{
              marginTop: 12,
              padding: 12,
              backgroundColor: "#FFF7ED",
              borderRadius: 10,
              borderWidth: 1,
              borderColor: "#FDBA74",
            }}
          >
            <Text style={{ color: "#9A3412", fontWeight: "bold" }}>
              ⏳ Bidding Closed — Awaiting Seller Decision
            </Text>

            <Text style={{ color: "#9A3412", marginTop: 5 }}>
              No more bids can be placed. The seller can still accept or decline the highest bid.
            </Text>
          </View>
        ) : room.status === "ended" ? (
          <Text
            style={{
              marginTop: 8,
              color: "#D94B4B",
              fontWeight: "bold",
            }}
          >
            ⛔ Auction Ended
          </Text>
        ) : (
          <Text
            style={{
              marginTop: 8,
              color: "#D97706",
              fontWeight: "bold",
            }}
          >
            ⏳ Closing bidding...
          </Text>
        )}

        {room.image_url && (
          <Image
            source={{ uri: room.image_url }}
            style={{
              width: "100%",
              height: 250,
              borderRadius: 12,
              marginTop: 15,
            }}
            resizeMode="cover"
          />
        )}

        {room.video_url ? (
          <VideoView
            player={player}
            style={{
              width: "100%",
              height: 250,
              borderRadius: 12,
              marginTop: 15,
            }}
            allowsFullscreen
          />
        ) : null}

        <Text style={{ marginTop: 10, fontWeight: "bold" }}>
          Highest Bid: GH₵ {highestBid}
        </Text>

        <Text style={{ marginTop: 5, color: "#555" }}>
          Next minimum bid: GH₵ {highestBid + 10}
        </Text>

        {!isSeller && isActive && !isBidAccepted && (
          <View style={{ marginTop: 20 }}>
            <TextInput
              value={bidAmount}
              onChangeText={setBidAmount}
              keyboardType="numeric"
              placeholder={`Enter amount (min GH₵ ${highestBid + 10})`}
              editable={!processingBid}
              style={{
                borderWidth: 1,
                borderColor: "#ddd",
                padding: 12,
                borderRadius: 10,
              }}
            />

            <TouchableOpacity
              onPress={placeBid}
              disabled={processingBid}
              style={{
                backgroundColor: processingBid ? "#777" : "black",
                padding: 14,
                borderRadius: 10,
                marginTop: 10,
              }}
            >
              <Text style={{ color: "white", textAlign: "center" }}>
                {processingBid ? "Processing..." : "Place Bid"}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ================= WINNER AUCTION CHECKOUT ================= */}

        {room.status === "ended" &&
          room.winner_id === userId &&
          isBidAccepted && (
            <View
              style={{
                backgroundColor: "#F0FDF4",
                borderWidth: 1,
                borderColor: "#86EFAC",
                borderRadius: 14,
                padding: 16,
                marginTop: 20,
              }}
            >
              <Text
                style={{
                  color: "#166534",
                  fontSize: 16,
                  fontWeight: "900",
                }}
              >
                🏆 Congratulations! You won!
              </Text>

              <Text
                style={{
                  color: "#166534",
                  marginTop: 8,
                  fontSize: 14,
                }}
              >
                Winning price: GH₵{" "}
                {Number(room.final_price || 0).toFixed(2)}
              </Text>

              <TouchableOpacity
                onPress={addWonAuctionToCart}
                disabled={processingBid}
                style={{
                  backgroundColor: "#16834A",
                  padding: 15,
                  borderRadius: 10,
                  marginTop: 14,
                }}
              >
                <Text
                  style={{
                    color: "white",
                    textAlign: "center",
                    fontWeight: "900",
                    fontSize: 14,
                  }}
                >
                  🛒 ADD AUCTION TO CART
                </Text>
              </TouchableOpacity>
            </View>
          )}

        {/* ================= LIVE BIDS ================= */}

        <Text style={{ marginTop: 25, fontWeight: "bold" }}>
          {awaitingDecision ? "Final Bids" : "Live Bids"}
        </Text>

        {bids.length === 0 ? (
          <Text style={{ color: "#777", marginTop: 12 }}>
            No bids have been placed yet.
          </Text>
        ) : (
          <FlatList
            data={bids}
            keyExtractor={(bid) => bid.id}
            scrollEnabled={false}
            renderItem={({ item }) => {
              const isHighestPending =
                highestPendingBid?.id === item.id;

              return (
                <View
                  style={{
                    padding: 14,
                    borderWidth: 2,
                    borderColor: isHighestPending ? "gold" : "#eee",
                    borderRadius: 12,
                    marginBottom: 10,
                    backgroundColor: isHighestPending
                      ? "#fff8dc"
                      : "white",
                  }}
                >
                  <Text
  style={{
    fontWeight: "bold",
    fontSize: 15,
  }}
>
  {item.bidder_name || "Nasara buyer"}
</Text>

<Text
  style={{
    fontWeight: "900",
    fontSize: 17,
    marginTop: 5,
  }}
>
  GH₵ {Number(item.bid_amount).toFixed(2)}
</Text>

                  {isHighestPending && (
                    <Text
                      style={{
                        color: "green",
                        fontWeight: "bold",
                      }}
                    >
                      🏆 Leading
                    </Text>
                  )}

                  <Text
                    style={{
                      marginTop: 5,
                      fontWeight: "bold",
                      color:
                        item.status === "accepted"
                          ? "green"
                          : item.status === "rejected"
                          ? "#dc2626"
                          : "#d97706",
                    }}
                  >
                    {item.status === "accepted"
                      ? "🏆 ACCEPTED — WINNER"
                      : item.status === "rejected"
                      ? "❌ REJECTED"
                      : "⏳ PENDING"}
                  </Text>

                  {/* SELLER DECISION BUTTONS */}

                  {isSeller &&
                    isHighestPending &&
                    item.status === "pending" &&
                    canSellerDecide && (
                      <View style={{ marginTop: 10 }}>
                        <TouchableOpacity
                          onPress={() => acceptBid(item.id)}
                          disabled={processingBid}
                          style={{
                            backgroundColor: processingBid
                              ? "#777"
                              : "#16834A",
                            padding: 12,
                            borderRadius: 8,
                          }}
                        >
                          <Text
                            style={{
                              color: "white",
                              textAlign: "center",
                              fontWeight: "bold",
                            }}
                          >
                            {processingBid
                              ? "Processing..."
                              : "🏆 Accept Highest Bid"}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={declineBid}
                          disabled={processingBid}
                          style={{
                            backgroundColor: processingBid
                              ? "#777"
                              : "#DC2626",
                            padding: 12,
                            borderRadius: 8,
                            marginTop: 8,
                          }}
                        >
                          <Text
                            style={{
                              color: "white",
                              textAlign: "center",
                              fontWeight: "bold",
                            }}
                          >
                            ❌ Decline Auction
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                </View>
              );
            }}
          />
        )}

        <TouchableOpacity
          onPress={() => router.replace("/auctions")}
          style={{
            marginTop: 20,
            padding: 12,
            borderWidth: 1,
            borderColor: "#ddd",
            borderRadius: 10,
          }}
        >
          <Text style={{ textAlign: "center" }}>
            Back to Live Auctions
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </>
  );
}