import { useCallback, useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

type WithdrawalRequest = {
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

type Confirmation = {
  request: WithdrawalRequest;
  action: "paid" | "rejected";
} | null;

export default function AdminDeliveryPayments() {
  const [requests, setRequests] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation>(null);

  /* =========================================
     CROSS-PLATFORM MESSAGE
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
     LOAD WITHDRAWAL REQUESTS + RIDER NAMES
  ========================================= */

  const loadRequests = useCallback(async () => {
    try {
      const { data, error } = await (supabase as any)
        .from("withdrawal_requests")
        .select("*")
        .eq("status", "pending")
        .order("created_at", { ascending: false });

      if (error) {
        console.log("Withdrawal loading error:", error);
        showMessage("Loading Error", error.message);
        return;
      }

      const withdrawalRows = (data || []) as WithdrawalRequest[];

      if (withdrawalRows.length === 0) {
        setRequests([]);
        return;
      }

      // Get unique rider IDs.
      const riderIds = [
        ...new Set(
          withdrawalRows
            .map((item) => item.rider_id)
            .filter(Boolean)
        ),
      ];

      // Fetch rider names from profiles.
      const { data: profiles, error: profilesError } = await (
        supabase as any
      )
        .from("profiles")
        .select("id, full_name, username")
        .in("id", riderIds);

      if (profilesError) {
        console.log("Rider profile loading error:", profilesError);
      }

      const profileMap = new Map<string, any>();

      (profiles || []).forEach((profile: any) => {
        profileMap.set(profile.id, profile);
      });

      const enrichedRequests = withdrawalRows.map((item) => {
        const profile = profileMap.get(item.rider_id);

        return {
          ...item,
          rider_name:
            profile?.full_name ||
            profile?.username ||
            "Rider name unavailable",
        };
      });

      setRequests(enrichedRequests);
    } catch (error: any) {
      console.log("Admin withdrawal error:", error);

      showMessage(
        "Error",
        error?.message || "Unable to load withdrawal requests."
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
    loadRequests();
  }, [loadRequests]);

  /* =========================================
     REALTIME
  ========================================= */

  useEffect(() => {
    const channel = (supabase as any)
      .channel("admin-withdrawal-payments")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "withdrawal_requests",
        },
        () => {
          loadRequests();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rider_earnings",
        },
        () => {
          loadRequests();
        }
      )
      .subscribe();

    return () => {
      (supabase as any).removeChannel(channel);
    };
  }, [loadRequests]);

  /* =========================================
     OPEN CONFIRMATION
  ========================================= */

  function askForConfirmation(
    request: WithdrawalRequest,
    action: "paid" | "rejected"
  ) {
    if (processingId) return;

    setConfirmation({ request, action });
  }

  /* =========================================
     PROCESS WITHDRAWAL
     
     Uses the database RPC so the allocated
     earnings are handled correctly.
  ========================================= */

  async function processWithdrawal() {
    if (!confirmation || processingId) return;

    const { request, action } = confirmation;

    setConfirmation(null);
    setProcessingId(request.id);

    try {
      const { error } = await (supabase as any).rpc(
        "admin_process_rider_withdrawal",
        {
          p_request_id: request.id,
          p_status: action,
        }
      );

      if (error) {
        console.log("Withdrawal processing error:", error);

        showMessage(
          action === "paid" ? "Payment Error" : "Rejection Error",
          error.message
        );

        return;
      }

      showMessage(
        action === "paid" ? "Payment Completed" : "Request Rejected",
        action === "paid"
          ? `GH₵${Number(request.amount || 0).toLocaleString()} has been marked as paid to ${request.rider_name}.`
          : `The withdrawal request from ${request.rider_name} has been rejected.`
      );

      await loadRequests();
    } catch (error: any) {
      console.log("Withdrawal processing error:", error);

      showMessage(
        "Error",
        error?.message || "Unable to process this withdrawal."
      );
    } finally {
      setProcessingId("");
    }
  }

  /* =========================================
     REFRESH
  ========================================= */

  async function refreshRequests() {
    setRefreshing(true);
    await loadRequests();
  }

  /* =========================================
     LOADING
  ========================================= */

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#f8fafc",
        }}
      >
        <ActivityIndicator size="large" color="#d4a017" />

        <Text style={{ marginTop: 10, color: "#64748b" }}>
          Loading rider payments...
        </Text>
      </View>
    );
  }

  /* =========================================
     SUMMARY
  ========================================= */

  const totalPending = requests.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  /* =========================================
     ADMIN DELIVERY PAYMENTS
  ========================================= */

  return (
    <View
      style={{
        flex: 1,
        padding: 15,
        backgroundColor: "#f8fafc",
      }}
    >
      <Text
        style={{
          fontSize: 25,
          fontWeight: "bold",
          color: "#111827",
        }}
      >
        💰 Delivery Payments
      </Text>

      <Text
        style={{
          color: "#64748b",
          marginTop: 5,
          marginBottom: 15,
        }}
      >
        Review rider withdrawal requests and process Mobile Money payments.
      </Text>

      {/* SUMMARY */}

      <View
        style={{
          backgroundColor: "#111827",
          padding: 20,
          borderRadius: 15,
          marginBottom: 18,
        }}
      >
        <Text style={{ color: "#cbd5e1", fontSize: 14 }}>
          Pending Rider Withdrawals
        </Text>

        <Text
          style={{
            color: "#fff",
            fontSize: 30,
            fontWeight: "bold",
            marginTop: 8,
          }}
        >
          {requests.length}
        </Text>

        <View
          style={{
            height: 1,
            backgroundColor: "#374151",
            marginVertical: 12,
          }}
        />

        <Text style={{ color: "#cbd5e1" }}>
          Total Amount to Pay
        </Text>

        <Text
          style={{
            color: "#facc15",
            fontSize: 24,
            fontWeight: "bold",
            marginTop: 5,
          }}
        >
          GH₵ {totalPending.toLocaleString()}
        </Text>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshRequests}
          />
        }
        contentContainerStyle={{
          paddingBottom: 30,
          flexGrow: 1,
        }}
        ListEmptyComponent={
          <View
            style={{
              alignItems: "center",
              paddingVertical: 50,
            }}
          >
            <Text style={{ fontSize: 42 }}>💸</Text>

            <Text
              style={{
                fontSize: 18,
                fontWeight: "bold",
                color: "#111827",
                marginTop: 12,
              }}
            >
              No Pending Payments
            </Text>

            <Text
              style={{
                color: "#64748b",
                marginTop: 6,
                textAlign: "center",
              }}
            >
              Rider withdrawal requests will appear here.
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const busy = processingId === item.id;

          const networkLabel =
            item.network === "mtn"
              ? "MTN"
              : item.network === "vodafone"
              ? "Vodafone"
              : item.network === "telecel"
              ? "Telecel"
              : item.network || "Not provided";

          return (
            <View
              style={{
                backgroundColor: "#fff",
                borderRadius: 14,
                padding: 16,
                marginBottom: 15,
                borderWidth: 1,
                borderColor: "#e2e8f0",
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
                    fontSize: 17,
                    fontWeight: "bold",
                    color: "#111827",
                    flex: 1,
                  }}
                >
                  Rider Withdrawal
                </Text>

                <View
                  style={{
                    backgroundColor: "#fef3c7",
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 20,
                  }}
                >
                  <Text
                    style={{
                      color: "#92400e",
                      fontSize: 11,
                      fontWeight: "bold",
                    }}
                  >
                    PENDING
                  </Text>
                </View>
              </View>

              <View
                style={{
                  height: 1,
                  backgroundColor: "#e5e7eb",
                  marginVertical: 14,
                }}
              />

              <Text style={styles.label}>Rider Name</Text>
              <Text style={styles.riderName}>
                {item.rider_name || "Rider name unavailable"}
              </Text>

              <Text style={styles.label}>Rider ID</Text>
              <Text style={styles.value}>
                {item.rider_id || "Not available"}
              </Text>

              <Text style={styles.label}>MoMo Account Name</Text>
              <Text style={styles.value}>
                {item.momo_name || "Not provided"}
              </Text>

              <Text style={styles.label}>MoMo Number</Text>
              <Text style={styles.phone}>
                {item.momo_number || "Not provided"}
              </Text>

              <Text style={styles.label}>Network</Text>
              <Text style={styles.value}>{networkLabel}</Text>

              <Text style={styles.label}>Withdrawal Amount</Text>
              <Text style={styles.amount}>
                GH₵ {Number(item.amount || 0).toLocaleString()}
              </Text>

              <Text style={styles.label}>Request Date</Text>
              <Text style={styles.value}>
                {item.created_at
                  ? new Date(item.created_at).toLocaleString()
                  : "Not available"}
              </Text>

              <View
                style={{
                  backgroundColor: "#eff6ff",
                  padding: 12,
                  borderRadius: 9,
                  marginTop: 15,
                }}
              >
                <Text
                  style={{
                    color: "#1e40af",
                    fontSize: 12,
                    lineHeight: 19,
                  }}
                >
                  Send the exact withdrawal amount to the rider's MoMo
                  account before marking this request as paid.
                </Text>
              </View>

              {/* MARK PAID */}

              <TouchableOpacity
                disabled={!!processingId}
                onPress={() => askForConfirmation(item, "paid")}
                style={{
                  backgroundColor: "#16a34a",
                  padding: 14,
                  borderRadius: 9,
                  marginTop: 15,
                  opacity: processingId ? 0.6 : 1,
                }}
              >
                {busy ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.buttonText}>
                    ✓ Mark MoMo Payment as Paid
                  </Text>
                )}
              </TouchableOpacity>

              {/* REJECT */}

              <TouchableOpacity
                disabled={!!processingId}
                onPress={() => askForConfirmation(item, "rejected")}
                style={{
                  backgroundColor: "#dc2626",
                  padding: 14,
                  borderRadius: 9,
                  marginTop: 10,
                  opacity: processingId ? 0.6 : 1,
                }}
              >
                <Text style={styles.buttonText}>
                  ✕ Reject Withdrawal
                </Text>
              </TouchableOpacity>
            </View>
          );
        }}
      />

      {/* =====================================
          CONFIRMATION MODAL
      ===================================== */}

      <Modal
        visible={!!confirmation}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmation(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {confirmation?.action === "paid"
                ? "Confirm MoMo Payment"
                : "Reject Withdrawal"}
            </Text>

            <Text style={styles.modalMessage}>
              {confirmation?.action === "paid"
                ? `Have you actually sent GH₵${Number(
                    confirmation?.request.amount || 0
                  ).toLocaleString()} to ${
                    confirmation?.request.momo_number || "the rider"
                  } through Mobile Money?`
                : `Are you sure you want to reject the withdrawal request from ${
                    confirmation?.request.rider_name || "this rider"
                  }?`}
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setConfirmation(null)}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={processWithdrawal}
                style={{
                  ...styles.confirmButton,
                  backgroundColor:
                    confirmation?.action === "paid"
                      ? "#16a34a"
                      : "#dc2626",
                }}
              >
                <Text style={styles.confirmText}>
                  {confirmation?.action === "paid"
                    ? "Yes, Payment Sent"
                    : "Yes, Reject"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = {
  label: {
    fontSize: 12,
    color: "#64748b",
    marginTop: 12,
  } as const,

  value: {
    fontSize: 14,
    color: "#111827",
    fontWeight: "600" as const,
    marginTop: 3,
  } as const,

  riderName: {
    fontSize: 18,
    color: "#111827",
    fontWeight: "bold" as const,
    marginTop: 3,
  } as const,

  phone: {
    fontSize: 18,
    fontWeight: "bold" as const,
    color: "#111827",
    marginTop: 4,
  } as const,

  amount: {
    fontSize: 26,
    fontWeight: "bold" as const,
    color: "#15803d",
    marginTop: 5,
  } as const,

  buttonText: {
    color: "#fff",
    textAlign: "center" as const,
    fontWeight: "bold" as const,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 20,
  },

  modalCard: {
    width: "100%" as const,
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 22,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "bold" as const,
    color: "#111827",
  },

  modalMessage: {
    fontSize: 14,
    lineHeight: 22,
    color: "#475569",
    marginTop: 12,
  },

  modalActions: {
    flexDirection: "row" as const,
    gap: 10,
    marginTop: 22,
  },

  cancelButton: {
    flex: 1,
    padding: 13,
    borderRadius: 9,
    backgroundColor: "#e2e8f0",
    alignItems: "center" as const,
  },

  cancelText: {
    color: "#334155",
    fontWeight: "bold" as const,
  },

  confirmButton: {
    flex: 1,
    padding: 13,
    borderRadius: 9,
    alignItems: "center" as const,
  },

  confirmText: {
    color: "#fff",
    fontWeight: "bold" as const,
    textAlign: "center" as const,
  },
};