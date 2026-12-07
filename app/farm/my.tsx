import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { supabase } from "../../lib/supabase";

const NAVY = "#101B35";
const NAVY_LIGHT = "#1C2D50";
const GOLD = "#D9A928";
const GOLD_LIGHT = "#FFF5D9";
const WHITE = "#FFFFFF";
const BACKGROUND = "#F4F6FA";
const MUTED = "#718096";
const BORDER = "#E8ECF3";

type DialogState = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
  onConfirm?: () => void;
};

export default function MyFarmScreen() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [farm, setFarm] = useState<any>(null);
  const [deleting, setDeleting] = useState(false);

  const [dialog, setDialog] = useState<DialogState>({
    visible: false,
    title: "",
    message: "",
    confirmLabel: "OK",
    danger: false,
  });

  useEffect(() => {
    loadFarm();
  }, []);

  // =====================================================
  // SHOW MESSAGE
  // =====================================================

  const showMessage = (
    title: string,
    message: string,
    onConfirm?: () => void,
    confirmLabel = "OK",
    danger = false
  ) => {
    setDialog({
      visible: true,
      title,
      message,
      confirmLabel,
      danger,
      onConfirm,
    });
  };

  const closeDialog = () => {
    setDialog((prev) => ({
      ...prev,
      visible: false,
    }));
  };

  const handleDialogConfirm = () => {
    const callback = dialog.onConfirm;

    closeDialog();

    if (callback) {
      setTimeout(() => {
        callback();
      }, 150);
    }
  };

  // =====================================================
  // LOAD FARM
  // =====================================================

  const loadFarm = async () => {
    if (deleting) return;

    setLoading(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        router.replace("/(auth)/login");
        return;
      }

      const { data, error } = await (supabase as any)
        .from("farm_profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        console.log("Load farm error:", error);

        showMessage(
          "Unable to Load Farm",
          "We couldn't retrieve your farm details. Please try again."
        );

        return;
      }

      setFarm(data || null);
    } catch (error) {
      console.log("Farm loading error:", error);

      showMessage(
        "Something Went Wrong",
        "An unexpected error occurred while loading your farm."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // PERMANENT FARM DELETION
  // =====================================================

  const confirmDeleteFarm = () => {
    if (!farm?.id || deleting) return;

    showMessage(
      "Permanently Delete Your Farm?",
      "WARNING: This action cannot be undone.\n\nYour farm profile, stock listings, followers, likes, favourites, comments, farm reviews and farm-related promotional requests will be permanently deleted.\n\nYour Nasara account, farm orders, order items, payment records, commission history and historical stock reviews will be preserved.\n\nAre you absolutely sure you want to permanently delete this farm?",
      deleteFarm,
      "Permanently Delete",
      true
    );
  };

  const deleteFarm = async () => {
    if (!farm?.id || deleting) return;

    setDeleting(true);

    try {
      const { data, error } = await (supabase as any).rpc(
        "delete_my_farm",
        {
          p_farm_id: Number(farm.id),
        }
      );

      if (error) {
        console.log("Permanent farm deletion error:", error);

        showMessage(
          "Deletion Failed",
          error.message ||
            "Your farm could not be deleted. Please try again."
        );

        return;
      }

      if (data !== true) {
        showMessage(
          "Deletion Failed",
          "The server did not confirm the farm deletion. Your farm has not been removed from this screen."
        );

        return;
      }

      setFarm(null);

      showMessage(
        "Farm Permanently Deleted",
        "Your farm and its associated operational data have been permanently deleted. Your Nasara account, farm order history, payment records and commission history have been preserved."
      );
    } catch (error: any) {
      console.log("Permanent farm deletion error:", error);

      showMessage(
        "Something Went Wrong",
        error?.message ||
          "We couldn't complete the farm deletion. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  };

  // =====================================================
  // LOADING SCREEN
  // =====================================================

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar barStyle="light-content" backgroundColor={NAVY} />

        <View style={styles.loadingLogo}>
          <Text style={styles.loadingLogoText}>N</Text>
        </View>

        <ActivityIndicator
          size="large"
          color={GOLD}
          style={{ marginTop: 20 }}
        />

        <Text style={styles.loadingText}>
          Loading your farm...
        </Text>
      </View>
    );
  }

  // =====================================================
  // NO FARM SCREEN
  // =====================================================

  if (!farm) {
    return (
      <View style={styles.emptyContainer}>
        <StatusBar barStyle="light-content" backgroundColor={NAVY} />

        <View style={styles.emptyHero}>
          <Text style={styles.emptyIcon}>🌾</Text>
          <Text style={styles.emptyBrand}>NASARA FARM</Text>
        </View>

        <View style={styles.emptyContent}>
          <Text style={styles.emptyTitle}>
            Your Farm Starts Here
          </Text>

          <Text style={styles.emptyDescription}>
            Create your farm profile and connect with buyers,
            suppliers and agricultural businesses across Ghana.
          </Text>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push("/farm/create")}
            style={styles.createButton}
          >
            <Text style={styles.createButtonText}>
              + Create My Farm
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Text style={styles.backButtonText}>
              Go Back
            </Text>
          </TouchableOpacity>
        </View>

        <Modal
          visible={dialog.visible}
          transparent
          animationType="fade"
          onRequestClose={closeDialog}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.dialogCard}>
              <View
                style={[
                  styles.dialogIcon,
                  {
                    backgroundColor: dialog.danger
                      ? "#FEE2E2"
                      : GOLD_LIGHT,
                  },
                ]}
              >
                <Text style={styles.dialogIconText}>
                  {dialog.danger ? "⚠️" : "✓"}
                </Text>
              </View>

              <Text style={styles.dialogTitle}>
                {dialog.title}
              </Text>

              <Text style={styles.dialogMessage}>
                {dialog.message}
              </Text>

              <View style={styles.dialogButtons}>
                {dialog.onConfirm && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={closeDialog}
                    style={styles.cancelDialogButton}
                  >
                    <Text style={styles.cancelDialogText}>
                      Cancel
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={handleDialogConfirm}
                  style={[
                    styles.confirmDialogButton,
                    {
                      backgroundColor: dialog.danger
                        ? "#DC2626"
                        : NAVY,
                    },
                    !dialog.onConfirm && { flex: 1 },
                  ]}
                >
                  <Text style={styles.confirmDialogText}>
                    {dialog.confirmLabel}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  // =====================================================
  // FARM INFORMATION
  // =====================================================

  const coverPhoto = farm.cover_photo || farm.farm_cover;
  const profilePhoto = farm.profile_photo || farm.farm_logo;

  const farmLocation = [
    farm.district,
    farm.region,
  ]
    .filter(Boolean)
    .join(", ");

  const isVerified =
    farm.is_verified === true ||
    farm.verified_farm === true;

  // =====================================================
  // MAIN SCREEN
  // =====================================================

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={NAVY} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* TOP NAVIGATION */}

        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.topBackButton}
          >
            <Text style={styles.topBackText}>‹</Text>
          </TouchableOpacity>

          <View style={styles.topTitleContainer}>
            <Text style={styles.topTitle}>MY FARM</Text>
            <Text style={styles.topSubtitle}>
              Manage your agricultural business
            </Text>
          </View>

          <TouchableOpacity
            onPress={loadFarm}
            disabled={deleting}
            style={styles.refreshButton}
          >
            <Text style={styles.refreshText}>↻</Text>
          </TouchableOpacity>
        </View>

        {/* FARM COVER */}

        <View style={styles.coverContainer}>
          {coverPhoto ? (
            <Image
              source={{ uri: coverPhoto }}
              style={styles.coverImage}
              contentFit="cover"
              transition={250}
            />
          ) : (
            <View style={styles.coverPlaceholder}>
              <Text style={styles.coverPlaceholderIcon}>🌾</Text>
              <Text style={styles.coverPlaceholderText}>
                NASARA AGRICULTURE
              </Text>
            </View>
          )}

          <View style={styles.coverOverlay} />

          <View style={styles.coverLabel}>
            <Text style={styles.coverLabelText}>
              MY AGRICULTURAL BUSINESS
            </Text>
          </View>
        </View>

        {/* FARM PROFILE CARD */}

        <View style={styles.profileCard}>
          <View style={styles.profileTopRow}>
            <View style={styles.avatarWrapper}>
              {profilePhoto ? (
                <Image
                  source={{ uri: profilePhoto }}
                  style={styles.avatar}
                  contentFit="cover"
                />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <Text style={styles.avatarPlaceholderText}>
                    🌱
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.profileStatus}>
              <View
                style={[
                  styles.statusDot,
                  {
                    backgroundColor: isVerified
                      ? "#16A34A"
                      : GOLD,
                  },
                ]}
              />

              <Text style={styles.statusText}>
                {isVerified ? "Verified Farm" : "Farm Profile"}
              </Text>
            </View>
          </View>

          <Text style={styles.farmName}>
            {farm.farm_name || "My Farm"}
          </Text>

          <Text style={styles.farmType}>
            {farm.farm_type || "Agricultural Business"}
          </Text>

          {!!farmLocation && (
            <View style={styles.locationRow}>
              <Text style={styles.locationIcon}>📍</Text>
              <Text style={styles.locationText}>
                {farmLocation}
              </Text>
            </View>
          )}

          {!!farm.seller_type && (
            <View style={styles.sellerTypeBadge}>
              <Text style={styles.sellerTypeText}>
                {farm.seller_type}
              </Text>
            </View>
          )}

          {!!farm.bio && (
            <View style={styles.bioContainer}>
              <Text style={styles.bioHeading}>
                ABOUT OUR FARM
              </Text>

              <Text style={styles.bioText}>
                {farm.bio}
              </Text>
            </View>
          )}
        </View>

        {/* FARM OVERVIEW */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Farm Overview
          </Text>

          <Text style={styles.sectionSubtitle}>
            Your farm at a glance
          </Text>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>⭐</Text>
            </View>

            <Text style={styles.statValue}>
              {Number(farm.rating || 0).toFixed(1)}
            </Text>

            <Text style={styles.statLabel}>
              Farm Rating
            </Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>💬</Text>
            </View>

            <Text style={styles.statValue}>
              {farm.reviews_count || 0}
            </Text>

            <Text style={styles.statLabel}>
              Reviews
            </Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>🛒</Text>
            </View>

            <Text style={styles.statValue}>
              {farm.total_sales || 0}
            </Text>

            <Text style={styles.statLabel}>
              Total Sales
            </Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statIconBox}>
              <Text style={styles.statIcon}>🐄</Text>
            </View>

            <Text style={styles.statValue}>
              {farm.total_animals_sold || 0}
            </Text>

            <Text style={styles.statLabel}>
              Animals Sold
            </Text>
          </View>
        </View>

        {/* FARM MANAGEMENT */}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            Manage Your Farm
          </Text>

          <Text style={styles.sectionSubtitle}>
            Everything you need to manage your farm
          </Text>
        </View>

        <View style={styles.actionsContainer}>
          {/* VIEW FARM */}

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() =>
              router.push({
                pathname: "/farm/[id]",
                params: {
                  id: farm.id,
                },
              })
            }
            style={styles.actionCard}
          >
            <View
              style={[
                styles.actionIconBox,
                { backgroundColor: "#EAF0FF" },
              ]}
            >
              <Text style={styles.actionIcon}>🏡</Text>
            </View>

            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>
                View Farm
              </Text>

              <Text style={styles.actionDescription}>
                See your public farm profile
              </Text>
            </View>

            <Text style={styles.actionArrow}>›</Text>
          </TouchableOpacity>

          {/* EDIT FARM */}

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push("/farm/edit")}
            style={styles.actionCard}
          >
            <View
              style={[
                styles.actionIconBox,
                { backgroundColor: GOLD_LIGHT },
              ]}
            >
              <Text style={styles.actionIcon}>✏️</Text>
            </View>

            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>
                Edit Farm Profile
              </Text>

              <Text style={styles.actionDescription}>
                Update your farm information and photos
              </Text>
            </View>

            <Text style={styles.actionArrow}>›</Text>
          </TouchableOpacity>

          {/* ADD STOCK */}

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push("/farm/add-stock")}
            style={styles.actionCard}
          >
            <View
              style={[
                styles.actionIconBox,
                { backgroundColor: "#E6F7EE" },
              ]}
            >
              <Text style={styles.actionIcon}>📦</Text>
            </View>

            <View style={styles.actionTextContainer}>
              <Text style={styles.actionTitle}>
                Add Farm Stock
              </Text>

              <Text style={styles.actionDescription}>
                List produce, inputs and farm services
              </Text>
            </View>

            <Text style={styles.actionArrow}>›</Text>
          </TouchableOpacity>
        </View>

        {/* FARM GROWTH BANNER */}

        <View style={styles.growthBanner}>
          <View style={styles.growthTextContainer}>
            <Text style={styles.growthTitle}>
              Grow With Nasara
            </Text>

            <Text style={styles.growthDescription}>
              Connect with buyers, discover opportunities
              and grow your agricultural business.
            </Text>
          </View>

          <Text style={styles.growthIcon}>🌱</Text>
        </View>

        {/* PERMANENT DELETE FARM */}

        <TouchableOpacity
          activeOpacity={0.8}
          disabled={deleting}
          onPress={confirmDeleteFarm}
          style={[
            styles.deleteButton,
            deleting && { opacity: 0.6 },
          ]}
        >
          {deleting ? (
            <>
              <ActivityIndicator color="#DC2626" />
              <Text style={styles.deleteButtonText}>
                Permanently Deleting Farm...
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.deleteIcon}>🗑️</Text>
              <Text style={styles.deleteButtonText}>
                Permanently Delete My Farm
              </Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.footerText}>
          Powered by NASARA • Africa's Digital Business Ecosystem
        </Text>
      </ScrollView>

      {/* =================================================
          CUSTOM SHOW MESSAGE MODAL
      ================================================= */}

      <Modal
        visible={dialog.visible}
        transparent
        animationType="fade"
        onRequestClose={closeDialog}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.dialogCard}>
            <View
              style={[
                styles.dialogIcon,
                {
                  backgroundColor: dialog.danger
                    ? "#FEE2E2"
                    : GOLD_LIGHT,
                },
              ]}
            >
              <Text style={styles.dialogIconText}>
                {dialog.danger ? "⚠️" : "✓"}
              </Text>
            </View>

            <Text style={styles.dialogTitle}>
              {dialog.title}
            </Text>

            <Text style={styles.dialogMessage}>
              {dialog.message}
            </Text>

            <View style={styles.dialogButtons}>
              {dialog.onConfirm && (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={closeDialog}
                  disabled={deleting}
                  style={styles.cancelDialogButton}
                >
                  <Text style={styles.cancelDialogText}>
                    Cancel
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleDialogConfirm}
                disabled={deleting}
                style={[
                  styles.confirmDialogButton,
                  {
                    backgroundColor: dialog.danger
                      ? "#DC2626"
                      : NAVY,
                  },
                  !dialog.onConfirm && { flex: 1 },
                ]}
              >
                <Text style={styles.confirmDialogText}>
                  {dialog.confirmLabel}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  scrollContent: {
    paddingBottom: 35,
  },

  loadingContainer: {
    flex: 1,
    backgroundColor: NAVY,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingLogo: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: GOLD,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingLogoText: {
    fontSize: 38,
    fontWeight: "900",
    color: NAVY,
  },

  loadingText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 15,
  },

  // EMPTY SCREEN

  emptyContainer: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  emptyHero: {
    backgroundColor: NAVY,
    height: 270,
    alignItems: "center",
    justifyContent: "center",
    borderBottomLeftRadius: 35,
    borderBottomRightRadius: 35,
  },

  emptyIcon: {
    fontSize: 75,
  },

  emptyBrand: {
    color: GOLD,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 3,
    marginTop: 10,
  },

  emptyContent: {
    padding: 25,
    alignItems: "center",
    marginTop: 25,
  },

  emptyTitle: {
    fontSize: 26,
    fontWeight: "900",
    color: NAVY,
    textAlign: "center",
  },

  emptyDescription: {
    color: MUTED,
    fontSize: 14,
    lineHeight: 23,
    textAlign: "center",
    marginTop: 12,
    marginBottom: 25,
  },

  createButton: {
    width: "100%",
    backgroundColor: NAVY,
    borderRadius: 15,
    paddingVertical: 17,
    alignItems: "center",
    borderBottomWidth: 4,
    borderBottomColor: GOLD,
  },

  createButtonText: {
    color: WHITE,
    fontWeight: "900",
    fontSize: 16,
  },

  backButton: {
    padding: 15,
    marginTop: 10,
  },

  backButtonText: {
    color: MUTED,
    fontWeight: "700",
  },

  // TOP BAR

  topBar: {
    backgroundColor: NAVY,
    paddingTop: 12,
    paddingHorizontal: 18,
    paddingBottom: 20,
    flexDirection: "row",
    alignItems: "center",
  },

  topBackButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: NAVY_LIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  topBackText: {
    color: WHITE,
    fontSize: 32,
    lineHeight: 35,
  },

  topTitleContainer: {
    flex: 1,
    marginLeft: 12,
  },

  topTitle: {
    color: WHITE,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 1.5,
  },

  topSubtitle: {
    color: "#B7C3D9",
    fontSize: 11,
    marginTop: 3,
  },

  refreshButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: NAVY_LIGHT,
    justifyContent: "center",
    alignItems: "center",
  },

  refreshText: {
    color: GOLD,
    fontSize: 28,
    fontWeight: "700",
  },

  // COVER

  coverContainer: {
    height: 205,
    backgroundColor: NAVY_LIGHT,
    position: "relative",
  },

  coverImage: {
    width: "100%",
    height: "100%",
  },

  coverPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: NAVY_LIGHT,
  },

  coverPlaceholderIcon: {
    fontSize: 50,
  },

  coverPlaceholderText: {
    color: GOLD,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 8,
  },

  coverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(8, 18, 39, 0.22)",
  },

  coverLabel: {
    position: "absolute",
    bottom: 15,
    right: 15,
    backgroundColor: "rgba(16, 27, 53, 0.85)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },

  coverLabelText: {
    color: GOLD,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },

  // PROFILE

  profileCard: {
    backgroundColor: WHITE,
    marginHorizontal: 15,
    marginTop: -28,
    borderRadius: 20,
    padding: 18,
    elevation: 4,
    shadowColor: NAVY,
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },

  profileTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  avatarWrapper: {
    width: 92,
    height: 92,
    borderRadius: 25,
    backgroundColor: WHITE,
    padding: 4,
    marginTop: -48,
    borderWidth: 1,
    borderColor: BORDER,
  },

  avatar: {
    width: "100%",
    height: "100%",
    borderRadius: 21,
  },

  avatarPlaceholder: {
    width: "100%",
    height: "100%",
    borderRadius: 21,
    backgroundColor: GOLD_LIGHT,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarPlaceholderText: {
    fontSize: 35,
  },

  profileStatus: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
  },

  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },

  statusText: {
    color: NAVY,
    fontSize: 10,
    fontWeight: "800",
  },

  farmName: {
    fontSize: 24,
    fontWeight: "900",
    color: NAVY,
    marginTop: 15,
  },

  farmType: {
    color: GOLD,
    fontWeight: "800",
    fontSize: 14,
    marginTop: 5,
  },

  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 10,
  },

  locationIcon: {
    fontSize: 14,
    marginRight: 6,
  },

  locationText: {
    color: MUTED,
    fontSize: 12,
    fontWeight: "600",
  },

  sellerTypeBadge: {
    alignSelf: "flex-start",
    backgroundColor: GOLD_LIGHT,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    marginTop: 12,
  },

  sellerTypeText: {
    color: NAVY,
    fontWeight: "800",
    fontSize: 11,
  },

  bioContainer: {
    borderTopWidth: 1,
    borderTopColor: BORDER,
    marginTop: 17,
    paddingTop: 15,
  },

  bioHeading: {
    color: MUTED,
    fontWeight: "900",
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 8,
  },

  bioText: {
    color: "#475569",
    fontSize: 13,
    lineHeight: 21,
  },

  // SECTION HEADERS

  sectionHeader: {
    marginTop: 27,
    marginHorizontal: 17,
    marginBottom: 13,
  },

  sectionTitle: {
    color: NAVY,
    fontSize: 19,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: MUTED,
    fontSize: 12,
    marginTop: 4,
  },

  // STATS

  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: 11,
  },

  statCard: {
    width: "46.5%",
    backgroundColor: WHITE,
    marginHorizontal: "1.75%",
    marginBottom: 12,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },

  statIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: GOLD_LIGHT,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },

  statIcon: {
    fontSize: 19,
  },

  statValue: {
    color: NAVY,
    fontSize: 24,
    fontWeight: "900",
  },

  statLabel: {
    color: MUTED,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
  },

  // ACTIONS

  actionsContainer: {
    marginHorizontal: 15,
    gap: 11,
  },

  actionCard: {
    backgroundColor: WHITE,
    borderRadius: 16,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: BORDER,
  },

  actionIconBox: {
    width: 49,
    height: 49,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },

  actionIcon: {
    fontSize: 23,
  },

  actionTextContainer: {
    flex: 1,
    marginLeft: 13,
  },

  actionTitle: {
    color: NAVY,
    fontSize: 14,
    fontWeight: "900",
  },

  actionDescription: {
    color: MUTED,
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },

  actionArrow: {
    fontSize: 27,
    color: GOLD,
    fontWeight: "700",
    marginLeft: 8,
  },

  // GROWTH BANNER

  growthBanner: {
    backgroundColor: NAVY,
    marginHorizontal: 15,
    marginTop: 25,
    borderRadius: 18,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 4,
    borderBottomColor: GOLD,
  },

  growthTextContainer: {
    flex: 1,
    paddingRight: 10,
  },

  growthTitle: {
    color: GOLD,
    fontSize: 17,
    fontWeight: "900",
  },

  growthDescription: {
    color: "#D3DCEB",
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
  },

  growthIcon: {
    fontSize: 43,
  },

  // DELETE

  deleteButton: {
    marginHorizontal: 15,
    marginTop: 25,
    backgroundColor: "#FFF1F1",
    borderWidth: 1,
    borderColor: "#FECACA",
    padding: 15,
    borderRadius: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },

  deleteIcon: {
    fontSize: 16,
  },

  deleteButtonText: {
    color: "#DC2626",
    fontSize: 13,
    fontWeight: "900",
  },

  footerText: {
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 9,
    marginTop: 25,
    marginHorizontal: 20,
  },

  // DIALOG

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(8, 18, 39, 0.65)",
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
  },

  dialogCard: {
    width: "100%",
    backgroundColor: WHITE,
    borderRadius: 22,
    padding: 23,
    alignItems: "center",
  },

  dialogIcon: {
    width: 55,
    height: 55,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
  },

  dialogIconText: {
    fontSize: 25,
    fontWeight: "900",
    color: NAVY,
  },

  dialogTitle: {
    color: NAVY,
    fontSize: 19,
    fontWeight: "900",
    textAlign: "center",
  },

  dialogMessage: {
    color: MUTED,
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 10,
  },

  dialogButtons: {
    flexDirection: "row",
    width: "100%",
    gap: 10,
    marginTop: 23,
  },

  cancelDialogButton: {
    flex: 1,
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },

  cancelDialogText: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "800",
  },

  confirmDialogButton: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
  },

  confirmDialogText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
  },
});