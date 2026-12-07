// Development only: every Ivory & Cobalt component in every state, on one
// screen, so the system can be reviewed on a device before any screen is
// rebuilt. Reachable only when __DEV__ is true: long press the wordmark in
// the tab header, or open lovli://dev/components. A release build redirects
// to the start. Phase 8 deletes this route unless Aman wants to keep it.
import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { AppHeader } from "@/src/components/AppHeader";
import { Avatar } from "@/src/components/Avatar";
import { Badge } from "@/src/components/Badge";
import { Banner } from "@/src/components/Banner";
import { BottomNavPill, NAV_TABS } from "@/src/components/BottomNav";
import { Button } from "@/src/components/Button";
import { Card } from "@/src/components/Card";
import { ChatBubble } from "@/src/components/ChatBubble";
import { Chip } from "@/src/components/Chip";
import { Composer, ComposerQuote, ComposerShot } from "@/src/components/Composer";
import { Dialog } from "@/src/components/Dialog";
import { EmptyState } from "@/src/components/EmptyState";
import { GroupedList, ListRow } from "@/src/components/GroupedList";
import { ICON_NAMES, Icon } from "@/src/components/Icon";
import { IconButton } from "@/src/components/IconButton";
import { Input } from "@/src/components/Input";
import { LanguageButton } from "@/src/components/LanguageButton";
import { LinkButton } from "@/src/components/LinkButton";
import { LoadingDots } from "@/src/components/LoadingDots";
import { LovliAvatar } from "@/src/components/LovliAvatar";
import { PersonContextChip } from "@/src/components/PersonChip";
import { PrimaryButton } from "@/src/components/PrimaryButton";
import { Screen } from "@/src/components/Screen";
import { SecondaryButton } from "@/src/components/SecondaryButton";
import { SectionLabel } from "@/src/components/SectionLabel";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { Sheet } from "@/src/components/Sheet";
import { Skeleton } from "@/src/components/Skeleton";
import { Switch } from "@/src/components/Switch";
import { TitleBar } from "@/src/components/TitleBar";
import { Wordmark } from "@/src/components/Wordmark";
import { AltReplyCard, PickCard } from "@/src/components/reply/PickCard";
import { useToast } from "@/src/context/ToastContext";
import { colors, fonts, radius, textStyles } from "@/src/theme";

const SAMPLE_SHOT = require("../../assets/images/sample-chat.png");

const noop = () => {};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle} accessibilityRole="header">
      {title}
    </Text>
    {children}
  </View>
);

const Note: React.FC<{ children: string }> = ({ children }) => (
  <Text style={styles.note}>{children}</Text>
);

const SWATCHES: { name: string; hex: string; dark?: boolean }[] = [
  { name: "bg", hex: colors.bg },
  { name: "surface", hex: colors.surface },
  { name: "brand", hex: colors.brand, dark: true },
  { name: "brandPressed", hex: colors.brandPressed, dark: true },
  { name: "brandTint", hex: colors.brandTint },
  { name: "text", hex: colors.text, dark: true },
  { name: "textSecondary", hex: colors.textSecondary, dark: true },
  { name: "border", hex: colors.border },
  { name: "inputEdge", hex: colors.inputEdge, dark: true },
  { name: "disabledFill", hex: colors.disabledFill },
  { name: "disabledText", hex: colors.disabledText, dark: true },
  { name: "positive", hex: colors.positive, dark: true },
  { name: "positiveBg", hex: colors.positiveBg },
  { name: "negative", hex: colors.negative, dark: true },
  { name: "negativeBg", hex: colors.negativeBg },
  { name: "negativeOnBg", hex: colors.negativeOnBg, dark: true },
  { name: "caution", hex: colors.caution, dark: true },
  { name: "cautionBg", hex: colors.cautionBg },
  { name: "toastBg", hex: colors.toastBg, dark: true },
  { name: "skeleton", hex: colors.skeleton },
  { name: "skeletonOnTint", hex: colors.skeletonOnTint },
  { name: "skeletonOnTintStrong", hex: colors.skeletonOnTintStrong },
];

const TYPE_SAMPLES: { name: keyof typeof textStyles; sample: string }[] = [
  { name: "displayWelcome", sample: "Less overthinking." },
  { name: "display", sample: "Always know what to say." },
  { name: "displaySmall", sample: "Make it yours." },
  { name: "displayXs", sample: "You decide what stays." },
  { name: "h1", sample: "What's going on?" },
  { name: "h2Name", sample: "Aanya" },
  { name: "h2Result", sample: "Mixed, leaning open." },
  { name: "h2", sample: "Who are we texting?" },
  { name: "titleBar", sample: "Your replies" },
  { name: "cardTitleLarge", sample: "No one here yet" },
  { name: "cardTitle", sample: "Why these replies work" },
  { name: "replyPick", sample: "Oh I already know. I just wanted to hear you say it." },
  { name: "body", sample: "I would, actually. Tell me over chai on Saturday?" },
  { name: "rowTitle", sample: "Reply language" },
  { name: "secondary", sample: "Show me the chat. I'll help you with the reply." },
  { name: "secondarySmall", sample: "Each change uses 1 of your daily replies." },
  { name: "sectionLabel", sample: "Need a little inspiration?" },
  { name: "smallLabel", sample: "Lovli's pick" },
  { name: "tabLabel", sample: "Ask Lovli" },
];

const SITUATIONS = ["Chat went dry", "Mixed signals", "Ask them out", "Improve my text"];

const LANGUAGES = [
  { value: "English", label: "English" },
  { value: "Hindi + English mixed", label: "Hindi" },
  { value: "Hinglish", label: "Hinglish" },
] as const;

// The bundled sample screenshot as a uri. Native resolves the asset; on the
// web build the import is already a uri, or an object that holds one.
const assetUri = (asset: unknown): string | null => {
  if (typeof Image.resolveAssetSource === "function") {
    return Image.resolveAssetSource(asset as number)?.uri ?? null;
  }
  if (typeof asset === "string") return asset;
  if (asset && typeof asset === "object" && "uri" in asset) return String(asset.uri);
  return null;
};

// A screenshot with no image: the composer draws its placeholder bars.
const shot = (id: string, status: ComposerShot["status"]): ComposerShot => ({ id, uri: null, status });

export default function DevComponents() {
  const toast = useToast();
  const [chip, setChip] = useState<string | null>("Mixed signals");
  const [language, setLanguage] = useState<(typeof LANGUAGES)[number]["value"]>("Hinglish");
  const [switchOn, setSwitchOn] = useState(true);
  const [switchOff, setSwitchOff] = useState(false);
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [tab, setTab] = useState("reply");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [quotes, setQuotes] = useState<ComposerQuote[]>([
    { id: "1", text: "Me: same, we should do it again", speaker: "me" },
    {
      id: "2",
      text: "wouldn't you like to know 😏 honestly I had the best time on Saturday and I keep thinking about that chai place, we have to go back there soon, maybe this weekend if you are free?",
      speaker: "them",
    },
  ]);
  const [person, setPerson] = useState<"aanya" | "kabir" | null>("aanya");

  if (!__DEV__) return <Redirect href="/" />;

  const imageUri = assetUri(SAMPLE_SHOT);

  return (
    <Screen padding="none" contentStyle={styles.screen} testID="dev-components">
      <TitleBar title="Components" />
      <View style={styles.body}>
        <Note>
          Development only. Everything from sections 3 and 6 of the Ivory & Cobalt spec, in every state.
        </Note>

        <Section title="Brand">
          <View style={styles.rowWrap}>
            <Wordmark size={26} />
            <Wordmark size={38} />
          </View>
          <View style={styles.cobalt}>
            <Wordmark size={38} onCobalt />
          </View>
          <View style={styles.rowWrap}>
            <LovliAvatar size={32} />
            <LovliAvatar size={36} />
            <LovliAvatar size={48} />
          </View>
        </Section>

        <Section title="Colour tokens">
          <View style={styles.swatches}>
            {SWATCHES.map((s) => (
              <View key={s.name} style={[styles.swatch, { backgroundColor: s.hex }]}>
                <Text style={[styles.swatchText, s.dark && { color: colors.onBrand }]}>{s.name}</Text>
                <Text style={[styles.swatchText, s.dark && { color: colors.onBrand }]}>{s.hex}</Text>
              </View>
            ))}
          </View>
        </Section>

        <Section title="Type scale">
          {TYPE_SAMPLES.map((t) => (
            <View key={t.name} style={styles.typeRow}>
              <Text style={styles.typeName}>{t.name}</Text>
              <Text style={[textStyles[t.name], { color: colors.text }]}>{t.sample}</Text>
            </View>
          ))}
          <View style={styles.typeRow}>
            <Text style={styles.typeName}>Devanagari, 400 and 600</Text>
            <ChatBubble text="हाँ यार, बिल्कुल। कल मिलते हैं?" />
          </View>
          <View style={styles.typeRow}>
            <Text style={styles.typeName}>Rupee sign at 400, 600, 700</Text>
            <View style={styles.rowWrap}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 19, color: colors.text }}>₹3,499</Text>
              <Text style={{ fontFamily: fonts.semibold, fontSize: 19, color: colors.text }}>₹3,499</Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 19, color: colors.text }}>₹3,499</Text>
            </View>
          </View>
        </Section>

        <Section title="Buttons">
          <Note>Primary: default, disabled, loading</Note>
          <PrimaryButton label="Get replies" iconRight="arrow-right" onPress={noop} />
          <PrimaryButton label="Get replies" iconRight="arrow-right" onPress={noop} disabled />
          <PrimaryButton label="Get replies" onPress={noop} loading loadingLabel="Writing" />
          <Note>Secondary, tinted, text</Note>
          <SecondaryButton label="New conversation" iconLeft="plus" onPress={noop} />
          <SecondaryButton label="New conversation" iconLeft="plus" onPress={noop} disabled />
          <View style={styles.row}>
            <SecondaryButton
              label="Continue with Aanya"
              variant="tinted"
              size="compact"
              onPress={noop}
              style={{ flex: 1.4 }}
            />
            <SecondaryButton label="Someone new" size="compact" onPress={noop} style={{ flex: 1 }} />
          </View>
          <SecondaryButton label="Not now" variant="text" onPress={noop} />
          <Note>Destructive</Note>
          <SecondaryButton label="Delete reply history" iconLeft="trash" onPress={noop} />
          <SecondaryButton label="Delete all my data" iconLeft="trash" variant="destructive" onPress={noop} />
          <Button label="Delete" variant="destructiveFilled" size="small" onPress={noop} />
          <Note>Heights 52, 48, 46, 44</Note>
          <Button label="Large 52" size="large" onPress={noop} />
          <Button label="Medium 48" size="medium" onPress={noop} />
          <Button label="Small 46" size="small" onPress={noop} />
          <Button label="Compact 44" size="compact" onPress={noop} />
          <Note>Icon buttons and inline links</Note>
          <View style={styles.rowWrap}>
            <IconButton icon="refresh" variant="outlined" accessibilityLabel="Regenerate this reply" onPress={noop} />
            <IconButton icon="chevron-left" accessibilityLabel="Back" onPress={noop} />
            <IconButton icon="copy" accessibilityLabel="Copy this reply" color={colors.textSecondary} onPress={noop} />
            <IconButton icon="pencil" accessibilityLabel="Edit this reply" color={colors.textSecondary} onPress={noop} />
            <IconButton icon="trash" accessibilityLabel="Delete this conversation" color={colors.textSecondary} onPress={noop} />
            <IconButton icon="refresh" variant="outlined" accessibilityLabel="Regenerate this reply" onPress={noop} disabled />
          </View>
          <View style={styles.rowWrap}>
            <LinkButton label="Cancel" onPress={noop} />
            <LinkButton label="Replace" onPress={noop} />
            <LinkButton label="Try again" onPress={noop} />
            <LinkButton label="Open settings" onPress={noop} />
            <LinkButton label="Try an example" iconRight="arrow-right" onPress={noop} />
          </View>
        </Section>

        <Section title="Chips, selection">
          <View style={styles.rowWrap}>
            {SITUATIONS.map((s) => (
              <Chip key={s} label={s} selected={chip === s} onPress={() => setChip(chip === s ? null : s)} />
            ))}
          </View>
          <SegmentedControl
            options={LANGUAGES}
            value={language}
            onChange={setLanguage}
            accessibilityLabel="Language"
          />
          <View style={styles.rowWrap}>
            <Switch value={switchOn} onValueChange={setSwitchOn} accessibilityLabel="Sample switch, on" />
            <Switch value={switchOff} onValueChange={setSwitchOff} accessibilityLabel="Sample switch, off" />
            <Switch value onValueChange={noop} accessibilityLabel="Sample switch, disabled" disabled />
          </View>
          <View style={styles.rowWrap}>
            <Badge label="Save 27%" variant="positive" />
            <Badge label="Save 27%" variant="positive" compact />
            <Badge label="Example chat" variant="brand" />
            <Badge label="Free" variant="neutral" />
          </View>
        </Section>

        <Section title="Text fields">
          <Input
            label="Email"
            placeholder="you@example.com"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Input label="Name" value="Aanya" onChangeText={noop} />
          <Input label="Email" value="aman@" onChangeText={noop} error="Enter a full email address" />
          <Input
            label="Notes"
            optional
            multiline
            placeholder="Anything worth remembering"
            value={notes}
            onChangeText={setNotes}
          />
        </Section>

        <Section title="Cards and lists">
          <Card>
            <Text style={styles.cardText}>Card: radius 18, padding 16</Text>
          </Card>
          <Card large>
            <Text style={styles.cardText}>Large card: radius 20</Text>
          </Card>
          <Card tinted>
            <Text style={styles.cardText}>Tinted card</Text>
          </Card>
          <View>
            <SectionLabel>Preferences</SectionLabel>
            <GroupedList>
              <ListRow title="Name" value="Aman" onPress={noop} />
              <ListRow title="Reply language" value="Hinglish" onPress={noop} />
              <ListRow title="Lovli Premium" subtitle="You're on the free plan" onPress={noop} />
              <ListRow
                title="Let new chats suggest notes"
                subtitle="Off: nothing new is saved from replies"
                right={
                  <Switch value={switchOff} onValueChange={setSwitchOff} accessibilityLabel="Let new chats suggest notes" />
                }
              />
            </GroupedList>
          </View>
          <GroupedList>
            <ListRow title="Log out" icon="log-out" chevron={false} onPress={noop} />
            <ListRow title="Delete account" icon="trash" destructive chevron={false} onPress={noop} />
          </GroupedList>
        </Section>

        <Section title="Headers">
          <Card padded={false} style={styles.frame}>
            <View style={styles.framePad}>
              <AppHeader credits={{ text: "10 left today" }} onCreditsPress={noop} />
            </View>
          </Card>
          <Card padded={false} style={styles.frame}>
            <TitleBar title="Settings" onBack={noop} />
          </Card>
          <Card padded={false} style={styles.frame}>
            <TitleBar onBack={noop} rightLink={{ label: "Skip", onPress: noop }} />
          </Card>
          <Card padded={false} style={styles.frame}>
            <TitleBar title="Writing your replies" showBack={false} rightLink={{ label: "Cancel", onPress: noop }} />
          </Card>
          <Card padded={false} style={styles.frame}>
            <TitleBar title="Your replies" onBack={noop} rightMeta="9 left today" />
          </Card>
          <Card padded={false} style={styles.frame}>
            <TitleBar
              title="Ask Lovli"
              onBack={noop}
              rightIcon={{ icon: "dots-horizontal", accessibilityLabel: "Conversation options", onPress: noop }}
            />
          </Card>
        </Section>

        <Section title="Bottom navigation">
          <BottomNavPill
            items={Object.entries(NAV_TABS).map(([key, meta]) => ({
              key,
              label: meta.label,
              icon: meta.icon,
              focused: tab === key,
              onPress: () => setTab(key),
            }))}
          />
        </Section>

        <Section title="Avatars">
          <View style={styles.rowWrap}>
            {[30, 32, 34, 40, 44, 48, 64].map((size) => (
              <Avatar key={size} name="Aanya" id="a" size={size} />
            ))}
          </View>
          <View style={styles.rowWrap}>
            <Avatar name="Aanya" id="a" size={48} />
            <Avatar name="Kabir" id="b" size={48} />
            <Avatar name="Aman" size={48} self />
          </View>
        </Section>

        <Section title="Chat bubbles">
          <ChatBubble text="You've been acting different lately." />
          <ChatBubble variant="pick" text="Different in a good way or should I be worried? 😌" />
          <Card style={{ gap: 8 }}>
            <ChatBubble onCard text="You've been acting different lately." />
            <ChatBubble variant="pick" text="Different in a good way or should I be worried? 😌" />
          </Card>
          <ChatBubble variant="user" text="Why has the conversation suddenly changed?" />
          <ChatBubble variant="failed" text="Should I give them some space?" />
        </Section>

        <Section title="Person context chip">
          <PersonContextChip
            name={person === "aanya" ? "Aanya" : person === "kabir" ? "Kabir" : null}
            personId={person === "aanya" ? "a" : "b"}
            caption={person ? "Using what you saved about her" : "Not using anyone's notes"}
            onPress={() => setPerson(person === "aanya" ? "kabir" : person === "kabir" ? null : "aanya")}
          />
          <PersonContextChip name="Aanya" personId="a" lead="About" onPress={noop} />
        </Section>

        <Section title="Composer states">
          <Note>Empty, then typing (try it)</Note>
          <Composer value={draft} onChangeText={setDraft} onUpload={noop} onPaste={noop} />
          <View style={styles.row}>
            <LanguageButton language="Hinglish" onPress={noop} />
            <PrimaryButton
              label="Get replies"
              iconRight="arrow-right"
              onPress={noop}
              disabled={draft.trim().length < 3}
              style={{ flex: 1 }}
            />
          </View>
          <Note>Pasted messages (tap a label to flip it)</Note>
          <Composer
            value="She went quiet after this. I want to keep it light."
            onChangeText={noop}
            onUpload={noop}
            onPaste={() =>
              setQuotes((q) => [...q, { id: String(q.length + 1), text: "haha maybe", speaker: "them" }])
            }
            quotes={quotes}
            onToggleQuote={(id) =>
              setQuotes((q) =>
                q.map((x) => (x.id === id ? { ...x, speaker: x.speaker === "them" ? "me" : "them" } : x)),
              )
            }
            onRemoveQuote={(id) => setQuotes((q) => q.filter((x) => x.id !== id))}
          />
          <Note>Uploading</Note>
          <Composer value="" onChangeText={noop} onUpload={noop} onPaste={noop} shots={[shot("1", "uploading")]} onCancelShot={noop} />
          <Note>Added (real image)</Note>
          <Composer
            value="She sent this last night and I haven't replied yet."
            onChangeText={noop}
            onUpload={noop}
            onPaste={noop}
            shots={[{ id: "1", uri: imageUri, status: "added" }]}
            onRemoveShot={noop}
            onReplaceShot={noop}
          />
          <Note>Several added (not reachable yet: the endpoints take one image)</Note>
          <Composer
            value=""
            onChangeText={noop}
            onUpload={noop}
            onPaste={noop}
            shots={[shot("1", "added"), shot("2", "added"), shot("3", "added")]}
            onRemoveShot={noop}
          />
          <Note>Upload failed</Note>
          <Composer
            value="She sent this last night."
            onChangeText={noop}
            onUpload={noop}
            onPaste={noop}
            shots={[shot("1", "failed")]}
            onRetryShot={noop}
            onRemoveShot={noop}
          />
          <Note>Unsupported file</Note>
          <Composer
            value=""
            onChangeText={noop}
            onUpload={noop}
            onPaste={noop}
            banner={{
              variant: "error",
              title: "That file type won't work",
              body: "Use a PNG or JPG screenshot, or paste the text.",
            }}
          />
          <Note>Screenshots unavailable</Note>
          <Composer
            value=""
            onChangeText={noop}
            onUpload={noop}
            onPaste={noop}
            banner={{
              variant: "caution",
              title: "Screenshots aren't working right now",
              body: "You can still paste or type the message.",
            }}
          />
          <Note>Offline</Note>
          <Composer
            value="Haan dekha, bas thoda busy tha."
            onChangeText={noop}
            onUpload={noop}
            onPaste={noop}
            banner={{
              variant: "caution",
              title: "You're offline",
              body: "Your message is saved here. Try again when you're back online.",
            }}
          />
          <Note>Invalid input</Note>
          <Composer
            value="?"
            onChangeText={noop}
            onUpload={noop}
            onPaste={noop}
            error="Give me a bit more. Paste their message or describe what happened."
          />
          <Note>Generating, button locked</Note>
          <Composer value="She: wouldn't you like to know 😏" onChangeText={noop} onUpload={noop} onPaste={noop} locked />
          <View style={styles.row}>
            <LanguageButton language="Hinglish" onPress={noop} disabled />
            <PrimaryButton label="Get replies" onPress={noop} loading loadingLabel="Writing" style={{ flex: 1 }} />
          </View>
        </Section>

        <Section title="Reply cards">
          <PickCard
            text="Oh I already know. I just wanted to hear you say it. 😉"
            tone="Playful"
            index={1}
            onCopy={() => toast.success("Copied. Go send it.")}
            onRegenerate={noop}
          />
          <View>
            <SectionLabel>Other ways to say it</SectionLabel>
            <View style={{ gap: 10 }}>
              <AltReplyCard text="I would, actually. Tell me over chai on Saturday?" tone="Direct" index={0} onCopy={noop} />
              <AltReplyCard text="Okay, now I'm properly curious. What's the story?" tone="Sincere" index={2} onCopy={noop} />
            </View>
          </View>
        </Section>

        <Section title="Loading">
          <View style={styles.rowWrap}>
            <LoadingDots />
            <View style={styles.cobaltPill}>
              <LoadingDots color={colors.onBrand} />
            </View>
          </View>
          <View style={styles.skeletonPick}>
            <Skeleton width="34%" tone="tintStrong" />
            <Skeleton width="100%" tone="tint" />
            <Skeleton width="72%" tone="tint" />
            <Skeleton width="100%" height={44} radius={22} tone="tint" />
          </View>
          <Card style={{ gap: 12 }}>
            <Skeleton width="26%" />
            <Skeleton width="92%" />
            <Skeleton width="58%" />
          </Card>
          <Card style={{ gap: 12 }}>
            <Skeleton width="30%" />
            <Skeleton width="84%" />
          </Card>
        </Section>

        <Section title="Toasts">
          <SecondaryButton label="Copied" onPress={() => toast.success("Copied. Go send it.")} />
          <SecondaryButton label="Saved to notes" onPress={() => toast.success("Saved to Aanya's notes")} />
          <SecondaryButton
            label="Clipboard empty"
            onPress={() => toast.show("Nothing to paste yet. Copy their message first.", "default", "clipboard")}
          />
          <SecondaryButton label="Error" onPress={() => toast.error("Something went wrong. Try again.")} />
        </Section>

        <Section title="Banners">
          <Banner
            variant="error"
            title="That didn't work"
            body="Nothing was used from your daily replies. Your message is still here."
            actions={[{ label: "Try again", onPress: noop }]}
          />
          <Banner
            variant="error"
            title="Couldn't reach Lovli"
            body="Check your connection. Your message is still here."
            actions={[{ label: "Try again", onPress: noop }]}
          />
          <Banner
            variant="info"
            title="Still working on it"
            body="This is taking longer than usual."
            actions={[
              { label: "Keep waiting", onPress: noop },
              { label: "Cancel", onPress: noop },
            ]}
          />
          <Banner
            variant="error"
            title="It took too long"
            body="Your message is saved. Try again, or shorten the chat."
            actions={[{ label: "Try again", onPress: noop }]}
          />
          <Banner
            variant="error"
            title="Something went wrong"
            body="It's on our side, not yours. Your message is saved."
            actions={[{ label: "Try again", onPress: noop }]}
          />
          <Banner
            variant="caution"
            title="Lovli can't see your photos"
            body="Allow photo access in your phone's settings, or paste the text."
            actions={[
              { label: "Open settings", onPress: noop },
              { label: "Paste text", onPress: noop },
            ]}
          />
          <Banner
            variant="error"
            title="Payment didn't go through"
            body="You haven't been charged. Check your payment method and try again."
            actions={[{ label: "Try again", onPress: noop }]}
          />
          <Banner variant="caution" title="You're offline" body="I'll be ready when you're back." />
          <Banner variant="success" title="Saved to Aanya's notes" />
        </Section>

        <Section title="Sheet and dialog">
          <SecondaryButton label="Open the bottom sheet" onPress={() => setSheetOpen(true)} />
          <SecondaryButton label="Open the dialog" onPress={() => setDialogOpen(true)} />
        </Section>

        <Section title="Empty states">
          <EmptyState
            icon="users"
            title="No one here yet"
            body="Add someone you're talking to and I'll remember the little things."
            buttonLabel="Add person"
            buttonIcon="plus"
            onPress={noop}
          />
          <EmptyState
            icon="message-dots"
            title="Nothing here yet"
            body="Ask me about a situation and it'll show up here."
            buttonLabel="Ask Lovli"
            onPress={noop}
          />
          <EmptyState
            icon="history"
            title="No replies yet"
            body="Your past replies will show up here if you keep history on."
            buttonLabel="Get a reply"
            onPress={noop}
          />
        </Section>

        <Section title="Icons">
          <View style={styles.icons}>
            {ICON_NAMES.map((name) => (
              <View key={name} style={styles.iconCell}>
                <Icon name={name} />
                <Text style={styles.iconName} numberOfLines={1}>
                  {name}
                </Text>
              </View>
            ))}
          </View>
        </Section>
      </View>

      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title="Who are we texting?">
        <GroupedListRows />
        <PrimaryButton label="Done" onPress={() => setSheetOpen(false)} style={{ marginTop: 16 }} />
      </Sheet>
      <Dialog
        visible={dialogOpen}
        title="Delete Aanya?"
        body="This removes her notes and timeline. Your past replies stay in history. This can't be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => setDialogOpen(false)}
        onCancel={() => setDialogOpen(false)}
      />
    </Screen>
  );
}

// A stand in for the person rows of the real sheet (built in Phase 3).
const GroupedListRows: React.FC = () => (
  <View>
    {[
      { name: "Aanya", id: "a", line: "Talking stage · 3 weeks" },
      { name: "Kabir", id: "b", line: "College friend" },
    ].map((p, i) => (
      <View key={p.id} style={[styles.sheetRow, i === 0 && styles.sheetRowDivided]}>
        <Avatar name={p.name} id={p.id} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={styles.sheetName}>{p.name}</Text>
          <Text style={styles.sheetLine}>{p.line}</Text>
        </View>
      </View>
    ))}
  </View>
);

const styles = StyleSheet.create({
  screen: { gap: 0 },
  body: { paddingHorizontal: 20, paddingBottom: 40, gap: 8 },
  section: { marginTop: 28, gap: 12 },
  sectionTitle: { ...textStyles.h2, color: colors.text },
  note: { ...textStyles.secondarySmall, color: colors.textSecondary },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  cobalt: { backgroundColor: colors.brand, borderRadius: radius.card, padding: 20, alignItems: "flex-start" },
  cobaltPill: { backgroundColor: colors.brand, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 12 },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatch: {
    width: "31%",
    minHeight: 56,
    borderRadius: radius.small,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    justifyContent: "flex-end",
  },
  swatchText: { fontFamily: fonts.semibold, fontSize: 10.5, lineHeight: 14, color: colors.text },
  typeRow: { gap: 2 },
  typeName: { fontFamily: fonts.semibold, fontSize: 11.5, lineHeight: 15, color: colors.textSecondary },
  cardText: { ...textStyles.bodySmall, color: colors.text },
  frame: { overflow: "hidden" },
  framePad: { paddingHorizontal: 20 },
  skeletonPick: { backgroundColor: colors.brandTint, borderRadius: radius.large, padding: 18, gap: 12 },
  icons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  iconCell: { width: "23%", alignItems: "center", gap: 4, paddingVertical: 8 },
  iconName: { fontFamily: fonts.medium, fontSize: 10, lineHeight: 13, color: colors.textSecondary },
  sheetRow: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12 },
  sheetRowDivided: { borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetName: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 21, color: colors.text },
  sheetLine: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary },
});
