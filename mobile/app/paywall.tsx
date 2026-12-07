// Lovli Premium (spec 5.10). A modal, no tab bar.
//
// Top to bottom: "Lovli Premium" and Close, the struck line, the Fraunces
// headline, three benefits, a flexible gap, the two plan cards (a radio
// group), then the button, the line under it and the links.
//
// Payments are off today (`flags.PAYMENTS_ENABLED`, decision 19). While they
// are, there is no trial button and there are no renewal terms, because
// neither would be true: the button joins the waitlist, and afterwards the
// confirmation takes its place. The drawn button, the renewal terms and the
// "Payment didn't go through" banner (6.3) render only when the flag is on.
//
// Every number comes from src/utils/premium-logic.ts, where the saving and
// the monthly figure are worked out from the two prices.
import React, { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { joinWaitlist } from "@/src/api/endpoints";
import { extractErrorMessage } from "@/src/api/client";
import { Badge } from "@/src/components/Badge";
import { Banner } from "@/src/components/Banner";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { Icon } from "@/src/components/Icon";
import { IconButton } from "@/src/components/IconButton";
import { LinkButton } from "@/src/components/LinkButton";
import { useSidePadding } from "@/src/components/Screen";
import { useFocusRing } from "@/src/components/focus";
import { flags } from "@/src/config/flags";
import { PRIVACY_URL, TERMS_URL } from "@/src/constants/links";
import { useAuth } from "@/src/context/AuthContext";
import { useToast } from "@/src/context/ToastContext";
import { PaywallSource, track } from "@/src/lib/analytics";
import { haptic } from "@/src/lib/haptics";
import {
  PREMIUM_BENEFITS,
  PremiumPlan,
  TRIAL_BUTTON,
  WAITLIST_BUTTON,
  WAITLIST_LINE,
  planPeriod,
  planPrice,
  planSpoken,
  savingBadge,
  trialTerms,
  yearlyPerMonthLine,
} from "@/src/utils/premium-logic";
import { colors, fonts, layout, radius, textScaleCap, textStyles } from "@/src/theme";

const PAYWALL_SOURCES: PaywallSource[] = ["limit", "settings", "more"];

const PlanCard: React.FC<{ plan: PremiumPlan; selected: boolean; onSelect: () => void }> = ({
  plan,
  selected,
  onSelect,
}) => {
  const { focusProps, ringStyle } = useFocusRing();
  return (
    <Pressable
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={planSpoken(plan)}
      testID={`plan-${plan}`}
      {...focusProps}
      style={[styles.plan, selected ? styles.planSelected : styles.planPlain, ringStyle]}
    >
      {selected ? (
        <View style={styles.radioOn}>
          <Icon name="check" size={14} color={colors.onBrand} />
        </View>
      ) : (
        <View style={styles.radioOff} />
      )}
      <View style={styles.planTexts}>
        <View style={styles.planNameRow}>
          <Text style={[styles.planName, plan === "monthly" && styles.planNamePlain]}>
            {plan === "yearly" ? "Yearly" : "Monthly"}
          </Text>
          {plan === "yearly" ? <Badge label={savingBadge()} variant="positive" compact /> : null}
        </View>
        {plan === "yearly" ? <Text style={styles.planNote}>{yearlyPerMonthLine()}</Text> : null}
      </View>
      <View style={styles.planPriceBox}>
        <Text style={styles.planPrice}>{planPrice(plan)}</Text>
        <Text style={styles.planPeriod}>{planPeriod(plan)}</Text>
      </View>
    </Pressable>
  );
};

export default function PremiumScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const side = useSidePadding("brand");
  const { user } = useAuth();
  const toast = useToast();

  // Which entry point opened this screen. Anything unexpected counts as direct.
  const params = useLocalSearchParams<{ source?: string }>();
  const source: PaywallSource = PAYWALL_SOURCES.includes(params.source as PaywallSource)
    ? (params.source as PaywallSource)
    : "direct";
  useEffect(() => {
    track("paywall_viewed", { source });
  }, [source]);

  const [plan, setPlan] = useState<PremiumPlan>("yearly");
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState(false);
  // Set by the purchase flow when a payment fails. Nothing sets it while
  // payments are off.
  const [paymentFailed, setPaymentFailed] = useState(false);

  const choose = (next: PremiumPlan) => {
    if (next === plan) return;
    haptic.selection();
    setPlan(next);
  };

  const joinList = async () => {
    if (joined || busy) return;
    try {
      setBusy(true);
      await joinWaitlist(user?.email || "", "premium_v2", plan);
      setJoined(true);
      haptic.success();
      track("waitlist_joined", { plan });
    } catch (err) {
      toast.error(extractErrorMessage(err, "Could not save that. Try again."));
    } finally {
      setBusy(false);
    }
  };

  // The purchase itself arrives with payments. Until then the flag is off and
  // nothing below that depends on it is drawn.
  const startTrial = () => setPaymentFailed(false);

  const restore = () => toast.show("Nothing to restore yet.");
  const open = (url: string) => Linking.openURL(url).catch(() => {});

  return (
    // On iOS a modal is a sheet that already starts below the status bar, so
    // the top inset is not added again there.
    <View style={[styles.root, { paddingTop: Platform.OS === "ios" ? 8 : insets.top }]} testID="paywall-page">
      <View style={styles.topRow}>
        <Text style={styles.brand}>Lovli Premium</Text>
        <IconButton
          icon="x"
          variant="plain"
          accessibilityLabel="Close"
          onPress={() => router.back()}
          testID="paywall-close"
        />
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.body,
          { paddingHorizontal: side, paddingBottom: Math.max(insets.bottom, 16) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.strike}>Overthinking every text.</Text>
        <Text maxFontSizeMultiplier={textScaleCap.heading} style={styles.headline} accessibilityRole="header" testID="paywall-headline">
          {"Always know\nwhat to say."}
        </Text>

        <View style={styles.benefits}>
          {PREMIUM_BENEFITS.map((benefit) => (
            <View key={benefit} style={styles.benefit}>
              <View style={styles.benefitIcon}>
                <Icon name="check" size={15} color={colors.brand} />
              </View>
              <Text style={styles.benefitText}>{benefit}</Text>
            </View>
          ))}
        </View>

        {/* A flexible gap pins the plans and the button low. */}
        <View style={styles.gap} />

        <View accessibilityRole="radiogroup" accessibilityLabel="Plan" style={styles.plans}>
          <PlanCard plan="yearly" selected={plan === "yearly"} onSelect={() => choose("yearly")} />
          <PlanCard plan="monthly" selected={plan === "monthly"} onSelect={() => choose("monthly")} />
        </View>

        {flags.PAYMENTS_ENABLED ? (
          <View style={styles.cta}>
            {paymentFailed ? (
              <Banner
                variant="error"
                title="Payment didn't go through"
                body="You haven't been charged. Check your payment method and try again."
                actions={[{ label: "Try again", onPress: startTrial, testID: "payment-try-again" }]}
                style={styles.failed}
                testID="payment-failed-banner"
              />
            ) : null}
            <Button label={TRIAL_BUTTON} onPress={startTrial} testID="paywall-cta" />
            <Text style={styles.under} testID="paywall-terms">
              {trialTerms(plan)}
            </Text>
          </View>
        ) : joined ? (
          <Card tinted style={styles.cta} testID="paywall-confirmation">
            <Text style={styles.confirmTitle} accessibilityRole="header">
              {"You're on the list."}
            </Text>
            <Text style={styles.confirmBody}>{"I'll ping you the moment Premium opens up."}</Text>
          </Card>
        ) : (
          <View style={styles.cta}>
            <Button label={WAITLIST_BUTTON} onPress={joinList} loading={busy} testID="paywall-cta" />
            <Text style={styles.under} testID="paywall-waitlist-line">
              {WAITLIST_LINE}
            </Text>
          </View>
        )}

        <View style={styles.links}>
          <LinkButton label="Restore purchases" onPress={restore} style={styles.link} testID="paywall-restore" />
          <LinkButton label="Terms" onPress={() => open(TERMS_URL)} style={styles.link} testID="paywall-terms-link" />
          <LinkButton
            label="Privacy"
            onPress={() => open(PRIVACY_URL)}
            style={styles.link}
            testID="paywall-privacy-link"
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1, width: "100%", maxWidth: layout.maxContentWidth, alignSelf: "center" },
  topRow: {
    height: 52,
    paddingLeft: 20,
    paddingRight: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    maxWidth: layout.maxContentWidth,
    alignSelf: "center",
  },
  brand: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.brand },
  body: { flexGrow: 1 },
  strike: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 24,
    color: colors.textSecondary,
    textDecorationLine: "line-through",
    textDecorationColor: colors.negative,
    marginTop: 12,
  },
  headline: { ...textStyles.display, color: colors.text, marginTop: 6 },
  benefits: { gap: 12, marginTop: 24 },
  benefit: { flexDirection: "row", alignItems: "center", gap: 12 },
  benefitIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.brandTint,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitText: { flex: 1, fontFamily: fonts.regular, fontSize: 16, lineHeight: 22.5, color: colors.text },
  gap: { flexGrow: 1, minHeight: 24 },
  plans: { gap: 10 },
  plan: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: radius.card,
  },
  // The border is 1.5 when selected and 1 when not: the padding makes up the
  // half point, so the card does not change size when it is chosen.
  planSelected: { backgroundColor: colors.brandTint, borderWidth: 1.5, borderColor: colors.brand },
  planPlain: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 16.5 },
  radioOn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOff: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.inputEdge },
  planTexts: { flex: 1, minWidth: 0 },
  planNameRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  planName: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.text },
  planNamePlain: { fontFamily: fonts.semibold },
  planNote: { fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19, color: colors.textSecondary, marginTop: 2 },
  planPriceBox: { alignItems: "flex-end" },
  planPrice: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, color: colors.text },
  planPeriod: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
  cta: { marginTop: 16 },
  failed: { marginBottom: 12 },
  under: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19.5,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 10,
  },
  confirmTitle: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: colors.text },
  confirmBody: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21, color: colors.text, marginTop: 4 },
  links: { flexDirection: "row", justifyContent: "center", flexWrap: "wrap", gap: 4, marginTop: 2 },
  link: { paddingHorizontal: 10 },
});
