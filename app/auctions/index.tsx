import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { supabase } from "../../lib/supabase";

export default function AuctionsScreen() {
  const router = useRouter();

  const [auctions, setAuctions] = useState<any[]>([]);
  const [wonAuctions, setWonAuctions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // ==================================================
  // LOAD LIVE AUCTIONS AND THE SIGNED-IN USER'S WINS
  // ==================================================

  const loadAuctions = useCallback(async () => {
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      // 1. Load active auctions.
      const { data: liveData, error: liveError } = await supabase
        .from("auctions")
        .select("*")
        .eq("status", "live")
        .gt("ends_at", new Date().toISOString())
        .order("created_at", { ascending: false });

      if (liveError) throw liveError;

      setAuctions(liveData || []);

      // 2. Load auctions won by this user.
      if (user) {
        const { data: wonData, error: wonError } = await supabase
          .from("auctions")
          .select("*")
          .eq("winner_id", user.id)
          .eq("status", "ended")
          .order("created_at", { ascending: false });

        if (wonError) throw wonError;

        setWonAuctions(wonData || []);
      } else {
        setWonAuctions([]);
      }
    } catch (error: any) {
      console.log("Auction loading error:", error?.message || error);
    }
  }, []);

  // ==================================================
  // INITIAL LOAD + AUTHENTICATION CHANGES
  // ==================================================

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      setLoading(true);
      await loadAuctions();
      if (mounted) setLoading(false);
    };

    initialize();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      if (mounted) {
        loadAuctions();
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadAuctions]);

  // ==================================================
  // REFRESH
  // ==================================================

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadAuctions();
    setRefreshing(false);
  };

  // ==================================================
  // LOADING
  // ==================================================

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ActivityIndicator size="large" color="#D9AD55" />
        <Text style={{ marginTop: 10, color: "#758096" }}>
          Loading auctions...
        </Text>
      </View>
    );
  }

  // ==================================================
  // SCREEN
  // ==================================================

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#F4F6FA" }}
      contentContainerStyle={{ padding: 18, paddingBottom: 40 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
        />
      }
    >
      {/* MY AUCTION WINS */}

      <View style={{ marginBottom: 25 }}>
        <Text
          style={{
            fontSize: 21,
            fontWeight: "900",
            color: "#101D38",
          }}
        >
          🏆 My Auction Wins
        </Text>

        <Text
          style={{
            fontSize: 12,
            color: "#758096",
            marginTop: 5,
          }}
        >
          Auctions you have won. Your wins remain available after signing
          out and signing in again.
        </Text>

        {wonAuctions.length === 0 ? (
          <View
            style={{
              backgroundColor: "#FFFFFF",
              padding: 16,
              borderRadius: 12,
              marginTop: 12,
              borderWidth: 1,
              borderColor: "#E5E9F0",
            }}
          >
            <Text style={{ color: "#758096", fontSize: 13 }}>
              You have no accepted auction wins yet.
            </Text>
          </View>
        ) : (
          wonAuctions.map((item) => (
            <TouchableOpacity
              key={String(item.id)}
              onPress={() => router.push(`/auctions/${item.id}`)}
              activeOpacity={0.85}
              style={{
                backgroundColor: "#FFFFFF",
                padding: 16,
                marginTop: 12,
                borderRadius: 13,
                borderWidth: 1,
                borderColor: "#D9AD55",
              }}
            >
              <Text
                style={{
                  color: "#16834A",
                  fontSize: 11,
                  fontWeight: "900",
                }}
              >
                🏆 AUCTION WON
              </Text>

              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "900",
                  color: "#101D38",
                  marginTop: 7,
                }}
              >
                {item.title}
              </Text>

              <Text
                style={{
                  color: "#16834A",
                  fontWeight: "900",
                  marginTop: 7,
                }}
              >
                Winning Price: GH₵{" "}
                {Number(item.final_price || 0).toFixed(2)}
              </Text>

              <Text
                style={{
                  color: "#758096",
                  fontSize: 12,
                  marginTop: 9,
                }}
              >
                Tap to view your auction and continue to checkout →
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* LIVE AUCTIONS */}

      <View>
        <Text
          style={{
            fontSize: 21,
            fontWeight: "900",
            color: "#101D38",
          }}
        >
          🔨 Live Auctions
        </Text>

        <Text
          style={{
            fontSize: 12,
            color: "#758096",
            marginTop: 5,
          }}
        >
          Discover items and place your bids.
        </Text>

        {auctions.length === 0 ? (
          <Text style={{ marginTop: 20, color: "gray" }}>
            No auctions live right now.
          </Text>
        ) : (
          auctions.map((item) => (
            <TouchableOpacity
              key={String(item.id)}
              onPress={() => router.push(`/auctions/${item.id}`)}
              activeOpacity={0.85}
              style={{
                padding: 16,
                marginTop: 12,
                backgroundColor: "#FFFFFF",
                borderWidth: 1,
                borderColor: "#E5E9F0",
                borderRadius: 12,
              }}
            >
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "900",
                  color: "#101D38",
                }}
              >
                {item.title}
              </Text>

              <Text style={{ marginTop: 7, color: "#758096" }}>
                Starting Price: GH₵{" "}
                {Number(item.starting_price || 0).toFixed(2)}
              </Text>

              <Text
                style={{
                  marginTop: 9,
                  color: "#D9AD55",
                  fontWeight: "900",
                }}
              >
                Tap to Join ▶️
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>
    </ScrollView>
  );
}