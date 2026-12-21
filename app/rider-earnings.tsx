import { useCallback, useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  Text,
  View,
} from "react-native";

import { supabase } from "../lib/supabase";

type Withdrawal = {
  id: string;
  amount: number | string | null;
  momo_name: string | null;
  momo_number: string | null;
  network: string | null;
  status: string | null;
  created_at: string | null;
};

export default function RiderEarnings() {
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [riderName, setRiderName] = useState("Rider");

  const [totalEarned, setTotalEarned] = useState(0);
  const [availableBalance, setAvailableBalance] = useState(0);
  const [totalWithdrawn, setTotalWithdrawn] = useState(0);
  const [pendingWithdrawals, setPendingWithdrawals] = useState(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  /* =========================================
     MESSAGE
  ========================================= */

  function showMessage(title: string, message?: string) {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.alert(message ? `${title}\n\n${message}` : title);
      }
      return;
    }

    Alert.alert(title, message || "");
  }

  /* =========================================
     LOAD RIDER PAYMENT HISTORY
  ========================================= */

  const loadEarnings = useCallback(async () => {
    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData?.user;

      if (!user) {
        setWithdrawals([]);
        setTotalEarned(0);
        setTotalWithdrawn(0);
        setPendingWithdrawals(0);
        setAvailableBalance(0);
        return;
      }

      // 1. Load rider profile name.
      const { data: profile, error: profileError } = await (
        supabase as any
      )
        .from("profiles")
        .select("full_name, username")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) {
        console.log("Profile error:", profileError);
      }

      setRiderName(
        profile?.full_name ||
          profile?.username ||
          "Rider"
      );

      // 2. Load all rider earnings.
      const { data: earningRows, error: earningsError } = await (
        supabase as any
      )
        .from("rider_earnings")
        .select("amount")
        .eq("rider_id", user.id);

      if (earningsError) throw earningsError;

      const earned = (earningRows || []).reduce(
        (sum: number, item: any) =>
          sum + Number(item.amount || 0),
        0
      );

      setTotalEarned(earned);

      // 3. Load the SAME withdrawal records used by admin.
      const { data: withdrawalRows, error: withdrawalError } = await (
        supabase as any
      )
        .from("withdrawal_requests")
        .select(
          "id, amount, momo_name, momo_number, network, status, created_at"
        )
        .eq("rider_id", user.id)
        .order("created_at", { ascending: false });

      if (withdrawalError) throw withdrawalError;

      const history = (withdrawalRows || []) as Withdrawal[];

      setWithdrawals(history);

      // 4. Calculate payment totals from withdrawal_requests.
      const paid = history
        .filter(
          (item) =>
            String(item.status || "").toLowerCase() === "paid"
        )
        .reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0
        );

      const pending = history
        .filter(
          (item) =>
            String(item.status || "").toLowerCase() === "pending"
        )
        .reduce(
          (sum, item) => sum + Number(item.amount || 0),
          0
        );

      setTotalWithdrawn(paid);
      setPendingWithdrawals(pending);

      // 5. Available balance.
      // Rejected withdrawals do not reduce the wallet.
      const remaining = Math.max(0, earned - paid - pending);

      setAvailableBalance(remaining);

    } catch (error: any) {
      console.log("Rider earnings error:", error);

      showMessage(
        "Earnings Error",
        error?.message || "Unable to load your payment history."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  /* =========================================
     INITIAL LOAD
  ========================================= */

  useEffect(() => {
    loadEarnings();
  }, [loadEarnings]);

  /* =========================================
     REALTIME UPDATES
  ========================================= */

  useEffect(() => {
    let channel: any;
    let active = true;

    async function subscribe() {
      const { data } = await supabase.auth.getUser();

      const user = data?.user;

      if (!user || !active) return;

      channel = (supabase as any)
        .channel(`rider-payment-history-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "rider_earnings",
            filter: `rider_id=eq.${user.id}`,
          },
          () => {
            loadEarnings();
          }
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "withdrawal_requests",
            filter: `rider_id=eq.${user.id}`,
          },
          () => {
            loadEarnings();
          }
        )
        .subscribe();
    }

    subscribe();

    return () => {
      active = false;

      if (channel) {
        (supabase as any).removeChannel(channel);
      }
    };
  }, [loadEarnings]);

  /* =========================================
     STATUS DISPLAY
  ========================================= */

  function getStatusColor(status: string | null) {
    switch (String(status || "").toLowerCase()) {
      case "paid":
        return {
          backgroundColor: "#dcfce7",
          color: "#15803d",
          label: "PAID",
        };

      case "rejected":
        return {
          backgroundColor: "#fee2e2",
          color: "#b91c1c",
          label: "REJECTED",
        };

      default:
        return {
          backgroundColor: "#fff7ed",
          color: "#c2410c",
          label: "PENDING",
        };
    }
  }

  /* =========================================
     LOADING
  ========================================= */

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center" }}>
        <ActivityIndicator size="large" color="#d4a017" />

        <Text style={{ textAlign: "center", marginTop: 10 }}>
          Loading your payment history...
        </Text>
      </View>
    );
  }

  /* =========================================
     UI
  ========================================= */

  return (
    <View
      style={{
        flex: 1,
        padding: 15,
        backgroundColor: "#f8fafc",
      }}
    >
      <FlatList
        data={withdrawals}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadEarnings();
            }}
          />
        }
        contentContainerStyle={{ paddingBottom: 35 }}

        ListHeaderComponent={
          <View>
            <Text
              style={{
                fontSize: 25,
                fontWeight: "bold",
                color: "#111827",
              }}
            >
              💰 Rider Earnings
            </Text>

            <Text
              style={{
                color: "#64748b",
                fontSize: 15,
                marginTop: 5,
                marginBottom: 18,
              }}
            >
              Welcome, {riderName}
            </Text>

            {/* TOTAL EARNED */}

            <View style={styles.totalCard}>
              <Text style={styles.cardLabel}>
                Total Earnings
              </Text>

              <Text style={styles.totalAmount}>
                GH₵ {totalEarned.toLocaleString("en-GH", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </Text>

              <Text style={styles.cardHint}>
                All delivery earnings recorded in your account.
              </Text>
            </View>

            {/* AVAILABLE BALANCE */}

            <View style={styles.balanceCard}>
              <Text style={styles.cardLabel}>
                Available Wallet Balance
              </Text>

              <Text style={styles.balanceAmount}>
                GH₵ {availableBalance.toLocaleString("en-GH", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </Text>

              <Text style={styles.cardHint}>
                Earnings remaining after paid and pending withdrawals.
              </Text>
            </View>

            {/* TOTAL WITHDRAWN */}

            <View style={styles.withdrawnCard}>
              <Text style={styles.cardLabel}>
                Total Withdrawn
              </Text>

              <Text style={styles.withdrawnAmount}>
                GH₵ {totalWithdrawn.toLocaleString("en-GH", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </Text>

              <Text style={styles.cardHint}>
                Payments approved and marked as paid by admin.
              </Text>
            </View>

            {/* PENDING */}

            <View style={styles.pendingCard}>
              <Text style={styles.pendingLabel}>
                Pending Withdrawals
              </Text>

              <Text style={styles.pendingAmount}>
                GH₵ {pendingWithdrawals.toLocaleString("en-GH", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </Text>

              <Text style={styles.pendingHint}>
                Requests awaiting admin approval.
              </Text>
            </View>

            <Text style={styles.historyTitle}>
              Payment History
            </Text>

            <Text style={styles.historyDescription}>
              This history matches the withdrawal records shown in Admin Rider Withdrawals.
            </Text>
          </View>
        }

        renderItem={({ item }) => {
          const status = getStatusColor(item.status);

          return (
            <View style={styles.paymentCard}>
              <View style={styles.paymentTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.paymentTitle}>
                    Rider Withdrawal
                  </Text>

                  <Text style={styles.paymentDate}>
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString()
                      : "Date unavailable"}
                  </Text>
                </View>

                <Text style={styles.paymentAmount}>
                  GH₵ {Number(item.amount || 0).toLocaleString(
                    "en-GH",
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  )}
                </Text>
              </View>

              <View style={styles.paymentDivider} />

              <Text style={styles.detailLabel}>
                MoMo Name
              </Text>

              <Text style={styles.detailValue}>
                {item.momo_name || "Not provided"}
              </Text>

              <Text style={styles.detailLabel}>
                MoMo Number
              </Text>

              <Text style={styles.detailValue}>
                {item.momo_number || "Not provided"}
              </Text>

              <Text style={styles.detailLabel}>
                Network
              </Text>

              <Text style={styles.detailValue}>
                {item.network || "Not provided"}
              </Text>

              <View style={styles.statusRow}>
                <Text style={styles.statusHeading}>
                  Payment Status
                </Text>

                <View
                  style={{
                    backgroundColor: status.backgroundColor,
                    paddingHorizontal: 12,
                    paddingVertical: 6,
                    borderRadius: 20,
                  }}
                >
                  <Text
                    style={{
                      color: status.color,
                      fontSize: 11,
                      fontWeight: "bold",
                    }}
                  >
                    {status.label}
                  </Text>
                </View>
              </View>
            </View>
          );
        }}

        ListEmptyComponent={
          <View style={{ paddingVertical: 35 }}>
            <Text
              style={{
                textAlign: "center",
                color: "#64748b",
                fontSize: 15,
              }}
            >
              No withdrawal payments recorded yet.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = {
  totalCard: {
    backgroundColor: "#111827",
    borderRadius: 18,
    padding: 22,
    marginBottom: 12,
  },

  balanceCard: {
    backgroundColor: "#14532d",
    borderRadius: 18,
    padding: 22,
    marginBottom: 12,
  },

  withdrawnCard: {
    backgroundColor: "#1e3a8a",
    borderRadius: 18,
    padding: 20,
    marginBottom: 12,
  },

  pendingCard: {
    backgroundColor: "#fff7ed",
    borderRadius: 16,
    padding: 18,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: "#fed7aa",
  },

  cardLabel: {
    color: "#fff",
    fontSize: 14,
  },

  totalAmount: {
    color: "#fff",
    fontSize: 34,
    fontWeight: "bold" as const,
    marginTop: 9,
  },

  balanceAmount: {
    color: "#fff",
    fontSize: 32,
    fontWeight: "bold" as const,
    marginTop: 9,
  },

  withdrawnAmount: {
    color: "#fff",
    fontSize: 29,
    fontWeight: "bold" as const,
    marginTop: 8,
  },

  pendingLabel: {
    color: "#9a3412",
    fontSize: 14,
  },

  pendingAmount: {
    color: "#9a3412",
    fontSize: 27,
    fontWeight: "bold" as const,
    marginTop: 8,
  },

  pendingHint: {
    color: "#9a3412",
    fontSize: 12,
    marginTop: 8,
  },

  cardHint: {
    color: "#cbd5e1",
    fontSize: 12,
    marginTop: 8,
    lineHeight: 18,
  },

  historyTitle: {
    fontSize: 20,
    fontWeight: "bold" as const,
    color: "#111827",
    marginBottom: 5,
  },

  historyDescription: {
    fontSize: 13,
    color: "#64748b",
    marginBottom: 13,
  },

  paymentCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 15,
    padding: 16,
    marginBottom: 12,
  },

  paymentTop: {
    flexDirection: "row" as const,
    justifyContent: "space-between" as const,
    alignItems: "center" as const,
  },

  paymentTitle: {
    fontSize: 16,
    fontWeight: "bold" as const,
    color: "#111827",
  },

  paymentDate: {
    color: "#64748b",
    fontSize: 12,
    marginTop: 5,
  },

  paymentAmount: {
    color: "#15803d",
    fontSize: 17,
    fontWeight: "bold" as const,
    marginLeft: 8,
  },

  paymentDivider: {
    height: 1,
    backgroundColor: "#e2e8f0",
    marginVertical: 13,
  },

  detailLabel: {
    color: "#94a3b8",
    fontSize: 11,
    marginTop: 8,
  },

  detailValue: {
    color: "#334155",
    fontSize: 14,
    fontWeight: "600" as const,
    marginTop: 3,
  },

  statusRow: {
    flexDirection: "row" as const,
    justifyContent: "space-between" as const,
    alignItems: "center" as const,
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
  },

  statusHeading: {
    color: "#475569",
    fontSize: 13,
    fontWeight: "600" as const,
  },
};