import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Text,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

type RiderEarning = {
  id: string;
  rider_id: string;
  delivery_id: string | null;
  amount: number | string | null;
  status: string | null;
  created_at: string | null;
  rider_name?: string;
  withdrawn?: number;
  withdrawal_pending?: number;
  remaining?: number;
};

type WithdrawalRequest = {
  id: string;
  rider_id: string;
  amount: number | string | null;
  status: string | null;
};

type RiderSummary = {
  rider_id: string;
  rider_name: string;
  totalEarned: number;
  totalWithdrawn: number;
  pendingAmount: number;
  remainingBalance: number;
  earnings: RiderEarning[];
};

const money = (value: number) =>
  `GH₵ ${value.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function RiderEarnings() {
  const [earnings, setEarnings] = useState<RiderEarning[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [profileNames, setProfileNames] = useState<
    Record<string, string>
  >({});

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  /* =====================================
     LOAD RIDER EARNINGS AND WITHDRAWALS
  ===================================== */

  const loadEarnings = useCallback(async () => {
    try {
      // 1. Load all rider earnings
      const {
        data: earningData,
        error: earningError,
      } = await (supabase as any)
        .from("rider_earnings")
        .select("*")
        .order("created_at", { ascending: false });

      if (earningError) throw earningError;

      const earningRows = (earningData || []) as RiderEarning[];

      // 2. Load withdrawal requests independently
      const {
        data: withdrawalData,
        error: withdrawalError,
      } = await (supabase as any)
        .from("withdrawal_requests")
        .select("id, rider_id, amount, status");

      if (withdrawalError) throw withdrawalError;

      const withdrawalRows = (withdrawalData || []) as WithdrawalRequest[];

      // 3. Collect all rider IDs from both tables
      const riderIds = [
        ...new Set([
          ...earningRows.map((item) => item.rider_id),
          ...withdrawalRows.map((item) => item.rider_id),
        ].filter(Boolean)),
      ];

      // 4. Load rider profile names
      const names: Record<string, string> = {};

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

      // 5. Load earning allocations separately
      const earningIds = earningRows.map((item) => item.id);

      let allocations: any[] = [];

      if (earningIds.length > 0) {
        const {
          data: allocationData,
          error: allocationError,
        } = await (supabase as any)
          .from("rider_withdrawal_items")
          .select("earning_id, amount, withdrawal_request_id")
          .in("earning_id", earningIds);

        if (allocationError) throw allocationError;

        allocations = allocationData || [];
      }

      // 6. Map withdrawal request IDs to their statuses
      const requestStatusMap = new Map<string, string>();

      withdrawalRows.forEach((request) => {
        requestStatusMap.set(request.id, request.status || "");
      });

      // 7. Calculate individual earning allocation breakdown
      const breakdown: Record<
        string,
        { paid: number; pending: number }
      > = {};

      allocations.forEach((allocation: any) => {
        const earningId = allocation.earning_id;

        const status = requestStatusMap.get(
          allocation.withdrawal_request_id
        );

        if (!breakdown[earningId]) {
          breakdown[earningId] = {
            paid: 0,
            pending: 0,
          };
        }

        const amount = Number(allocation.amount || 0);

        if (status === "paid") {
          breakdown[earningId].paid += amount;
        } else if (status === "pending") {
          breakdown[earningId].pending += amount;
        }
      });

      // 8. Attach allocation details and rider names to each earning
      const enrichedEarnings: RiderEarning[] = earningRows.map((item) => {
        const original = Number(item.amount || 0);

        const payment = breakdown[item.id] || {
          paid: 0,
          pending: 0,
        };

        const remaining = Math.max(
          0,
          original - payment.paid - payment.pending
        );

        return {
          ...item,
          rider_name:
            names[item.rider_id] || "Rider name unavailable",
          withdrawn: payment.paid,
          withdrawal_pending: payment.pending,
          remaining,
        };
      });

      setEarnings(enrichedEarnings);
      setWithdrawals(withdrawalRows);
      setProfileNames(names);

      console.log("Admin rider earnings loaded:", {
        riders: riderIds.length,
        earnings: earningRows.length,
        withdrawalRequests: withdrawalRows.length,
        allocations: allocations.length,
      });
    } catch (error: any) {
      console.log(
        "Rider earnings loading error:",
        error?.message || error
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
    loadEarnings();
  }, [loadEarnings]);

  /* =====================================
     REALTIME UPDATES
  ===================================== */

  useEffect(() => {
    const channel = (supabase as any)
      .channel("admin-rider-earnings-updates")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rider_earnings",
        },
        () => loadEarnings()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rider_withdrawal_items",
        },
        () => loadEarnings()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "withdrawal_requests",
        },
        () => loadEarnings()
      )
      .subscribe();

    return () => {
      (supabase as any).removeChannel(channel);
    };
  }, [loadEarnings]);

  /* =====================================
     REFRESH
  ===================================== */

  async function refreshEarnings() {
    setRefreshing(true);
    await loadEarnings();
  }

  /* =====================================
     GROUP EARNINGS BY RIDER
  ===================================== */

  const riderSummaries = useMemo(() => {
    const riderIds = [
      ...new Set([
        ...earnings.map((item) => item.rider_id),
        ...withdrawals.map((item) => item.rider_id),
      ].filter(Boolean)),
    ];

    return riderIds
      .map((riderId): RiderSummary => {
        const riderEarnings = earnings.filter(
          (item) => item.rider_id === riderId
        );

        const riderWithdrawals = withdrawals.filter(
          (item) => item.rider_id === riderId
        );

        // All earnings for this rider
        const totalEarned = riderEarnings.reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0
        );

        // All successfully approved withdrawals
        const totalWithdrawn = riderWithdrawals
          .filter((item) => item.status === "paid")
          .reduce(
            (sum, item) => sum + Number(item.amount || 0),
            0
          );

        // All pending withdrawal requests
        const pendingAmount = riderWithdrawals
          .filter((item) => item.status === "pending")
          .reduce(
            (sum, item) => sum + Number(item.amount || 0),
            0
          );

        // Remaining available balance
        const remainingBalance = Math.max(
          0,
          totalEarned - totalWithdrawn - pendingAmount
        );

        return {
          rider_id: riderId,
          rider_name:
            profileNames[riderId] ||
            riderEarnings[0]?.rider_name ||
            "Rider name unavailable",
          totalEarned,
          totalWithdrawn,
          pendingAmount,
          remainingBalance,
          earnings: riderEarnings,
        };
      })
      .sort((a, b) => b.totalEarned - a.totalEarned);
  }, [earnings, withdrawals, profileNames]);

  /* =====================================
     OVERALL SUMMARY
  ===================================== */

  const totalEarned = riderSummaries.reduce(
    (sum, rider) => sum + rider.totalEarned,
    0
  );

  const totalWithdrawn = riderSummaries.reduce(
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

  /* =====================================
     LOADING
  ===================================== */

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#facc15" />

        <Text style={styles.loadingText}>
          Loading rider earnings...
        </Text>
      </View>
    );
  }

  /* =====================================
     ADMIN EARNINGS SCREEN
  ===================================== */

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>
        💰 Rider Earnings
      </Text>

      <Text style={styles.subtitle}>
        View each rider's total earnings, approved withdrawals and
        remaining balance.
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
          Total Withdrawn and Approved
        </Text>

        <Text style={styles.paidAmount}>
          {money(totalWithdrawn)}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.summaryLabel}>
          Pending Withdrawals
        </Text>

        <Text style={styles.pendingAmount}>
          {money(totalPending)}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.summaryLabel}>
          Total Remaining Available Balance
        </Text>

        <Text style={styles.remainingAmount}>
          {money(totalRemaining)}
        </Text>

        <View style={styles.divider} />

        <Text style={styles.summaryLabel}>
          Total Riders: {riderSummaries.length}
        </Text>
      </View>

      {/* RIDER SUMMARY CARDS */}

      <FlatList
        data={riderSummaries}
        keyExtractor={(item) => item.rider_id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshEarnings}
            tintColor="#facc15"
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
              No Rider Earnings Found
            </Text>

            <Text style={styles.subtitle}>
              Rider earnings will appear here when deliveries generate
              earnings.
            </Text>
          </View>
        }
        renderItem={({ item: rider }) => (
          <View style={styles.riderCard}>
            {/* RIDER NAME */}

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
                Remaining Available Balance
              </Text>

              <Text style={styles.remainingAmount}>
                {money(rider.remainingBalance)}
              </Text>
            </View>

            {/* RIDER EARNINGS HISTORY */}

            <Text style={styles.historyHeading}>
              Delivery Earnings ({rider.earnings.length})
            </Text>

            {rider.earnings.length === 0 ? (
              <Text style={styles.noEarnings}>
                No delivery earnings recorded yet.
              </Text>
            ) : (
              rider.earnings.map((item) => {
                const withdrawn = Number(item.withdrawn || 0);
                const pending = Number(item.withdrawal_pending || 0);
                const remaining = Number(item.remaining || 0);

                const fullyWithdrawn =
                  remaining <= 0.01 &&
                  pending <= 0.01 &&
                  withdrawn > 0;

                const statusText = fullyWithdrawn
                  ? "FULLY WITHDRAWN"
                  : pending > 0
                    ? "WITHDRAWAL PENDING"
                    : withdrawn > 0
                      ? "PARTIALLY WITHDRAWN"
                      : "AVAILABLE";

                const statusColor = fullyWithdrawn
                  ? "#16a34a"
                  : pending > 0
                    ? "#d97706"
                    : withdrawn > 0
                      ? "#2563eb"
                      : "#64748b";

                return (
                  <View key={item.id} style={styles.earningCard}>
                    <Text style={styles.deliveryTitle}>
                      🚚 Delivery Earning
                    </Text>

                    <Text style={styles.detail}>
                      Delivery ID: {item.delivery_id || "N/A"}
                    </Text>

                    <Text style={styles.detail}>
                      Earning Date:{" "}
                      {item.created_at
                        ? new Date(item.created_at).toLocaleString()
                        : "Not available"}
                    </Text>

                    <View style={styles.divider} />

                    <Text style={styles.detail}>
                      Original Earning
                    </Text>

                    <Text style={styles.originalAmount}>
                      {money(Number(item.amount || 0))}
                    </Text>

                    <Text style={styles.paymentLabel}>
                      Amount Withdrawn
                    </Text>

                    <Text style={styles.paidAmount}>
                      {money(withdrawn)}
                    </Text>

                    <Text style={styles.paymentLabel}>
                      Withdrawal Pending
                    </Text>

                    <Text style={styles.pendingAmount}>
                      {money(pending)}
                    </Text>

                    <View style={styles.divider} />

                    <Text style={styles.remainingLabel}>
                      Remaining From This Earning
                    </Text>

                    <Text style={styles.remainingAmount}>
                      {money(remaining)}
                    </Text>

                    <View
                      style={{
                        alignSelf: "flex-start",
                        backgroundColor: "#e2e8f0",
                        paddingHorizontal: 11,
                        paddingVertical: 6,
                        borderRadius: 20,
                        marginTop: 12,
                      }}
                    >
                      <Text
                        style={{
                          color: statusColor,
                          fontSize: 11,
                          fontWeight: "bold",
                        }}
                      >
                        {statusText}
                      </Text>
                    </View>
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
    backgroundColor: "#0f172a",
  } as const,

  loading: {
    flex: 1,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    backgroundColor: "#0f172a",
  },

  loadingText: {
    color: "#cbd5e1",
    marginTop: 12,
  },

  heading: {
    color: "#fff",
    fontSize: 27,
    fontWeight: "bold" as const,
    marginBottom: 5,
  },

  subtitle: {
    color: "#94a3b8",
    fontSize: 13,
    marginTop: 6,
    marginBottom: 15,
  },

  summary: {
    backgroundColor: "#1e293b",
    padding: 16,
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
    color: "#22c55e",
    fontSize: 20,
    fontWeight: "bold" as const,
    marginTop: 5,
  },

  pendingAmount: {
    color: "#facc15",
    fontSize: 20,
    fontWeight: "bold" as const,
    marginTop: 5,
  },

  remainingAmount: {
    color: "#60a5fa",
    fontSize: 23,
    fontWeight: "bold" as const,
    marginTop: 5,
  },

  divider: {
    height: 1,
    backgroundColor: "#334155",
    marginVertical: 12,
  },

  riderCard: {
    backgroundColor: "#1e293b",
    padding: 16,
    borderRadius: 15,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: "#334155",
  },

  riderName: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold" as const,
  },

  riderId: {
    color: "#94a3b8",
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
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold" as const,
    marginTop: 20,
    marginBottom: 10,
  },

  noEarnings: {
    color: "#94a3b8",
    paddingVertical: 12,
    fontSize: 13,
  },

  earningCard: {
    backgroundColor: "#0f172a",
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 11,
    padding: 14,
    marginBottom: 12,
  },

  deliveryTitle: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "bold" as const,
  },

  detail: {
    color: "#cbd5e1",
    fontSize: 12,
    marginTop: 7,
  },

  originalAmount: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold" as const,
    marginTop: 4,
  },

  paymentLabel: {
    color: "#cbd5e1",
    fontSize: 12,
    marginTop: 11,
  },

  remainingLabel: {
    color: "#93c5fd",
    fontSize: 12,
    fontWeight: "600" as const,
  },

  empty: {
    alignItems: "center" as const,
    paddingVertical: 45,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "bold" as const,
    color: "#fff",
    marginTop: 12,
  },
};