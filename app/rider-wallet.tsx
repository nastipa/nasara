import { useCallback, useEffect, useState } from "react";

import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";

import { supabase } from "../lib/supabase";

/* =====================================================
   TYPES
===================================================== */

type RiderProfile = {
  full_name: string | null;
  momo_name: string | null;
  momo_number: string | null;
  momo_network: string | null;
};

type Network = "mtn" | "vodafone" | "telecel";

/* =====================================================
   MAIN
===================================================== */

export default function RiderWallet() {
  const [earnings, setEarnings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);

  const [riderName, setRiderName] = useState("");

  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [momoNumber, setMomoNumber] = useState("");
  const [momoName, setMomoName] = useState("");
  const [network, setNetwork] = useState<Network>("mtn");

  const [processing, setProcessing] = useState(false);

  const [earningWithdrawals, setEarningWithdrawals] = useState<
  Record<string, { paid: number; pending: number }>
>({});

const [paymentHistory, setPaymentHistory] = useState<any[]>([]);

  /* =====================================================
     CROSS-PLATFORM MESSAGE
  ===================================================== */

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

  /* =====================================================
     LOAD WALLET AND PROFILE
  ===================================================== */

  const loadWallet = useCallback(async () => {
    try {
      const {
        data: authData,
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData?.user;

      if (!user) {
        setEarnings([]);
        setTotal(0);
        setLoading(false);
        return;
      }

      /* ================================================
         PROFILE NAME AND MOBILE MONEY DETAILS
      ================================================ */

      const {
        data: profile,
        error: profileError,
      } = await (supabase as any)
        .from("profiles")
        .select(
          "full_name, momo_name, momo_number, momo_network"
        )
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      if (profile) {
        const riderProfile = profile as RiderProfile;

        setRiderName(
          riderProfile.full_name || "Rider"
        );

        setMomoName(
          riderProfile.momo_name || ""
        );

        setMomoNumber(
          riderProfile.momo_number || ""
        );

        if (
          ["mtn", "vodafone", "telecel"].includes(
            riderProfile.momo_network || ""
          )
        ) {
          setNetwork(
            riderProfile.momo_network as Network
          );
        }
      }

      /* ================================================
         LOAD EARNINGS
      ================================================ */

      const {
        data: earningData,
        error: earningsError,
      } = await (supabase as any)
        .from("rider_earnings")
        .select("*")
        .eq("rider_id", user.id)
        .order("created_at", {
          ascending: false,
        });

      if (earningsError) throw earningsError;

      setEarnings(earningData || []);
      /* ================================================
   LOAD ACTUAL WITHDRAWAL PAYMENT HISTORY

   Same table used by Admin Rider Withdrawals.
================================================ */

const {
  data: paymentRows,
  error: paymentError,
} = await (supabase as any)
  .from("withdrawal_requests")
  .select(`
    id,
    rider_id,
    amount,
    momo_name,
    momo_number,
    network,
    status,
    created_at
  `)
  .eq("rider_id", user.id)
  .order("created_at", { ascending: false });

if (paymentError) throw paymentError;

setPaymentHistory(paymentRows || []);
const earningIds = (earningData || []).map((item: any) => item.id);

if (earningIds.length > 0) {
  const { data: allocations, error: allocationError } =
    await supabase
      .from("rider_withdrawal_items")
      .select(`
        earning_id,
        amount,
        withdrawal_requests!inner(status)
      `)
      .in("earning_id", earningIds)
      .in("withdrawal_requests.status", ["pending", "paid"]);

  if (allocationError) {
    console.log("Withdrawal allocation error:", allocationError.message);
  } else {
    const breakdown: Record<
      string,
      { paid: number; pending: number }
    > = {};

    (allocations || []).forEach((row: any) => {
      const request = Array.isArray(row.withdrawal_requests)
        ? row.withdrawal_requests[0]
        : row.withdrawal_requests;

      if (!breakdown[row.earning_id]) {
        breakdown[row.earning_id] = { paid: 0, pending: 0 };
      }

      if (request?.status === "paid") {
        breakdown[row.earning_id].paid += Number(row.amount || 0);
      }

      if (request?.status === "pending") {
        breakdown[row.earning_id].pending += Number(row.amount || 0);
      }
    });

    setEarningWithdrawals(breakdown);
  }
} else {
  setEarningWithdrawals({});
}
      /* ================================================
         GET TRUE AVAILABLE BALANCE
         
         The database function accounts for:
         - Pending withdrawal allocations
         - Paid withdrawal allocations
         - Rejected withdrawal allocations
      ================================================ */

      const {
        data: balanceData,
        error: balanceError,
      } = await (supabase as any).rpc(
        "get_rider_available_balance"
      );

      if (balanceError) throw balanceError;

      setTotal(Number(balanceData || 0));
    } catch (error: any) {
      console.error("Wallet loading error:", error);

      showMessage(
        "Wallet Error",
        error?.message ||
          "Unable to load your wallet."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  /* =====================================================
     REQUEST WITHDRAWAL
  ===================================================== */

  async function requestWithdrawal() {
    if (processing) return;

    try {
      const amount = Number(
        withdrawAmount.trim()
      );

      if (
        !withdrawAmount.trim() ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        showMessage(
          "Invalid Amount",
          "Enter a valid withdrawal amount."
        );
        return;
      }

      if (amount > total) {
        showMessage(
          "Insufficient Balance",
          `Your available balance is GH₵${total.toFixed(2)}.`
        );
        return;
      }

      if (!momoName.trim()) {
        showMessage(
          "MoMo Name Required",
          "Enter the name registered to your Mobile Money account."
        );
        return;
      }

      if (!momoNumber.trim()) {
        showMessage(
          "MoMo Number Required",
          "Enter your Mobile Money number."
        );
        return;
      }

      if (
        !["mtn", "vodafone", "telecel"].includes(network)
      ) {
        showMessage(
          "Network Required",
          "Select your Mobile Money network."
        );
        return;
      }

      setProcessing(true);

      /* ================================================
         AUTHENTICATED USER
      ================================================ */

      const {
        data: authData,
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData?.user;

      if (!user) {
        showMessage(
          "Login Required",
          "Please log in first."
        );
        return;
      }

      /* ================================================
         GET PROFILE NAME
      ================================================ */

      const {
        data: profile,
        error: profileError,
      } = await (supabase as any)
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;

      const currentRiderName =
        profile?.full_name?.trim() || "Rider";

      setRiderName(currentRiderName);

      /* ================================================
         CREATE WITHDRAWAL AND ALLOCATE EARNINGS
         
         This database function:
         - Validates available balance
         - Prevents duplicate pending requests
         - Supports partial withdrawals
         - Allocates the exact amount across earnings
      ================================================ */

      const {
        data: withdrawalRequestId,
        error: withdrawalError,
      } = await (supabase as any).rpc(
        "request_rider_withdrawal",
        {
          p_amount: amount,
          p_momo_name: momoName.trim(),
          p_momo_number: momoNumber.trim(),
          p_network: network,
        }
      );

      if (withdrawalError) {
        throw withdrawalError;
      }

      if (!withdrawalRequestId) {
        throw new Error(
          "Withdrawal was not created. Please try again."
        );
      }

      /* ================================================
         SEND ADMIN NOTIFICATION
         
         Reuse the Request Delivery endpoint.
      ================================================ */

      let notificationFailed = false;
      let notificationErrorMessage = "";

      try {
        const {
          data: sessionData,
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        const accessToken =
          sessionData?.session?.access_token;

        if (!accessToken) {
          throw new Error(
            "Your login session has expired."
          );
        }

        const response = await fetch(
          "https://nasara-upload-server.onrender.com/notifications/admin-submit",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              type: "rider_withdrawal_request",
              ref_id: String(withdrawalRequestId),
            }),
          }
        );

        const responseText =
          await response.text();

        let result: any = {};

        try {
          result = responseText
            ? JSON.parse(responseText)
            : {};
        } catch {
          throw new Error(
            `Backend returned an invalid response: ${responseText}`
          );
        }

        console.log(
          "RIDER WITHDRAWAL NOTIFICATION STATUS:",
          response.status
        );

        console.log(
          "RIDER WITHDRAWAL NOTIFICATION RESPONSE:",
          result
        );

        if (!response.ok || !result.success) {
          throw new Error(
            result.error ||
              `Notification failed with HTTP ${response.status}.`
          );
        }

        console.log(
          "ADMIN NOTIFIED OF RIDER WITHDRAWAL:",
          withdrawalRequestId
        );
      } catch (error: any) {
        notificationFailed = true;

        notificationErrorMessage =
          error?.message ||
          "Unknown notification error";

        console.error(
          "RIDER WITHDRAWAL NOTIFICATION FAILED:",
          error
        );
      }

      /* ================================================
         RESET FORM AND REFRESH WALLET
      ================================================ */

      setWithdrawAmount("");

      await loadWallet();

      /* ================================================
         SUCCESS MESSAGE
      ================================================ */

      if (notificationFailed) {
        showMessage(
          "Withdrawal Saved - Notification Failed",
          `Your withdrawal request for GH₵${amount.toFixed(2)} was saved successfully.\n\nHowever, the administrator notification failed.\n\n${notificationErrorMessage}\n\nPlease contact Nasara support to ensure the request is reviewed.`
        );
      } else {
        showMessage(
          "Withdrawal Submitted",
          `Hello ${currentRiderName}, your withdrawal request of GH₵${amount.toFixed(2)} has been submitted successfully.\n\nYour Mobile Money details:\n${momoName.trim()}\n${momoNumber.trim()}\n${network.toUpperCase()}\n\nThe administrator has been notified. Your request is awaiting payment processing.`
        );
      }
    } catch (error: any) {
      console.error(
        "Withdrawal request error:",
        error
      );

      showMessage(
        "Withdrawal Error",
        error?.message ||
          "Unable to submit your withdrawal request."
      );
    } finally {
      setProcessing(false);
    }
  }

  /* =====================================================
     INITIAL LOAD
  ===================================================== */

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  /* =====================================================
     REALTIME UPDATES
  ===================================================== */

 useEffect(() => {
  let channel: any;
  let active = true;

  async function subscribe() {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user || !active) return;

    const riderId = data.user.id;

    channel = (supabase as any)
      .channel(`rider-wallet-${riderId}`)

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "rider_earnings",
          filter: `rider_id=eq.${riderId}`,
        },
        () => {
          loadWallet();
        }
      )

      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "withdrawal_requests",
          filter: `rider_id=eq.${riderId}`,
        },
        () => {
          loadWallet();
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
}, [loadWallet]);

  /* =====================================================
     LOADING
  ===================================================== */

  if (loading) {
    return (
      <ActivityIndicator
        style={{
          flex: 1,
        }}
        size="large"
      />
    );
  }

  /* =====================================================
     UI
  ===================================================== */

 return (
  <ScrollView
    style={{
      flex: 1,
      backgroundColor: "#f9fafb",
    }}
    contentContainerStyle={{
      padding: 20,
      paddingBottom: 50,
    }}
    showsVerticalScrollIndicator={true}
    refreshControl={
      <RefreshControl
        refreshing={loading}
        onRefresh={loadWallet}
      />
    }
  >
      <Text
        style={{
          fontSize: 28,
          fontWeight: "bold",
          marginBottom: 5,
          color: "#111827",
        }}
      >
        💰 Rider Wallet
      </Text>

      <Text
        style={{
          color: "#6b7280",
          marginBottom: 20,
        }}
      >
        Welcome, {riderName || "Rider"}
      </Text>

      {/* ===============================================
          AVAILABLE BALANCE
      =============================================== */}

      <View
        style={{
          backgroundColor: "#16a34a",
          padding: 20,
          borderRadius: 16,
          marginBottom: 25,
        }}
      >
        <Text
          style={{
            color: "#fff",
            fontSize: 18,
          }}
        >
          Available Earnings
        </Text>

        <Text
          style={{
            color: "#fff",
            fontSize: 30,
            fontWeight: "bold",
            marginTop: 8,
          }}
        >
          GH₵ {total.toLocaleString()}
        </Text>

        <Text
          style={{
            color: "#dcfce7",
            marginTop: 7,
            fontSize: 12,
          }}
        >
          Amount available for withdrawal
        </Text>
      </View>

      {/* ===============================================
          WITHDRAWAL FORM
      =============================================== */}

      <View
        style={{
          backgroundColor: "#fff",
          borderRadius: 14,
          padding: 15,
          marginBottom: 20,
          borderWidth: 1,
          borderColor: "#ddd",
        }}
      >
        <Text
          style={{
            fontSize: 20,
            fontWeight: "bold",
            marginBottom: 8,
          }}
        >
          💸 Withdraw Earnings
        </Text>

        <Text
          style={{
            color: "#6b7280",
            marginBottom: 14,
          }}
        >
          You can withdraw part or all of your available balance.
        </Text>

        <Text
          style={{
            fontWeight: "700",
            marginBottom: 7,
          }}
        >
          Withdrawal Amount (GH₵)
        </Text>

        <TextInput
          placeholder="Enter amount"
          value={withdrawAmount}
          onChangeText={setWithdrawAmount}
          keyboardType="decimal-pad"
          editable={!processing}
          style={{
            borderWidth: 1,
            borderColor: "#ddd",
            borderRadius: 10,
            padding: 12,
            marginBottom: 8,
          }}
        />

        <TouchableOpacity
          disabled={processing || total <= 0}
          onPress={() =>
            setWithdrawAmount(total.toFixed(2))
          }
          style={{
            alignSelf: "flex-start",
            paddingVertical: 7,
            paddingHorizontal: 12,
            backgroundColor: "#dcfce7",
            borderRadius: 8,
            marginBottom: 15,
          }}
        >
          <Text
            style={{
              color: "#166534",
              fontWeight: "800",
            }}
          >
            Withdraw Full Balance
          </Text>
        </TouchableOpacity>

        <Text
          style={{
            fontWeight: "700",
            marginBottom: 7,
          }}
        >
          Mobile Money Number
        </Text>

        <TextInput
          placeholder="MoMo Number"
          value={momoNumber}
          onChangeText={setMomoNumber}
          keyboardType="phone-pad"
          editable={!processing}
          style={{
            borderWidth: 1,
            borderColor: "#ddd",
            borderRadius: 10,
            padding: 12,
            marginBottom: 12,
          }}
        />

        <Text
          style={{
            fontWeight: "700",
            marginBottom: 7,
          }}
        >
          Mobile Money Account Name
        </Text>

        <TextInput
          placeholder="MoMo Name"
          value={momoName}
          onChangeText={setMomoName}
          editable={!processing}
          style={{
            borderWidth: 1,
            borderColor: "#ddd",
            borderRadius: 10,
            padding: 12,
            marginBottom: 15,
          }}
        />

        <Text
          style={{
            fontWeight: "700",
            marginBottom: 10,
          }}
        >
          Mobile Money Network
        </Text>

        <View
          style={{
            flexDirection: "row",
            gap: 8,
            marginBottom: 18,
          }}
        >
          {(
            ["mtn", "vodafone", "telecel"] as Network[]
          ).map((item) => {
            const selected = network === item;

            return (
              <TouchableOpacity
                key={item}
                disabled={processing}
                onPress={() => setNetwork(item)}
                style={{
                  flex: 1,
                  paddingVertical: 12,
                  borderRadius: 9,
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor: selected
                    ? "#16a34a"
                    : "#ddd",
                  backgroundColor: selected
                    ? "#dcfce7"
                    : "#fff",
                }}
              >
                <Text
                  style={{
                    fontWeight: "800",
                    color: selected
                      ? "#166534"
                      : "#374151",
                    fontSize: 12,
                  }}
                >
                  {item === "mtn"
                    ? "MTN"
                    : item === "vodafone"
                      ? "Vodafone"
                      : "Telecel"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          disabled={processing || total <= 0}
          onPress={requestWithdrawal}
          style={{
            backgroundColor:
              processing || total <= 0
                ? "#9ca3af"
                : "#16a34a",
            padding: 15,
            borderRadius: 10,
          }}
        >
          {processing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text
              style={{
                color: "#fff",
                textAlign: "center",
                fontWeight: "bold",
                fontSize: 16,
              }}
            >
              Request Withdrawal
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* ===============================================
          EARNINGS HISTORY
      =============================================== */}

      <Text
        style={{
          fontSize: 20,
          fontWeight: "900",
          marginBottom: 12,
          color: "#111827",
        }}
      >
        Earnings History
      </Text>

      {paymentHistory.length === 0 ? (
  <View
    style={{
      backgroundColor: "#fff",
      padding: 20,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "#e5e7eb",
    }}
  >
    <Text
      style={{
        textAlign: "center",
        color: "#64748b",
      }}
    >
      No withdrawal payment history yet.
    </Text>
  </View>
) : (
  paymentHistory.map((item) => {
    const status = String(item.status || "pending").toLowerCase();

    const isPaid = status === "paid";
    const isRejected = status === "rejected";

    const statusLabel = isPaid
      ? "PAID / WITHDRAWN"
      : isRejected
        ? "REJECTED"
        : "PENDING";

    const statusColor = isPaid
      ? "#15803d"
      : isRejected
        ? "#b91c1c"
        : "#c2410c";

    const statusBackground = isPaid
      ? "#dcfce7"
      : isRejected
        ? "#fee2e2"
        : "#ffedd5";

    return (
      <View
        key={item.id}
        style={{
          backgroundColor: "#fff",
          borderWidth: 1,
          borderColor: "#e2e8f0",
          borderRadius: 14,
          padding: 16,
          marginBottom: 13,
        }}
      >
        {/* PAYMENT HEADER */}

        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: "bold",
                color: "#111827",
              }}
            >
              Withdrawal Payment
            </Text>

            <Text
              style={{
                fontSize: 12,
                color: "#64748b",
                marginTop: 5,
              }}
            >
              {item.created_at
                ? new Date(item.created_at).toLocaleString()
                : "Date unavailable"}
            </Text>
          </View>

          <Text
            style={{
              fontSize: 17,
              fontWeight: "bold",
              color: isPaid ? "#15803d" : "#111827",
              marginLeft: 8,
            }}
          >
            GH₵ {Number(item.amount || 0).toLocaleString(
              "en-GH",
              {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              }
            )}
          </Text>
        </View>

        {/* PAYMENT STATUS */}

        <View
          style={{
            backgroundColor: statusBackground,
            paddingVertical: 10,
            paddingHorizontal: 12,
            borderRadius: 9,
            marginTop: 15,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Text
            style={{
              fontSize: 12,
              fontWeight: "bold",
              color: statusColor,
            }}
          >
            PAYMENT STATUS
          </Text>

          <Text
            style={{
              fontSize: 12,
              fontWeight: "900",
              color: statusColor,
            }}
          >
            {statusLabel}
          </Text>
        </View>

        {/* MOBILE MONEY DETAILS */}

        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: "#e5e7eb",
            marginTop: 14,
            paddingTop: 12,
          }}
        >
          <Text
            style={{
              color: "#94a3b8",
              fontSize: 11,
              marginBottom: 4,
            }}
          >
            MOBILE MONEY ACCOUNT
          </Text>

          <Text
            style={{
              color: "#111827",
              fontWeight: "600",
              fontSize: 14,
            }}
          >
            {item.momo_name || "Name unavailable"}
          </Text>

          <Text
            style={{
              color: "#475569",
              fontSize: 13,
              marginTop: 5,
            }}
          >
            {item.momo_number || "Number unavailable"}
          </Text>

          <Text
            style={{
              color: "#475569",
              fontSize: 13,
              marginTop: 5,
            }}
          >
            Network: {item.network || "Not specified"}
          </Text>
        </View>

        {/* PAYMENT CONFIRMATION */}

        {isPaid && (
          <Text
            style={{
              color: "#15803d",
              fontSize: 12,
              fontWeight: "700",
              marginTop: 12,
            }}
          >
            ✓ This withdrawal has been approved and marked as paid.
          </Text>
        )}

        {isRejected && (
          <Text
            style={{
              color: "#b91c1c",
              fontSize: 12,
              fontWeight: "600",
              marginTop: 12,
            }}
          >
            This withdrawal request was rejected.
          </Text>
        )}
      </View>
    );
  })
)}
      
    </ScrollView>
  );
}