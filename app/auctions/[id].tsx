import AsyncStorage from "@react-native-async-storage/async-storage";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { VideoView, useVideoPlayer } from "expo-video";
import { useCallback, useEffect, useState } from "react";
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
  bid_amount: number;
  status: "pending" | "accepted" | "rejected";
  commission?: number;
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
  const [auctionEnded, setAuctionEnded] = useState(false);
  const [processingBid, setProcessingBid] = useState(false);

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

    // Backward compatibility for older auctions.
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

  /* ================= LOAD BIDS ================= */

  const loadBids = useCallback(async () => {
    if (!id || typeof id !== "string") return;

    const { data, error } = await supabase
      .from("auction_bids")
      .select("*")
      .eq("auction_id", id)
      .order("bid_amount", { ascending: false });

    if (error) {
      console.log("Auction bids error:", error.message);
      return;
    }

    if (data) {
      setBids(data as Bid[]);
    }
  }, [id]);

  /* ================= EXPIRE AUCTION ================= */

  const expireAuction = useCallback(async (auctionId: string) => {
    const { error } = await (supabase as any)
      .from("auctions")
      .update({ status: "ended" })
      .eq("id", auctionId)
      .eq("status", "live");

    if (error) {
      console.log("Auction expiry update error:", error.message);
    }

    setAuctionEnded(true);

    setRoom((previous) =>
      previous
        ? { ...previous, status: "ended" }
        : previous
    );
  }, []);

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
    const endTime = getAuctionEndTime(auction);
    const remaining = Math.max(
      0,
      Math.ceil((endTime - Date.now()) / 1000)
    );

    setRoom(auction);

    if (auction.status !== "live") {
      setAuctionEnded(true);
      setTimeLeft(0);
      return;
    }

    if (!endTime || remaining <= 0) {
      await expireAuction(auction.id);
      setTimeLeft(0);
      return;
    }

    setAuctionEnded(false);
    setTimeLeft(remaining);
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

    loadRoom();
    loadBids();

    const channel = supabase
      .channel(`auction-${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "auction_bids",
          filter: `auction_id=eq.${id}`,
        },
        () => {
          loadBids();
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
          loadRoom();
          loadBids();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, loadRoom, loadBids]);

  /* ================= BID INFORMATION ================= */

  const highestBid =
    bids.length > 0
      ? Number(bids[0].bid_amount)
      : Number(room?.starting_price || 0);

  const isBidAccepted = bids.some(
    (bid) => bid.status === "accepted"
  );

  const isSeller = room?.seller_id === userId;

  const isActive =
    !!room &&
    room.status === "live" &&
    !auctionEnded &&
    getAuctionEndTime(room) > Date.now();

  /* ================= PLACE BID ================= */

  const placeBid = async () => {
    if (!room || !userId) {
      showAlert("Login Required", "Please sign in to place a bid.");
      return;
    }

    if (!isActive) {
      showAlert("Auction Ended", "This auction is no longer accepting bids.");
      return;
    }

    if (isBidAccepted) {
      showAlert("Auction Completed", "A winning bid has already been accepted.");
      return;
    }

    if (isSeller) {
      showAlert("Not Allowed", "You cannot bid on your own auction.");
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
      // Recheck auction status and expiry before inserting.
      const { data: currentAuction, error: checkError } =
        await (supabase as any)
          .from("auctions")
          .select("status, ends_at, created_at, duration_minutes")
          .eq("id", room.id)
          .single();

      if (checkError || !currentAuction) {
        throw new Error("Could not verify auction status.");
      }

      const currentEndTime = getAuctionEndTime(currentAuction);

      if (
        currentAuction.status !== "live" ||
        !currentEndTime ||
        currentEndTime <= Date.now()
      ) {
        await expireAuction(room.id);
        showAlert("Auction Ended", "This auction is no longer accepting bids.");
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

      setBidAmount("");
      await loadBids();

      showAlert("Bid Submitted", "Your bid has been placed successfully.");
    } catch (error: any) {
      showAlert(
        "Bid Failed",
        error?.message || "Could not submit your bid."
      );
    } finally {
      setProcessingBid(false);
    }
  };

  /* ================= ACCEPT BID ================= */

const acceptBid = async (bidId: string) => {
  if (!room || processingBid) return;

  if (!isSeller) {
    showAlert("Not Allowed", "Only the seller can accept a bid.");
    return;
  }

  if (!isActive) {
    showAlert("Auction Ended", "This auction has already ended.");
    return;
  }

  if (isBidAccepted) {
    showAlert("Auction Completed", "A winning bid has already been accepted.");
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
      throw new Error("The winning bid could not be accepted.");
    }

    setAuctionEnded(true);
    setTimeLeft(0);

    setRoom((previous) =>
      previous
        ? {
            ...previous,
            status: "ended",
            winner_id: data.winner_id,
            final_price: data.final_price,
          }
        : previous
    );

    // Reload the actual database records.
    await loadBids();
    await loadRoom();

    showAlert(
      "Bid Accepted! 🎉",
     ` Winning bid: GH₵ ${Number(data.final_price).toFixed(2)}\n\nThe winner can now proceed to checkout through Nasara.`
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

/* ================= ADD WON AUCTION TO CART ================= */

const addWonAuctionToCart = async () => {
  if (!room || !userId) {
    showAlert("Login Required", "Please sign in.");
    return;
  }

  // Only the recorded winner can add this auction.
  if (
    room.status !== "ended" ||
    room.winner_id !== userId ||
    !isBidAccepted
  ) {
    showAlert(
      "Not Eligible",
      "Only the winning bidder can add this auction to cart."
    );
    return;
  }

  try {
    const storageKey = "NASARA_MARKETPLACE_CART";

    const savedCart = await AsyncStorage.getItem(storageKey);
    const cart = savedCart ? JSON.parse(savedCart) : [];

    if (!Array.isArray(cart)) {
      throw new Error("Your shopping cart data is invalid.");
    }

    const auctionCartId = `auction:${room.id}`;

    // Prevent duplicate auction items.
    const alreadyAdded = cart.some(
      (item: any) =>
        item.id === auctionCartId ||
        item.auction_id === room.id
    );

    if (alreadyAdded) {
      showAlert(
        "Already Added",
        "This auction item is already in your cart."
      );

      router.push("/cart");
      return;
    }

    const auctionItem = {
      id: auctionCartId,
      item_type: "auction",
      auction_id: room.id,
      title: room.title,
      price: Number(room.final_price),
      quantity: 1,
      stock: null,
      image_url: room.image_url || null,
      seller_id: room.seller_id,
      category: "Won Auction",
    };

    if (
      !Number.isFinite(auctionItem.price) ||
      auctionItem.price <= 0
    ) {
      throw new Error("The auction final price is invalid.");
    }

    cart.push(auctionItem);

    await AsyncStorage.setItem(
      storageKey,
      JSON.stringify(cart)
    );

    showAlert(
      "Added to Cart! 🛒",
      `${room.title} has been added to your shopping cart.`
    );

    router.push("/cart");
  } catch (error: any) {
    console.log("Auction cart error:", error);

    showAlert(
      "Cart Error",
      error?.message || "Could not add auction to cart."
    );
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
          <Text style={{ marginTop: 6, color: "red", fontWeight: "bold" }}>
            ⏳ {minutes}:{seconds < 10 ? `0${seconds}` : seconds}
          </Text>
        ) : (
          <Text
            style={{
              marginTop: 8,
              color: "#D94B4B",
              fontWeight: "bold",
            }}
          >
            ⛔ Auction Ended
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
        <Text style={{ marginTop: 25, fontWeight: "bold" }}>
          Live Bids
        </Text>

        <FlatList
          data={bids}
          keyExtractor={(bid) => bid.id}
          scrollEnabled={false}
          renderItem={({ item, index }) => (
            <View
              style={{
                padding: 14,
                borderWidth: 2,
                borderColor: index === 0 ? "gold" : "#eee",
                borderRadius: 12,
                marginBottom: 10,
                backgroundColor: index === 0 ? "#fff8dc" : "white",
              }}
            >
              <Text style={{ fontWeight: "bold" }}>
                GH₵ {item.bid_amount}
              </Text>

              {index === 0 && item.status === "pending" && (
                <Text style={{ color: "green", fontWeight: "bold" }}>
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

              {isSeller &&
                index === 0 &&
                item.status === "pending" &&
                isActive && (
                  <TouchableOpacity
                    onPress={() => acceptBid(item.id)}
                    disabled={processingBid}
                    style={{
                      backgroundColor: processingBid ? "#777" : "green",
                      padding: 10,
                      borderRadius: 8,
                      marginTop: 8,
                    }}
                  >
                    <Text style={{ color: "white", textAlign: "center" }}>
                      {processingBid ? "Processing..." : "Accept Highest Bid"}
                    </Text>
                  </TouchableOpacity>
                )}
            </View>
          )}
        />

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