import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

type Withdrawal = {
  id: string;
  rider_id: string;
  amount: number | string | null;
  momo_name: string | null;
  momo_number: string | null;
  network: string | null;
  status: string | null;
  created_at: string | null;
  rider_name?: string;
};

type RiderEarning = {
  rider_id: string;
  amount: number | string | null;
};

type RiderSummary = {
  rider_id: string;
  rider_name: string;
  totalEarned: number;
  totalWithdrawn: number;
  pendingAmount: number;
  remainingBalance: number;
  requests: Withdrawal[];
};

const money = (amount: number) =>
  `GH₵ ${amount.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function RiderWithdrawals() {
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [earnings, setEarnings] = useState<RiderEarning[]>([]);
  const [profileNames, setProfileNames] = useState<
    Record<string, string>
  >({});

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState("");

  /* =====================================
     MESSAGE
  ===================================== */

  function showMessage(title: string, message?: string) {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.alert(message ? `${title}\n\n${message}` : title);
      }
      return;
    }

    Alert.alert(title, message || "");
  }

  /* =====================================
     LOAD RIDER EARNINGS AND WITHDRAWALS
  ===================================== */

  const loadWithdrawals = useCallback(async () => {
    try {
      // Load withdrawal requests
      const {
        data: withdrawalData,
        error: withdrawalError,
      } = await (supabase as any)
        .from("withdrawal_requests")
        .select("*")
        .order("created_at", { ascending: false });

      if (withdrawalError) throw withdrawalError;

      // Load all rider earnings
      const {
        data: earningData,
        error: earningError,
      } = await (supabase as any)
        .from("rider_earnings")
        .select("rider_id, amount");

      if (earningError) throw earningError;

      const requestRows = (withdrawalData || []) as Withdrawal[];
      const earningRows = (earningData || []) as RiderEarning[];

      // Collect riders from both tables
      const riderIds = [
        ...new Set([
          ...requestRows.map((item) => item.rider_id),
          ...earningRows.map((item) => item.rider_id),
        ].filter(Boolean)),
      ];

      // Load rider profile names
      let names: Record<string, string> = {};

      if (riderIds.length > 0) {
        const {
          data: profiles,
          error: profileError,
        } = await (supabase as any)
          .from("profiles")
          .select("id, full_name, username")
          .in("id", riderIds);

        if (profileError) {
          console.log("Rider profile error:", profileError.message);
        }

        (profiles || []).forEach((profile: any) => {
          names[profile.id] =
            profile.full_name ||
            profile.username ||
            "Rider name unavailable";
        });
      }

      // Attach names to withdrawal requests
      const enriched = requestRows.map((item) => ({
        ...item,
        rider_name:
          names[item.rider_id] || "Rider name unavailable",
      }));

      setWithdrawals(enriched);
      setEarnings(earningRows);
      setProfileNames(names);
    } catch (error: any) {
      console.log("Withdrawal loading error:", error);

      showMessage(
        "Loading Error",
        error?.message || "Unable to load rider withdrawals."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  /* =====================================
     INITIAL LOAD
  ===================================== */

  useEffect(() => {
    loadWithdrawals();
  }, [loadWithdrawals]);

  /* =====================================
     REALTIME UPDATES
  ===================================== */

  useEffect(() => {
    const channel = (supabase as any)
      .channel("admin-rider-withdrawals-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "withdrawal_requests",
        },
        () => loadWithdrawals()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rider_withdrawal_items",
        },
        () => loadWithdrawals()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rider_earnings",
        },
        () => loadWithdrawals()
      )
      .subscribe();

    return () => {
      (supabase as any).removeChannel(channel);
    };
  }, [loadWithdrawals]);

  /* =====================================
     GROUP DATA BY RIDER
  ===================================== */

  const riderSummaries = useMemo(() => {
    const riderIds = [
      ...new Set([
        ...withdrawals.map((item) => item.rider_id),
        ...earnings.map((item) => item.rider_id),
      ].filter(Boolean)),
    ];

    const summaries: RiderSummary[] = riderIds.map((riderId) => {
      // All earnings belonging to this rider
      const riderEarnings = earnings.filter(
        (item) => item.rider_id === riderId
      );

      const totalEarned = riderEarnings.reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );

      // All withdrawal requests belonging to this rider
      const riderRequests = withdrawals.filter(
        (item) => item.rider_id === riderId
      );

      const totalWithdrawn = riderRequests
        .filter((item) => item.status === "paid")
        .reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0
        );

      const pendingAmount = riderRequests
        .filter((item) => item.status === "pending")
        .reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0
        );

      const remainingBalance = Math.max(
        0,
        totalEarned - totalWithdrawn - pendingAmount
      );

      return {
        rider_id: riderId,
        rider_name:
          profileNames[riderId] ||
          riderRequests[0]?.rider_name ||
          "Rider name unavailable",
        totalEarned,
        totalWithdrawn,
        pendingAmount,
        remainingBalance,
        requests: riderRequests,
      };
    });

    // Riders with the largest earnings appear first
    return summaries.sort(
      (a, b) => b.totalEarned - a.totalEarned
    );
  }, [withdrawals, earnings, profileNames]);

  /* =====================================
     APPROVE PAYMENT
     USE DATABASE RPC
  ===================================== */

  async function approveWithdrawal(item: Withdrawal) {
    if (processingId) return;

    if (item.status !== "pending") {
      showMessage(
        "Already Processed",
        "This withdrawal is no longer pending."
      );
      return;
    }

    setProcessingId(item.id);

    try {
      const { error } = await (supabase as any).rpc(
        "admin_process_rider_withdrawal",
        {
          p_request_id: item.id,
          p_status: "paid",
        }
      );

      if (error) throw error;

      // Reload both withdrawal requests and earnings
      await loadWithdrawals();

      showMessage(
        "Payment Approved",
        `${money(Number(item.amount || 0))} has been marked as paid to ${item.rider_name}.`
      );
    } catch (error: any) {
      console.log("Withdrawal approval error:", error);

      showMessage(
        "Payment Error",
        error?.message || "Unable to approve this withdrawal."
      );
    } finally {
      setProcessingId("");
    }
  }

  /* =====================================
     REJECT PAYMENT
  ===================================== */

  async function rejectWithdrawal(item: Withdrawal) {
    if (processingId) return;

    if (item.status !== "pending") {
      showMessage(
        "Already Processed",
        "This withdrawal is no longer pending."
      );
      return;
    }

    setProcessingId(item.id);

    try {
      const { error } = await (supabase as any).rpc(
        "admin_process_rider_withdrawal",
        {
          p_request_id: item.id,
          p_status: "rejected",
        }
      );

      if (error) throw error;

      await loadWithdrawals();

      showMessage(
        "Withdrawal Rejected",
        `The withdrawal request from ${item.rider_name} was rejected.`
      );
    } catch (error: any) {
      console.log("Withdrawal rejection error:", error);

      showMessage(
        "Rejection Error",
        error?.message || "Unable to reject this withdrawal."
      );
    } finally {
      setProcessingId("");
    }
  }

  /* =====================================
     REFRESH
  ===================================== */

  async function refreshWithdrawals() {
    setRefreshing(true);
    await loadWithdrawals();
  }

  /* =====================================
     OVERALL SUMMARY
  ===================================== */

  const totalEarned = riderSummaries.reduce(
    (sum, rider) => sum + rider.totalEarned,
    0
  );

  const totalPaid = riderSummaries.reduce(
    (sum, rider) => sum + rider.totalWithdrawn,
    0
  );

  const totalPending = riderSummaries.reduce(
    (sum, rider) => sum + rider.pendingAmount,
    0
  );

  const totalRemaining = riderSummaries.reduce(
    (sum, rider) => sum + rider.remainingBalance,
    0
  );

  const pendingCount = withdrawals.filter(
    (item) => item.status === "pending"
  ).length;

  const rejectedCount = withdrawals.filter(
    (item) => item.status === "rejected"
  ).length;

  /* =====================================
     LOADING
  ===================================== */

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#d4a017" />

        <Text style={{ marginTop: 10, color: "#64748b" }}>
          Loading rider withdrawals...
        </Text>
      </View>
    );
  }

  /* =====================================
     ADMIN SCREEN
  ===================================== */

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>
        💸 Rider Withdrawals
      </Text>

      <Text style={styles.subtitle}>
        Monitor each rider's earnings, withdrawals and remaining balance.
      </Text>

      {/* OVERALL SUMMARY */}

      <View style={styles.summary}>
        <Text style={styles.summaryLabel}>
          Total Rider Earnings
        </Text>

        <Text style={styles.totalAmount}>
          {money(totalEarned)}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.summaryLabel}>
          Total Approved Withdrawals
        </Text>

        <Text style={styles.paidAmount}>
          {money(totalPaid)}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.summaryLabel}>
          Pending Requests ({pendingCount})
        </Text>

        <Text style={styles.pendingAmount}>
          {money(totalPending)}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.summaryLabel}>
          Total Remaining Rider Balance
        </Text>

        <Text style={styles.remainingAmount}>
          {money(totalRemaining)}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.summaryLabel}>
          Rejected Requests: {rejectedCount}
        </Text>

        <Text style={styles.smallText}>
          {riderSummaries.length} registered earning riders
        </Text>
      </View>

      {/* RIDER CARDS */}

      <FlatList
        data={riderSummaries}
        keyExtractor={(item) => item.rider_id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshWithdrawals}
            tintColor="#d4a017"
          />
        }
        contentContainerStyle={{
          paddingBottom: 35,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={{ fontSize: 42 }}>🚴</Text>

            <Text style={styles.emptyTitle}>
              No Rider Earnings
            </Text>

            <Text style={styles.subtitle}>
              Rider earnings and withdrawal records will appear here.
            </Text>
          </View>
        }
        renderItem={({ item: rider }) => (
          <View style={styles.riderCard}>
            {/* RIDER HEADER */}

            <Text style={styles.riderName}>
              🚴 {rider.rider_name}
            </Text>

            <Text style={styles.riderId}>
              Rider ID: {rider.rider_id}
            </Text>

            {/* RIDER FINANCIAL SUMMARY */}

            <View style={styles.balanceBox}>
              <Text style={styles.balanceLabel}>
                Total Rider Earnings
              </Text>

              <Text style={styles.totalAmount}>
                {money(rider.totalEarned)}
              </Text>

              <View style={styles.divider} />

              <Text style={styles.balanceLabel}>
                All Withdrawn and Approved
              </Text>

              <Text style={styles.paidAmount}>
                {money(rider.totalWithdrawn)}
              </Text>

              <View style={styles.divider} />

              <Text style={styles.balanceLabel}>
                Pending Withdrawals
              </Text>

              <Text style={styles.pendingAmount}>
                {money(rider.pendingAmount)}
              </Text>

              <View style={styles.divider} />

              <Text style={styles.balanceLabel}>
                Remaining Balance
              </Text>

              <Text style={styles.remainingAmount}>
                {money(rider.remainingBalance)}
              </Text>
            </View>

            {/* WITHDRAWAL HISTORY */}

            <Text style={styles.historyHeading}>
              Withdrawal History ({rider.requests.length})
            </Text>

            {rider.requests.length === 0 ? (
              <Text style={styles.noRequests}>
                No withdrawal requests yet.
              </Text>
            ) : (
              rider.requests.map((request) => {
                const busy = processingId === request.id;

                const statusColor =
                  request.status === "paid"
                    ? "#16a34a"
                    : request.status === "rejected"
                      ? "#dc2626"
                      : "#d97706";

                return (
                  <View
                    key={request.id}
                    style={styles.requestCard}
                  >
                    <View style={styles.requestTop}>
                      <Text style={styles.requestTitle}>
                        Withdrawal Request
                      </Text>

                      <Text
                        style={{
                          color: statusColor,
                          fontWeight: "bold",
                          textTransform: "uppercase",
                          fontSize: 11,
                        }}
                      >
                        {request.status || "unknown"}
                      </Text>
                    </View>

                    <Text style={styles.label}>
                      Withdrawal Amount
                    </Text>

                    <Text style={styles.requestAmount}>
                      {money(Number(request.amount || 0))}
                    </Text>

                    <Text style={styles.label}>
                      MoMo Account Name
                    </Text>

                    <Text style={styles.value}>
                      {request.momo_name || "Not provided"}
                    </Text>

                    <Text style={styles.label}>
                      MoMo Number
                    </Text>

                    <Text style={styles.value}>
                      {request.momo_number || "Not provided"}
                    </Text>

                    <Text style={styles.label}>
                      Network
                    </Text>

                    <Text style={styles.value}>
                      {request.network || "Not provided"}
                    </Text>

                    <Text style={styles.label}>
                      Request Date
                    </Text>

                    <Text style={styles.value}>
                      {request.created_at
                        ? new Date(request.created_at).toLocaleString()
                        : "Not available"}
                    </Text>

                    {request.status === "pending" && (
                      <>
                        <TouchableOpacity
                          disabled={!!processingId}
                          onPress={() => approveWithdrawal(request)}
                          style={[
                            styles.approveButton,
                            {
                              opacity: processingId ? 0.6 : 1,
                            },
                          ]}
                        >
                          {busy ? (
                            <ActivityIndicator color="#fff" />
                          ) : (
                            <Text style={styles.buttonText}>
                              ✓ Approve Payment
                            </Text>
                          )}
                        </TouchableOpacity>

                        <TouchableOpacity
                          disabled={!!processingId}
                          onPress={() => rejectWithdrawal(request)}
                          style={[
                            styles.rejectButton,
                            {
                              opacity: processingId ? 0.6 : 1,
                            },
                          ]}
                        >
                          <Text style={styles.buttonText}>
                            ✕ Reject Withdrawal
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}
      />
    </View>
  );
}

/* =====================================
   STYLES
===================================== */

const styles = {
  container: {
    flex: 1,
    padding: 15,
    backgroundColor: "#f8fafc",
  } as const,

  loading: {
    flex: 1,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    backgroundColor: "#f8fafc",
  },

  heading: {
    fontSize: 26,
    fontWeight: "bold" as const,
    color: "#111827",
  },

  subtitle: {
    color: "#64748b",
    marginTop: 6,
    marginBottom: 15,
  },

  summary: {
    backgroundColor: "#111827",
    padding: 18,
    borderRadius: 14,
    marginBottom: 18,
  },

  summaryLabel: {
    color: "#cbd5e1",
    fontSize: 13,
  },

  totalAmount: {
    color: "#fff",
    fontSize: 23,
    fontWeight: "bold" as const,
    marginTop: 5,
  },

  paidAmount: {
    color: "#4ade80",
    fontSize: 22,
    fontWeight: "bold" as const,
    marginTop: 5,
  },

  pendingAmount: {
    color: "#facc15",
    fontSize: 22,
    fontWeight: "bold" as const,
    marginTop: 5,
  },

  remainingAmount: {
    color: "#60a5fa",
    fontSize: 25,
    fontWeight: "bold" as const,
    marginTop: 5,
  },

  smallText: {
    color: "#94a3b8",
    fontSize: 11,
    marginTop: 10,
  },

  divider: {
    height: 1,
    backgroundColor: "#374151",
    marginVertical: 12,
  },

  riderCard: {
    backgroundColor: "#fff",
    borderRadius: 15,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },

  riderName: {
    fontSize: 20,
    fontWeight: "bold" as const,
    color: "#111827",
  },

  riderId: {
    color: "#64748b",
    fontSize: 11,
    marginTop: 5,
  },

  balanceBox: {
    backgroundColor: "#111827",
    padding: 15,
    borderRadius: 12,
    marginTop: 15,
  },

  balanceLabel: {
    color: "#cbd5e1",
    fontSize: 12,
  },

  historyHeading: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "bold" as const,
    marginTop: 20,
    marginBottom: 10,
  },

  noRequests: {
    color: "#64748b",
    fontSize: 13,
    paddingVertical: 12,
  },

  requestCard: {
    backgroundColor: "#f8fafc",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 11,
    padding: 13,
    marginBottom: 12,
  },

  requestTop: {
    flexDirection: "row" as const,
    justifyContent: "space-between" as const,
    alignItems: "center" as const,
  },

  requestTitle: {
    fontSize: 14,
    fontWeight: "bold" as const,
    color: "#111827",
  },

  label: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 11,
  },

  value: {
    color: "#111827",
    fontWeight: "600" as const,
    marginTop: 4,
  },

  requestAmount: {
    color: "#15803d",
    fontSize: 22,
    fontWeight: "bold" as const,
    marginTop: 4,
  },

  approveButton: {
    backgroundColor: "#16a34a",
    padding: 13,
    borderRadius: 9,
    marginTop: 15,
  },

  rejectButton: {
    backgroundColor: "#dc2626",
    padding: 13,
    borderRadius: 9,
    marginTop: 9,
  },

  buttonText: {
    color: "#fff",
    textAlign: "center" as const,
    fontWeight: "bold" as const,
  },

  empty: {
    alignItems: "center" as const,
    paddingVertical: 50,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "bold" as const,
    color: "#111827",
    marginTop: 12,
  },
};