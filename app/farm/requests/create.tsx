import { useRouter } from "expo-router";
import { useState } from "react";
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

import { supabase } from "../../../lib/supabase";

const NAVY = "#101D38";
const NAVY_LIGHT = "#1B2D4D";
const GOLD = "#D9AD55";
const GREEN = "#07865B";
const MUTED = "#7A8495";
const BORDER = "#E7EAF0";
const BACKGROUND = "#F4F6FA";

const CATEGORIES = [
  "Crops",
  "Livestock",
  "Poultry",
  "Eggs",
  "Fish",
  "Seeds",
  "Fertilizer",
  "Animal Feed",
  "Farm Equipment",
  "Other",
];

const UNITS = [
  "Bags",
  "Kg",
  "Tonnes",
  "Crates",
  "Pieces",
  "Baskets",
  "Litres",
  "Animals",
  "Units",
];

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: any;
  helper?: string;
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
};

// IMPORTANT: Keep this component OUTSIDE the screen component.
// This prevents TextInputs from remounting every time the user types.
function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  helper,
  autoCapitalize = "sentences",
}: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#A0A9B7"
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        underlineColorAndroid="transparent"
        selectionColor={GREEN}
        style={styles.input}
      />

      {helper ? <Text style={styles.fieldHelper}>{helper}</Text> : null}
    </View>
  );
}

function SectionHeading({
  number,
  title,
  subtitle,
}: {
  number: string;
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionNumber}>
        <Text style={styles.sectionNumberText}>{number}</Text>
      </View>

      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSubtitle}>{subtitle}</Text>
      </View>
    </View>
  );
}

function ChoiceChips({
  items,
  selected,
  onSelect,
}: {
  items: string[];
  selected: string;
  onSelect: (value: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {items.map((item) => {
        const active = selected === item;

        return (
          <TouchableOpacity
            key={item}
            activeOpacity={0.8}
            onPress={() => onSelect(item)}
            style={[styles.chip, active && styles.chipActive]}
          >
            {active ? (
              <Text style={styles.chipCheck}>✓ </Text>
            ) : null}

            <Text
              style={[
                styles.chipText,
                active && styles.chipTextActive,
              ]}
            >
              {item}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function CreateFarmRequestScreen() {
  const router = useRouter();

  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("Crops");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("Bags");
  const [region, setRegion] = useState("");
  const [district, setDistrict] = useState("");
  const [budgetType, setBudgetType] = useState("negotiable");
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [requiredBy, setRequiredBy] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const showMessage = (title: string, message: string) => {
    if (Platform.OS === "web") {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const publishRequest = async () => {
    const cleanProduct = productName.trim();
    const cleanRegion = region.trim();
    const cleanQuantity = Number(quantity);

    if (
      !cleanProduct ||
      !cleanRegion ||
      !quantity.trim() ||
      !requiredBy.trim()
    ) {
      showMessage(
        "Missing information",
        "Enter the product name, quantity, region and required-by date."
      );
      return;
    }

    if (!Number.isFinite(cleanQuantity) || cleanQuantity <= 0) {
      showMessage(
        "Invalid quantity",
        "Enter a quantity greater than zero."
      );
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(requiredBy)) {
      showMessage(
        "Invalid date",
        "Enter the required-by date in YYYY-MM-DD format."
      );
      return;
    }

    const date = new Date(`${requiredBy}T12:00:00`);

    if (
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== requiredBy
    ) {
      showMessage("Invalid date", "Please enter a valid calendar date.");
      return;
    }

    if (requiredBy < new Date().toISOString().slice(0, 10)) {
      showMessage(
        "Invalid date",
        "The required-by date cannot be in the past."
      );
      return;
    }

    let min: number | null = null;
    let max: number | null = null;

    if (budgetType === "range") {
      min = Number(budgetMin);
      max = Number(budgetMax);

      if (
        !budgetMin.trim() ||
        !budgetMax.trim() ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        min <= 0 ||
        max < min
      ) {
        showMessage(
          "Invalid budget",
          "Enter a valid minimum and maximum budget."
        );
        return;
      }
    }

    try {
      setSaving(true);

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Please log in before posting a request.");
      }

      const { error } = await (supabase as any)
        .from("farm_buyer_requests")
        .insert({
          buyer_id: user.id,
          product_name: cleanProduct,
          category,
          quantity: cleanQuantity,
          unit,
          region: cleanRegion,
          district: district.trim() || null,
          location: [district.trim(), cleanRegion]
            .filter(Boolean)
            .join(", "),
          budget_type: budgetType,
          budget_min: min,
          budget_max: max,
          description: description.trim() || null,
          required_by: requiredBy,
        });

      if (error) throw error;

      showMessage(
        "Request published",
        "Your product request is now visible to farmers on Nasara."
      );

      router.replace("/farm/requests");
    } catch (error: any) {
      console.log("Create farm request error:", error);

      showMessage(
        "Unable to publish request",
        error?.message || "Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={NAVY} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <TouchableOpacity
              onPress={() => router.back()}
              activeOpacity={0.8}
              style={styles.backButton}
            >
              <Text style={styles.backButtonText}>‹</Text>
            </TouchableOpacity>

            <View style={styles.brandContainer}>
              <View style={styles.brandDot} />
              <Text style={styles.brand}>NASARA FARMS</Text>
            </View>

            <View style={{ width: 40 }} />
          </View>

          <View style={styles.headerContent}>
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>
                BUYER REQUEST CENTRE
              </Text>
            </View>

            <Text style={styles.title}>What do you need?</Text>

            <Text style={styles.subtitle}>
              Post what you're looking for and connect directly with farmers
              who can supply it.
            </Text>

            <View style={styles.headerBenefits}>
              <View style={styles.benefitItem}>
                <Text style={styles.benefitIcon}>✓</Text>
                <Text style={styles.benefitText}>Reach farmers</Text>
              </View>

              <View style={styles.benefitItem}>
                <Text style={styles.benefitIcon}>✓</Text>
                <Text style={styles.benefitText}>Receive enquiries</Text>
              </View>
            </View>
          </View>

          <View style={styles.headerDecoration} />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          showsVerticalScrollIndicator={false}
        >
          {/* PRODUCT INFORMATION */}
          <View style={styles.section}>
            <SectionHeading
              number="01"
              title="Product information"
              subtitle="Tell farmers exactly what you need."
            />

            <Field
              label="Product name *"
              value={productName}
              onChangeText={setProductName}
              placeholder="e.g. Fresh tomatoes"
            />

            <Text style={styles.label}>Product category *</Text>
            <ChoiceChips
              items={CATEGORIES}
              selected={category}
              onSelect={setCategory}
            />

            <View style={styles.divider} />

            <Field
              label="Quantity needed *"
              value={quantity}
              onChangeText={setQuantity}
              placeholder="e.g. 500"
              keyboardType="decimal-pad"
            />

            <Text style={styles.label}>Measurement unit *</Text>
            <ChoiceChips
              items={UNITS}
              selected={unit}
              onSelect={setUnit}
            />
          </View>

          {/* LOCATION */}
          <View style={styles.section}>
            <SectionHeading
              number="02"
              title="Delivery location"
              subtitle="Where should the product be supplied?"
            />

            <Field
              label="Region *"
              value={region}
              onChangeText={setRegion}
              placeholder="e.g. Northern Region"
            />

            <Field
              label="District / town"
              value={district}
              onChangeText={setDistrict}
              placeholder="e.g. Tamale"
            />

            <View style={styles.locationHint}>
              <Text style={styles.locationHintIcon}>⌖</Text>
              <Text style={styles.locationHintText}>
                Providing your town or district helps nearby farmers find
                your request.
              </Text>
            </View>
          </View>

          {/* BUDGET */}
          <View style={styles.section}>
            <SectionHeading
              number="03"
              title="Your budget"
              subtitle="Let farmers know your price expectations."
            />

            <View style={styles.budgetOptions}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setBudgetType("negotiable")}
                style={[
                  styles.budgetOption,
                  budgetType === "negotiable" &&
                    styles.budgetOptionActive,
                ]}
              >
                <Text style={styles.budgetOptionIcon}>↔️</Text>
                <Text
                  style={[
                    styles.budgetOptionTitle,
                    budgetType === "negotiable" &&
                      styles.budgetOptionTitleActive,
                  ]}
                >
                  Negotiable
                </Text>
                <Text style={styles.budgetOptionDescription}>
                  Discuss price with farmers
                </Text>

                {budgetType === "negotiable" ? (
                  <View style={styles.selectedIndicator}>
                    <Text style={styles.selectedIndicatorText}>✓</Text>
                  </View>
                ) : null}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setBudgetType("range")}
                style={[
                  styles.budgetOption,
                  budgetType === "range" && styles.budgetOptionActive,
                ]}
              >
                <Text style={styles.budgetOptionIcon}>₵</Text>
                <Text
                  style={[
                    styles.budgetOptionTitle,
                    budgetType === "range" &&
                      styles.budgetOptionTitleActive,
                  ]}
                >
                  Set a budget
                </Text>
                <Text style={styles.budgetOptionDescription}>
                  Specify your price range
                </Text>

                {budgetType === "range" ? (
                  <View style={styles.selectedIndicator}>
                    <Text style={styles.selectedIndicatorText}>✓</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            </View>

            {budgetType === "range" && (
              <View style={styles.twoColumns}>
                <View style={{ flex: 1 }}>
                  <Field
                    label="Minimum (GH₵)"
                    value={budgetMin}
                    onChangeText={setBudgetMin}
                    placeholder="Minimum"
                    keyboardType="decimal-pad"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Field
                    label="Maximum (GH₵)"
                    value={budgetMax}
                    onChangeText={setBudgetMax}
                    placeholder="Maximum"
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
            )}
          </View>

          {/* DATES AND DESCRIPTION */}
          <View style={styles.section}>
            <SectionHeading
              number="04"
              title="Dates and details"
              subtitle="When do you need it, and what should farmers know?"
            />

            <Field
              label="Required by date *"
              value={requiredBy}
              onChangeText={setRequiredBy}
              placeholder="YYYY-MM-DD"
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              helper="Use the format YYYY-MM-DD, for example 2026-12-15."
            />

            <Text style={styles.label}>Additional description</Text>

            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Describe the quality, variety, packaging, delivery arrangements or any other requirements..."
              placeholderTextColor="#A0A9B7"
              multiline
              textAlignVertical="top"
              autoCorrect={false}
              selectionColor={GREEN}
              underlineColorAndroid="transparent"
              style={styles.textArea}
            />

            <Text style={styles.descriptionCounter}>
              {description.length} characters
            </Text>
          </View>

          {/* DATE SUMMARY */}
          <View style={styles.dateNotice}>
            <View style={styles.dateNoticeHeader}>
              <View style={styles.dateNoticeIcon}>
                <Text style={styles.dateNoticeIconText}>◷</Text>
              </View>

              <View style={{ flex: 1 }}>
                <Text style={styles.dateNoticeTitle}>
                  Request timeline
                </Text>
                <Text style={styles.dateNoticeSubtitle}>
                  Important dates for your request
                </Text>
              </View>
            </View>

            <View style={styles.dateRow}>
              <View style={styles.dateDot} />
              <View style={{ flex: 1 }}>
                <Text style={styles.dateLabel}>Posted on</Text>
                <Text style={styles.dateValue}>
                  Automatically recorded when published
                </Text>
              </View>
            </View>

            <View style={styles.dateLine} />

            <View style={styles.dateRow}>
              <View
                style={[
                  styles.dateDot,
                  { backgroundColor: GOLD },
                ]}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.dateLabel}>Required by</Text>
                <Text style={styles.dateValue}>
                  {requiredBy || "Enter your required-by date above"}
                </Text>
              </View>
            </View>
          </View>

          {/* PUBLISH */}
          <View style={styles.submitArea}>
            <Text style={styles.submitHint}>
              Review your information before publishing your request.
            </Text>

            <TouchableOpacity
              disabled={saving}
              onPress={publishRequest}
              activeOpacity={0.85}
              style={[
                styles.submitButton,
                saving && styles.submitButtonDisabled,
              ]}
            >
              {saving ? (
                <>
                  <ActivityIndicator color={NAVY} />
                  <Text style={styles.submitText}>Publishing request...</Text>
                </>
              ) : (
                <>
                  <Text style={styles.submitText}>
                    PUBLISH PRODUCT REQUEST
                  </Text>
                  <Text style={styles.submitArrow}>→</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              disabled={saving}
              onPress={() => router.back()}
              activeOpacity={0.7}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>Cancel and go back</Text>
            </TouchableOpacity>

            <Text style={styles.footerNote}>
              NASARA FARMS · Connecting buyers and farmers
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },

  // HEADER
  header: {
    backgroundColor: NAVY,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 12 : 10,
    paddingBottom: 25,
    overflow: "hidden",
  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.10)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },

  backButtonText: {
    color: "#FFFFFF",
    fontSize: 32,
    lineHeight: 35,
    marginTop: -3,
  },

  brandContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: GOLD,
  },

  brand: {
    color: GOLD,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 2,
  },

  headerContent: {
    marginTop: 25,
    zIndex: 2,
  },

  headerBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(217,173,85,0.15)",
    borderColor: "rgba(217,173,85,0.35)",
    borderWidth: 1,
    borderRadius: 30,
    paddingHorizontal: 11,
    paddingVertical: 6,
    marginBottom: 13,
  },

  headerBadgeText: {
    color: GOLD,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.3,
  },

  title: {
    color: "#FFFFFF",
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: -0.7,
  },

  subtitle: {
    color: "#C4CDDC",
    fontSize: 12,
    lineHeight: 20,
    marginTop: 9,
    maxWidth: 320,
  },

  headerBenefits: {
    flexDirection: "row",
    gap: 18,
    marginTop: 17,
  },

  benefitItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  benefitIcon: {
    color: GOLD,
    fontSize: 12,
    fontWeight: "900",
  },

  benefitText: {
    color: "#E2E8F0",
    fontSize: 10,
    fontWeight: "700",
  },

  headerDecoration: {
    position: "absolute",
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 28,
    borderColor: "rgba(255,255,255,0.035)",
    right: -85,
    bottom: -115,
  },

  // CONTENT
  content: {
    paddingHorizontal: 15,
    paddingTop: 17,
    paddingBottom: 45,
  },

  section: {
    backgroundColor: "#FFFFFF",
    borderRadius: 19,
    padding: 17,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E9EDF3",
    shadowColor: "#15233B",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.035,
    shadowRadius: 9,
    elevation: 2,
  },

  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 21,
    gap: 11,
  },

  sectionNumber: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#EDF4F1",
    alignItems: "center",
    justifyContent: "center",
  },

  sectionNumberText: {
    color: GREEN,
    fontSize: 11,
    fontWeight: "900",
  },

  sectionTitle: {
    color: NAVY,
    fontSize: 15,
    fontWeight: "900",
  },

  sectionSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 4,
    lineHeight: 15,
  },

  field: {
    marginBottom: 17,
  },

  label: {
    color: NAVY,
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 8,
  },

  input: {
    minHeight: 49,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 13 : 10,
    color: NAVY,
    fontSize: 13,
    fontWeight: "500",
    backgroundColor: "#FAFBFD",
  },

  fieldHelper: {
    color: MUTED,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 7,
  },

  divider: {
    height: 1,
    backgroundColor: "#EEF0F4",
    marginVertical: 3,
    marginBottom: 16,
  },

  // CHOICES
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 17,
    marginTop: 2,
  },

  chip: {
    minHeight: 35,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: "#FAFBFD",
  },

  chipActive: {
    backgroundColor: NAVY,
    borderColor: NAVY,
  },

  chipCheck: {
    color: GOLD,
    fontSize: 10,
    fontWeight: "900",
  },

  chipText: {
    color: "#566174",
    fontSize: 10,
    fontWeight: "700",
  },

  chipTextActive: {
    color: "#FFFFFF",
  },

  // LOCATION
  locationHint: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0F7F3",
    borderRadius: 11,
    padding: 11,
    gap: 9,
    marginTop: 1,
  },

  locationHintIcon: {
    color: GREEN,
    fontSize: 19,
    fontWeight: "900",
  },

  locationHintText: {
    color: "#52665D",
    fontSize: 10,
    lineHeight: 16,
    flex: 1,
  },

  // BUDGET
  budgetOptions: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 17,
  },

  budgetOption: {
    flex: 1,
    minHeight: 117,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#FAFBFD",
    position: "relative",
  },

  budgetOptionActive: {
    borderColor: GREEN,
    backgroundColor: "#F0F8F3",
  },

  budgetOptionIcon: {
    color: GREEN,
    fontSize: 20,
    fontWeight: "900",
    marginBottom: 9,
  },

  budgetOptionTitle: {
    color: NAVY,
    fontSize: 11,
    fontWeight: "900",
  },

  budgetOptionTitleActive: {
    color: GREEN,
  },

  budgetOptionDescription: {
    color: MUTED,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 5,
    maxWidth: 110,
  },

  selectedIndicator: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: GREEN,
    alignItems: "center",
    justifyContent: "center",
  },

  selectedIndicatorText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "900",
  },

  twoColumns: {
    flexDirection: "row",
    gap: 10,
  },

  // DESCRIPTION
  textArea: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    padding: 13,
    minHeight: 115,
    color: NAVY,
    fontSize: 12,
    lineHeight: 19,
    backgroundColor: "#FAFBFD",
  },

  descriptionCounter: {
    color: MUTED,
    fontSize: 9,
    textAlign: "right",
    marginTop: 7,
  },

  // DATES
  dateNotice: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5EDE7",
    borderRadius: 17,
    padding: 16,
    marginBottom: 16,
  },

  dateNoticeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    marginBottom: 17,
  },

  dateNoticeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#EDF6F0",
    alignItems: "center",
    justifyContent: "center",
  },

  dateNoticeIconText: {
    color: GREEN,
    fontSize: 22,
    fontWeight: "800",
  },

  dateNoticeTitle: {
    color: NAVY,
    fontSize: 13,
    fontWeight: "900",
  },

  dateNoticeSubtitle: {
    color: MUTED,
    fontSize: 10,
    marginTop: 3,
  },

  dateRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
  },

  dateDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: GREEN,
    marginTop: 3,
  },

  dateLabel: {
    color: NAVY,
    fontSize: 11,
    fontWeight: "800",
  },

  dateValue: {
    color: MUTED,
    fontSize: 10,
    lineHeight: 16,
    marginTop: 4,
  },

  dateLine: {
    width: 1,
    height: 17,
    backgroundColor: "#DCE5DE",
    marginLeft: 4,
    marginVertical: 3,
  },

  // SUBMIT
  submitArea: {
    paddingTop: 3,
  },

  submitHint: {
    color: MUTED,
    fontSize: 10,
    lineHeight: 16,
    textAlign: "center",
    marginBottom: 12,
  },

  submitButton: {
    minHeight: 55,
    backgroundColor: GOLD,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 15,
    shadowColor: GOLD,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 3,
  },

  submitButtonDisabled: {
    opacity: 0.65,
  },

  submitText: {
    color: NAVY,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5,
  },

  submitArrow: {
    color: NAVY,
    fontSize: 20,
    fontWeight: "900",
  },

  cancelButton: {
    alignItems: "center",
    paddingVertical: 17,
  },

  cancelText: {
    color: MUTED,
    fontSize: 11,
    fontWeight: "700",
  },

  footerNote: {
    color: "#A4ACB9",
    fontSize: 9,
    textAlign: "center",
    letterSpacing: 0.7,
    marginTop: 3,
  },
});