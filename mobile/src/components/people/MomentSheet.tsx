// "Add a moment" (decision 21: kept, behind a text button under the story
// card). The same fields the sheet has always had, in the new components:
// what happened, a date as the user wants it shown, an optional real date
// that powers the reminder, a detail, and whether it is still to come.
import React, { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import type { TimelineEntry } from "@/src/api/endpoints";
import { Button } from "@/src/components/Button";
import { Icon } from "@/src/components/Icon";
import { Input } from "@/src/components/Input";
import { Sheet } from "@/src/components/Sheet";
import { Switch } from "@/src/components/Switch";
import { useFocusRing } from "@/src/components/focus";
import { colors, fonts, radius, textStyles } from "@/src/theme";

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const toIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const niceDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

type Props = {
  visible: boolean;
  onClose: () => void;
  busy: boolean;
  onSave: (entry: TimelineEntry) => void;
};

export const MomentSheet: React.FC<Props> = ({ visible, onClose, busy, onSave }) => {
  const [title, setTitle] = useState("");
  const [dateLabel, setDateLabel] = useState("");
  const [dateIso, setDateIso] = useState("");
  const [detail, setDetail] = useState("");
  const [upcoming, setUpcoming] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const dateFocus = useFocusRing();

  useEffect(() => {
    if (!visible) return;
    setTitle("");
    setDateLabel("");
    setDateIso("");
    setDetail("");
    setUpcoming(false);
    setShowPicker(false);
  }, [visible]);

  const save = () => {
    if (!title.trim()) return;
    const validIso = ISO_RE.test(dateIso.trim()) ? dateIso.trim() : null;
    onSave({
      title: title.trim(),
      // What was typed wins. A picked date fills the label when it is empty.
      date_label: dateLabel.trim() || (validIso ? niceDate(validIso) : null),
      date: validIso,
      detail: detail.trim() || null,
      upcoming,
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Add a moment" scroll testID="add-moment-sheet">
      <View style={styles.fields}>
        <Input
          label="What happened?"
          value={title}
          onChangeText={setTitle}
          maxLength={80}
          inputTestID="moment-title-input"
        />
        <Input
          label="Date"
          optional
          value={dateLabel}
          onChangeText={setDateLabel}
          placeholder="21 June"
          maxLength={40}
          inputTestID="moment-date-input"
        />
        {/* The real date is what a reminder needs. The label above stays free text. */}
        {Platform.OS === "web" ? (
          <Input
            label="Real date for reminders"
            optional
            value={dateIso}
            onChangeText={setDateIso}
            placeholder="YYYY-MM-DD"
            inputTestID="moment-date-iso-input"
          />
        ) : (
          <Pressable
            onPress={() => setShowPicker((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel={dateIso ? `Reminder date: ${niceDate(dateIso)}` : "Real date for reminders, optional"}
            testID="moment-date-picker-button"
            {...dateFocus.focusProps}
            style={[styles.dateButton, dateFocus.ringStyle]}
          >
            <Icon name="calendar" size={18} color={colors.textSecondary} />
            <Text style={[styles.dateText, !dateIso && { color: colors.textSecondary }]}>
              {dateIso ? `Reminder date: ${niceDate(dateIso)}` : "Real date for reminders (optional)"}
            </Text>
          </Pressable>
        )}
        {showPicker && Platform.OS !== "web" ? (
          <DateTimePicker
            value={ISO_RE.test(dateIso) ? new Date(dateIso) : new Date()}
            mode="date"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            themeVariant="light"
            onChange={(_e: unknown, d?: Date) => {
              if (Platform.OS !== "ios") setShowPicker(false);
              if (d) setDateIso(toIso(d));
            }}
          />
        ) : null}
        <Input
          label="Detail"
          optional
          value={detail}
          onChangeText={setDetail}
          maxLength={80}
          inputTestID="moment-detail-input"
        />
        <View style={styles.upcoming}>
          <Text style={styles.upcomingLabel}>Upcoming</Text>
          <Switch
            value={upcoming}
            onValueChange={setUpcoming}
            accessibilityLabel="Upcoming"
            testID="moment-upcoming-toggle"
          />
        </View>
      </View>
      <Button
        label="Save moment"
        onPress={save}
        disabled={!title.trim()}
        loading={busy}
        style={styles.save}
        testID="moment-save-button"
      />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  fields: { gap: 14 },
  dateButton: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.inputEdge,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dateText: { flex: 1, fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, color: colors.text },
  upcoming: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  upcomingLabel: { ...textStyles.rowTitle, color: colors.text },
  save: { marginTop: 20 },
});
