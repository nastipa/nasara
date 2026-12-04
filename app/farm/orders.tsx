import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";

import { supabase } from "../../lib/supabase";

// =====================================================
// CONFIGURATION
// =====================================================

const API_BASE_URL = "https://nasara-upload-server.onrender.com";

const NAVY = "#101D38";
const NAVY_LIGHT = "#1E3A63";
const GOLD = "#D9AD55";
const GOLD_LIGHT = "#FFF6E4";
const WHITE = "#FFFFFF";
const BACKGROUND = "#F5F6FA";
const TEXT = "#17243A";
const MUTED = "#7A8495";
const BORDER = "#E7EAF0";
const GREEN = "#07865B";
const RED = "#DC2626";
const BLUE = "#2563EB";
const PURPLE = "#7C3AED";

// =====================================================
// TYPES
// =====================================================

type FarmOrderItem = {
  id: number | string;
  order_id?: string;
  farm_stock_id?: number | null;
  product_name?: string | null;
  quantity?: number | null;
  unit?: string | null;
  unit_price?: number | null;
  line_total?: number | null;
};

type FarmCommission = {
  id: string;
  order_id: string;
  farmer_id: string;
  produce_amount?: number;
  commission_rate?: number;
  commission_amount?: number;
  payment_status?: string;
  transaction_reference?: string | null;
  payment_note?: string | null;
  admin_note?: string | null;
  submitted_at?: string | null;
  verified_at?: string | null;
};

type FarmOrder = {
  id: string;
  buyer_id: string;
  farmer_id: string;
  farm_id?: number | null;
  status: string;
  payment_status?: string | null;
  payment_method?: string | null;
  fulfillment_status?: string | null;
  subtotal?: number | null;
  delivery_fee?: number | null;
  total_amount?: number | null;
  currency?: string | null;
  buyer_note?: string | null;
  farmer_note?: string | null;
  payment_reference?: string | null;
  payment_note?: string | null;
  created_at?: string | null;
  accepted_at?: string | null;
  rejected_at?: string | null;
  completed_at?: string | null;
  issue_description?: string | null;
  items?: FarmOrderItem[];
  commission?: FarmCommission | null;
  [key: string]: any;
};

type RoleFilter = "all" | "buyer" | "farmer";

// =====================================================
// HELPERS
// =====================================================

const showMessage = (title: string, message?: string) => {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }

  Alert.alert(title, message);
};

function formatMoney(value: number | string | null | undefined) {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "GH₵ 0.00";
  }

  return `GH₵ ${amount.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value?: string | null) {
  if (!value) return "Not available";

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-GH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function readableStatus(value?: string | null) {
  if (!value) return "Pending";

  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getStatusColor(status?: string | null) {
  const value = String(status || "").toLowerCase();

  if (
    value === "completed" ||
    value === "delivered" ||
    value === "farmer_confirmed" ||
    value === "approved"
  ) {
    return GREEN;
  }

  if (
    value === "rejected" ||
    value === "cancelled" ||
    value === "issue_reported"
  ) {
    return RED;
  }

  if (
    value === "dispatched" ||
    value === "ready" ||
    value === "ready_for_dispatch" ||
    value === "payment_submitted"
  ) {
    return BLUE;
  }

  if (
    value === "accepted" ||
    value === "preparing" ||
    value === "payment_declared"
  ) {
    return PURPLE;
  }

  return "#A4772D";
}

function isOrderCompleted(order: FarmOrder) {
  return String(order.status).toLowerCase() === "completed";
}

function isOrderRejected(order: FarmOrder) {
  return ["rejected", "cancelled"].includes(
    String(order.status || "").toLowerCase()
  );
}

function getOrderTotal(order: FarmOrder) {
  if (order.total_amount !== null && order.total_amount !== undefined) {
    return Number(order.total_amount);
  }

  return (
    Number(order.subtotal || 0) +
    Number(order.delivery_fee || 0)
  );
}

// =====================================================
// MAIN SCREEN
// =====================================================

export default function FarmOrdersScreen() {
  const router = useRouter();

  const [orders, setOrders] = useState<FarmOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [workingOrderId, setWorkingOrderId] = useState<string | null>(null);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<RoleFilter>("all");

  const [paymentReferences, setPaymentReferences] = useState<
    Record<string, string>
  >({});
  const [paymentNotes, setPaymentNotes] = useState<
    Record<string, string>
  >({});
  const [issueDescriptions, setIssueDescriptions] = useState<
    Record<string, string>
  >({});
  const [commissionReferences, setCommissionReferences] = useState<
    Record<string, string>
  >({});
  const [commissionNotes, setCommissionNotes] = useState<
    Record<string, string>
  >({});

  // ---------------------------------------------------
  // AUTHENTICATION
  // ---------------------------------------------------

  const getAccessToken = useCallback(async () => {
    const {
      data: { session },
      error,
    } = await supabase.auth.getSession();

    if (error) {
      throw new Error(error.message);
    }

    if (!session?.access_token) {
      throw new Error("Please log in to access your Farm Orders.");
    }

    setCurrentUserId(session.user.id);

    return session.access_token;
  }, []);

  // ---------------------------------------------------
  // API REQUEST
  // ---------------------------------------------------

  const apiRequest = useCallback(
    async (
      path: string,
      method: "GET" | "POST" = "GET",
      body?: Record<string, any>
    ) => {
      const token = await getAccessToken();

      const response = await fetch(`${API_BASE_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });

      let result: any = {};

      try {
        result = await response.json();
      } catch {
        result = {};
      }

      if (!response.ok || result.success === false) {
        throw new Error(
          result.error ||
            result.message ||
            `Request failed with status ${response.status}.`
        );
      }

      return result;
    },
    [getAccessToken]
  );

  // ---------------------------------------------------
  // LOAD FARM COMMISSIONS
  // ---------------------------------------------------

  const attachCommissions = useCallback(
    async (loadedOrders: FarmOrder[]) => {
      if (loadedOrders.length === 0) {
        return loadedOrders;
      }

      const orderIds = loadedOrders
        .map((order) => order.id)
        .filter(Boolean);

      try {
        const { data, error } = await (supabase as any)
          .from("nasara_farm_commissions")
          .select("*")
          .in("order_id", orderIds);

        if (error) {
          console.log("Farm commission loading error:", error.message);
          return loadedOrders;
        }

        const commissionMap = new Map<string, FarmCommission>();

        (data || []).forEach((commission: FarmCommission) => {
          commissionMap.set(
            String(commission.order_id),
            commission
          );
        });

        return loadedOrders.map((order) => ({
          ...order,
          commission:
            commissionMap.get(String(order.id)) || null,
        }));
      } catch (error) {
        console.log("Farm commission error:", error);
        return loadedOrders;
      }
    },
    []
  );

  // ---------------------------------------------------
  // FETCH ORDERS
  // ---------------------------------------------------

  const fetchOrders = useCallback(async () => {
    try {
      const result = await apiRequest(
        "/farm/orders?role=all",
        "GET"
      );

      const loadedOrders: FarmOrder[] = Array.isArray(result.orders)
        ? result.orders
        : [];

      const ordersWithCommissions =
        await attachCommissions(loadedOrders);

      setOrders(ordersWithCommissions);
    } catch (error: any) {
      console.log("Farm orders loading error:", error);

      showMessage(
        "Unable to load Farm Orders",
        error?.message ||
          "Please check your connection and try again."
      );
    }
  }, [apiRequest, attachCommissions]);

  // ---------------------------------------------------
  // INITIAL LOAD
  // ---------------------------------------------------

  useEffect(() => {
    fetchOrders().finally(() => setLoading(false));
  }, [fetchOrders]);

  // ---------------------------------------------------
  // REFRESH
  // ---------------------------------------------------

  const onRefresh = useCallback(async () => {
    setRefreshing(true);

    await fetchOrders();

    setRefreshing(false);
  }, [fetchOrders]);

  // ---------------------------------------------------
  // ROLE FILTER
  // ---------------------------------------------------

  const filteredOrders = useMemo(() => {
    if (selectedRole === "buyer") {
      return orders.filter(
        (order) => order.buyer_id === currentUserId
      );
    }

    if (selectedRole === "farmer") {
      return orders.filter(
        (order) => order.farmer_id === currentUserId
      );
    }

    return orders;
  }, [orders, selectedRole, currentUserId]);

  const buyerOrders = useMemo(
    () =>
      orders.filter(
        (order) => order.buyer_id === currentUserId
      ),
    [orders, currentUserId]
  );

  const farmerOrders = useMemo(
    () =>
      orders.filter(
        (order) => order.farmer_id === currentUserId
      ),
    [orders, currentUserId]
  );

  // ---------------------------------------------------
  // POST ACTION
  // ---------------------------------------------------

  const runOrderAction = useCallback(
    async (
      orderId: string,
      endpoint: string,
      body?: Record<string, any>,
      successMessage = "Your action was completed."
    ) => {
      try {
        setWorkingOrderId(orderId);

        await apiRequest(
          `/farm/orders/${encodeURIComponent(orderId)}/${endpoint}`,
          "POST",
          body
        );

        showMessage("Successful", successMessage);

        await fetchOrders();
      } catch (error: any) {
        console.log("Farm order action error:", error);

        showMessage(
          "Unable to complete action",
          error?.message ||
            "Please try again."
        );
      } finally {
        setWorkingOrderId(null);
      }
    },
    [apiRequest, fetchOrders]
  );

  // ---------------------------------------------------
  // FARMER DECISION
  // ---------------------------------------------------

  const decideOrder = useCallback(
    async (
      order: FarmOrder,
      decision: "accepted" | "rejected"
    ) => {
      const message =
        decision === "accepted"
          ? "You have accepted this Farm Order."
          : "You have rejected this Farm Order.";

      await runOrderAction(
        order.id,
        "decision",
        { decision },
        message
      );
    },
    [runOrderAction]
  );

  // ---------------------------------------------------
  // BUYER DECLARES PAYMENT
  // ---------------------------------------------------

  const declarePayment = useCallback(
    async (order: FarmOrder) => {
      const reference = (
        paymentReferences[order.id] || ""
      ).trim();

      const note = (
        paymentNotes[order.id] || ""
      ).trim();

      if (!reference && !note) {
        showMessage(
          "Payment details required",
          "Enter a payment transaction reference or payment note."
        );
        return;
      }

      await runOrderAction(
        order.id,
        "payment-declared",
        {
          payment_reference: reference || undefined,
          payment_note: note || undefined,
        },
        "Your payment declaration has been sent to the farmer."
      );

      setPaymentReferences((previous) => ({
        ...previous,
        [order.id]: "",
      }));

      setPaymentNotes((previous) => ({
        ...previous,
        [order.id]: "",
      }));
    },
    [
      paymentReferences,
      paymentNotes,
      runOrderAction,
    ]
  );

  // ---------------------------------------------------
  // FARMER CONFIRMS PAYMENT
  // ---------------------------------------------------

  const confirmPayment = useCallback(
    async (order: FarmOrder) => {
      await runOrderAction(
        order.id,
        "payment-confirmed",
        undefined,
        "You have confirmed receipt of the buyer's payment."
      );
    },
    [runOrderAction]
  );

  // ---------------------------------------------------
  // FARMER UPDATES FULFILMENT
  // ---------------------------------------------------

  const updateFulfillment = useCallback(
    async (
      order: FarmOrder,
      fulfillmentStatus:
        | "preparing"
        | "ready"
        | "dispatched"
        | "delivered"
    ) => {
      await runOrderAction(
        order.id,
        "fulfillment",
        {
          fulfillment_status: fulfillmentStatus,
        },
        `Order fulfilment updated to ${readableStatus(
          fulfillmentStatus
        )}.`
      );
    },
    [runOrderAction]
  );

  // ---------------------------------------------------
  // BUYER CONFIRMS RECEIPT
  // ---------------------------------------------------

  const confirmReceipt = useCallback(
    async (order: FarmOrder) => {
      await runOrderAction(
        order.id,
        "confirm-receipt",
        undefined,
        "You have confirmed receipt. The order is now completed."
      );
    },
    [runOrderAction]
  );

  // ---------------------------------------------------
  // BUYER REPORTS ISSUE
  // ---------------------------------------------------

  const reportIssue = useCallback(
    async (order: FarmOrder) => {
      const description = (
        issueDescriptions[order.id] || ""
      ).trim();

      if (description.length < 5) {
        showMessage(
          "More information required",
          "Please describe the issue using at least 5 characters."
        );
        return;
      }

      if (description.length > 2000) {
        showMessage(
          "Description too long",
          "Please keep the description below 2,000 characters."
        );
        return;
      }

      await runOrderAction(
        order.id,
        "report-issue",
        { description },
        "Your issue report has been submitted."
      );

      setIssueDescriptions((previous) => ({
        ...previous,
        [order.id]: "",
      }));
    },
    [issueDescriptions, runOrderAction]
  );

  // ---------------------------------------------------
  // FARMER SUBMITS COMMISSION PAYMENT
  // ---------------------------------------------------

  const submitCommission = useCallback(
    async (order: FarmOrder) => {
      const reference = (
        commissionReferences[order.id] || ""
      ).trim();

      const note = (
        commissionNotes[order.id] || ""
      ).trim();

      if (!reference) {
        showMessage(
          "Transaction reference required",
          "Enter the MoMo or payment transaction reference."
        );
        return;
      }

      await runOrderAction(
        order.id,
        "commission/submit",
        {
          transaction_reference: reference,
          payment_note: note || undefined,
        },
        "Your commission payment reference has been submitted for admin verification."
      );

      setCommissionReferences((previous) => ({
        ...previous,
        [order.id]: "",
      }));

      setCommissionNotes((previous) => ({
        ...previous,
        [order.id]: "",
      }));
    },
    [
      commissionReferences,
      commissionNotes,
      runOrderAction,
    ]
  );

  // ---------------------------------------------------
  // LOADING SCREEN
  // ---------------------------------------------------

  if (loading) {
    return (
      <View style={styles.loadingScreen}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={NAVY}
        />

        <View style={styles.loadingLogo}>
          <Text style={styles.loadingLogoText}>📋</Text>
        </View>

        <Text style={styles.loadingTitle}>
          FARM ORDERS
        </Text>

        <ActivityIndicator
          size="large"
          color={GOLD}
          style={{ marginTop: 20 }}
        />

        <Text style={styles.loadingSubtitle}>
          Loading your farm transactions...
        </Text>
      </View>
    );
  }

  // ---------------------------------------------------
  // MAIN SCREEN
  // ---------------------------------------------------

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={NAVY}
      />

      <FlatList
        data={filteredOrders}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={NAVY}
            colors={[NAVY, GOLD]}
          />
        }
        ListHeaderComponent={
          <View>
            <LinearGradient
              colors={[NAVY, NAVY_LIGHT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.header}
            >
              <View style={styles.headerTop}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => router.back()}
                  style={styles.backButton}
                >
                  <Text style={styles.backButtonText}>‹</Text>
                </TouchableOpacity>

                <View style={styles.headerBrand}>
                  <Text style={styles.headerEyebrow}>
                    NASARA FARM
                  </Text>
                  <Text style={styles.headerTitle}>
                    Farm Orders
                  </Text>
                </View>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={onRefresh}
                  style={styles.refreshButton}
                >
                  <Text style={styles.refreshButtonText}>↻</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.headerDescription}>
                Manage produce orders, payment declarations,
                deliveries and farmer commissions.
              </Text>

              <View style={styles.statsRow}>
                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>
                    {orders.length}
                  </Text>
                  <Text style={styles.statLabel}>
                    Total orders
                  </Text>
                </View>

                <View style={styles.statDivider} />

                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>
                    {buyerOrders.length}
                  </Text>
                  <Text style={styles.statLabel}>
                    As buyer
                  </Text>
                </View>

                <View style={styles.statDivider} />

                <View style={styles.statBox}>
                  <Text style={styles.statNumber}>
                    {farmerOrders.length}
                  </Text>
                  <Text style={styles.statLabel}>
                    As farmer
                  </Text>
                </View>
              </View>
            </LinearGradient>

            <View style={styles.infoBanner}>
              <Text style={styles.infoIcon}>ℹ️</Text>
              <Text style={styles.infoText}>
                Buyers and farmers arrange payment directly.
                Nasara records payment declarations and
                confirmations; it does not collect the
                produce payment.
              </Text>
            </View>

            <View style={styles.filterHeading}>
              <Text style={styles.sectionTitle}>
                Your transactions
              </Text>
              <Text style={styles.sectionCaption}>
                Select a view
              </Text>
            </View>

            <View style={styles.filterRow}>
              {(
                [
                  ["all", "All Orders"],
                  ["buyer", "As Buyer"],
                  ["farmer", "As Farmer"],
                ] as [RoleFilter, string][]
              ).map(([value, label]) => {
                const active = selectedRole === value;

                return (
                  <TouchableOpacity
                    key={value}
                    activeOpacity={0.85}
                    onPress={() => setSelectedRole(value)}
                    style={[
                      styles.filterButton,
                      active && styles.filterButtonActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterButtonText,
                        active && styles.filterButtonTextActive,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <FarmOrderCard
            order={item}
            currentUserId={currentUserId}
            working={workingOrderId === item.id}
            paymentReference={paymentReferences[item.id] || ""}
            paymentNote={paymentNotes[item.id] || ""}
            issueDescription={issueDescriptions[item.id] || ""}
            commissionReference={
              commissionReferences[item.id] || ""
            }
            commissionNote={commissionNotes[item.id] || ""}
            onPaymentReferenceChange={(value) =>
              setPaymentReferences((previous) => ({
                ...previous,
                [item.id]: value,
              }))
            }
            onPaymentNoteChange={(value) =>
              setPaymentNotes((previous) => ({
                ...previous,
                [item.id]: value,
              }))
            }
            onIssueDescriptionChange={(value) =>
              setIssueDescriptions((previous) => ({
                ...previous,
                [item.id]: value,
              }))
            }
            onCommissionReferenceChange={(value) =>
              setCommissionReferences((previous) => ({
                ...previous,
                [item.id]: value,
              }))
            }
            onCommissionNoteChange={(value) =>
              setCommissionNotes((previous) => ({
                ...previous,
                [item.id]: value,
              }))
            }
            onAccept={() => decideOrder(item, "accepted")}
            onReject={() => decideOrder(item, "rejected")}
            onDeclarePayment={() => declarePayment(item)}
            onConfirmPayment={() => confirmPayment(item)}
            onUpdateFulfillment={(status) =>
              updateFulfillment(item, status)
            }
            onConfirmReceipt={() => confirmReceipt(item)}
            onReportIssue={() => reportIssue(item)}
            onSubmitCommission={() => submitCommission(item)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🌾</Text>

            <Text style={styles.emptyTitle}>
              No Farm Orders yet
            </Text>

            <Text style={styles.emptyDescription}>
              Orders you place as a buyer and orders you
              receive as a farmer will appear here.
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push("/farm/marketplace")}
              style={styles.marketplaceButton}
            >
              <Text style={styles.marketplaceButtonText}>
                Explore Farm Marketplace
              </Text>
            </TouchableOpacity>
          </View>
        }
        ListFooterComponent={<View style={{ height: 25 }} />}
      />
    </View>
  );
}

// =====================================================
// FARM ORDER CARD
// =====================================================

function FarmOrderCard({
  order,
  currentUserId,
  working,
  paymentReference,
  paymentNote,
  issueDescription,
  commissionReference,
  commissionNote,
  onPaymentReferenceChange,
  onPaymentNoteChange,
  onIssueDescriptionChange,
  onCommissionReferenceChange,
  onCommissionNoteChange,
  onAccept,
  onReject,
  onDeclarePayment,
  onConfirmPayment,
  onUpdateFulfillment,
  onConfirmReceipt,
  onReportIssue,
  onSubmitCommission,
}: {
  order: FarmOrder;
  currentUserId: string | null;
  working: boolean;
  paymentReference: string;
  paymentNote: string;
  issueDescription: string;
  commissionReference: string;
  commissionNote: string;
  onPaymentReferenceChange: (value: string) => void;
  onPaymentNoteChange: (value: string) => void;
  onIssueDescriptionChange: (value: string) => void;
  onCommissionReferenceChange: (value: string) => void;
  onCommissionNoteChange: (value: string) => void;
  onAccept: () => void;
  onReject: () => void;
  onDeclarePayment: () => void;
  onConfirmPayment: () => void;
  onUpdateFulfillment: (
    status: "preparing" | "ready" | "dispatched" | "delivered"
  ) => void;
  onConfirmReceipt: () => void;
  onReportIssue: () => void;
  onSubmitCommission: () => void;
}) {
  const isBuyer = order.buyer_id === currentUserId;
  const isFarmer = order.farmer_id === currentUserId;

  const orderStatus = String(order.status || "").toLowerCase();
  const paymentStatus = String(
    order.payment_status || "pending"
  ).toLowerCase();
  const fulfillmentStatus = String(
    order.fulfillment_status || "pending"
  ).toLowerCase();

  const commission = order.commission;

  const commissionStatus = String(
    commission?.payment_status || ""
  ).toLowerCase();

  const completed = isOrderCompleted(order);
  const rejected = isOrderRejected(order);

  const items = Array.isArray(order.items)
    ? order.items
    : [];

  const [showIssueForm, setShowIssueForm] = useState(false);
  const [showCommissionForm, setShowCommissionForm] =
    useState(false);

  const [showDetails, setShowDetails] = useState(true);
  const [reviewLoading, setReviewLoading] = useState(false);
const [reviewSaving, setReviewSaving] = useState(false);
const [showReviewForm, setShowReviewForm] = useState(false);

const [reviewRating, setReviewRating] = useState(5);
const [reviewComment, setReviewComment] = useState("");

const [existingReview, setExistingReview] = useState<any>(null);

useEffect(() => {
  let active = true;

  const loadReview = async () => {
    if (!isBuyer || !completed) {
      return;
    }

    setReviewLoading(true);

    try {
      const { data, error } = await supabase
        .from("reviews")
        .select("id, rating, comment, created_at")
        .eq("farm_order_id", order.id)
        .eq("platform", "farm")
        .maybeSingle();

      if (error) throw error;

      if (active) {
        setExistingReview(data || null);
      }
    } catch (error: any) {
      console.log("Farm review loading error:", error.message);
    } finally {
      if (active) {
        setReviewLoading(false);
      }
    }
  };

  loadReview();

  return () => {
    active = false;
  };
}, [order.id, isBuyer, completed]);

const submitFarmReview = async () => {
  if (reviewRating < 1 || reviewRating > 5) {
    showMessage("Rating required", "Please select a star rating.");
    return;
  }

  // Farm reviews require a stock ID.
  // Use the first item to identify the order's produce.
  const firstStockId = items.find(
    (item) => item.farm_stock_id !== null &&
              item.farm_stock_id !== undefined
  )?.farm_stock_id;

  if (!firstStockId) {
    showMessage(
      "Unable to submit review",
      "The farm stock reference for this order could not be found."
    );
    return;
  }

  try {
    setReviewSaving(true);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError) throw authError;

    const user = authData.user;

    if (!user || user.id !== order.buyer_id) {
      throw new Error("Only the buyer can review this order.");
    }

    const { data, error } = await (supabase as any)
      .from("reviews")
      .insert({
        buyer_id: user.id,
        seller_id: order.farmer_id,
        farm_order_id: order.id,
        farm_stock_id: firstStockId,
        item_id: null,
        platform: "farm",
        rating: reviewRating,
        comment: reviewComment.trim() || null,
      })
      .select("id, rating, comment, created_at")
      .single();

    if (error) throw error;

    setExistingReview(data);
    setShowReviewForm(false);
    setReviewComment("");

    showMessage(
      "Review submitted",
      "Thank you for rating your farmer on Nasara."
    );
  } catch (error: any) {
    console.log("Farm review submission error:", error);

    showMessage(
      "Unable to submit review",
      error?.message ||
        "Please check your connection and try again."
    );
  } finally {
    setReviewSaving(false);
  }
};

  const canDeclarePayment =
    isBuyer &&
    orderStatus === "accepted" &&
    ["pending", "disputed"].includes(paymentStatus);

  const canConfirmPayment =
    isFarmer &&
    orderStatus === "accepted" &&
    paymentStatus === "payment_declared";

  const canConfirmReceipt =
    isBuyer &&
    orderStatus === "accepted" &&
    fulfillmentStatus === "delivered";

  const canReportIssue =
    isBuyer &&
    orderStatus === "accepted" &&
    ["dispatched", "delivered", "issue_reported"].includes(
      fulfillmentStatus
    );

  const canManageFulfillment =
    isFarmer &&
    orderStatus === "accepted" &&
    !["delivered", "issue_reported"].includes(
      fulfillmentStatus
    );

  const canSubmitCommission =
    isFarmer &&
    completed &&
    commission &&
    ["pending", "rejected"].includes(commissionStatus);

  const nextFulfillmentAction = (() => {
    if (fulfillmentStatus === "pending") {
      return {
        label: "Start Preparing Order",
        value: "preparing" as const,
      };
    }

    if (fulfillmentStatus === "preparing") {
      return {
        label: "Mark Ready",
        value: "ready" as const,
      };
    }

    if (fulfillmentStatus === "ready") {
      return {
        label: "Mark Dispatched",
        value: "dispatched" as const,
      };
    }

    if (fulfillmentStatus === "dispatched") {
      return {
        label: "Mark Delivered",
        value: "delivered" as const,
      };
    }

    return null;
  })();

  return (
    <View style={styles.orderCard}>
      {/* CARD HEADER */}

      <View style={styles.orderCardHeader}>
        <View style={styles.orderNumberArea}>
          <View style={styles.orderIcon}>
            <Text style={styles.orderIconText}>🌾</Text>
          </View>

          <View style={{ flex: 1 }}>
            <Text style={styles.orderNumber}>
              FARM ORDER
            </Text>

            <Text
              numberOfLines={1}
              style={styles.orderId}
            >
              #{String(order.id).slice(0, 12)}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.statusBadge,
            {
              backgroundColor: getStatusColor(order.status),
            },
          ]}
        >
          <Text style={styles.statusBadgeText}>
            {readableStatus(order.status)}
          </Text>
        </View>
      </View>

      <Text style={styles.orderDate}>
        Placed {formatDate(order.created_at)}
      </Text>

      {/* ROLE LABEL */}

      <View style={styles.roleBanner}>
        <Text style={styles.roleBannerText}>
          {isBuyer
            ? "🛒 You placed this order"
            : isFarmer
              ? "👨🏾‍🌾 You received this order"
              : "Farm transaction"}
        </Text>
      </View>

      {/* ITEMS */}

      <View style={styles.itemsSection}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => setShowDetails(!showDetails)}
          style={styles.itemsHeading}
        >
          <Text style={styles.itemsTitle}>
            Order items ({items.length})
          </Text>

          <Text style={styles.expandText}>
            {showDetails ? "Hide −" : "View +"}
          </Text>
        </TouchableOpacity>

        {showDetails &&
          items.map((item, index) => (
            <View
              key={`${item.id || item.farm_stock_id || index}`}
              style={styles.itemRow}
            >
              <View style={styles.itemBullet}>
                <Text style={styles.itemBulletText}>
                  {index + 1}
                </Text>
              </View>

              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>
                  {item.product_name || "Farm produce"}
                </Text>

                <Text style={styles.itemQuantity}>
                  {Number(item.quantity || 0).toLocaleString()}{" "}
                  {item.unit || "units"} ×{" "}
                  {formatMoney(item.unit_price)}
                </Text>
              </View>

              <Text style={styles.itemTotal}>
                {formatMoney(item.line_total)}
              </Text>
            </View>
          ))}
      </View>

      {/* PRICE SUMMARY */}

      <View style={styles.summaryBox}>
        <SummaryRow
          label="Produce subtotal"
          value={formatMoney(order.subtotal)}
        />

        <SummaryRow
          label="Delivery fee"
          value={formatMoney(order.delivery_fee)}
        />

        <View style={styles.summaryDivider} />

        <SummaryRow
          label="Total order value"
          value={formatMoney(getOrderTotal(order))}
          strong
        />
      </View>

      {/* PAYMENT */}

      <View style={styles.statusSection}>
        <Text style={styles.sectionLabel}>
          PAYMENT STATUS
        </Text>

        <View style={styles.statusLine}>
          <Text style={styles.statusLineLabel}>
            Payment
          </Text>

          <StatusText value={paymentStatus} />
        </View>

        {order.payment_method ? (
          <View style={styles.statusLine}>
            <Text style={styles.statusLineLabel}>
              Payment method
            </Text>

            <Text style={styles.statusLineValue}>
              {readableStatus(order.payment_method)}
            </Text>
          </View>
        ) : null}

        {order.payment_reference ? (
          <View style={styles.referenceBox}>
            <Text style={styles.referenceLabel}>
              Buyer payment reference
            </Text>

            <Text style={styles.referenceValue}>
              {order.payment_reference}
            </Text>
          </View>
        ) : null}

        {order.payment_note ? (
          <Text style={styles.noteText}>
            Payment note: {order.payment_note}
          </Text>
        ) : null}
      </View>

      {/* FULFILMENT */}

      <View style={styles.statusSection}>
        <Text style={styles.sectionLabel}>
          ORDER FULFILMENT
        </Text>

        <View style={styles.statusLine}>
          <Text style={styles.statusLineLabel}>
            Delivery progress
          </Text>

          <StatusText value={fulfillmentStatus} />
        </View>
      </View>

      {/* ORDER NOTES */}

      {order.buyer_note ? (
        <View style={styles.noteBox}>
          <Text style={styles.noteTitle}>
            Buyer's note
          </Text>

          <Text style={styles.noteText}>
            {order.buyer_note}
          </Text>
        </View>
      ) : null}

      {order.farmer_note ? (
        <View style={styles.noteBox}>
          <Text style={styles.noteTitle}>
            Farmer's note
          </Text>

          <Text style={styles.noteText}>
            {order.farmer_note}
          </Text>
        </View>
      ) : null}

      {order.issue_description ? (
        <View style={styles.issueBox}>
          <Text style={styles.issueTitle}>
            Reported issue
          </Text>

          <Text style={styles.issueText}>
            {order.issue_description}
          </Text>
        </View>
      ) : null}

      {/* FARMER: ACCEPT OR REJECT */}

      {isFarmer &&
        orderStatus === "awaiting_farmer_response" && (
          <View style={styles.actionSection}>
            <Text style={styles.actionHeading}>
              Respond to this order
            </Text>

            <Text style={styles.actionDescription}>
              Review the produce, quantities and agreed prices
              before accepting.
            </Text>

            <View style={styles.twoButtonRow}>
              <ActionButton
                label="Reject Order"
                color={RED}
                disabled={working}
                onPress={onReject}
              />

              <ActionButton
                label="Accept Order"
                color={GREEN}
                disabled={working}
                onPress={onAccept}
              />
            </View>
          </View>
        )}

      {/* BUYER: DECLARE PAYMENT */}

      {canDeclarePayment && (
        <View style={styles.actionSection}>
          <Text style={styles.actionHeading}>
            Declare your payment
          </Text>

          <Text style={styles.actionDescription}>
            After paying the farmer directly, submit your
            transaction reference or a payment note.
          </Text>

          <TextInput
            value={paymentReference}
            onChangeText={onPaymentReferenceChange}
            placeholder="MoMo / bank transaction reference"
            placeholderTextColor="#9AA3B2"
            style={styles.textInput}
          />

          <TextInput
            value={paymentNote}
            onChangeText={onPaymentNoteChange}
            placeholder="Optional payment note"
            placeholderTextColor="#9AA3B2"
            style={[styles.textInput, styles.multilineInput]}
            multiline
            textAlignVertical="top"
          />

          <ActionButton
            label="Submit Payment Declaration"
            color={NAVY}
            disabled={working}
            loading={working}
            onPress={onDeclarePayment}
          />
        </View>
      )}

      {/* FARMER: CONFIRM PAYMENT */}

      {canConfirmPayment && (
        <View style={styles.actionSection}>
          <Text style={styles.actionHeading}>
            Confirm buyer payment
          </Text>

          <Text style={styles.actionDescription}>
            Confirm only after you have personally verified
            that the payment has reached you.
          </Text>

          <ActionButton
            label="Confirm Payment Received"
            color={GREEN}
            disabled={working}
            loading={working}
            onPress={onConfirmPayment}
          />
        </View>
      )}

      {/* FARMER: FULFILMENT ACTIONS */}

      {canManageFulfillment && nextFulfillmentAction && (
        <View style={styles.actionSection}>
          <Text style={styles.actionHeading}>
            Manage fulfilment
          </Text>

          <Text style={styles.actionDescription}>
            Update the buyer as you prepare and deliver the
            produce.
          </Text>

          <ActionButton
            label={nextFulfillmentAction.label}
            color={BLUE}
            disabled={working}
            loading={working}
            onPress={() =>
              onUpdateFulfillment(
                nextFulfillmentAction.value
              )
            }
          />
        </View>
      )}

      {/* BUYER: CONFIRM RECEIPT */}

      {canConfirmReceipt && (
        <View style={styles.actionSection}>
          <Text style={styles.actionHeading}>
            Confirm you received your order
          </Text>

          <Text style={styles.actionDescription}>
            Confirm only after you have received and checked
            the produce.
          </Text>

          <ActionButton
            label="Confirm Order Received"
            color={GREEN}
            disabled={working}
            loading={working}
            onPress={onConfirmReceipt}
          />
        </View>
      )}

      {/* BUYER: REPORT ISSUE */}

      {canReportIssue && !completed && (
        <View style={styles.actionSection}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setShowIssueForm(!showIssueForm)}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryActionText}>
              {showIssueForm
                ? "Close issue report"
                : "Report a delivery or product issue"}
            </Text>
          </TouchableOpacity>

          {showIssueForm && (
            <View style={{ marginTop: 10 }}>
              <TextInput
                value={issueDescription}
                onChangeText={onIssueDescriptionChange}
                placeholder="Describe the problem with your order..."
                placeholderTextColor="#9AA3B2"
                multiline
                textAlignVertical="top"
                style={[
                  styles.textInput,
                  styles.issueInput,
                ]}
                maxLength={2000}
              />

              <Text style={styles.characterCount}>
                {issueDescription.length}/2000
              </Text>

              <ActionButton
                label="Submit Issue Report"
                color={RED}
                disabled={working}
                loading={working}
                onPress={onReportIssue}
              />
            </View>
          )}
        </View>
      )}

      {/* BUYER FARM REVIEW */}

{isBuyer && completed && (
  <View style={styles.reviewBox}>
    <Text style={styles.reviewHeading}>
      ⭐ RATE YOUR FARMER
    </Text>

    <Text style={styles.reviewDescription}>
      Share your experience with this farmer to help
      other buyers make informed decisions.
    </Text>

    {reviewLoading ? (
      <ActivityIndicator
        size="small"
        color={GREEN}
        style={{ marginTop: 12 }}
      />
    ) : existingReview ? (
      <View style={styles.reviewSubmitted}>
        <Text style={styles.reviewSubmittedTitle}>
          ✓ Your review has been submitted
        </Text>

        <View style={styles.reviewStars}>
          {Array.from({ length: 5 }).map((_, index) => (
            <Text
              key={index}
              style={{
                fontSize: 23,
                color:
                  index < Number(existingReview.rating)
                    ? GOLD
                    : "#D9DEE7",
              }}
            >
              ★
            </Text>
          ))}
        </View>

        {existingReview.comment ? (
          <Text style={styles.reviewComment}>
            "{existingReview.comment}"
          </Text>
        ) : null}

        <Text style={styles.reviewDate}>
          Reviewed {formatDate(existingReview.created_at)}
        </Text>
      </View>
    ) : (
      <>
        {!showReviewForm ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => setShowReviewForm(true)}
            style={styles.reviewButton}
          >
            <Text style={styles.reviewButtonText}>
              ★  Rate Farmer
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.reviewForm}>
            <Text style={styles.reviewQuestion}>
              How was your experience?
            </Text>

            <View style={styles.reviewStars}>
              {Array.from({ length: 5 }).map((_, index) => {
                const value = index + 1;
                const selected = value <= reviewRating;

                return (
                  <TouchableOpacity
                    key={value}
                    activeOpacity={0.7}
                    onPress={() => setReviewRating(value)}
                    style={styles.reviewStarButton}
                  >
                    <Text
                      style={{
                        fontSize: 34,
                        color: selected ? GOLD : "#D9DEE7",
                      }}
                    >
                      ★
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.reviewRatingLabel}>
              {reviewRating === 5
                ? "Excellent"
                : reviewRating === 4
                  ? "Very good"
                  : reviewRating === 3
                    ? "Good"
                    : reviewRating === 2
                      ? "Fair"
                      : "Poor"}
            </Text>

            <TextInput
              value={reviewComment}
              onChangeText={setReviewComment}
              placeholder="Write about your experience (optional)"
              placeholderTextColor="#9AA3B2"
              multiline
              maxLength={1000}
              textAlignVertical="top"
              style={styles.reviewInput}
            />

            <Text style={styles.reviewCharacterCount}>
              {reviewComment.length}/1000
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={reviewSaving}
              onPress={submitFarmReview}
              style={[
                styles.reviewButton,
                reviewSaving && styles.disabledButton,
              ]}
            >
              {reviewSaving ? (
                <ActivityIndicator color={WHITE} />
              ) : (
                <Text style={styles.reviewButtonText}>
                  Submit Review
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              disabled={reviewSaving}
              onPress={() => setShowReviewForm(false)}
              style={styles.reviewCancelButton}
            >
              <Text style={styles.reviewCancelText}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </>
    )}
  </View>
)}

      {/* COMPLETED ORDER */}

      {completed && (
        <View style={styles.completedBanner}>
          <Text style={styles.completedIcon}>✓</Text>

          <View style={{ flex: 1 }}>
            <Text style={styles.completedTitle}>
              Order completed
            </Text>

            <Text style={styles.completedDescription}>
              The buyer has confirmed receipt of the produce.
            </Text>
          </View>
        </View>
      )}

      {/* COMMISSION */}

      {isFarmer && completed && commission && (
        <View style={styles.commissionBox}>
          <Text style={styles.commissionHeading}>
            NASARA FARM COMMISSION
          </Text>

          <Text style={styles.commissionDescription}>
            Commission is 5% of the produce subtotal.
            Delivery fees are excluded.
          </Text>

          <View style={styles.commissionAmountBox}>
            <Text style={styles.commissionAmountLabel}>
              Commission payable
            </Text>

            <Text style={styles.commissionAmount}>
              {formatMoney(commission.commission_amount)}
            </Text>
          </View>

          {/* OFFICIAL NASARA MOMO PAYMENT DETAILS */}

          {["pending", "rejected"].includes(commissionStatus) && (
            <View style={styles.momoPaymentBox}>
              <Text style={styles.momoPaymentHeading}>
                PAY NASARA COMMISSION
              </Text>

              <Text style={styles.momoPaymentDescription}>
                Send the commission amount above to Nasara's
                official MoMo account. After completing the
                transfer, enter your transaction reference below.
              </Text>

              <View style={styles.momoDetailRow}>
                <Text style={styles.momoDetailLabel}>
                  Payee
                </Text>
                <Text style={styles.momoDetailValue}>
                  Nasara Market
                </Text>
              </View>

              <View style={styles.momoDetailRow}>
                <Text style={styles.momoDetailLabel}>
                  Network
                </Text>
                <Text style={styles.momoDetailValue}>
                  MTN MoMo
                </Text>
              </View>

              <View style={styles.momoNumberBox}>
                <Text style={styles.momoNumberLabel}>
                  OFFICIAL NASARA MOMO NUMBER
                </Text>
                <Text style={styles.momoNumber}>
                  0539703374
                </Text>
              </View>

              <Text style={styles.momoWarning}>
                Please verify the payee name is Nasara Market
                before confirming your transfer.
              </Text>
            </View>
          )}

          {/* COMMISSION PAYMENT STATUS */}

          <View style={styles.statusLine}>
            <Text style={styles.statusLineLabel}>
              Commission payment
            </Text>

            <StatusText value={commissionStatus || "pending"} />
          </View>

          {commission.transaction_reference ? (
            <View style={styles.referenceBox}>
              <Text style={styles.referenceLabel}>
                Submitted transaction reference
              </Text>

              <Text style={styles.referenceValue}>
                {commission.transaction_reference}
              </Text>
            </View>
          ) : null}

          {commission.payment_status === "payment_submitted" && (
            <View style={styles.commissionPendingBox}>
              <Text style={styles.commissionPendingTitle}>
                Payment submitted for verification
              </Text>
              <Text style={styles.commissionPendingText}>
                Nasara's admin team will verify your MoMo
                transaction. Please wait for the approval
                decision.
              </Text>
            </View>
          )}

          {commission.payment_status === "approved" && (
            <View style={styles.commissionApprovedBox}>
              <Text style={styles.commissionApprovedTitle}>
                ✓ Commission payment approved
              </Text>
              <Text style={styles.commissionApprovedText}>
                Nasara has verified and approved your commission
                payment.
              </Text>
              {commission.verified_at ? (
                <Text style={styles.commissionVerifiedDate}>
                  Verified: {formatDate(commission.verified_at)}
                </Text>
              ) : null}
            </View>
          )}

          {commission.payment_status === "rejected" && (
            <View style={styles.commissionRejectedBox}>
              <Text style={styles.commissionRejectedTitle}>
                Commission payment not approved
              </Text>
              <Text style={styles.commissionRejectedText}>
                Please review the admin's note, resolve the
                issue and submit the correct transaction
                reference again.
              </Text>
            </View>
          )}

          {commission.admin_note ? (
            <Text style={styles.noteText}>
              Admin note: {commission.admin_note}
            </Text>
          ) : null}

          {canSubmitCommission && (
            <View style={{ marginTop: 10 }}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() =>
                  setShowCommissionForm(!showCommissionForm)
                }
                style={styles.secondaryAction}
              >
                <Text style={styles.secondaryActionText}>
                  {showCommissionForm
                    ? "Close commission form"
                    : commissionStatus === "rejected"
                      ? "Resubmit Commission Payment"
                      : "I Have Paid — Submit Reference"}
                </Text>
              </TouchableOpacity>

              {showCommissionForm && (
                <View style={{ marginTop: 10 }}>
                  <Text style={styles.commissionFormInstruction}>
                    Enter the transaction reference shown in
                    your MTN MoMo payment confirmation.
                  </Text>

                  <TextInput
                    value={commissionReference}
                    onChangeText={onCommissionReferenceChange}
                    placeholder="MoMo transaction reference"
                    placeholderTextColor="#9AA3B2"
                    style={styles.textInput}
                    autoCapitalize="characters"
                  />

                  <TextInput
                    value={commissionNote}
                    onChangeText={onCommissionNoteChange}
                    placeholder="Optional payment note"
                    placeholderTextColor="#9AA3B2"
                    style={styles.textInput}
                  />

                  <ActionButton
                    label="Submit Payment Reference"
                    color={NAVY}
                    disabled={working}
                    loading={working}
                    onPress={onSubmitCommission}
                  />
                </View>
              )}
            </View>
          )}
        </View>
      )}

      {/* REJECTED / CANCELLED */}

      {rejected && (
        <View style={styles.rejectedBanner}>
          <Text style={styles.rejectedTitle}>
            This order is {readableStatus(order.status).toLowerCase()}
          </Text>

          <Text style={styles.rejectedDescription}>
            No further order actions are available.
          </Text>
        </View>
      )}

      {/* WORKING INDICATOR */}

      {working && (
        <View style={styles.workingRow}>
          <ActivityIndicator size="small" color={GOLD} />
          <Text style={styles.workingText}>
            Updating order...
          </Text>
        </View>
      )}
    </View>
  );
}

// =====================================================
// SUMMARY ROW
// =====================================================

function SummaryRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text
        style={[
          styles.summaryLabel,
          strong && styles.summaryLabelStrong,
        ]}
      >
        {label}
      </Text>

      <Text
        style={[
          styles.summaryValue,
          strong && styles.summaryValueStrong,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

// =====================================================
// STATUS TEXT
// =====================================================

function StatusText({ value }: { value: string }) {
  return (
    <View
      style={[
        styles.smallStatusBadge,
        {
          backgroundColor: `${getStatusColor(value)}15`,
        },
      ]}
    >
      <Text
        style={[
          styles.smallStatusText,
          {
            color: getStatusColor(value),
          },
        ]}
      >
        {readableStatus(value)}
      </Text>
    </View>
  );
}

// =====================================================
// ACTION BUTTON
// =====================================================

function ActionButton({
  label,
  color,
  disabled,
  loading,
  onPress,
}: {
  label: string;
  color: string;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.actionButton,
        {
          backgroundColor: color,
        },
        (disabled || loading) && styles.disabledButton,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={WHITE} />
      ) : (
        <Text style={styles.actionButtonText}>
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

// =====================================================
// TWO BUTTON ROW
// =====================================================

function TwoButtonRowPlaceholder() {
  return null;
}

function TwoButtonRowUnused() {
  return null;
}

function ActionButtonRowPlaceholder() {
  return null;
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  listContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 30,
  },

  // HEADER

  header: {
    borderRadius: 19,
    padding: 16,
    marginBottom: 12,
    overflow: "hidden",
  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
  },

  backButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 10,
  },

  backButtonText: {
    color: WHITE,
    fontSize: 27,
    lineHeight: 29,
    fontWeight: "700",
  },

  headerBrand: {
    flex: 1,
  },

  headerEyebrow: {
    color: GOLD,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.5,
  },

  headerTitle: {
    color: WHITE,
    fontSize: 19,
    fontWeight: "900",
    marginTop: 2,
  },

  refreshButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
  },

  refreshButtonText: {
    color: GOLD,
    fontSize: 23,
    fontWeight: "900",
  },

  headerDescription: {
    color: "#D6DFEC",
    fontSize: 10,
    lineHeight: 16,
    marginTop: 13,
  },

  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 15,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.16)",
  },

  statBox: {
    flex: 1,
    alignItems: "center",
  },

  statNumber: {
    color: GOLD,
    fontSize: 17,
    fontWeight: "900",
  },

  statLabel: {
    color: "#D6DFEC",
    fontSize: 8,
    marginTop: 3,
  },

  statDivider: {
    width: 1,
    height: 27,
    backgroundColor: "rgba(255,255,255,0.18)",
  },

  // INFO

  infoBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#EDF4FF",
    borderWidth: 1,
    borderColor: "#D8E6FA",
    padding: 11,
    borderRadius: 11,
    marginBottom: 17,
  },

  infoIcon: {
    fontSize: 14,
    marginRight: 8,
  },

  infoText: {
    flex: 1,
    color: "#35516F",
    fontSize: 9,
    lineHeight: 15,
  },

  // FILTERS

  filterHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 9,
  },

  sectionTitle: {
    color: NAVY,
    fontSize: 15,
    fontWeight: "900",
  },

  sectionCaption: {
    color: MUTED,
    fontSize: 9,
  },

  filterRow: {
    flexDirection: "row",
    gap: 7,
    marginBottom: 14,
  },

  filterButton: {
    flex: 1,
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 9,
    paddingVertical: 10,
    alignItems: "center",
  },

  filterButtonActive: {
    backgroundColor: NAVY,
    borderColor: NAVY,
  },

  filterButtonText: {
    color: "#566276",
    fontSize: 9,
    fontWeight: "800",
  },

  filterButtonTextActive: {
    color: GOLD,
  },

  // ORDER CARD

  orderCard: {
    backgroundColor: WHITE,
    borderRadius: 15,
    padding: 12,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: NAVY,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.045,
    shadowRadius: 5,
    elevation: 2,
  },

  orderCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  orderNumberArea: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 7,
  },

  orderIcon: {
    width: 37,
    height: 37,
    borderRadius: 11,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 9,
  },

  orderIconText: {
    fontSize: 19,
  },

  orderNumber: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.6,
  },

  orderId: {
    color: MUTED,
    fontSize: 8,
    marginTop: 3,
  },

  statusBadge: {
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 6,
    maxWidth: 125,
  },

  statusBadgeText: {
    color: WHITE,
    fontSize: 8,
    fontWeight: "900",
    textAlign: "center",
  },

  orderDate: {
    color: MUTED,
    fontSize: 8,
    marginTop: 8,
  },

  roleBanner: {
    backgroundColor: "#F5F6F9",
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 7,
    marginTop: 10,
  },

  roleBannerText: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "800",
  },

  // ITEMS

  itemsSection: {
    marginTop: 13,
  },

  itemsHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F2F5",
  },

  itemsTitle: {
    color: TEXT,
    fontSize: 11,
    fontWeight: "900",
  },

  expandText: {
    color: "#A4772D",
    fontSize: 9,
    fontWeight: "900",
  },

  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },

  itemBullet: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },

  itemBulletText: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "900",
  },

  itemInfo: {
    flex: 1,
  },

  itemName: {
    color: TEXT,
    fontSize: 10,
    fontWeight: "800",
  },

  itemQuantity: {
    color: MUTED,
    fontSize: 8,
    marginTop: 3,
  },

  itemTotal: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "900",
    marginLeft: 5,
  },

  // SUMMARY

  summaryBox: {
    backgroundColor: "#F8F9FB",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },

  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },

  summaryLabel: {
    color: MUTED,
    fontSize: 9,
  },

  summaryValue: {
    color: TEXT,
    fontSize: 9,
    fontWeight: "700",
  },

  summaryLabelStrong: {
    color: NAVY,
    fontWeight: "900",
  },

  summaryValueStrong: {
    color: GREEN,
    fontSize: 12,
    fontWeight: "900",
  },

  summaryDivider: {
    height: 1,
    backgroundColor: BORDER,
    marginVertical: 5,
  },

  // STATUS

  statusSection: {
    marginTop: 14,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: "#F0F2F5",
  },

  sectionLabel: {
    color: "#A4772D",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 8,
  },

  statusLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
  },

  statusLineLabel: {
    color: MUTED,
    fontSize: 9,
  },

  statusLineValue: {
    color: TEXT,
    fontSize: 9,
    fontWeight: "800",
  },

  smallStatusBadge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },

  smallStatusText: {
    fontSize: 8,
    fontWeight: "900",
  },

  // NOTES

  noteBox: {
    backgroundColor: "#F8F9FB",
    borderRadius: 9,
    padding: 10,
    marginTop: 10,
  },

  noteTitle: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "900",
    marginBottom: 4,
  },

  noteText: {
    color: MUTED,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 6,
  },

  issueBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 9,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#FECACA",
  },

  issueTitle: {
    color: RED,
    fontSize: 9,
    fontWeight: "900",
    marginBottom: 4,
  },

  issueText: {
    color: "#7F1D1D",
    fontSize: 9,
    lineHeight: 15,
  },

  referenceBox: {
    backgroundColor: "#F4F6FA",
    padding: 9,
    borderRadius: 8,
    marginTop: 8,
  },

  referenceLabel: {
    color: MUTED,
    fontSize: 8,
  },

  referenceValue: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "900",
    marginTop: 4,
  },

  // ACTIONS

  actionSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F0F2F5",
  },

  actionHeading: {
    color: NAVY,
    fontSize: 11,
    fontWeight: "900",
  },

  actionDescription: {
    color: MUTED,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 5,
    marginBottom: 9,
  },

  actionButton: {
    minHeight: 39,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
  },

  actionButtonText: {
    color: WHITE,
    fontSize: 9,
    fontWeight: "900",
    textAlign: "center",
  },

  disabledButton: {
    opacity: 0.55,
  },

  twoButtonRow: {
    flexDirection: "row",
    gap: 8,
  },

  textInput: {
    backgroundColor: "#F8F9FB",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 10,
    fontSize: 10,
    color: TEXT,
    marginTop: 8,
    minHeight: 39,
  },

  multilineInput: {
    minHeight: 65,
  },

  issueInput: {
    minHeight: 95,
  },

  characterCount: {
    color: MUTED,
    fontSize: 8,
    textAlign: "right",
    marginTop: 4,
  },

  secondaryAction: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#F8F9FB",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: "center",
  },

  secondaryActionText: {
    color: NAVY,
    fontSize: 9,
    fontWeight: "900",
  },

  // COMPLETED / REJECTED

  completedBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 10,
    padding: 10,
    marginTop: 13,
  },

  completedIcon: {
    color: GREEN,
    fontSize: 19,
    fontWeight: "900",
    marginRight: 9,
  },

  completedTitle: {
    color: "#166534",
    fontSize: 10,
    fontWeight: "900",
  },

  completedDescription: {
    color: "#397653",
    fontSize: 8,
    lineHeight: 13,
    marginTop: 3,
  },

  rejectedBanner: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 9,
    padding: 10,
    marginTop: 12,
  },

  rejectedTitle: {
    color: RED,
    fontSize: 10,
    fontWeight: "900",
  },

  rejectedDescription: {
    color: "#991B1B",
    fontSize: 8,
    marginTop: 4,
  },

  // COMMISSION

  commissionBox: {
    backgroundColor: GOLD_LIGHT,
    borderWidth: 1,
    borderColor: "#F0DDB8",
    borderRadius: 11,
    padding: 11,
    marginTop: 13,
  },

  commissionHeading: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.6,
  },

  commissionDescription: {
    color: "#79633B",
    fontSize: 8,
    lineHeight: 14,
    marginTop: 5,
  },

  commissionAmountBox: {
    backgroundColor: WHITE,
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },

  commissionAmountLabel: {
    color: MUTED,
    fontSize: 8,
  },

  commissionAmount: {
    color: NAVY,
    fontSize: 17,
    fontWeight: "900",
    marginTop: 3,
  },
  // OFFICIAL NASARA MOMO PAYMENT

  momoPaymentBox: {
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: "#E8D5AE",
    borderRadius: 9,
    padding: 10,
    marginTop: 11,
  },

  momoPaymentHeading: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  momoPaymentDescription: {
    color: MUTED,
    fontSize: 9,
    lineHeight: 15,
    marginTop: 6,
    marginBottom: 8,
  },

  momoDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F2F5",
  },

  momoDetailLabel: {
    color: MUTED,
    fontSize: 9,
  },

  momoDetailValue: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "900",
  },

  momoNumberBox: {
    backgroundColor: GOLD_LIGHT,
    borderRadius: 8,
    padding: 10,
    marginTop: 9,
    alignItems: "center",
  },

  momoNumberLabel: {
    color: "#79633B",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  momoNumber: {
    color: NAVY,
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 1.5,
    marginTop: 4,
  },

  momoWarning: {
    color: "#8A5A16",
    fontSize: 8,
    lineHeight: 13,
    marginTop: 8,
  },

  commissionFormInstruction: {
    color: MUTED,
    fontSize: 9,
    lineHeight: 14,
    marginBottom: 3,
  },

  commissionPendingBox: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },

  commissionPendingTitle: {
    color: "#1D4ED8",
    fontSize: 9,
    fontWeight: "900",
  },

  commissionPendingText: {
    color: "#35516F",
    fontSize: 8,
    lineHeight: 14,
    marginTop: 4,
  },

  commissionApprovedBox: {
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },

  commissionApprovedTitle: {
    color: "#166534",
    fontSize: 10,
    fontWeight: "900",
  },

  commissionApprovedText: {
    color: "#397653",
    fontSize: 8,
    lineHeight: 14,
    marginTop: 4,
  },

  commissionVerifiedDate: {
    color: "#397653",
    fontSize: 8,
    marginTop: 5,
  },

  commissionRejectedBox: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },

  commissionRejectedTitle: {
    color: RED,
    fontSize: 9,
    fontWeight: "900",
  },

  commissionRejectedText: {
    color: "#991B1B",
    fontSize: 8,
    lineHeight: 14,
    marginTop: 4,
  },

  // WORKING

  workingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },

  workingText: {
    color: MUTED,
    fontSize: 8,
    marginLeft: 7,
  },

  // EMPTY

  emptyState: {
    backgroundColor: WHITE,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: "center",
    padding: 22,
    marginTop: 8,
  },

  emptyIcon: {
    fontSize: 37,
  },

  emptyTitle: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
    marginTop: 10,
  },

  emptyDescription: {
    color: MUTED,
    fontSize: 9,
    textAlign: "center",
    lineHeight: 15,
    marginTop: 6,
  },

  marketplaceButton: {
    backgroundColor: NAVY,
    borderRadius: 9,
    paddingHorizontal: 15,
    paddingVertical: 11,
    marginTop: 14,
  },

  marketplaceButtonText: {
    color: GOLD,
    fontSize: 9,
    fontWeight: "900",
  },

  // LOADING

  loadingScreen: {
    flex: 1,
    backgroundColor: NAVY,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingLogo: {
    width: 65,
    height: 65,
    borderRadius: 20,
    backgroundColor: GOLD,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingLogoText: {
    fontSize: 30,
  },

  loadingTitle: {
    color: WHITE,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 14,
  },

  loadingSubtitle: {
    color: "#D6DFEC",
    fontSize: 10,
    marginTop: 10,
  },
  // FARM REVIEWS

reviewBox: {
  backgroundColor: "#F8FAF7",
  borderWidth: 1,
  borderColor: "#DCEBDD",
  borderRadius: 11,
  padding: 12,
  marginTop: 13,
},

reviewHeading: {
  color: NAVY,
  fontSize: 10,
  fontWeight: "900",
  letterSpacing: 0.6,
},

reviewDescription: {
  color: MUTED,
  fontSize: 9,
  lineHeight: 15,
  marginTop: 5,
},

reviewButton: {
  backgroundColor: GREEN,
  borderRadius: 9,
  minHeight: 42,
  alignItems: "center",
  justifyContent: "center",
  paddingHorizontal: 12,
  paddingVertical: 10,
  marginTop: 12,
},

reviewButtonText: {
  color: WHITE,
  fontSize: 10,
  fontWeight: "900",
},

reviewForm: {
  marginTop: 12,
},

reviewQuestion: {
  color: NAVY,
  fontSize: 10,
  fontWeight: "800",
  textAlign: "center",
},

reviewStars: {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  marginTop: 8,
  gap: 5,
},

reviewStarButton: {
  paddingHorizontal: 3,
  paddingVertical: 3,
},

reviewRatingLabel: {
  color: "#A4772D",
  fontSize: 10,
  fontWeight: "900",
  textAlign: "center",
  marginTop: 3,
},

reviewInput: {
  backgroundColor: WHITE,
  borderWidth: 1,
  borderColor: BORDER,
  borderRadius: 9,
  padding: 11,
  minHeight: 85,
  fontSize: 10,
  color: TEXT,
  marginTop: 12,
},

reviewCharacterCount: {
  color: MUTED,
  fontSize: 8,
  textAlign: "right",
  marginTop: 4,
},

reviewCancelButton: {
  alignItems: "center",
  paddingVertical: 10,
},

reviewCancelText: {
  color: MUTED,
  fontSize: 9,
  fontWeight: "800",
},

reviewSubmitted: {
  backgroundColor: WHITE,
  borderRadius: 9,
  padding: 11,
  marginTop: 11,
  alignItems: "center",
},

reviewSubmittedTitle: {
  color: GREEN,
  fontSize: 10,
  fontWeight: "900",
},

reviewComment: {
  color: TEXT,
  fontSize: 10,
  lineHeight: 16,
  textAlign: "center",
  marginTop: 7,
},

reviewDate: {
  color: MUTED,
  fontSize: 8,
  marginTop: 7,
},
});