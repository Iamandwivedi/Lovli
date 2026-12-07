// Pure rules for Lovli Premium (spec 5.10, decision 19). Every number the
// screen shows is worked out here from the two prices, so "Save 27%" and
// "About ₹292 a month" can never drift from them. Tested in
// scripts/test-pure-logic.js.

export type PremiumPlan = "yearly" | "monthly";

/** Rupees. The only two prices: everything else is derived. */
export const PREMIUM_PRICES: Record<PremiumPlan, number> = { yearly: 3499, monthly: 399 };

export const TRIAL_DAYS = 7;

/** "₹3,499" */
export const rupees = (amount: number): string => {
  const whole = Math.round(amount);
  const text = whole < 1000 ? String(whole) : `${Math.floor(whole / 1000)},${String(whole % 1000).padStart(3, "0")}`;
  return `₹${text}`;
};

/** What a year costs less than twelve single months, as a whole percent. */
export const yearlySavingPercent = (): number =>
  Math.round((1 - PREMIUM_PRICES.yearly / (PREMIUM_PRICES.monthly * 12)) * 100);

/** "Save 27%" */
export const savingBadge = (): string => `Save ${yearlySavingPercent()}%`;

/** "About ₹292 a month" */
export const yearlyPerMonthLine = (): string => `About ${rupees(PREMIUM_PRICES.yearly / 12)} a month`;

export const planPrice = (plan: PremiumPlan): string => rupees(PREMIUM_PRICES[plan]);
export const planPeriod = (plan: PremiumPlan): string => (plan === "yearly" ? "per year" : "per month");

/** The three benefits. The third is from 9.1: there is no limit on people to sell. */
export const PREMIUM_BENEFITS = [
  "Unlimited replies, every day",
  "All six tools, as often as you like",
  "Ask Lovli as often as you like",
] as const;

/** The renewal terms under the trial button. Shown only when payments are on. */
export const trialTerms = (plan: PremiumPlan): string => {
  const then = plan === "yearly" ? `${planPrice("yearly")} a year` : `${planPrice("monthly")} a month`;
  const every = plan === "yearly" ? "every year" : "every month";
  return `Free for ${TRIAL_DAYS} days, then ${then}. Renews ${every} until you cancel. Cancel anytime in Settings, under Subscription.`;
};

export const TRIAL_BUTTON = `Start ${TRIAL_DAYS}-day free trial`;

// While payments are off (decision 19): no trial button and no renewal terms,
// because neither would be true.
export const WAITLIST_BUTTON = "Join the Premium waitlist";
export const WAITLIST_LINE = "Premium isn't open yet. Join the list and I'll tell you when it opens.";

/** What a plan card says to a screen reader, in one sentence. */
export const planSpoken = (plan: PremiumPlan): string =>
  plan === "yearly"
    ? `Yearly. ${planPrice("yearly")} per year. ${savingBadge()}. ${yearlyPerMonthLine()}.`
    : `Monthly. ${planPrice("monthly")} per month.`;

/** The plan line in Settings. */
export const planStatusLine = (plan?: string | null): string =>
  plan === "pro" ? "You're on Premium" : "You're on the free plan";
export const planBadge = (plan?: string | null): string => (plan === "pro" ? "Premium" : "Free");
