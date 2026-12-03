import { useRouter } from "expo-router";
import {
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

type FarmAction = {
  title: string;
  description: string;
  icon: string;
  route: string;
  color: string;
  background: string;
};

export default function FarmTab() {
  const router = useRouter();

  // ---------------------------------------------------------
  // FARM MANAGEMENT
  // ---------------------------------------------------------

  const managementActions: FarmAction[] = [
    {
      title: "Create Farm",
      description: "Register your farm on Nasara",
      icon: "🌱",
      route: "/farm/create",
      color: "#16834A",
      background: "#E8F5EC",
    },
    {
      title: "My Farm",
      description: "Manage your farm profile and activities",
      icon: "🏡",
      route: "/farm/my",
      color: "#2563EB",
      background: "#EAF1FF",
    },
   
  ];

  // ---------------------------------------------------------
  // BUSINESS GROWTH
  // ---------------------------------------------------------

  const growthActions: FarmAction[] = [
    {
      title: "Create Farm Service",
      description: "Offer agricultural services to customers",
      icon: "🛠️",
      route: "/farm/create-service",
      color: "#B7791F",
      background: "#FFF5DC",
    },
    {
      title: "Become Certified Supplier",
      description: "Apply for certified supplier recognition",
      icon: "🏅",
      route: "/farm/request-supplier",
      color: "#16834A",
      background: "#E7F6EC",
    },
    {
      title: "Feature My Farm",
      description: "Increase your farm's visibility",
      icon: "⭐",
      route: "/farm/featured",
      color: "#A16207",
      background: "#FFF4D6",
    },
    {
      title: "Advertise Farm",
      description: "Reach more agricultural customers",
      icon: "📢",
      route: "/farm/advertise",
      color: "#DC2626",
      background: "#FDEAEA",
    },
  ];

  // ---------------------------------------------------------
  // NAVIGATION HANDLER
  // ---------------------------------------------------------

  const navigate = (route: string) => {
    router.push(route as any);
  };

  // ---------------------------------------------------------
  // REUSABLE ACTION CARD
  // ---------------------------------------------------------

  const renderAction = (action: FarmAction, index: number) => (
    <TouchableOpacity
      key={action.title}
      activeOpacity={0.75}
      onPress={() => navigate(action.route)}
      style={[
        styles.actionRow,
        index === 0 && styles.firstAction,
        index === 3 && styles.lastAction,
      ]}
    >
      <View
        style={[
          styles.actionIcon,
          { backgroundColor: action.background },
        ]}
      >
        <Text style={styles.actionEmoji}>{action.icon}</Text>
      </View>

      <View style={styles.actionTextContainer}>
        <Text style={styles.actionTitle}>
          {action.title}
        </Text>

        <Text style={styles.actionDescription}>
          {action.description}
        </Text>
      </View>

      <View style={styles.actionArrowBox}>
        <Text style={[styles.actionArrow, { color: action.color }]}>
          ›
        </Text>
      </View>
    </TouchableOpacity>
  );

  // ---------------------------------------------------------
  // REUSABLE SECTION
  // ---------------------------------------------------------

  const renderSection = (
    title: string,
    subtitle: string,
    accent: string,
    actions: FarmAction[]
  ) => (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View
          style={[
            styles.sectionMarker,
            { backgroundColor: accent },
          ]}
        />

        <View style={styles.sectionHeadingText}>
          <Text style={styles.sectionTitle}>
            {title}
          </Text>

          <Text style={styles.sectionSubtitle}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View style={styles.actionList}>
        {actions.map(renderAction)}
      </View>
    </View>
  );

  // ---------------------------------------------------------
  // MAIN SCREEN
  // ---------------------------------------------------------

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#101D32"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ------------------------------------------------- */}
        {/* NAVY HERO */}
        {/* ------------------------------------------------- */}

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroText}>
              <Text style={styles.heroEyebrow}>
                NASARA AGRICULTURE
              </Text>

              <Text style={styles.heroTitle}>
                Farm Center
              </Text>

              <Text style={styles.heroSubtitle}>
                Agriculture. Opportunity. Growth.
              </Text>
            </View>

            <View style={styles.heroIcon}>
              <Text style={styles.heroEmoji}>🌾</Text>
            </View>
          </View>

          <Text style={styles.heroDescription}>
            Your agricultural business starts here. Discover
            produce, connect with farmers, manage your farm
            and grow your business.
          </Text>

          <View style={styles.heroFooter}>
            <View style={styles.heroBadge}>
              <Text style={styles.heroBadgeText}>
                GROW • CONNECT • TRADE
              </Text>
            </View>
          </View>

          <View style={styles.heroDecorationOne} />
          <View style={styles.heroDecorationTwo} />
        </View>

        {/* ------------------------------------------------- */}
        {/* MAIN MARKETPLACE DESTINATION */}
        {/* ------------------------------------------------- */}

        <View style={styles.marketplaceSection}>
          <View style={styles.marketplaceHeading}>
            <View>
              <Text style={styles.marketplaceEyebrow}>
                DISCOVER OPPORTUNITIES
              </Text>

              <Text style={styles.marketplaceTitle}>
                Farm Marketplace
              </Text>

              <Text style={styles.marketplaceSubtitle}>
                Everything agriculture, in one place.
              </Text>
            </View>

            <View style={styles.marketplaceSmallIcon}>
              <Text style={{ fontSize: 27 }}>🛒</Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigate("/farm/marketplace")}
            style={styles.marketplaceCard}
          >
            <View style={styles.marketplaceCardTop}>
              <View style={styles.marketplaceMainIcon}>
                <Text style={styles.marketplaceMainEmoji}>
                  🌾
                </Text>
              </View>

              <View style={styles.marketplaceLiveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.marketplaceLiveText}>
                  EXPLORE MARKET
                </Text>
              </View>
            </View>

            <Text style={styles.marketplaceCardTitle}>
              Buy. Sell. Grow.
            </Text>

            <Text style={styles.marketplaceCardDescription}>
              Discover farm produce, livestock, poultry,
              seeds, equipment and agricultural services.
              Connect directly with farmers and suppliers.
            </Text>

            <View style={styles.marketplaceFeatures}>
              <View style={styles.featureItem}>
                <Text style={styles.featureEmoji}>🛍️</Text>
                <Text style={styles.featureText}>
                  Buy Produce
                </Text>
              </View>

              <View style={styles.featureDivider} />

              <View style={styles.featureItem}>
                <Text style={styles.featureEmoji}>🌱</Text>
                <Text style={styles.featureText}>
                  Sell Produce
                </Text>
              </View>

              <View style={styles.featureDivider} />

              <View style={styles.featureItem}>
                <Text style={styles.featureEmoji}>🤝</Text>
                <Text style={styles.featureText}>
                  Connect
                </Text>
              </View>
            </View>

            <View style={styles.marketplaceButton}>
              <Text style={styles.marketplaceButtonText}>
                ENTER FARM MARKETPLACE
              </Text>

              <Text style={styles.marketplaceButtonArrow}>
                →
              </Text>
            </View>

            <View style={styles.marketplaceDecoration} />
          </TouchableOpacity>
        </View>
        {/* ------------------------------------------------- */}
        {/* FARM ORDERS */}
        {/* ------------------------------------------------- */}

        <View style={styles.ordersSection}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigate("/farm/orders")}
            style={styles.ordersCard}
          >
            <View style={styles.ordersIcon}>
              <Text style={styles.ordersEmoji}>📋</Text>
            </View>

            <View style={styles.ordersTextContainer}>
              <Text style={styles.ordersEyebrow}>
                BUYER & FARMER CENTRE
              </Text>

              <Text style={styles.ordersTitle}>
                Farm Orders
              </Text>

              <Text style={styles.ordersDescription}>
                Track purchases, manage customer orders,
                confirm payments and monitor deliveries.
              </Text>

              <Text style={styles.ordersLink}>
                MANAGE YOUR ORDERS →
              </Text>
            </View>

            <View style={styles.ordersArrowBox}>
              <Text style={styles.ordersArrow}>›</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* ------------------------------------------------- */}
        {/* QUICK FARM MANAGEMENT */}
        {/* ------------------------------------------------- */}

        <View style={styles.quickSection}>
          <View style={styles.quickHeading}>
            <Text style={styles.quickTitle}>
              Manage Your Farm
            </Text>

            <Text style={styles.quickSubtitle}>
              Your essential farm management tools
            </Text>
          </View>

          <View style={styles.quickGrid}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => navigate("/farm/my")}
              style={styles.quickCard}
            >
              <View style={[styles.quickIcon, { backgroundColor: "#EAF1FF" }]}>
                <Text style={styles.quickEmoji}>🏡</Text>
              </View>

              <Text style={styles.quickCardTitle}>
                My Farm
              </Text>

              <Text style={styles.quickCardDescription}>
                Manage profile
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => navigate("/farm/add-stock")}
              style={styles.quickCard}
            >
              <View style={[styles.quickIcon, { backgroundColor: "#F1EAFE" }]}>
                <Text style={styles.quickEmoji}>📦</Text>
              </View>

              <Text style={styles.quickCardTitle}>
                Add Stock
              </Text>

              <Text style={styles.quickCardDescription}>
                List products
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => navigate("/farm/create")}
              style={styles.quickCard}
            >
              <View style={[styles.quickIcon, { backgroundColor: "#E7F6EC" }]}>
                <Text style={styles.quickEmoji}>🌱</Text>
              </View>

              <Text style={styles.quickCardTitle}>
                Create Farm
              </Text>

              <Text style={styles.quickCardDescription}>
                Register farm
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ------------------------------------------------- */}
        {/* FARM MANAGEMENT */}
        {/* ------------------------------------------------- */}

        {renderSection(
          "Farm Management",
          "Manage your farm operations and information",
          "#16834A",
          managementActions
        )}

        {/* ------------------------------------------------- */}
        {/* BUSINESS GROWTH */}
        {/* ------------------------------------------------- */}

        {renderSection(
          "Grow Your Farm Business",
          "Promote your business and reach more customers",
          "#D69E24",
          growthActions
        )}

        {/* ------------------------------------------------- */}
        {/* FOOTER */}
        {/* ------------------------------------------------- */}

        <View style={styles.footer}>
          <View style={styles.footerLogoRow}>
            <Text style={styles.footerLogo}>
              NASARA
            </Text>

            <View style={styles.footerLogoDivider} />

            <Text style={styles.footerFarm}>
              FARM
            </Text>
          </View>

          <Text style={styles.footerDescription}>
            Connecting farmers, suppliers and buyers.
          </Text>

          <Text style={styles.footerCopyright}>
            AGRICULTURE • OPPORTUNITY • GROWTH
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------
// STYLES
// ---------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F5F7",
  },

  scrollContent: {
    paddingBottom: 35,
  },

  // HERO

  hero: {
    backgroundColor: "#101D32",
    paddingHorizontal: 21,
    paddingTop: 28,
    paddingBottom: 25,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: "hidden",
  },

  heroTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  heroText: {
    flex: 1,
  },

  heroEyebrow: {
    color: "#D9B45B",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2.5,
    marginBottom: 9,
  },

  heroTitle: {
    color: "#FFFFFF",
    fontSize: 31,
    fontWeight: "900",
    letterSpacing: -0.6,
  },

  heroSubtitle: {
    color: "#D9B45B",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
  },

  heroIcon: {
    width: 61,
    height: 61,
    borderRadius: 19,
    backgroundColor: "#24364D",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#B89549",
    marginLeft: 12,
  },

  heroEmoji: {
    fontSize: 30,
  },

  heroDescription: {
    color: "#C8D2DE",
    fontSize: 12,
    lineHeight: 20,
    marginTop: 20,
    maxWidth: 320,
  },

  heroFooter: {
    marginTop: 19,
    flexDirection: "row",
  },

  heroBadge: {
    backgroundColor: "#24364D",
    paddingVertical: 9,
    paddingHorizontal: 13,
    borderRadius: 7,
    borderLeftWidth: 3,
    borderLeftColor: "#D9B45B",
  },

  heroBadgeText: {
    color: "#E7CA84",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
  },

  heroDecorationOne: {
    position: "absolute",
    width: 145,
    height: 145,
    borderRadius: 75,
    borderWidth: 1,
    borderColor: "rgba(217,180,91,0.13)",
    right: -65,
    bottom: -85,
  },

  heroDecorationTwo: {
    position: "absolute",
    width: 95,
    height: 95,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: "rgba(217,180,91,0.09)",
    right: -38,
    bottom: -57,
  },

  // MARKETPLACE SECTION

  marketplaceSection: {
    marginTop: 24,
    marginHorizontal: 16,
  },

  marketplaceHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },

  marketplaceEyebrow: {
    color: "#A47A20",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.5,
  },

  marketplaceTitle: {
    color: "#17263A",
    fontSize: 21,
    fontWeight: "900",
    marginTop: 5,
  },

  marketplaceSubtitle: {
    color: "#84909D",
    fontSize: 11,
    marginTop: 4,
  },

  marketplaceSmallIcon: {
    width: 49,
    height: 49,
    borderRadius: 16,
    backgroundColor: "#FFF3D7",
    justifyContent: "center",
    alignItems: "center",
  },

  marketplaceCard: {
    backgroundColor: "#142B43",
    padding: 18,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#B89549",
  },

  marketplaceCardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  marketplaceMainIcon: {
    width: 53,
    height: 53,
    borderRadius: 16,
    backgroundColor: "#28445A",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(217,180,91,0.45)",
  },

  marketplaceMainEmoji: {
    fontSize: 27,
  },

  marketplaceLiveBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#263F50",
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 20,
  },

  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#54D68B",
    marginRight: 7,
  },

  marketplaceLiveText: {
    color: "#D9E8DD",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1,
  },

  marketplaceCardTitle: {
    color: "#FFFFFF",
    fontSize: 25,
    fontWeight: "900",
    marginTop: 17,
  },

  marketplaceCardDescription: {
    color: "#CBD6DF",
    fontSize: 11,
    lineHeight: 19,
    marginTop: 9,
  },

  marketplaceFeatures: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 19,
    paddingVertical: 13,
    paddingHorizontal: 8,
    backgroundColor: "rgba(255,255,255,0.055)",
    borderRadius: 11,
  },

  featureItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  featureEmoji: {
    fontSize: 18,
  },

  featureText: {
    color: "#E5EAF0",
    fontSize: 9,
    fontWeight: "700",
    marginTop: 5,
    textAlign: "center",
  },

  featureDivider: {
    width: 1,
    height: 31,
    backgroundColor: "rgba(255,255,255,0.15)",
  },

  marketplaceButton: {
    backgroundColor: "#D9B45B",
    borderRadius: 11,
    paddingVertical: 14,
    paddingHorizontal: 15,
    marginTop: 17,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  marketplaceButtonText: {
    color: "#142B43",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.7,
  },

  marketplaceButtonArrow: {
    color: "#142B43",
    fontSize: 21,
    fontWeight: "900",
  },

  marketplaceDecoration: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 70,
    borderWidth: 1,
    borderColor: "rgba(217,180,91,0.08)",
    right: -65,
    top: 90,
  },
  // FARM ORDERS

  ordersSection: {
    marginTop: 17,
    marginHorizontal: 16,
  },

  ordersCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E7D5AE",
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    shadowColor: "#101D32",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },

  ordersIcon: {
    width: 49,
    height: 49,
    borderRadius: 14,
    backgroundColor: "#FFF4DC",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  ordersEmoji: {
    fontSize: 24,
  },

  ordersTextContainer: {
    flex: 1,
  },

  ordersEyebrow: {
    color: "#A4772D",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.2,
  },

  ordersTitle: {
    color: "#17263A",
    fontSize: 16,
    fontWeight: "900",
    marginTop: 4,
  },

  ordersDescription: {
    color: "#84909D",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },

  ordersLink: {
    color: "#A4772D",
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 0.5,
    marginTop: 9,
  },

  ordersArrowBox: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: "#FFF4DC",
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 7,
  },

  ordersArrow: {
    color: "#A4772D",
    fontSize: 23,
    lineHeight: 26,
    fontWeight: "900",
  },

  // QUICK ACCESS

  quickSection: {
    marginTop: 27,
    marginHorizontal: 16,
  },

  quickHeading: {
    marginBottom: 13,
  },

  quickTitle: {
    color: "#17263A",
    fontSize: 18,
    fontWeight: "900",
  },

  quickSubtitle: {
    color: "#84909D",
    fontSize: 10,
    marginTop: 5,
  },

  quickGrid: {
    flexDirection: "row",
    justifyContent: "space-between",
  },

  quickCard: {
    width: "31.5%",
    minHeight: 125,
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#E8EBEF",
    paddingVertical: 13,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },

  quickIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 9,
  },

  quickEmoji: {
    fontSize: 22,
  },

  quickCardTitle: {
    color: "#20334A",
    fontSize: 11,
    fontWeight: "900",
  },

  quickCardDescription: {
    color: "#8B96A2",
    fontSize: 9,
    marginTop: 5,
    textAlign: "center",
  },

  // SECTIONS

  section: {
    marginTop: 27,
    paddingHorizontal: 16,
  },

  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 13,
  },

  sectionMarker: {
    width: 5,
    height: 39,
    borderRadius: 5,
    marginRight: 11,
  },

  sectionHeadingText: {
    flex: 1,
  },

  sectionTitle: {
    color: "#17263A",
    fontSize: 17,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: "#84909D",
    fontSize: 10,
    marginTop: 4,
  },

  actionList: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderColor: "#E8EBEF",
  },

  actionRow: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF0F3",
  },

  firstAction: {
    paddingTop: 12,
  },

  lastAction: {
    borderBottomWidth: 0,
  },

  actionIcon: {
    width: 45,
    height: 45,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  actionEmoji: {
    fontSize: 21,
  },

  actionTextContainer: {
    flex: 1,
  },

  actionTitle: {
    color: "#1C2D42",
    fontSize: 12,
    fontWeight: "900",
  },

  actionDescription: {
    color: "#87919D",
    fontSize: 10,
    marginTop: 5,
    lineHeight: 15,
  },

  actionArrowBox: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: "#F5F6F8",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 7,
  },

  actionArrow: {
    fontSize: 23,
    lineHeight: 26,
  },

  // FOOTER

  footer: {
    marginTop: 28,
    marginHorizontal: 16,
    paddingVertical: 23,
    paddingHorizontal: 15,
    backgroundColor: "#101D32",
    borderRadius: 17,
    alignItems: "center",
  },

  footerLogoRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  footerLogo: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
    letterSpacing: 2,
  },

  footerLogoDivider: {
    height: 17,
    width: 1,
    backgroundColor: "#B89549",
    marginHorizontal: 10,
  },

  footerFarm: {
    color: "#D9B45B",
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 2,
  },

  footerDescription: {
    color: "#C4CFDA",
    fontSize: 10,
    marginTop: 9,
  },

  footerCopyright: {
    color: "#D9B45B",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 13,
  },
});