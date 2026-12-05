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
// MARKET COMPARISON + FARMER PRICE REPORTING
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
  status: "published" | "withdrawn";
  created_at?: string;
};

type PriceType = "farm_gate" | "wholesale" | "retail";

type MarketComparison = {
  market: Market;
  unit: string;
  prices: number[];
  median: number;
  lowest: number;
  highest: number;
  reports: number;
  latestDate: string;
};



type PriceTrendPoint = {
  date: string;
  median: number;
  reports: number;
};

type PriceTrendGroup = {
  market: Market;
  unit: string;
  priceType: string;
  points: PriceTrendPoint[];
  totalReports: number;
  changePercent: number | null;
};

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

// ======================================================
// CROSS-PLATFORM MESSAGE HELPER
// ======================================================

const showMessage = (title: string, message?: string) => {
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

const getLocalDateString = () => {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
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

// Median is used instead of an average to reduce the influence
// of unusually high or low farmer-reported prices.
const getMedian = (values: number[]) => {
  if (!values.length) return 0;

  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }

  return sorted[middle];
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

  // Price trend period: 7, 30 or 90 days
const [trendDays, setTrendDays] = useState<7 | 30 | 90>(30);

  const [commoditySearch, setCommoditySearch] = useState("");

  const [withdrawConfirmVisible, setWithdrawConfirmVisible] =
  useState(false);

const [reportToWithdraw, setReportToWithdraw] =
  useState<PriceRecord | null>(null);

const [withdrawing, setWithdrawing] = useState(false);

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
          .select("id, market_name, town, district, region, region_id")
          .eq("is_active", true)
          .order("market_name"),

        (supabase as any)
          .from("farm_market_prices")
          .select(
            "id, commodity_id, market_id, submitted_by, price, currency, unit, price_type, observation_date, notes, status, created_at"
          )
          .eq("status", "published")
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

     showMessage(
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
  // REGION HELPERS
  // ======================================================

  const marketBelongsToRegion = (
    market: Market,
    regionId: number | null
  ) => {
    if (!regionId) return true;

    const regionName = regions.find(
      (region) => region.id === regionId
    )?.region_name;

    return (
      market.region_id === regionId ||
      market.region?.toLowerCase() === regionName?.toLowerCase()
    );
  };

  // ======================================================
  // DERIVED DATA
  // ======================================================

  const availableMarkets = useMemo(() => {
    return markets.filter((market) =>
      marketBelongsToRegion(market, selectedRegion)
    );
  }, [markets, selectedRegion, regions]);

  const submitAvailableMarkets = useMemo(() => {
    return markets.filter((market) =>
      marketBelongsToRegion(market, submitRegion)
    );
  }, [markets, submitRegion, regions]);

  const filteredCommodities = useMemo(
    () =>
      commodities.filter((item) =>
        item.name
          .toLowerCase()
          .includes(commoditySearch.trim().toLowerCase())
      ),
    [commodities, commoditySearch]
  );

  const filteredPrices = useMemo(() => {
    return prices.filter((price) => {
      if (
        selectedCommodity &&
        price.commodity_id !== selectedCommodity
      ) {
        return false;
      }

      if (selectedMarket && price.market_id !== selectedMarket) {
        return false;
      }

      if (
        selectedPriceType !== "all" &&
        price.price_type !== selectedPriceType
      ) {
        return false;
      }

      const market = markets.find(
        (item) => item.id === price.market_id
      );

      if (!market || !marketBelongsToRegion(market, selectedRegion)) {
        return false;
      }

      return true;
    });
  }, [
    prices,
    markets,
    selectedCommodity,
    selectedMarket,
    selectedPriceType,
    selectedRegion,
    regions,
  ]);

  // ======================================================
  // PRICE TREND ANALYSIS
  // Groups reports by market, price category and unit.
  // Uses daily median prices to reduce outlier influence.
  // ======================================================

  const priceTrendGroups = useMemo((): PriceTrendGroup[] => {
    // A commodity must be selected before calculating trends.
    if (!selectedCommodity) return [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const cutoff = new Date(today);
    cutoff.setDate(cutoff.getDate() - (trendDays - 1));

    const toDateKey = (date: Date) =>
      [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");

    const cutoffKey = toDateKey(cutoff);
    const todayKey = toDateKey(today);

    // First group by market, price category and unit.
    const grouped = new Map<string, PriceRecord[]>();

    filteredPrices.forEach((record) => {
      const dateKey = record.observation_date?.slice(0, 10);
      const amount = Number(record.price);

      if (!dateKey || dateKey < cutoffKey || dateKey > todayKey) {
        return;
      }

      if (!Number.isFinite(amount) || amount <= 0) {
        return;
      }

      const normalizedUnit = record.unit.trim().toLowerCase();

      const groupKey = [
        record.market_id,
        record.price_type,
        normalizedUnit,
      ].join("|");

      const existing = grouped.get(groupKey) || [];
      existing.push(record);
      grouped.set(groupKey, existing);
    });

    const results: PriceTrendGroup[] = [];

    grouped.forEach((records) => {
      const first = records[0];

      const market = markets.find(
        (item) => item.id === first.market_id
      );

      if (!market) return;

      // Group reports by observation date.
      const dailyGroups = new Map<string, number[]>();

      records.forEach((record) => {
        const dateKey = record.observation_date.slice(0, 10);
        const amount = Number(record.price);

        const existing = dailyGroups.get(dateKey) || [];
        existing.push(amount);
        dailyGroups.set(dateKey, existing);
      });

      const points: PriceTrendPoint[] = Array.from(
        dailyGroups.entries()
      )
        .map(([date, values]) => ({
          date,
          median: getMedian(values),
          reports: values.length,
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

      if (!points.length) return;

      const earliest = points[0];
      const latest = points[points.length - 1];

      // Percentage movement is calculated only when
      // there are reports on at least two different dates.
      const changePercent =
        points.length >= 2 && earliest.median > 0
          ? ((latest.median - earliest.median) /
              earliest.median) *
            100
          : null;

      results.push({
        market,
        unit: first.unit,
        priceType: first.price_type,
        points,
        totalReports: records.length,
        changePercent,
      });
    });

    return results.sort((a, b) => {
      const marketComparison =
        a.market.market_name.localeCompare(b.market.market_name);

      if (marketComparison !== 0) return marketComparison;

      return a.priceType.localeCompare(b.priceType);
    });
  }, [
    filteredPrices,
    markets,
    selectedCommodity,
    trendDays,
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
  // MARKET-TO-MARKET COMPARISON
  // Does not use selectedMarket, so all markets in the
  // selected region can be compared against one another.
  // ======================================================

  const comparisonGroups = useMemo(() => {
    if (!selectedCommodity) return [];

    const comparisonPrices = prices.filter((price) => {
      if (price.commodity_id !== selectedCommodity) return false;

      if (
        selectedPriceType !== "all" &&
        price.price_type !== selectedPriceType
      ) {
        return false;
      }

      const market = markets.find(
        (item) => item.id === price.market_id
      );

      if (!market || !marketBelongsToRegion(market, selectedRegion)) {
        return false;
      }

      return true;
    });

    // Separate reports by market AND unit.
    // This prevents comparing prices per bag with prices per kg.
    const grouped = new Map<string, PriceRecord[]>();

    comparisonPrices.forEach((record) => {
      const unit = record.unit.trim().toLowerCase();
      const key = `${record.market_id}-${unit}`;

      const existing = grouped.get(key) || [];
      existing.push(record);
      grouped.set(key, existing);
    });

    const results: MarketComparison[] = [];

    grouped.forEach((records) => {
      const first = records[0];

      const market = markets.find(
        (item) => item.id === first.market_id
      );

      if (!market) return;

      const values = records
        .map((record) => Number(record.price))
        .filter((value) => Number.isFinite(value) && value > 0);

      if (!values.length) return;

      const latestDate = records.reduce(
        (latest, record) =>
          record.observation_date > latest
            ? record.observation_date
            : latest,
        records[0].observation_date
      );

      results.push({
        market,
        unit: first.unit,
        prices: values,
        median: getMedian(values),
        lowest: Math.min(...values),
        highest: Math.max(...values),
        reports: values.length,
        latestDate,
      });
    });

    return results.sort((a, b) => a.median - b.median);
  }, [
    prices,
    markets,
    selectedCommodity,
    selectedRegion,
    selectedPriceType,
    regions,
  ]);

  const comparisonUnitGroups = useMemo(() => {
    const grouped = new Map<string, MarketComparison[]>();

    comparisonGroups.forEach((item) => {
      const key = item.unit.trim().toLowerCase();
      const existing = grouped.get(key) || [];

      existing.push(item);
      grouped.set(key, existing);
    });

    return Array.from(grouped.entries()).map(([unit, items]) => ({
      unit,
      items,
    }));
  }, [comparisonGroups]);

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
        observation_date: getLocalDateString(),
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

  /// ======================================================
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

  setReportToWithdraw(item);
  setWithdrawConfirmVisible(true);
};

// ======================================================
// PERMANENTLY DELETE OWN PRICE REPORT
// ======================================================

const confirmWithdrawReport = async () => {
  if (!reportToWithdraw || withdrawing) return;

  try {
    setWithdrawing(true);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      showMessage("Login required", "Please log in again.");
      return;
    }

    if (reportToWithdraw.submitted_by !== user.id) {
      showMessage(
        "Not permitted",
        "You can only delete your own price reports."
      );
      return;
    }

    const { data: deletedRows, error } = await (supabase as any)
      .from("farm_market_prices")
      .delete()
      .eq("id", reportToWithdraw.id)
      .eq("submitted_by", user.id)
      .select("id");

    if (error) throw error;

    if (!deletedRows || deletedRows.length === 0) {
      throw new Error(
        "The report was not deleted. Please check the DELETE RLS policy."
      );
    }

    setPrices((previous) =>
      previous.filter(
        (price) => price.id !== reportToWithdraw.id
      )
    );

    setWithdrawConfirmVisible(false);
    setReportToWithdraw(null);

    showMessage(
      "Report deleted",
      "Your price report has been permanently deleted."
    );
  } catch (error: any) {
    console.log("Delete price report error:", error);

    showMessage(
      "Unable to delete report",
      error?.message || "Please try again."
    );
  } finally {
    setWithdrawing(false);
  }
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
  // MARKET COMPARISON CARD
  // ======================================================

  const renderComparisonCard = (
    item: MarketComparison,
    index: number
  ) => {
    const isLowest = index === 0;

    return (
      <View
        key={`${item.market.id}-${item.unit}`}
        style={{
          backgroundColor: COLORS.white,
          borderRadius: 17,
          padding: 15,
          marginBottom: 10,
          borderWidth: 1,
          borderColor: isLowest ? "#B9DFC4" : COLORS.border,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text
              style={{
                color: COLORS.text,
                fontSize: 15,
                fontWeight: "900",
              }}
            >
              {item.market.market_name}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 10,
                marginTop: 4,
              }}
            >
              {item.market.town}, {item.market.region}
            </Text>
          </View>

          {isLowest && (
            <View
              style={{
                backgroundColor: COLORS.lightGreen,
                paddingHorizontal: 9,
                paddingVertical: 6,
                borderRadius: 9,
              }}
            >
              <Text
                style={{
                  color: COLORS.primary,
                  fontSize: 9,
                  fontWeight: "900",
                }}
              >
                LOWEST MEDIAN
              </Text>
            </View>
          )}
        </View>

        <View
          style={{
            backgroundColor: COLORS.background,
            borderRadius: 12,
            padding: 12,
            marginTop: 12,
          }}
        >
          <Text
            style={{
              color: COLORS.muted,
              fontSize: 9,
              fontWeight: "900",
              letterSpacing: 0.7,
            }}
          >
            MEDIAN REPORTED PRICE
          </Text>

          <Text
            style={{
              color: COLORS.primary,
              fontSize: 24,
              fontWeight: "900",
              marginTop: 4,
            }}
          >
            {formatMoney(item.median)}
          </Text>

          <Text
            style={{
              color: COLORS.muted,
              fontSize: 10,
              marginTop: 3,
            }}
          >
            Per {item.unit}
          </Text>
        </View>

        <View
          style={{
            flexDirection: "row",
            marginTop: 13,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontSize: 9 }}>
              LOWEST REPORT
            </Text>
            <Text
              style={{
                color: COLORS.text,
                fontSize: 12,
                fontWeight: "900",
                marginTop: 4,
              }}
            >
              {formatMoney(item.lowest)}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontSize: 9 }}>
              HIGHEST REPORT
            </Text>
            <Text
              style={{
                color: COLORS.text,
                fontSize: 12,
                fontWeight: "900",
                marginTop: 4,
              }}
            >
              {formatMoney(item.highest)}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontSize: 9 }}>
              REPORTS
            </Text>
            <Text
              style={{
                color: COLORS.text,
                fontSize: 12,
                fontWeight: "900",
                marginTop: 4,
              }}
            >
              {item.reports}
            </Text>
          </View>
        </View>

        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: COLORS.border,
            marginTop: 12,
            paddingTop: 10,
          }}
        >
          <Text
            style={{
              color: COLORS.muted,
              fontSize: 10,
            }}
          >
            Latest observation: {formatDate(item.latestDate)}
          </Text>
        </View>
      </View>
    );
  };

  // ======================================================
  // PRICE TREND CARD
  // ======================================================

  const renderPriceTrendCard = (item: PriceTrendGroup) => {
    const firstPoint = item.points[0];
    const latestPoint = item.points[item.points.length - 1];

    const change = item.changePercent;

    const isRising = change !== null && change > 0;
    const isFalling = change !== null && change < 0;

    const trendColor = isRising
      ? COLORS.red
      : isFalling
        ? COLORS.primary
        : COLORS.gold;

    const trendLabel =
      change === null
        ? "INSUFFICIENT HISTORY"
        : isRising
          ? "PRICE INCREASE"
          : isFalling
            ? "PRICE DECREASE"
            : "PRICE STABLE";

    const chartPoints = item.points.slice(-8);

    const maximumPrice = Math.max(
      ...chartPoints.map((point) => point.median),
      1
    );

    return (
      <View
        key={`${item.market.id}-${item.priceType}-${item.unit}`}
        style={{
          backgroundColor: COLORS.white,
          borderRadius: 18,
          padding: 16,
          marginBottom: 12,
          borderWidth: 1,
          borderColor: COLORS.border,
        }}
      >
        {/* MARKET INFORMATION */}

        <Text
          style={{
            color: COLORS.text,
            fontSize: 15,
            fontWeight: "900",
          }}
        >
          {item.market.market_name}
        </Text>

        <Text
          style={{
            color: COLORS.muted,
            fontSize: 10,
            marginTop: 4,
          }}
        >
          {item.market.town}, {item.market.region}
        </Text>

        <View
          style={{
            backgroundColor: COLORS.background,
            alignSelf: "flex-start",
            borderRadius: 8,
            paddingHorizontal: 9,
            paddingVertical: 6,
            marginTop: 10,
          }}
        >
          <Text
            style={{
              color: COLORS.primary,
              fontSize: 9,
              fontWeight: "900",
            }}
          >
            {getPriceTypeLabel(item.priceType)} · PER {item.unit.toUpperCase()}
          </Text>
        </View>

        {/* LATEST PRICE */}

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            marginTop: 17,
          }}
        >
          <View>
            <Text
              style={{
                color: COLORS.muted,
                fontSize: 9,
                fontWeight: "800",
              }}
            >
              LATEST MEDIAN PRICE
            </Text>

            <Text
              style={{
                color: COLORS.primary,
                fontSize: 24,
                fontWeight: "900",
                marginTop: 5,
              }}
            >
              {formatMoney(latestPoint.median)}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 10,
                marginTop: 3,
              }}
            >
              {formatDate(latestPoint.date)}
            </Text>
          </View>

          <View
            style={{
              backgroundColor: COLORS.background,
              borderRadius: 13,
              padding: 11,
              alignItems: "center",
              minWidth: 105,
            }}
          >
            <Text
              style={{
                color: COLORS.muted,
                fontSize: 8,
                fontWeight: "900",
              }}
            >
              PRICE MOVEMENT
            </Text>

            <Text
              style={{
                color: trendColor,
                fontSize: 19,
                fontWeight: "900",
                marginTop: 5,
              }}
            >
              {change === null
                ? "—"
                : `${change > 0 ? "+" : ""}${change.toFixed(1)}%`}
            </Text>

            <Text
              style={{
                color: trendColor,
                fontSize: 8,
                fontWeight: "900",
                marginTop: 3,
                textAlign: "center",
              }}
            >
              {trendLabel}
            </Text>
          </View>
        </View>

        {/* PRICE MOVEMENT CHART */}

        <View
          style={{
            marginTop: 20,
            paddingTop: 13,
            borderTopWidth: 1,
            borderTopColor: COLORS.border,
          }}
        >
          <Text
            style={{
              color: COLORS.text,
              fontSize: 11,
              fontWeight: "900",
              marginBottom: 13,
            }}
          >
            PRICE MOVEMENT
          </Text>

          {item.points.length >= 2 ? (
            <>
              <View
                style={{
                  height: 115,
                  flexDirection: "row",
                  alignItems: "flex-end",
                  justifyContent: "space-around",
                }}
              >
                {chartPoints.map((point) => {
                  const barHeight = Math.max(
                    8,
                    (point.median / maximumPrice) * 88
                  );

                  const isLatest =
                    point.date === latestPoint.date;

                  return (
                    <View
                      key={point.date}
                      style={{
                        flex: 1,
                        alignItems: "center",
                        justifyContent: "flex-end",
                      }}
                    >
                      <Text
                        numberOfLines={1}
                        style={{
                          color: COLORS.muted,
                          fontSize: 8,
                          marginBottom: 5,
                        }}
                      >
                        {formatMoney(point.median)
                          .replace("GH₵", "")}
                      </Text>

                      <View
                        style={{
                          width: "58%",
                          maxWidth: 30,
                          height: barHeight,
                          backgroundColor: isLatest
                            ? COLORS.gold
                            : COLORS.primary,
                          borderTopLeftRadius: 5,
                          borderTopRightRadius: 5,
                        }}
                      />
                    </View>
                  );
                })}
              </View>

              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-around",
                  marginTop: 8,
                }}
              >
                {chartPoints.map((point) => (
                  <Text
                    key={point.date}
                    style={{
                      flex: 1,
                      color: COLORS.muted,
                      fontSize: 8,
                      textAlign: "center",
                    }}
                  >
                    {new Date(
                      `${point.date}T00:00:00`
                    ).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                    })}
                  </Text>
                ))}
              </View>
            </>
          ) : (
            <Text
              style={{
                color: COLORS.muted,
                fontSize: 11,
                lineHeight: 18,
              }}
            >
              More reports on different dates are needed before
              a price movement chart can be displayed.
            </Text>
          )}
        </View>

        {/* COMPARISON DETAILS */}

        <View
          style={{
            flexDirection: "row",
            borderTopWidth: 1,
            borderTopColor: COLORS.border,
            marginTop: 15,
            paddingTop: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontSize: 8 }}>
              EARLIEST MEDIAN
            </Text>

            <Text
              style={{
                color: COLORS.text,
                fontSize: 12,
                fontWeight: "900",
                marginTop: 5,
              }}
            >
              {formatMoney(firstPoint.median)}
            </Text>

            <Text
              style={{
                color: COLORS.muted,
                fontSize: 9,
                marginTop: 3,
              }}
            >
              {formatDate(firstPoint.date)}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontSize: 8 }}>
              PRICE OBSERVATIONS
            </Text>

            <Text
              style={{
                color: COLORS.text,
                fontSize: 12,
                fontWeight: "900",
                marginTop: 5,
              }}
            >
              {item.totalReports}
            </Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={{ color: COLORS.muted, fontSize: 8 }}>
              REPORTING DAYS
            </Text>

            <Text
              style={{
                color: COLORS.text,
                fontSize: 12,
                fontWeight: "900",
                marginTop: 5,
              }}
            >
              {item.points.length}
            </Text>
          </View>
        </View>
      </View>
    );
  };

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

    return (
      <View
        key={item.id}
        style={{
          backgroundColor: COLORS.white,
          borderRadius: 19,
          padding: 16,
          marginBottom: 12,
          borderWidth: 1,
          borderColor: COLORS.border,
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
              backgroundColor: COLORS.lightGreen,
              borderRadius: 10,
              paddingHorizontal: 9,
              paddingVertical: 6,
            }}
          >
            <Text
              style={{
                color: COLORS.primary,
                fontSize: 9,
                fontWeight: "900",
              }}
            >
              FARMER REPORTED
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
               DELETE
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
            {[
              {
                icon: "🌾",
                value: commodities.length,
                label: "COMMODITIES",
              },
              {
                icon: "📍",
                value: regions.length,
                label: "REGIONS",
              },
              {
                icon: "📈",
                value: filteredPrices.length,
                label: "PRICE REPORTS",
              },
            ].map((item) => (
              <View
                key={item.label}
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
                <Text style={{ fontSize: 20 }}>{item.icon}</Text>
                <Text
                  style={{
                    color: COLORS.text,
                    fontSize: 22,
                    fontWeight: "900",
                    marginTop: 7,
                  }}
                >
                  {item.value}
                </Text>
                <Text
                  style={{
                    color: COLORS.muted,
                    fontSize: 9,
                    fontWeight: "700",
                    marginTop: 3,
                  }}
                >
                  {item.label}
                </Text>
              </View>
            ))}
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

          <Text style={sectionTitle}>Find Commodity</Text>

          <TextInput
            value={commoditySearch}
            onChangeText={setCommoditySearch}
            placeholder="Search maize, rice, tomatoes..."
            placeholderTextColor="#9AA69C"
            style={searchInput}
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

          <Text style={sectionTitle}>Select Region</Text>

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

          <Text style={sectionTitle}>Select Market</Text>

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

          <Text style={sectionTitle}>Price Category</Text>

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

          {/* =================================================
              MARKET-TO-MARKET PRICE COMPARISON
          ================================================= */}

          <View
            style={{
              backgroundColor: COLORS.primaryDark,
              borderRadius: 19,
              padding: 17,
              marginBottom: 21,
            }}
          >
            <Text
              style={{
                color: "#D9B45B",
                fontSize: 9,
                fontWeight: "900",
                letterSpacing: 1.4,
              }}
            >
              NASARA MARKET INTELLIGENCE
            </Text>

            <Text
              style={{
                color: COLORS.white,
                fontSize: 21,
                fontWeight: "900",
                marginTop: 7,
              }}
            >
              Compare Market Prices
            </Text>

            <Text
              style={{
                color: "#D5EBDD",
                fontSize: 11,
                lineHeight: 18,
                marginTop: 6,
              }}
            >
              Compare farmer-reported prices across different
              markets to understand where a commodity is being
              reported at lower or higher prices.
            </Text>

            {!selectedCommodity ? (
              <View
                style={{
                  backgroundColor: "rgba(255,255,255,0.10)",
                  borderRadius: 13,
                  padding: 14,
                  marginTop: 15,
                }}
              >
                <Text
                  style={{
                    color: COLORS.white,
                    fontSize: 12,
                    fontWeight: "800",
                  }}
                >
                  Select a commodity above to compare markets.
                </Text>

                <Text
                  style={{
                    color: "#D5EBDD",
                    fontSize: 10,
                    marginTop: 5,
                  }}
                >
                  For example, select maize, rice or groundnuts.
                </Text>
              </View>
            ) : comparisonGroups.length === 0 ? (
              <View
                style={{
                  backgroundColor: "rgba(255,255,255,0.10)",
                  borderRadius: 13,
                  padding: 14,
                  marginTop: 15,
                }}
              >
                <Text
                  style={{
                    color: COLORS.white,
                    fontSize: 12,
                    fontWeight: "800",
                  }}
                >
                  Not enough market reports yet.
                </Text>

                <Text
                  style={{
                    color: "#D5EBDD",
                    fontSize: 10,
                    lineHeight: 16,
                    marginTop: 5,
                  }}
                >
                  Farmer reports for this commodity will appear
                  here as they become available.
                </Text>
              </View>
            ) : (
              <View style={{ marginTop: 16 }}>
                <View
                  style={{
                    backgroundColor: "rgba(255,255,255,0.10)",
                    borderRadius: 12,
                    padding: 12,
                    marginBottom: 14,
                  }}
                >
                  <Text
                    style={{
                      color: COLORS.white,
                      fontSize: 12,
                      fontWeight: "900",
                    }}
                  >
                    {commodities.find(
                      (item) => item.id === selectedCommodity
                    )?.name}
                  </Text>

                  <Text
                    style={{
                      color: "#D5EBDD",
                      fontSize: 10,
                      marginTop: 4,
                    }}
                  >
                    {selectedPriceType === "all"
                      ? "All price categories"
                      : getPriceTypeLabel(selectedPriceType)}
                    {" · "}
                    {selectedRegion
                      ? regions.find(
                          (item) => item.id === selectedRegion
                        )?.region_name
                      : "All Ghana"}
                  </Text>
                </View>

                {comparisonUnitGroups.map((group) => (
                  <View key={group.unit} style={{ marginBottom: 13 }}>
                    <Text
                      style={{
                        color: "#E5C778",
                        fontSize: 11,
                        fontWeight: "900",
                        marginBottom: 9,
                      }}
                    >
                      COMPARISON PER {group.unit.toUpperCase()}
                    </Text>

                    {group.items.map((item, index) =>
                      renderComparisonCard(item, index)
                    )}
                  </View>
                ))}

                <Text
                  style={{
                    color: "#D5EBDD",
                    fontSize: 10,
                    lineHeight: 16,
                    marginTop: 2,
                  }}
                >
                  Markets are ranked by median reported price,
                  lowest first. Each comparison uses the same
                  commodity and unit. More reports can provide
                  a more representative picture of the market.
                </Text>
              </View>
            )}
          </View>
          {/* =================================================
              NASARA PRICE TREND ANALYSIS
          ================================================= */}

          <View
            style={{
              backgroundColor: COLORS.primaryDark,
              borderRadius: 20,
              padding: 17,
              marginBottom: 21,
            }}
          >
            <Text
              style={{
                color: "#D9B45B",
                fontSize: 9,
                fontWeight: "900",
                letterSpacing: 1.3,
              }}
            >
              NASARA MARKET INTELLIGENCE
            </Text>

            <Text
              style={{
                color: COLORS.white,
                fontSize: 21,
                fontWeight: "900",
                marginTop: 7,
              }}
            >
              Price Trend Analysis
            </Text>

            <Text
              style={{
                color: "#D5EBDD",
                fontSize: 11,
                lineHeight: 18,
                marginTop: 6,
              }}
            >
              Understand how farmer-reported commodity prices
              have moved over the selected period.
            </Text>

            {/* PERIOD SELECTOR */}

            <Text
              style={{
                color: COLORS.white,
                fontSize: 10,
                fontWeight: "900",
                marginTop: 19,
                marginBottom: 10,
              }}
            >
              SELECT ANALYSIS PERIOD
            </Text>

            <View
              style={{
                flexDirection: "row",
              }}
            >
              {([7, 30, 90] as const).map((days) => (
                <TouchableOpacity
                  key={days}
                  activeOpacity={0.85}
                  onPress={() => setTrendDays(days)}
                  style={{
                    flex: 1,
                    backgroundColor:
                      trendDays === days
                        ? COLORS.gold
                        : "rgba(255,255,255,0.12)",
                    borderRadius: 11,
                    paddingVertical: 12,
                    alignItems: "center",
                    marginRight: days === 90 ? 0 : 9,
                    borderWidth: 1,
                    borderColor:
                      trendDays === days
                        ? COLORS.gold
                        : "rgba(255,255,255,0.18)",
                  }}
                >
                  <Text
                    style={{
                      color:
                        trendDays === days
                          ? COLORS.primaryDark
                          : COLORS.white,
                      fontSize: 15,
                      fontWeight: "900",
                    }}
                  >
                    {days}D
                  </Text>

                  <Text
                    style={{
                      color:
                        trendDays === days
                          ? COLORS.primaryDark
                          : "#D5EBDD",
                      fontSize: 8,
                      fontWeight: "800",
                      marginTop: 3,
                    }}
                  >
                    {days === 7
                      ? "WEEKLY"
                      : days === 30
                        ? "MONTHLY"
                        : "QUARTERLY"}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* TREND RESULTS */}

            <View style={{ marginTop: 18 }}>
              {!selectedCommodity ? (
                <View
                  style={{
                    backgroundColor: "rgba(255,255,255,0.10)",
                    padding: 14,
                    borderRadius: 13,
                  }}
                >
                  <Text
                    style={{
                      color: COLORS.white,
                      fontSize: 12,
                      fontWeight: "900",
                    }}
                  >
                    Select a commodity to view its price trend.
                  </Text>

                  <Text
                    style={{
                      color: "#D5EBDD",
                      fontSize: 10,
                      lineHeight: 16,
                      marginTop: 5,
                    }}
                  >
                    Choose maize, rice, groundnuts or another
                    commodity using the filter above.
                  </Text>
                </View>
              ) : priceTrendGroups.length === 0 ? (
                <View
                  style={{
                    backgroundColor: "rgba(255,255,255,0.10)",
                    padding: 14,
                    borderRadius: 13,
                  }}
                >
                  <Text
                    style={{
                      color: COLORS.white,
                      fontSize: 12,
                      fontWeight: "900",
                    }}
                  >
                    No reports found for this period.
                  </Text>

                  <Text
                    style={{
                      color: "#D5EBDD",
                      fontSize: 10,
                      lineHeight: 17,
                      marginTop: 5,
                    }}
                  >
                    Try another period or change your region,
                    market or price category filters.
                  </Text>
                </View>
              ) : (
                <>
                  <View
                    style={{
                      backgroundColor: "rgba(255,255,255,0.10)",
                      padding: 12,
                      borderRadius: 12,
                      marginBottom: 14,
                    }}
                  >
                    <Text
                      style={{
                        color: COLORS.white,
                        fontSize: 12,
                        fontWeight: "900",
                      }}
                    >
                      {commodities.find(
                        (item) => item.id === selectedCommodity
                      )?.name}
                    </Text>

                    <Text
                      style={{
                        color: "#D5EBDD",
                        fontSize: 10,
                        marginTop: 5,
                      }}
                    >
                      Last {trendDays} days ·{" "}
                      {selectedRegion
                        ? regions.find(
                            (item) => item.id === selectedRegion
                          )?.region_name
                        : "All Ghana"}
                    </Text>
                  </View>

                  {priceTrendGroups.map((item) =>
                    renderPriceTrendCard(item)
                  )}
                </>
              )}
            </View>

            <Text
              style={{
                color: "#D5EBDD",
                fontSize: 9,
                lineHeight: 15,
                marginTop: 7,
              }}
            >
              Trend calculations use daily median prices.
              Each chart keeps its market, price category and
              measurement unit separate. Percentage movement
              compares the earliest and latest reporting days
              within the selected period.
            </Text>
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
              trading. Market comparisons are based on available
              reports and are not guaranteed buying or selling prices.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* =====================================================
    WITHDRAW CONFIRMATION MODAL
===================================================== */}

<Modal
  visible={withdrawConfirmVisible}
  transparent
  animationType="fade"
  onRequestClose={() => {
    if (withdrawing) return;

    setWithdrawConfirmVisible(false);
    setReportToWithdraw(null);
  }}
>
  <View
    style={{
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.55)",
      justifyContent: "center",
      alignItems: "center",
      padding: 25,
    }}
  >
    <View
      style={{
        width: "100%",
        maxWidth: 380,
        backgroundColor: COLORS.white,
        borderRadius: 20,
        padding: 22,
      }}
    >
      <Text
        style={{
          color: COLORS.text,
          fontSize: 19,
          fontWeight: "900",
        }}
      >
        Permanently delete price report?
      </Text>

      <Text
        style={{
          color: COLORS.muted,
          fontSize: 13,
          lineHeight: 21,
          marginTop: 10,
        }}
      >
        This report will no longer appear in public market
        price results. You can cancel if you do not want
        to proceed.
      </Text>

      <View
        style={{
          flexDirection: "row",
          marginTop: 23,
        }}
      >
        <TouchableOpacity
          disabled={withdrawing}
          onPress={() => {
            setWithdrawConfirmVisible(false);
            setReportToWithdraw(null);
          }}
          style={{
            flex: 1,
            backgroundColor: COLORS.lightGreen,
            paddingVertical: 14,
            borderRadius: 12,
            alignItems: "center",
            marginRight: 9,
            opacity: withdrawing ? 0.5 : 1,
          }}
        >
          <Text
            style={{
              color: COLORS.primary,
              fontSize: 12,
              fontWeight: "900",
            }}
          >
            CANCEL
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          disabled={withdrawing}
          onPress={confirmWithdrawReport}
          style={{
            flex: 1,
            backgroundColor: COLORS.red,
            paddingVertical: 14,
            borderRadius: 12,
            alignItems: "center",
            opacity: withdrawing ? 0.6 : 1,
          }}
        >
          {withdrawing ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text
              style={{
                color: COLORS.white,
                fontSize: 12,
                fontWeight: "900",
              }}
            >
              DELETE
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  </View>
</Modal>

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

const sectionTitle = {
  color: COLORS.text,
  fontSize: 18,
  fontWeight: "900" as const,
  marginBottom: 11,
};

const searchInput = {
  backgroundColor: COLORS.white,
  borderWidth: 1,
  borderColor: COLORS.border,
  borderRadius: 14,
  paddingHorizontal: 15,
  height: 49,
  color: COLORS.text,
  marginBottom: 12,
  fontSize: 13,
};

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