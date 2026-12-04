import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { supabase } from "../../lib/supabase";

// ======================================================
// NASARA FARMER-POWERED AGRICULTURAL MARKET PRICES
// ======================================================

const COLORS = {
  primary: "#176B3A",
  primaryDark: "#104D2A",
  lightGreen: "#EAF5ED",
  background: "#F5F8F5",
  white: "#FFFFFF",
  text: "#17251B",
  muted: "#78847B",
  border: "#E5ECE6",
  gold: "#E5A52B",
  red: "#D94841",
  orange: "#FFF4DB",
  warning: "#FFF0E5",
};

type Region = {
  id: number;
  region_name: string;
};

type Commodity = {
  id: number;
  name: string;
  category: string | null;
  default_unit: string;
};

type Market = {
  id: number;
  market_name: string;
  town: string;
  district: string | null;
  region: string;
  region_id: number | null;
};

type PriceRecord = {
  id: number;
  commodity_id: number;
  market_id: number;
  submitted_by: string;
  price: number | string;
  currency: string;
  unit: string;
  price_type: string;
  observation_date: string;
  notes: string | null;
  status: "published" | "flagged" | "removed";
  created_at?: string;
};

type PriceType = "farm_gate" | "wholesale" | "retail";

const PRICE_TYPES: {
  label: string;
  value: PriceType;
  description: string;
}[] = [
  {
    label: "Farm Gate",
    value: "farm_gate",
    description: "Price directly from the farm",
  },
  {
    label: "Wholesale",
    value: "wholesale",
    description: "Bulk market price",
  },
  {
    label: "Retail",
    value: "retail",
    description: "Price paid by consumers",
  },
];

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


// ======================================================
// HELPERS
// ======================================================

const formatMoney = (amount: number | string) => {
  const value = Number(amount);

  if (!Number.isFinite(value)) return "GH₵0.00";

  return `GH₵${value.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (date: string) => {
  if (!date) return "";

  const parsed = new Date(`${date.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getPriceTypeLabel = (value: string) => {
  if (value === "farm_gate") return "FARM GATE";
  if (value === "wholesale") return "WHOLESALE";
  if (value === "retail") return "RETAIL";

  return value.toUpperCase();
};

const getFreshnessLabel = (date: string) => {
  if (!date) return "Date unavailable";

  const reported = new Date(`${date.slice(0, 10)}T00:00:00`);
  const today = new Date();

  if (Number.isNaN(reported.getTime())) return "";

  const todayDate = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );

  const difference = Math.floor(
    (todayDate.getTime() - reported.getTime()) /
      (1000 * 60 * 60 * 24)
  );

  if (difference < 0) return "Future-dated report";
  if (difference === 0) return "Reported today";
  if (difference === 1) return "Reported yesterday";
  if (difference <= 7) return `${difference} days ago`;
  if (difference <= 30) return `${difference} days old`;

  return "Older report";
};

// ======================================================
// MAIN SCREEN
// ======================================================

export default function FarmMarketPricesScreen() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [regions, setRegions] = useState<Region[]>([]);
  const [commodities, setCommodities] = useState<Commodity[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [prices, setPrices] = useState<PriceRecord[]>([]);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [selectedRegion, setSelectedRegion] = useState<number | null>(null);
  const [selectedCommodity, setSelectedCommodity] = useState<number | null>(null);
  const [selectedMarket, setSelectedMarket] = useState<number | null>(null);

  const [selectedPriceType, setSelectedPriceType] = useState<
    PriceType | "all"
  >("all");

  const [commoditySearch, setCommoditySearch] = useState("");

  // Submission / editing modal
  const [submitVisible, setSubmitVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<number | null>(null);

  const [submitCommodity, setSubmitCommodity] = useState<number | null>(null);
  const [submitRegion, setSubmitRegion] = useState<number | null>(null);
  const [submitMarket, setSubmitMarket] = useState<number | null>(null);

  const [submitPriceType, setSubmitPriceType] =
    useState<PriceType>("farm_gate");

  const [submitPrice, setSubmitPrice] = useState("");
  const [submitUnit, setSubmitUnit] = useState("kg");
  const [submitNotes, setSubmitNotes] = useState("");

  // ======================================================
  // LOAD DATABASE INFORMATION
  // ======================================================

  const loadData = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      setCurrentUserId(user?.id || null);

      const [
        regionsResult,
        commoditiesResult,
        marketsResult,
        pricesResult,
      ] = await Promise.all([
        (supabase as any)
          .from("farm_regions")
          .select("id, region_name")
          .eq("is_active", true)
          .order("region_name"),

        (supabase as any)
          .from("farm_commodities")
          .select("id, name, category, default_unit")
          .eq("is_active", true)
          .order("name"),

        (supabase as any)
          .from("farm_markets")
          .select(
            "id, market_name, town, district, region, region_id"
          )
          .eq("is_active", true)
          .order("market_name"),

        (supabase as any)
          .from("farm_market_prices")
          .select(
            "id, commodity_id, market_id, submitted_by, price, currency, unit, price_type, observation_date, notes, status, created_at"
          )
          .in("status", ["published", "flagged"])
          .order("observation_date", { ascending: false })
          .limit(300),
      ]);

      if (regionsResult.error) {
        throw new Error(`Regions: ${regionsResult.error.message}`);
      }

      if (commoditiesResult.error) {
        throw new Error(`Commodities: ${commoditiesResult.error.message}`);
      }

      if (marketsResult.error) {
        throw new Error(`Markets: ${marketsResult.error.message}`);
      }

      if (pricesResult.error) {
        throw new Error(`Prices: ${pricesResult.error.message}`);
      }

      const regionData = regionsResult.data || [];
      const commodityData = commoditiesResult.data || [];
      const marketData = marketsResult.data || [];
      const priceData = pricesResult.data || [];

      setRegions(regionData);
      setCommodities(commodityData);
      setMarkets(marketData);
      setPrices(priceData);

      setSelectedRegion((previous) =>
        previous && regionData.some((r: Region) => r.id === previous)
          ? previous
          : null
      );

      setSubmitRegion((previous) =>
        previous && regionData.some((r: Region) => r.id === previous)
          ? previous
          : regionData.length > 0
            ? regionData[0].id
            : null
      );

      setSubmitCommodity((previous) =>
        previous && commodityData.some((c: Commodity) => c.id === previous)
          ? previous
          : commodityData.length > 0
            ? commodityData[0].id
            : null
      );
    } catch (error: any) {
      console.log("Market prices loading error:", error);

      Alert.alert(
        "Unable to load market prices",
        error?.message || "Please check your internet connection."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ======================================================
  // REFRESH
  // ======================================================

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
  };

  // ======================================================
  // DERIVED DATA
  // ======================================================

  const availableMarkets = useMemo(() => {
    if (!selectedRegion) return markets;

    const selectedRegionName = regions.find(
      (item) => item.id === selectedRegion
    )?.region_name;

    return markets.filter(
      (market) =>
        market.region_id === selectedRegion ||
        (
          !market.region_id &&
          market.region?.toLowerCase() ===
            selectedRegionName?.toLowerCase()
        )
    );
  }, [markets, regions, selectedRegion]);

  const submitAvailableMarkets = useMemo(() => {
    if (!submitRegion) return [];

    const selectedRegionName = regions.find(
      (item) => item.id === submitRegion
    )?.region_name;

    return markets.filter(
      (market) =>
        market.region_id === submitRegion ||
        (
          !market.region_id &&
          market.region?.toLowerCase() ===
            selectedRegionName?.toLowerCase()
        )
    );
  }, [markets, regions, submitRegion]);

  const filteredCommodities = commodities.filter((item) =>
    item.name
      .toLowerCase()
      .includes(commoditySearch.trim().toLowerCase())
  );

  const filteredPrices = useMemo(() => {
    return prices.filter((price) => {
      if (
        selectedCommodity &&
        price.commodity_id !== selectedCommodity
      ) {
        return false;
      }

      if (
        selectedMarket &&
        price.market_id !== selectedMarket
      ) {
        return false;
      }

      if (
        selectedPriceType !== "all" &&
        price.price_type !== selectedPriceType
      ) {
        return false;
      }

      if (selectedRegion) {
        const market = markets.find(
          (item) => item.id === price.market_id
        );

        const selectedRegionName = regions.find(
          (item) => item.id === selectedRegion
        )?.region_name;

        if (
          !market ||
          (
            market.region_id !== selectedRegion &&
            market.region?.toLowerCase() !==
              selectedRegionName?.toLowerCase()
          )
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    prices,
    markets,
    regions,
    selectedCommodity,
    selectedMarket,
    selectedRegion,
    selectedPriceType,
  ]);

  const latestReportDate = useMemo(() => {
    if (filteredPrices.length === 0) return null;

    return filteredPrices.reduce((latest, item) => {
      return item.observation_date > latest
        ? item.observation_date
        : latest;
    }, filteredPrices[0].observation_date);
  }, [filteredPrices]);

  const myReportsCount = useMemo(
    () =>
      prices.filter(
        (item) => item.submitted_by === currentUserId
      ).length,
    [prices, currentUserId]
  );

  // ======================================================
  // FILTER HANDLERS
  // ======================================================

  const handleRegionChange = (regionId: number | null) => {
    setSelectedRegion(regionId);
    setSelectedMarket(null);
  };

  const handleSubmitRegionChange = (regionId: number) => {
    setSubmitRegion(regionId);
    setSubmitMarket(null);
  };

  const handleSubmitCommodityChange = (commodityId: number) => {
    setSubmitCommodity(commodityId);

    const commodity = commodities.find(
      (item) => item.id === commodityId
    );

    if (commodity) {
      setSubmitUnit(commodity.default_unit || "kg");
    }
  };

  // ======================================================
  // OPEN NEW REPORT FORM
  // ======================================================

  const openSubmission = () => {
    setEditingPriceId(null);
    setSubmitPrice("");
    setSubmitNotes("");
    setSubmitPriceType("farm_gate");
    setSubmitMarket(null);

    if (commodities.length > 0) {
      const firstCommodity =
        commodities.find((item) => item.id === submitCommodity) ||
        commodities[0];

      setSubmitCommodity(firstCommodity.id);
      setSubmitUnit(firstCommodity.default_unit || "kg");
    }

    if (!submitRegion && regions.length > 0) {
      setSubmitRegion(regions[0].id);
    }

    setSubmitVisible(true);
  };

  // ======================================================
  // EDIT OWN REPORT
  // ======================================================

  const openEditReport = (item: PriceRecord) => {
    if (item.submitted_by !== currentUserId) {
     showMessage(
        "Not permitted",
        "You can only edit your own price reports."
      );
      return;
    }

    const market = markets.find(
      (entry) => entry.id === item.market_id
    );

    setEditingPriceId(item.id);
    setSubmitCommodity(item.commodity_id);
    setSubmitMarket(item.market_id);
    setSubmitPriceType(item.price_type as PriceType);
    setSubmitPrice(String(item.price));
    setSubmitUnit(item.unit);
    setSubmitNotes(item.notes || "");

    if (market) {
      const matchingRegion = regions.find(
        (region) =>
          region.id === market.region_id ||
          region.region_name.toLowerCase() ===
            market.region?.toLowerCase()
      );

      setSubmitRegion(matchingRegion?.id || null);
    }

    setSubmitVisible(true);
  };

  // ======================================================
  // SUBMIT OR UPDATE PRICE REPORT
  // ======================================================

  const submitMarketPrice = async () => {
    const amount = Number(submitPrice);

    if (!submitCommodity) {
       showMessage("Select a commodity", "Choose a commodity first.");
      return;
    }

    if (!submitRegion) {
      showMessage("Select a region", "Choose a region first.");
      return;
    }

    if (!submitMarket) {
      showMessage("Select a market", "Choose a market first.");
      return;
    }

    if (
      !submitPrice.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
       showMessage(
        "Invalid price",
        "Enter a valid price greater than zero."
      );
      return;
    }

    if (!submitUnit.trim()) {
       showMessage("Unit required", "Enter the price unit.");
      return;
    }

    try {
      setSubmitting(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
         showMessage(
          "Login required",
          "Please log in to submit agricultural market prices."
        );
        return;
      }

      const reportData = {
        commodity_id: submitCommodity,
        market_id: submitMarket,
        price: amount,
        currency: "GHS",
        unit: submitUnit.trim(),
        price_type: submitPriceType,
        observation_date: new Date().toISOString().slice(0, 10),
        notes: submitNotes.trim() || null,
      };

      if (editingPriceId) {
        const { error } = await (supabase as any)
          .from("farm_market_prices")
          .update(reportData)
          .eq("id", editingPriceId)
          .eq("submitted_by", user.id);

        if (error) throw error;

        showMessage(
          "Report updated",
          "Your farmer-reported market price has been updated."
        );
      } else {
        const { error } = await (supabase as any)
          .from("farm_market_prices")
          .insert({
            ...reportData,
            submitted_by: user.id,
            status: "published",
          });

        if (error) throw error;

         showMessage(
          "Price published",
          "Your price report is now published and available for other Nasara users to view."
        );
      }

      setSubmitVisible(false);
      setEditingPriceId(null);
      setSubmitPrice("");
      setSubmitNotes("");

      await loadData();
    } catch (error: any) {
      console.log("Price submission error:", error);

       showMessage(
        editingPriceId ? "Update failed" : "Submission failed",
        error?.message ||
          "We could not save your price report. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // ======================================================
  // WITHDRAW OWN REPORT
  // ======================================================

  const withdrawReport = (item: PriceRecord) => {
    if (item.submitted_by !== currentUserId) {
       showMessage(
        "Not permitted",
        "You can only withdraw your own price reports."
      );
      return;
    }

    Alert.alert(
      "Withdraw price report?",
      "This report will no longer appear in public market price results.",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Withdraw",
          style: "destructive",
          onPress: async () => {
            try {
              const {
                data: { user },
                error: authError,
              } = await supabase.auth.getUser();

              if (authError || !user) {
                 showMessage("Login required", "Please log in again.");
                return;
              }

              const { error } = await (supabase as any)
                .from("farm_market_prices")
                .update({ status: "removed" })
                .eq("id", item.id)
                .eq("submitted_by", user.id);

              if (error) throw error;

              setPrices((previous) =>
                previous.filter((price) => price.id !== item.id)
              );

               showMessage(
                "Report withdrawn",
                "Your price report is no longer publicly visible."
              );
            } catch (error: any) {
              console.log("Withdraw report error:", error);

              showMessage(
                "Unable to withdraw report",
                error?.message || "Please try again."
              );
            }
          },
        },
      ]
    );
  };

  // ======================================================
  // REUSABLE CHIP
  // ======================================================

  const renderChip = (
    label: string,
    active: boolean,
    onPress: () => void
  ) => (
    <TouchableOpacity
      key={label}
      activeOpacity={0.8}
      onPress={onPress}
      style={{
        backgroundColor: active ? COLORS.primary : COLORS.white,
        borderColor: active ? COLORS.primary : COLORS.border,
        borderWidth: 1,
        borderRadius: 22,
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginRight: 8,
        marginBottom: 8,
      }}
    >
      <Text
        style={{
          color: active ? COLORS.white : COLORS.text,
          fontSize: 12,
          fontWeight: "800",
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  // ======================================================
  // PRICE CARD
  // ======================================================

  const renderPriceCard = (item: PriceRecord) => {
    const commodity = commodities.find(
      (c) => c.id === item.commodity_id
    );

    const market = markets.find(
      (m) => m.id === item.market_id
    );

    if (!commodity || !market) return null;

    const isMyReport = item.submitted_by === currentUserId;
    const isFlagged = item.status === "flagged";

    return (
      <View
        key={item.id}
        style={{
          backgroundColor: COLORS.white,
          borderRadius: 19,
          padding: 16,
          marginBottom: 12,
          borderWidth: 1,
          borderColor: isFlagged ? "#F0C78C" : COLORS.border,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-start",
          }}
        >
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text
              style={{
                color: COLORS.text,
                fontSize: 17,
                fontWeight: "900",
              }}
            >
              {commodity.name}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 12,
                marginTop: 5,
              }}
            >
              📍 {market.market_name}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 11,
                marginTop: 3,
              }}
            >
              {market.town}, {market.region}
            </Text>
          </View>

          <View
            style={{
              backgroundColor: isFlagged
                ? COLORS.orange
                : COLORS.lightGreen,
              borderRadius: 10,
              paddingHorizontal: 9,
              paddingVertical: 6,
            }}
          >
            <Text
              style={{
                color: isFlagged ? "#96630D" : COLORS.primary,
                fontSize: 9,
                fontWeight: "900",
              }}
            >
              {isFlagged ? "FLAGGED" : "FARMER REPORTED"}
            </Text>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-end",
            borderTopWidth: 1,
            borderTopColor: COLORS.border,
            marginTop: 14,
            paddingTop: 13,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                color: COLORS.muted,
                fontSize: 10,
                fontWeight: "800",
              }}
            >
              {getPriceTypeLabel(item.price_type)}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 11,
                marginTop: 5,
              }}
            >
              Per {item.unit}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 10,
                marginTop: 5,
              }}
            >
              {getFreshnessLabel(item.observation_date)}
            </Text>
          </View>

          <View style={{ alignItems: "flex-end" }}>
            <Text
              style={{
                color: COLORS.primary,
                fontSize: 21,
                fontWeight: "900",
              }}
            >
              {formatMoney(item.price)}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 10,
                marginTop: 3,
              }}
            >
              {formatDate(item.observation_date)}
            </Text>
          </View>
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginTop: 12,
          }}
        >
          <Text
            style={{
              color: COLORS.primary,
              fontSize: 10,
              fontWeight: "800",
            }}
          >
            ● Farmer-contributed
          </Text>

          {isMyReport && (
            <Text
              style={{
                color: COLORS.gold,
                fontSize: 10,
                fontWeight: "900",
                marginLeft: 9,
              }}
            >
              YOUR REPORT
            </Text>
          )}
        </View>

        {!!item.notes && (
          <Text
            style={{
              color: COLORS.muted,
              fontSize: 11,
              marginTop: 10,
              lineHeight: 17,
            }}
          >
            Note: {item.notes}
          </Text>
        )}

        {isFlagged && (
          <View
            style={{
              backgroundColor: COLORS.orange,
              padding: 10,
              borderRadius: 10,
              marginTop: 12,
            }}
          >
            <Text
              style={{
                color: "#96630D",
                fontSize: 10,
                lineHeight: 16,
              }}
            >
              This report has been flagged for review. Please confirm
              the price with the farmer before making a transaction.
            </Text>
          </View>
        )}

        {isMyReport && (
          <View
            style={{
              flexDirection: "row",
              marginTop: 14,
              paddingTop: 12,
              borderTopWidth: 1,
              borderTopColor: COLORS.border,
            }}
          >
            <TouchableOpacity
              onPress={() => openEditReport(item)}
              style={{
                backgroundColor: COLORS.lightGreen,
                paddingHorizontal: 15,
                paddingVertical: 10,
                borderRadius: 10,
                marginRight: 9,
              }}
            >
              <Text
                style={{
                  color: COLORS.primary,
                  fontSize: 11,
                  fontWeight: "900",
                }}
              >
                EDIT REPORT
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => withdrawReport(item)}
              style={{
                backgroundColor: "#FCECEB",
                paddingHorizontal: 15,
                paddingVertical: 10,
                borderRadius: 10,
              }}
            >
              <Text
                style={{
                  color: COLORS.red,
                  fontSize: 11,
                  fontWeight: "900",
                }}
              >
                WITHDRAW
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  // ======================================================
  // LOADING SCREEN
  // ======================================================

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: COLORS.background,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <StatusBar barStyle="dark-content" />

        <Text style={{ fontSize: 42 }}>📊</Text>

        <ActivityIndicator
          size="large"
          color={COLORS.primary}
          style={{ marginTop: 15 }}
        />

        <Text
          style={{
            color: COLORS.primary,
            fontWeight: "800",
            marginTop: 12,
          }}
        >
          Loading Ghana market prices...
        </Text>
      </View>
    );
  }

  // ======================================================
  // MAIN SCREEN
  // ======================================================

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: COLORS.background,
      }}
    >
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.primaryDark}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
        contentContainerStyle={{
          paddingBottom: 40,
        }}
      >
        {/* HEADER */}

        <View
          style={{
            backgroundColor: COLORS.primaryDark,
            paddingTop: 22,
            paddingBottom: 27,
            paddingHorizontal: 19,
            borderBottomLeftRadius: 27,
            borderBottomRightRadius: 27,
          }}
        >
          <TouchableOpacity
            onPress={() => router.back()}
            style={{
              alignSelf: "flex-start",
              paddingVertical: 7,
              paddingRight: 12,
              marginBottom: 17,
            }}
          >
            <Text
              style={{
                color: "#D5EBDD",
                fontSize: 13,
                fontWeight: "800",
              }}
            >
              ‹ BACK TO NASARA AGRICULTURE
            </Text>
          </TouchableOpacity>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text
                style={{
                  color: COLORS.white,
                  fontSize: 27,
                  fontWeight: "900",
                  lineHeight: 34,
                }}
              >
                Agricultural{"\n"}Market Prices
              </Text>

              <Text
                style={{
                  color: "#D5EBDD",
                  fontSize: 12,
                  lineHeight: 19,
                  marginTop: 9,
                }}
              >
                Real market prices reported directly by farmers
                across Ghana.
              </Text>
            </View>

            <View
              style={{
                width: 75,
                height: 75,
                borderRadius: 24,
                backgroundColor: "rgba(255,255,255,0.13)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontSize: 39 }}>📊</Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={openSubmission}
            style={{
              backgroundColor: COLORS.gold,
              borderRadius: 13,
              paddingVertical: 14,
              alignItems: "center",
              marginTop: 21,
            }}
          >
            <Text
              style={{
                color: COLORS.primaryDark,
                fontSize: 13,
                fontWeight: "900",
              }}
            >
              + SUBMIT FARM PRICE
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
          {/* SUMMARY */}

          <View
            style={{
              flexDirection: "row",
              marginBottom: 22,
            }}
          >
            <View
              style={{
                flex: 1,
                backgroundColor: COLORS.white,
                borderRadius: 17,
                padding: 14,
                marginRight: 8,
                borderWidth: 1,
                borderColor: COLORS.border,
              }}
            >
              <Text style={{ fontSize: 20 }}>🌾</Text>
              <Text
                style={{
                  color: COLORS.text,
                  fontSize: 22,
                  fontWeight: "900",
                  marginTop: 7,
                }}
              >
                {commodities.length}
              </Text>
              <Text
                style={{
                  color: COLORS.muted,
                  fontSize: 10,
                  fontWeight: "700",
                  marginTop: 3,
                }}
              >
                COMMODITIES
              </Text>
            </View>

            <View
              style={{
                flex: 1,
                backgroundColor: COLORS.white,
                borderRadius: 17,
                padding: 14,
                marginHorizontal: 4,
                borderWidth: 1,
                borderColor: COLORS.border,
              }}
            >
              <Text style={{ fontSize: 20 }}>📍</Text>
              <Text
                style={{
                  color: COLORS.text,
                  fontSize: 22,
                  fontWeight: "900",
                  marginTop: 7,
                }}
              >
                {regions.length}
              </Text>
              <Text
                style={{
                  color: COLORS.muted,
                  fontSize: 10,
                  fontWeight: "700",
                  marginTop: 3,
                }}
              >
                REGIONS
              </Text>
            </View>

            <View
              style={{
                flex: 1,
                backgroundColor: COLORS.white,
                borderRadius: 17,
                padding: 14,
                marginLeft: 8,
                borderWidth: 1,
                borderColor: COLORS.border,
              }}
            >
              <Text style={{ fontSize: 20 }}>📈</Text>
              <Text
                style={{
                  color: COLORS.text,
                  fontSize: 22,
                  fontWeight: "900",
                  marginTop: 7,
                }}
              >
                {filteredPrices.length}
              </Text>
              <Text
                style={{
                  color: COLORS.muted,
                  fontSize: 10,
                  fontWeight: "700",
                  marginTop: 3,
                }}
              >
                PRICE REPORTS
              </Text>
            </View>
          </View>

          {/* MY REPORTS */}

          {currentUserId && (
            <View
              style={{
                backgroundColor: COLORS.lightGreen,
                borderRadius: 15,
                padding: 14,
                marginBottom: 20,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: COLORS.primaryDark,
                    fontSize: 13,
                    fontWeight: "900",
                  }}
                >
                  My Price Contributions
                </Text>
                <Text
                  style={{
                    color: COLORS.muted,
                    fontSize: 11,
                    marginTop: 4,
                  }}
                >
                  Manage the reports you have submitted.
                </Text>
              </View>

              <Text
                style={{
                  color: COLORS.primary,
                  fontSize: 22,
                  fontWeight: "900",
                }}
              >
                {myReportsCount}
              </Text>
            </View>
          )}

          {/* COMMODITY SEARCH */}

          <Text
            style={{
              color: COLORS.text,
              fontSize: 18,
              fontWeight: "900",
              marginBottom: 11,
            }}
          >
            Find Commodity
          </Text>

          <TextInput
            value={commoditySearch}
            onChangeText={setCommoditySearch}
            placeholder="Search maize, rice, tomatoes..."
            placeholderTextColor="#9AA69C"
            style={{
              backgroundColor: COLORS.white,
              borderWidth: 1,
              borderColor: COLORS.border,
              borderRadius: 14,
              paddingHorizontal: 15,
              height: 49,
              color: COLORS.text,
              marginBottom: 12,
              fontSize: 13,
            }}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 16 }}
          >
            {renderChip(
              "All Commodities",
              selectedCommodity === null,
              () => setSelectedCommodity(null)
            )}

            {filteredCommodities.map((item) =>
              renderChip(
                item.name,
                selectedCommodity === item.id,
                () => setSelectedCommodity(item.id)
              )
            )}
          </ScrollView>

          {/* REGION FILTER */}

          <Text
            style={{
              color: COLORS.text,
              fontSize: 18,
              fontWeight: "900",
              marginBottom: 11,
            }}
          >
            Select Region
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 15 }}
          >
            {renderChip(
              "All Ghana",
              selectedRegion === null,
              () => handleRegionChange(null)
            )}

            {regions.map((region) =>
              renderChip(
                region.region_name,
                selectedRegion === region.id,
                () => handleRegionChange(region.id)
              )
            )}
          </ScrollView>

          {/* MARKET FILTER */}

          <Text
            style={{
              color: COLORS.text,
              fontSize: 18,
              fontWeight: "900",
              marginBottom: 11,
            }}
          >
            Select Market
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 15 }}
          >
            {renderChip(
              "All Markets",
              selectedMarket === null,
              () => setSelectedMarket(null)
            )}

            {availableMarkets.map((market) =>
              renderChip(
                market.market_name,
                selectedMarket === market.id,
                () => setSelectedMarket(market.id)
              )
            )}
          </ScrollView>

          {/* PRICE TYPE FILTER */}

          <Text
            style={{
              color: COLORS.text,
              fontSize: 18,
              fontWeight: "900",
              marginBottom: 11,
            }}
          >
            Price Category
          </Text>

          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              marginBottom: 18,
            }}
          >
            {renderChip(
              "All Prices",
              selectedPriceType === "all",
              () => setSelectedPriceType("all")
            )}

            {PRICE_TYPES.map((type) =>
              renderChip(
                type.label,
                selectedPriceType === type.value,
                () => setSelectedPriceType(type.value)
              )
            )}
          </View>

          {/* PRICE REPORT SUMMARY */}

          <View
            style={{
              backgroundColor: COLORS.lightGreen,
              borderRadius: 18,
              padding: 16,
              marginBottom: 20,
            }}
          >
            <Text
              style={{
                color: COLORS.primary,
                fontSize: 10,
                fontWeight: "900",
                letterSpacing: 1,
              }}
            >
              FARMER MARKET INTELLIGENCE
            </Text>

            <Text
              style={{
                color: COLORS.text,
                fontSize: 25,
                fontWeight: "900",
                marginTop: 7,
              }}
            >
              {filteredPrices.length} Reports
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 11,
                marginTop: 5,
                lineHeight: 17,
              }}
            >
              {latestReportDate
                ? `Latest observation: ${formatDate(latestReportDate)}`
                : "No farmer price observations match the selected filters yet."}
            </Text>

            <Text
              style={{
                color: COLORS.primary,
                fontSize: 10,
                fontWeight: "800",
                marginTop: 9,
              }}
            >
              Prices are reported by farmers, not estimated by Nasara.
            </Text>
          </View>

          {/* PRICE REPORT LIST */}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 13,
            }}
          >
            <View>
              <Text
                style={{
                  color: COLORS.text,
                  fontSize: 20,
                  fontWeight: "900",
                }}
              >
                Market Price Reports
              </Text>

              <Text
                style={{
                  color: COLORS.muted,
                  fontSize: 11,
                  marginTop: 4,
                }}
              >
                Prices contributed by farmers
              </Text>
            </View>

            <View
              style={{
                backgroundColor: COLORS.lightGreen,
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 20,
              }}
            >
              <Text
                style={{
                  color: COLORS.primary,
                  fontWeight: "900",
                  fontSize: 11,
                }}
              >
                {filteredPrices.length} Reports
              </Text>
            </View>
          </View>

          {filteredPrices.length > 0 ? (
            filteredPrices.map(renderPriceCard)
          ) : (
            <View
              style={{
                backgroundColor: COLORS.white,
                borderRadius: 20,
                padding: 27,
                alignItems: "center",
                borderWidth: 1,
                borderColor: COLORS.border,
              }}
            >
              <Text style={{ fontSize: 43 }}>📊</Text>

              <Text
                style={{
                  color: COLORS.text,
                  fontSize: 17,
                  fontWeight: "900",
                  marginTop: 12,
                }}
              >
                No farmer prices yet
              </Text>

              <Text
                style={{
                  color: COLORS.muted,
                  fontSize: 12,
                  textAlign: "center",
                  lineHeight: 19,
                  marginTop: 7,
                }}
              >
                No farmer-reported prices match these filters.
                Be the first to contribute a market price.
              </Text>

              <TouchableOpacity
                onPress={() => {
                  setSelectedCommodity(null);
                  setSelectedRegion(null);
                  setSelectedMarket(null);
                  setSelectedPriceType("all");
                  setCommoditySearch("");
                }}
                style={{
                  backgroundColor: COLORS.lightGreen,
                  paddingHorizontal: 17,
                  paddingVertical: 11,
                  borderRadius: 12,
                  marginTop: 15,
                }}
              >
                <Text
                  style={{
                    color: COLORS.primary,
                    fontWeight: "900",
                    fontSize: 12,
                  }}
                >
                  Clear All Filters
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* DISCLAIMER */}

          <View
            style={{
              backgroundColor: "#FFF8E9",
              borderRadius: 14,
              padding: 14,
              marginTop: 18,
              borderWidth: 1,
              borderColor: "#F2E4C6",
            }}
          >
            <Text
              style={{
                color: "#96630D",
                fontSize: 11,
                fontWeight: "900",
              }}
            >
              IMPORTANT PRICE INFORMATION
            </Text>

            <Text
              style={{
                color: "#806B46",
                fontSize: 11,
                lineHeight: 18,
                marginTop: 6,
              }}
            >
              Prices are reported by farmers and reflect their
              observations at the stated location and date. They
              are not guaranteed transaction prices. Confirm the
              current price, quantity and product quality before
              trading. Flagged reports should be independently
              confirmed.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* =====================================================
          SUBMIT / EDIT PRICE MODAL
      ===================================================== */}

      <Modal
        visible={submitVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setSubmitVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.48)",
            justifyContent: "flex-end",
          }}
        >
          <View
            style={{
              backgroundColor: COLORS.background,
              borderTopLeftRadius: 27,
              borderTopRightRadius: 27,
              maxHeight: "92%",
              overflow: "hidden",
            }}
          >
            {/* MODAL HEADER */}

            <View
              style={{
                backgroundColor: COLORS.primaryDark,
                padding: 19,
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: COLORS.white,
                    fontSize: 19,
                    fontWeight: "900",
                  }}
                >
                  {editingPriceId
                    ? "Edit Price Report"
                    : "Submit Farm Price"}
                </Text>

                <Text
                  style={{
                    color: "#D5EBDD",
                    fontSize: 11,
                    marginTop: 5,
                  }}
                >
                  Share actual prices from your farming activity
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setSubmitVisible(false)}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  backgroundColor: "rgba(255,255,255,0.15)",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    color: COLORS.white,
                    fontSize: 22,
                    fontWeight: "800",
                  }}
                >
                  ×
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                padding: 17,
                paddingBottom: 35,
              }}
            >
              {/* COMMODITY */}

              <Text style={fieldLabel}>SELECT COMMODITY</Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 17 }}
              >
                {commodities.map((item) =>
                  renderChip(
                    item.name,
                    submitCommodity === item.id,
                    () => handleSubmitCommodityChange(item.id)
                  )
                )}
              </ScrollView>

              {/* REGION */}

              <Text style={fieldLabel}>SELECT REGION</Text>

              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  marginBottom: 10,
                }}
              >
                {regions.map((region) =>
                  renderChip(
                    region.region_name,
                    submitRegion === region.id,
                    () => handleSubmitRegionChange(region.id)
                  )
                )}
              </View>

              {/* MARKET */}

              <Text style={fieldLabel}>SELECT MARKET</Text>

              {submitAvailableMarkets.length > 0 ? (
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    marginBottom: 14,
                  }}
                >
                  {submitAvailableMarkets.map((market) =>
                    renderChip(
                      market.market_name,
                      submitMarket === market.id,
                      () => setSubmitMarket(market.id)
                    )
                  )}
                </View>
              ) : (
                <Text
                  style={{
                    color: COLORS.muted,
                    fontSize: 12,
                    marginBottom: 17,
                  }}
                >
                  No markets have been registered in this region yet.
                </Text>
              )}

              {/* PRICE TYPE */}

              <Text style={fieldLabel}>PRICE CATEGORY</Text>

              <View style={{ marginBottom: 16 }}>
                {PRICE_TYPES.map((type) => (
                  <TouchableOpacity
                    key={type.value}
                    activeOpacity={0.85}
                    onPress={() => setSubmitPriceType(type.value)}
                    style={{
                      backgroundColor:
                        submitPriceType === type.value
                          ? COLORS.lightGreen
                          : COLORS.white,
                      borderColor:
                        submitPriceType === type.value
                          ? COLORS.primary
                          : COLORS.border,
                      borderWidth: 1,
                      borderRadius: 13,
                      padding: 13,
                      marginBottom: 8,
                      flexDirection: "row",
                      alignItems: "center",
                    }}
                  >
                    <View
                      style={{
                        width: 19,
                        height: 19,
                        borderRadius: 10,
                        borderWidth: 2,
                        borderColor:
                          submitPriceType === type.value
                            ? COLORS.primary
                            : COLORS.muted,
                        justifyContent: "center",
                        alignItems: "center",
                        marginRight: 11,
                      }}
                    >
                      {submitPriceType === type.value && (
                        <View
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: 5,
                            backgroundColor: COLORS.primary,
                          }}
                        />
                      )}
                    </View>

                    <View>
                      <Text
                        style={{
                          color: COLORS.text,
                          fontSize: 13,
                          fontWeight: "900",
                        }}
                      >
                        {type.label}
                      </Text>

                      <Text
                        style={{
                          color: COLORS.muted,
                          fontSize: 10,
                          marginTop: 3,
                        }}
                      >
                        {type.description}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>

              {/* PRICE */}

              <Text style={fieldLabel}>PRICE (GH₵)</Text>

              <TextInput
                value={submitPrice}
                onChangeText={setSubmitPrice}
                placeholder="Enter price e.g. 250"
                placeholderTextColor="#9AA69C"
                keyboardType="decimal-pad"
                style={fieldInput}
              />

              {/* UNIT */}

              <Text style={fieldLabel}>UNIT OF MEASUREMENT</Text>

              <TextInput
                value={submitUnit}
                onChangeText={setSubmitUnit}
                placeholder="e.g. kg, bag, crate, tonne"
                placeholderTextColor="#9AA69C"
                style={fieldInput}
              />

              {/* NOTES */}

              <Text style={fieldLabel}>ADDITIONAL NOTES (OPTIONAL)</Text>

              <TextInput
                value={submitNotes}
                onChangeText={setSubmitNotes}
                placeholder="Add details about quality, quantity or price conditions..."
                placeholderTextColor="#9AA69C"
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                style={{
                  ...fieldInput,
                  height: 95,
                  paddingTop: 13,
                }}
              />

              {/* PUBLICATION NOTICE */}

              <View
                style={{
                  backgroundColor: COLORS.lightGreen,
                  padding: 13,
                  borderRadius: 13,
                  marginBottom: 17,
                }}
              >
                <Text
                  style={{
                    color: COLORS.primary,
                    fontSize: 11,
                    fontWeight: "900",
                  }}
                >
                  {editingPriceId
                    ? "UPDATE YOUR REPORT"
                    : "INSTANT PUBLICATION"}
                </Text>

                <Text
                  style={{
                    color: COLORS.primaryDark,
                    fontSize: 11,
                    lineHeight: 18,
                    marginTop: 5,
                  }}
                >
                  {editingPriceId
                    ? "Your changes will be saved to your existing farmer price report."
                    : "Your price report will be published immediately after submission. No admin approval is required."}
                </Text>
              </View>

              {/* SUBMIT */}

              <TouchableOpacity
                activeOpacity={0.85}
                disabled={submitting}
                onPress={submitMarketPrice}
                style={{
                  backgroundColor: COLORS.primary,
                  paddingVertical: 16,
                  borderRadius: 14,
                  alignItems: "center",
                  opacity: submitting ? 0.65 : 1,
                }}
              >
                {submitting ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text
                    style={{
                      color: COLORS.white,
                      fontSize: 13,
                      fontWeight: "900",
                    }}
                  >
                    {editingPriceId
                      ? "SAVE PRICE CHANGES"
                      : "PUBLISH PRICE REPORT"}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

// ======================================================
// FORM STYLES
// ======================================================

const fieldLabel = {
  color: COLORS.text,
  fontSize: 11,
  fontWeight: "900" as const,
  marginBottom: 9,
  letterSpacing: 0.5,
};

const fieldInput = {
  backgroundColor: COLORS.white,
  borderWidth: 1,
  borderColor: COLORS.border,
  borderRadius: 13,
  paddingHorizontal: 14,
  height: 49,
  color: COLORS.text,
  fontSize: 13,
  marginBottom: 17,
};