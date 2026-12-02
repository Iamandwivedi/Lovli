// Product analytics (PostHog). This module owns everything: screens call the
// functions below and never import posthog-react-native themselves.
//
// Not to be confused with trackEvent in memory-events.ts. That one feeds the
// memory engine on our own backend. This one counts usage and nothing else.
//
// PRIVACY RULES. The brand promise is that chats stay private, so these are
// not up for negotiation:
//   - Session replay is off. Touch, text and screen autocapture are off: they
//     only exist on PostHogProvider, which this app does not mount.
//   - GeoIP lookup is off, so events are not tagged with a location.
//   - Never send chat text, screenshot content, reply text, a person's name,
//     memory facts, the user's name or the user's email.
//   - identify() takes the Lovli user id and at most the plan.
//   - Event properties are enums, booleans and small counts. The types below
//     enforce that at compile time and sanitize() enforces it again at runtime.
//   - Screen names are route templates such as "memory/[id]", never a path
//     that contains an id.
//
// Every call is fire and forget. Analytics must never throw into the UI or
// delay an interaction (same idiom as memory-events.ts).
import type PostHog from "posthog-react-native";
import type { Language, Plan, Vibe } from "../api/endpoints";

/** Where a paywall view came from. */
export type PaywallSource = "limit" | "settings" | "more" | "direct";

// One entry per event. `undefined` means the event takes no properties.
type EventProps = {
  signup_completed: { method: "password" | "google" };
  login_completed: { method: "password" | "google" | "reset" };
  onboarding_completed: undefined;
  sample_flow_viewed: undefined;
  reply_generated: {
    input: "screenshot" | "text";
    language: Language;
    vibe: Vibe;
    has_person: boolean;
  };
  reply_generation_failed: { reason: "limit" | "network" | "other" };
  reply_copied: { index: number };
  limit_reached: undefined;
  paywall_viewed: { source: PaywallSource };
  waitlist_joined: { plan: "yearly" | "monthly" };
  ask_lovli_message_sent: { has_person: boolean };
  /** A decode that came back with a result. */
  decode_run: undefined;
  /** A feature tool that came back with a result. */
  feature_run: { feature_id: string };
  memory_card_created: undefined;
  account_deleted: undefined;
};

/** Every event the app may send. A typo is a compile error. */
export type AnalyticsEvent = keyof EventProps;

const KEY = (process.env.EXPO_PUBLIC_POSTHOG_KEY || "").trim();
const HOST = (process.env.EXPO_PUBLIC_POSTHOG_HOST || "").trim();
const DEBUG = process.env.EXPO_PUBLIC_ANALYTICS_DEBUG === "true";

// No key means no analytics. The host is required too: the SDK would fall back
// to the US cloud, and a project that lives in the EU would silently lose
// every event. Development builds stay quiet unless the debug flag is set, so
// working on the app does not pollute the data.
const ENABLED = KEY.length > 0 && HOST.length > 0 && (!__DEV__ || DEBUG);

if (__DEV__ && DEBUG && !ENABLED) {
  console.warn(
    "Analytics debug is on but EXPO_PUBLIC_POSTHOG_KEY or EXPO_PUBLIC_POSTHOG_HOST is empty.",
  );
}

// Longest string an event property may carry. Enum values are short; anything
// longer is free text that has no business here.
const MAX_STRING = 40;
// Calls made before the SDK has finished loading wait here, in order.
const MAX_PENDING = 100;

type Client = PostHog;
type Job = (client: Client) => void;

let client: Client | null = null;
let state: "idle" | "loading" | "ready" | "off" = ENABLED ? "idle" : "off";
let pending: Job[] = [];

const run = (job: Job): void => {
  if (state === "off") return;
  if (client) {
    try {
      job(client);
    } catch {
      // Analytics never surfaces an error.
    }
    return;
  }
  if (pending.length < MAX_PENDING) pending.push(job);
};

// Runtime backstop for the type rules: only booleans, finite numbers and short
// strings get through. Objects, arrays and long strings are dropped.
const sanitize = (props?: Record<string, unknown>): Record<string, string | number | boolean> => {
  const out: Record<string, string | number | boolean> = {};
  if (!props) return out;
  for (const [key, value] of Object.entries(props)) {
    if (typeof value === "boolean") out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string" && value.length <= MAX_STRING) out[key] = value;
  }
  return out;
};

/**
 * Start analytics. Call once, from the root layout. Safe to call again.
 *
 * The SDK is loaded lazily inside a try/catch on purpose. It pulls in native
 * modules, and a build made before they were added does not have them. On such
 * a build this quietly turns analytics off instead of crashing the app.
 */
export const initAnalytics = (): void => {
  if (state !== "idle") return;
  state = "loading";
  (async () => {
    try {
      const { default: PostHogClient } = await import("posthog-react-native");
      client = new PostHogClient(KEY, {
        host: HOST,
        // Built in install, update, open and background events. The app adds
        // no custom "app opened" event of its own.
        captureAppLifecycleEvents: true,
        enableSessionReplay: false,
        // Error messages can quote what the user typed.
        errorTracking: { autocapture: false },
        disableSurveys: true,
        // Feature flags are not used. Without this every identify() would
        // ask PostHog to evaluate flags for the account.
        disableRemoteFeatureFlags: true,
        preloadFeatureFlags: false,
        sendFeatureFlagEvent: false,
        setDefaultPersonProperties: false,
        // No person profile until someone signs in.
        personProfiles: "identified_only",
        // Tells PostHog not to turn the request's IP address into a city and
        // country. Every event then carries $geoip_disable: true.
        disableGeoip: true,
        before_send: (event) => {
          // "Application Opened" carries the deep link that launched the app,
          // and a link can contain an id.
          if (event.properties && "url" in event.properties) delete event.properties.url;
          return event;
        },
      });
      state = "ready";
      const queued = pending;
      pending = [];
      for (const job of queued) run(job);
    } catch {
      client = null;
      pending = [];
      state = "off";
    }
  })();
};

/** Record one event. Events without properties take no second argument. */
export const track = <E extends AnalyticsEvent>(
  event: E,
  ...args: EventProps[E] extends undefined ? [] : [props: EventProps[E]]
): void => {
  const props = sanitize(args[0] as Record<string, unknown> | undefined);
  run((c) => c.capture(event, props));
};

/** Tie this device's events to a Lovli account. The id and the plan, nothing else. */
export const identify = (userId: string, plan?: Plan | null): void => {
  if (!userId) return;
  run((c) => c.identify(userId, plan ? { $set: { plan } } : undefined));
};

/** Forget the account on this device. Call on logout and after account deletion. */
export const resetAnalytics = (): void => {
  run((c) => c.reset());
};

/** Record a screen view. Pass the route template, never a path with an id in it. */
export const trackScreen = (name: string): void => {
  if (!name) return;
  run((c) => c.screen(name));
};
