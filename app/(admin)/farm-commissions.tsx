import { useRouter } from "expo-router";
import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from "react";
import {
    ActivityIndicator,
    Alert,
    Platform,
    RefreshControl,
    SafeAreaView,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { useAdminGuard } from "../../hooks/useAdminGuard";
import { supabase } from "../../supabase";

const API_BASE_URL =
  "https://nasara-upload-server.onrender.com";

const COLORS = {
  navy: "#101B35",
  navyLight: "#192744",
  gold: "#D4AF37",
  goldLight: "#F7EAC0",
  background: "#F4F6FA",
  white: "#FFFFFF",
  text: "#172033",
  muted: "#788398",
  border: "#E8ECF2",
  green: "#16834A",
  greenLight: "#E7F6ED",
  red: "#C73535",
  redLight: "#FCECEC",
  orange: "#B87512",
  orangeLight: "#FFF3DD",
};

type PaymentStatus =
  | "pending"
  | "payment_submitted"
  | "approved"
  | "rejected";

type FarmCommission = {
  id: string;
  order_id: string;
  farmer_id: string;
  produce_amount: number;
  commission_rate: number;
  commission_amount: number;
  payment_status: PaymentStatus;
  transaction_reference?: string | null;
  payment_note?: string | null;
  submitted_at?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  admin_note?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};

type FilterStatus = "all" | PaymentStatus;

const FILTERS: {
  label: string;
  value: FilterStatus;
}[] = [
  { label: "All", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Submitted", value: "payment_submitted" },
  { label: "Approved", value: "approved" },
  { label: "Rejected", value: "rejected" },
];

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

const formatMoney = (value: number) => {
  const amount = Number(value || 0);

  return `GH₵${amount.toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatDate = (value?: string | null) => {
  if (!value) return "Not available";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not available";
  }

  return date.toLocaleString("en-GH", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const getStatusLabel = (status: PaymentStatus) => {
  switch (status) {
    case "pending":
      return "Pending Payment";
    case "payment_submitted":
      return "Awaiting Verification";
    case "approved":
      return "Approved";
    case "rejected":
      return "Rejected";
    default:
      return status;
  }
};

const getStatusColors = (status: PaymentStatus) => {
  switch (status) {
    case "pending":
      return {
        background: COLORS.orangeLight,
        text: COLORS.orange,
      };

    case "payment_submitted":
      return {
        background: "#E8EEFF",
        text: "#3857A6",
      };

    case "approved":
      return {
        background: COLORS.greenLight,
        text: COLORS.green,
      };

    case "rejected":
      return {
        background: COLORS.redLight,
        text: COLORS.red,
      };

    default:
      return {
        background: COLORS.background,
        text: COLORS.muted,
      };
  }
};

export default function FarmCommissionsScreen() {
  const router = useRouter();
  const { loading: adminLoading } = useAdminGuard();

  const [commissions, setCommissions] = useState<
    FarmCommission[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] =
    useState<FilterStatus>("all");

  const [activeCommission, setActiveCommission] =
    useState<string | null>(null);

  const [adminNote, setAdminNote] = useState("");
  const [processing, setProcessing] = useState(false);

  // --------------------------------------------------------
  // LOAD COMMISSIONS
  // --------------------------------------------------------

  const fetchCommissions = useCallback(
    async (showLoader = true) => {
      try {
        if (showLoader) {
          setLoading(true);
        }

        const {
          data: sessionData,
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;

        const accessToken =
          sessionData.session?.access_token;

        if (!accessToken) {
          throw new Error(
            "Your session has expired. Please log in again."
          );
        }

        const response = await fetch(
          `${API_BASE_URL}/admin/farm-commissions?status=all`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error ||
              "Unable to load Farm Commissions."
          );
        }

        setCommissions(
          Array.isArray(result.commissions)
            ? result.commissions
            : []
        );
      } catch (error: any) {
        console.error(
          "FARM COMMISSIONS LOAD ERROR:",
          error
        );

        showMessage(
          "Farm Commissions",
          error?.message ||
            "Unable to load commission records."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!adminLoading) {
      fetchCommissions();
    }
  }, [adminLoading, fetchCommissions]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchCommissions(false);
  };

  // --------------------------------------------------------
  // FILTER AND STATISTICS
  // --------------------------------------------------------

  const filteredCommissions = useMemo(() => {
    if (filter === "all") return commissions;

    return commissions.filter(
      (item) => item.payment_status === filter
    );
  }, [commissions, filter]);

  const statistics = useMemo(() => {
    const totalExpected = commissions.reduce(
      (sum, item) =>
        sum + Number(item.commission_amount || 0),
      0
    );

    const pending = commissions.filter(
      (item) => item.payment_status === "pending"
    );

    const submitted = commissions.filter(
      (item) =>
        item.payment_status === "payment_submitted"
    );

    const approved = commissions.filter(
      (item) => item.payment_status === "approved"
    );

    const rejected = commissions.filter(
      (item) => item.payment_status === "rejected"
    );

    return {
      totalExpected,
      pendingAmount: pending.reduce(
        (sum, item) =>
          sum + Number(item.commission_amount || 0),
        0
      ),
      submittedAmount: submitted.reduce(
        (sum, item) =>
          sum + Number(item.commission_amount || 0),
        0
      ),
      approvedAmount: approved.reduce(
        (sum, item) =>
          sum + Number(item.commission_amount || 0),
        0
      ),
      pendingCount: pending.length,
      submittedCount: submitted.length,
      approvedCount: approved.length,
      rejectedCount: rejected.length,
    };
  }, [commissions]);

  // --------------------------------------------------------
  // APPROVE OR REJECT COMMISSION
  // --------------------------------------------------------

  const submitDecision = async (
    commission: FarmCommission,
    decision: "approved" | "rejected"
  ) => {
    if (processing) return;

    if (commission.payment_status !== "payment_submitted") {
      showMessage(
        "Not Available",
        "Only submitted commission payments can be approved or rejected."
      );
      return;
    }

    if (
      decision === "rejected" &&
      !adminNote.trim()
    ) {
      showMessage(
        "Admin Note Required",
        "Please explain why this commission payment is being rejected."
      );
      return;
    }

    const confirmationMessage =
      decision === "approved"
        ? "Confirm that you have verified the farmer's payment before approving this commission."
        : "Are you sure you want to reject this commission payment?";

    if (Platform.OS !== "web") {
      const confirmed = await new Promise<boolean>(
        (resolve) => {
          Alert.alert(
            decision === "approved"
              ? "Approve Commission"
              : "Reject Commission",
            confirmationMessage,
            [
              {
                text: "Cancel",
                style: "cancel",
                onPress: () => resolve(false),
              },
              {
                text:
                  decision === "approved"
                    ? "Approve"
                    : "Reject",
                style:
                  decision === "rejected"
                    ? "destructive"
                    : "default",
                onPress: () => resolve(true),
              },
            ]
          );
        }
      );

      if (!confirmed) return;
    } else {
      const confirmed = window.confirm(
        confirmationMessage
      );

      if (!confirmed) return;
    }

    try {
      setProcessing(true);

      const {
        data: sessionData,
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const accessToken =
        sessionData.session?.access_token;

      if (!accessToken) {
        throw new Error(
          "Your session has expired. Please log in again."
        );
      }

      const response = await fetch(
        `${API_BASE_URL}/admin/farm-commissions/${encodeURIComponent(
          commission.id
        )}/decision`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            decision,
            admin_note: adminNote.trim(),
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
            result.message ||
            "Unable to update this commission."
        );
      }

      showMessage(
        "Commission Updated",
        result.message ||
          `Commission payment ${decision}.`
      );

      setActiveCommission(null);
      setAdminNote("");

      await fetchCommissions(false);
    } catch (error: any) {
      console.error(
        "FARM COMMISSION DECISION ERROR:",
        error
      );

      showMessage(
        "Update Failed",
        error?.message ||
          "Unable to process this commission."
      );
    } finally {
      setProcessing(false);
    }
  };

  if (adminLoading) return null;

  // --------------------------------------------------------
  // SCREEN
  // --------------------------------------------------------

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.navy}
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.gold}
          />
        }
      >
        {/* HEADER */}

        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Text style={styles.backText}>‹ Back</Text>
          </TouchableOpacity>

          <Text style={styles.brand}>NASARA</Text>
          <Text style={styles.headerLabel}>
            FARM COMMISSION CENTRE
          </Text>

          <Text style={styles.headerTitle}>
            Farm Commission Approvals
          </Text>

          <Text style={styles.headerDescription}>
            Monitor farmer commissions and verify submitted
            payment references.
          </Text>

          <View style={styles.headerRate}>
            <Text style={styles.headerRateLabel}>
              FARM ORDER COMMISSION RATE
            </Text>
            <Text style={styles.headerRateValue}>
              5%
            </Text>
            <Text style={styles.headerRateDescription}>
              Calculated on produce value, excluding delivery
              fees.
            </Text>
          </View>
        </View>

        {/* SUMMARY */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Commission Overview
          </Text>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>
              TOTAL EXPECTED COMMISSION
            </Text>
            <Text style={styles.totalAmount}>
              {formatMoney(statistics.totalExpected)}
            </Text>
            <Text style={styles.statHint}>
              Across the commission records currently loaded
            </Text>
          </View>

          <View style={styles.statGrid}>
            <View style={styles.statSmall}>
              <Text style={styles.statSmallLabel}>
                Pending
              </Text>
              <Text style={styles.statSmallValue}>
                {statistics.pendingCount}
              </Text>
              <Text style={styles.statSmallAmount}>
                {formatMoney(statistics.pendingAmount)}
              </Text>
            </View>

            <View style={styles.statSmall}>
              <Text style={styles.statSmallLabel}>
                Submitted
              </Text>
              <Text style={styles.statSmallValue}>
                {statistics.submittedCount}
              </Text>
              <Text style={styles.statSmallAmount}>
                {formatMoney(statistics.submittedAmount)}
              </Text>
            </View>

            <View style={styles.statSmall}>
              <Text style={styles.statSmallLabel}>
                Approved
              </Text>
              <Text style={styles.statSmallValue}>
                {statistics.approvedCount}
              </Text>
              <Text style={styles.statSmallAmount}>
                {formatMoney(statistics.approvedAmount)}
              </Text>
            </View>

            <View style={styles.statSmall}>
              <Text style={styles.statSmallLabel}>
                Rejected
              </Text>
              <Text style={styles.statSmallValue}>
                {statistics.rejectedCount}
              </Text>
              <Text style={styles.statSmallAmount}>
                {statistics.rejectedCount} records
              </Text>
            </View>
          </View>
        </View>

        {/* FILTERS */}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Commission Records
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {FILTERS.map((item) => {
              const selected = filter === item.value;

              return (
                <TouchableOpacity
                  key={item.value}
                  onPress={() => setFilter(item.value)}
                  style={[
                    styles.filterButton,
                    selected && styles.filterButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      selected && styles.filterTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.listHeader}>
            <Text style={styles.listCount}>
              {filteredCommissions.length} record(s)
            </Text>

            <TouchableOpacity
              onPress={() => fetchCommissions()}
              style={styles.refreshButton}
            >
              <Text style={styles.refreshText}>
                ↻ Refresh
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* LOADING */}

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator
              size="large"
              color={COLORS.gold}
            />
            <Text style={styles.loadingText}>
              Loading Farm Commissions...
            </Text>
          </View>
        ) : filteredCommissions.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🌾</Text>
            <Text style={styles.emptyTitle}>
              No Commission Records
            </Text>
            <Text style={styles.emptyDescription}>
              There are no records under this payment status.
            </Text>
          </View>
        ) : (
          filteredCommissions.map((commission) => {
            const statusColors = getStatusColors(
              commission.payment_status
            );

            const isActive =
              activeCommission === commission.id;

            const canReview =
              commission.payment_status ===
              "payment_submitted";

            const rate =
              Number(commission.commission_rate || 0.05);

            return (
              <View
                key={commission.id}
                style={styles.commissionCard}
              >
                {/* CARD HEADER */}

                <View style={styles.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardEyebrow}>
                      FARM COMMISSION
                    </Text>
                    <Text style={styles.cardOrder}>
                      Order #{commission.order_id}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor:
                          statusColors.background,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: statusColors.text },
                      ]}
                    >
                      {getStatusLabel(
                        commission.payment_status
                      )}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardDivider} />

                {/* FARMER AND ORDER DETAILS */}

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    Farmer ID
                  </Text>
                  <Text style={styles.detailValue}>
                    {commission.farmer_id}
                  </Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    Commission ID
                  </Text>
                  <Text style={styles.detailValue}>
                    {commission.id}
                  </Text>
                </View>

                <View style={styles.cardDivider} />

                {/* FINANCIAL DETAILS */}

                <View style={styles.amountRow}>
                  <View style={styles.amountBox}>
                    <Text style={styles.amountLabel}>
                      Produce Value
                    </Text>
                    <Text style={styles.amountValue}>
                      {formatMoney(
                        Number(commission.produce_amount)
                      )}
                    </Text>
                  </View>

                  <View style={styles.amountBox}>
                    <Text style={styles.amountLabel}>
                      Commission Rate
                    </Text>
                    <Text style={styles.amountValue}>
                      {(rate * 100).toFixed(2)}%
                    </Text>
                  </View>
                </View>

                <View style={styles.commissionDue}>
                  <Text style={styles.commissionDueLabel}>
                    COMMISSION DUE
                  </Text>
                  <Text style={styles.commissionDueValue}>
                    {formatMoney(
                      Number(commission.commission_amount)
                    )}
                  </Text>
                </View>

                {/* PAYMENT DETAILS */}

                <Text style={styles.subheading}>
                  Payment Information
                </Text>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    Transaction Reference
                  </Text>
                  <Text style={styles.detailValue}>
                    {commission.transaction_reference ||
                      "Not submitted"}
                  </Text>
                </View>

                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    Submitted
                  </Text>
                  <Text style={styles.detailValue}>
                    {formatDate(commission.submitted_at)}
                  </Text>
                </View>

                {commission.payment_note ? (
                  <View style={styles.noteBox}>
                    <Text style={styles.noteLabel}>
                      Farmer's Payment Note
                    </Text>
                    <Text style={styles.noteText}>
                      {commission.payment_note}
                    </Text>
                  </View>
                ) : null}

                {commission.admin_note ? (
                  <View style={styles.adminNoteBox}>
                    <Text style={styles.noteLabel}>
                      Admin Note
                    </Text>
                    <Text style={styles.noteText}>
                      {commission.admin_note}
                    </Text>
                  </View>
                ) : null}

                {commission.verified_at ? (
                  <View style={styles.detailRow}>
                    <Text style={styles.detailLabel}>
                      Verified
                    </Text>
                    <Text style={styles.detailValue}>
                      {formatDate(commission.verified_at)}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.cardDivider} />

                {/* ADMIN ACTIONS */}

                {canReview ? (
                  <>
                    {!isActive ? (
                      <TouchableOpacity
                        style={styles.reviewButton}
                        activeOpacity={0.8}
                        onPress={() => {
                          setActiveCommission(
                            commission.id
                          );
                          setAdminNote("");
                        }}
                      >
                        <Text style={styles.reviewButtonText}>
                          REVIEW PAYMENT
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.reviewPanel}>
                        <Text style={styles.reviewTitle}>
                          Verify Farmer Payment
                        </Text>

                        <Text style={styles.reviewDescription}>
                          Check the transaction reference and
                          confirm that the payment was received
                          before approving.
                        </Text>

                        <TextInput
                          style={styles.noteInput}
                          placeholder="Admin note (required when rejecting)"
                          placeholderTextColor="#9AA4B5"
                          value={adminNote}
                          onChangeText={setAdminNote}
                          multiline
                          textAlignVertical="top"
                        />

                        <TouchableOpacity
                          disabled={processing}
                          style={[
                            styles.approveButton,
                            processing &&
                              styles.disabledButton,
                          ]}
                          onPress={() =>
                            submitDecision(
                              commission,
                              "approved"
                            )
                          }
                        >
                          {processing ? (
                            <ActivityIndicator color="#FFFFFF" />
                          ) : (
                            <Text style={styles.actionButtonText}>
                              APPROVE PAYMENT
                            </Text>
                          )}
                        </TouchableOpacity>

                        <TouchableOpacity
                          disabled={processing}
                          style={[
                            styles.rejectButton,
                            processing &&
                              styles.disabledButton,
                          ]}
                          onPress={() =>
                            submitDecision(
                              commission,
                              "rejected"
                            )
                          }
                        >
                          <Text style={styles.rejectButtonText}>
                            REJECT PAYMENT
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          disabled={processing}
                          onPress={() => {
                            setActiveCommission(null);
                            setAdminNote("");
                          }}
                          style={styles.cancelButton}
                        >
                          <Text style={styles.cancelText}>
                            Cancel Review
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                ) : (
                  <View style={styles.noActionBox}>
                    <Text style={styles.noActionText}>
                      {commission.payment_status === "pending"
                        ? "Waiting for farmer to submit payment."
                        : commission.payment_status === "approved"
                        ? "This commission payment has been approved."
                        : "This commission payment has been rejected."}
                    </Text>
                  </View>
                )}

                <Text style={styles.createdDate}>
                  Record created:{" "}
                  {formatDate(commission.created_at)}
                </Text>
              </View>
            );
          })
        )}

        {/* FOOTER */}

        <TouchableOpacity
          style={styles.backDashboard}
          onPress={() =>
            router.replace("/(admin)" as any)
          }
        >
          <Text style={styles.backDashboardText}>
            ← Back to Admin Dashboard
          </Text>
        </TouchableOpacity>

        <Text style={styles.footer}>
          NASARA FARM COMMISSION MANAGEMENT
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  content: {
    paddingBottom: 35,
  },

  header: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 21,
    paddingTop: 17,
    paddingBottom: 26,
    borderBottomLeftRadius: 27,
    borderBottomRightRadius: 27,
  },

  backButton: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingRight: 15,
    marginBottom: 14,
  },

  backText: {
    color: COLORS.gold,
    fontSize: 14,
    fontWeight: "800",
  },

  brand: {
    color: COLORS.gold,
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: 3,
  },

  headerLabel: {
    color: "#B9C3D5",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 2,
    marginTop: 4,
  },

  headerTitle: {
    color: COLORS.white,
    fontSize: 25,
    fontWeight: "900",
    marginTop: 23,
  },

  headerDescription: {
    color: "#C1CBDA",
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },

  headerRate: {
    marginTop: 21,
    backgroundColor: COLORS.navyLight,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#3B4962",
  },

  headerRateLabel: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.3,
  },

  headerRateValue: {
    color: COLORS.white,
    fontSize: 31,
    fontWeight: "900",
    marginTop: 5,
  },

  headerRateDescription: {
    color: "#C1CBDA",
    fontSize: 10,
    marginTop: 3,
  },

  section: {
    marginHorizontal: 17,
    marginTop: 23,
  },

  sectionTitle: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: "900",
    marginBottom: 12,
  },

  statCard: {
    backgroundColor: COLORS.navy,
    borderRadius: 17,
    padding: 19,
  },

  statLabel: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
  },

  totalAmount: {
    color: COLORS.white,
    fontSize: 27,
    fontWeight: "900",
    marginTop: 8,
  },

  statHint: {
    color: "#C1CBDA",
    fontSize: 10,
    marginTop: 6,
  },

  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginTop: 10,
  },

  statSmall: {
    width: "48.5%",
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 9,
  },

  statSmallLabel: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "700",
  },

  statSmallValue: {
    color: COLORS.navy,
    fontSize: 23,
    fontWeight: "900",
    marginTop: 6,
  },

  statSmallAmount: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 4,
  },

  filterRow: {
    gap: 8,
    paddingBottom: 5,
  },

  filterButton: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  filterButtonActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },

  filterText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "800",
  },

  filterTextActive: {
    color: COLORS.gold,
  },

  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 12,
  },

  listCount: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "700",
  },

  refreshButton: {
    padding: 7,
  },

  refreshText: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: "900",
  },

  loadingBox: {
    padding: 40,
    alignItems: "center",
  },

  loadingText: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 12,
  },

  emptyState: {
    marginHorizontal: 17,
    marginTop: 12,
    padding: 30,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    alignItems: "center",
  },

  emptyIcon: {
    fontSize: 35,
  },

  emptyTitle: {
    color: COLORS.navy,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 10,
  },

  emptyDescription: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 6,
    textAlign: "center",
  },

  commissionCard: {
    backgroundColor: COLORS.white,
    marginHorizontal: 17,
    marginTop: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },

  cardEyebrow: {
    color: COLORS.gold,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
  },

  cardOrder: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: "900",
    marginTop: 5,
  },

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },

  statusText: {
    fontSize: 9,
    fontWeight: "900",
  },

  cardDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 13,
  },

  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
    marginVertical: 5,
  },

  detailLabel: {
    color: COLORS.muted,
    fontSize: 10,
    flex: 1,
  },

  detailValue: {
    color: COLORS.text,
    fontSize: 10,
    fontWeight: "800",
    flex: 1.5,
    textAlign: "right",
  },

  amountRow: {
    flexDirection: "row",
    gap: 10,
  },

  amountBox: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 12,
  },

  amountLabel: {
    color: COLORS.muted,
    fontSize: 9,
  },

  amountValue: {
    color: COLORS.navy,
    fontSize: 13,
    fontWeight: "900",
    marginTop: 6,
  },

  commissionDue: {
    backgroundColor: COLORS.goldLight,
    borderRadius: 12,
    padding: 14,
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  commissionDueLabel: {
    color: "#846414",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },

  commissionDueValue: {
    color: COLORS.navy,
    fontSize: 19,
    fontWeight: "900",
  },

  subheading: {
    color: COLORS.navy,
    fontSize: 12,
    fontWeight: "900",
    marginTop: 16,
    marginBottom: 8,
  },

  noteBox: {
    backgroundColor: COLORS.background,
    padding: 11,
    borderRadius: 10,
    marginTop: 9,
  },

  adminNoteBox: {
    backgroundColor: "#FFF7DF",
    padding: 11,
    borderRadius: 10,
    marginTop: 9,
  },

  noteLabel: {
    color: COLORS.navy,
    fontSize: 10,
    fontWeight: "900",
    marginBottom: 5,
  },

  noteText: {
    color: COLORS.text,
    fontSize: 11,
    lineHeight: 17,
  },

  reviewButton: {
    backgroundColor: COLORS.navy,
    padding: 14,
    borderRadius: 11,
    alignItems: "center",
  },

  reviewButtonText: {
    color: COLORS.gold,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.7,
  },

  reviewPanel: {
    backgroundColor: COLORS.background,
    padding: 13,
    borderRadius: 13,
  },

  reviewTitle: {
    color: COLORS.navy,
    fontSize: 13,
    fontWeight: "900",
  },

  reviewDescription: {
    color: COLORS.muted,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 6,
    marginBottom: 11,
  },

  noteInput: {
    minHeight: 85,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 11,
    fontSize: 12,
    color: COLORS.text,
    marginBottom: 10,
  },

  approveButton: {
    backgroundColor: COLORS.green,
    padding: 14,
    borderRadius: 10,
    alignItems: "center",
    marginBottom: 8,
  },

  rejectButton: {
    backgroundColor: COLORS.redLight,
    padding: 14,
    borderRadius: 10,
    alignItems: "center",
  },

  actionButtonText: {
    color: COLORS.white,
    fontSize: 11,
    fontWeight: "900",
  },

  rejectButtonText: {
    color: COLORS.red,
    fontSize: 11,
    fontWeight: "900",
  },

  disabledButton: {
    opacity: 0.55,
  },

  cancelButton: {
    alignItems: "center",
    padding: 11,
    marginTop: 3,
  },

  cancelText: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: "800",
  },

  noActionBox: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 10,
  },

  noActionText: {
    color: COLORS.muted,
    fontSize: 10,
    fontWeight: "700",
    textAlign: "center",
  },

  createdDate: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 13,
    textAlign: "right",
  },

  backDashboard: {
    marginHorizontal: 17,
    marginTop: 25,
    padding: 16,
    borderRadius: 13,
    backgroundColor: COLORS.navy,
    alignItems: "center",
  },

  backDashboardText: {
    color: COLORS.gold,
    fontSize: 12,
    fontWeight: "900",
  },

  footer: {
    color: COLORS.muted,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.2,
    textAlign: "center",
    marginTop: 22,
  },
});