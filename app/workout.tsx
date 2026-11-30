import dayjs from 'dayjs';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { deleteWorkout, getLatestWorkout, getWorkout, saveWorkout } from '@/db/workouts';
import { confirmDestructive, confirmProceed } from '@/lib/confirm';
import type { WorkoutEffort, WorkoutKind } from '@/types/db';
import {
  Card,
  Chip,
  DestructiveButton,
  FieldRow,
  formScrollProps,
  GroupFooter,
  GroupHeader,
  PrimaryButton,
  Segmented,
  STICKY_FOOTER_SPACE,
  StickyFooter,
  Stepper,
} from '@/ui/components';
import { int } from '@/ui/format';
import { colors, type } from '@/ui/theme';
import { showError, showToast } from '@/ui/toast';
import { EFFORT_HINTS, EFFORT_OPTS, KIND_LABELS, minutesText, WORKOUT_KINDS } from '@/ui/workouts';

const QUICK_MINUTES = [15, 30, 45, 60, 90];
const MAX_MINUTES = 600;
const MAX_KCAL = 3000;
/** Plausible but unusual values ask before saving (a typo like 450 for 45 saves silently otherwise). */
const ODD_MINUTES = 300;
const ODD_KCAL = 1500;
const NOTE_MAX = 120;

/**
 * Log or edit a workout: type, minutes, effort, and optionally your own calories-burnt
 * figure and a note. Opened without `id` it adds a session for `date` (default today),
 * prefilled from your last session so a repeat routine is one tap. Opened with `id` it
 * edits that session and offers Delete.
 *
 * Calories burnt is for reference only: it never changes the calorie target, remaining
 * or intake (CLAUDE.md rule 7). The screen says so, next to the field.
 */
export default function WorkoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const editingId = params.id ?? null;

  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [date, setDate] = useState(params.date ?? today());
  const [kind, setKind] = useState<WorkoutKind | null>(null);
  const [duration, setDuration] = useState('30');
  const [effort, setEffort] = useState<WorkoutEffort>('moderate');
  const [kcal, setKcal] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (editingId) {
          const w = await getWorkout(editingId);
          if (!active) return;
          if (!w) {
            setMissing(true);
          } else {
            setDate(w.done_on);
            setKind(w.kind);
            setDuration(String(w.duration_min));
            setEffort(w.effort);
            setKcal(w.kcal_burned != null ? String(w.kcal_burned) : '');
            setNote(w.note ?? '');
          }
        } else {
          // Prefill type, minutes and effort from the last session. Calories burnt is NOT
          // copied: a carried-over burn figure would be made-up data.
          const last = await getLatestWorkout();
          if (!active) return;
          if (last) {
            setKind(last.kind);
            setDuration(String(last.duration_min));
            setEffort(last.effort);
          }
        }
      } catch (e) {
        showError(e, 'Couldn’t load workout');
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [editingId]);

  const minutes = Number(duration);
  const minutesOk = Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES;
  const kcalBlank = kcal.trim() === '';
  const kcalNum = Number(kcal);
  const kcalOk = kcalBlank || (Number.isInteger(kcalNum) && kcalNum >= 0 && kcalNum <= MAX_KCAL);
  const future = date > today();
  const canSave = ready && !saving && kind != null && minutesOk && kcalOk && !future;

  const hint = future
    ? 'Workouts can’t be logged for a future day.'
    : kind == null
      ? 'Choose a workout type to save.'
      : !minutesOk
        ? `Enter whole minutes from 1 to ${MAX_MINUTES}.`
        : !kcalOk
          ? `Calories burnt must be a whole number up to ${int(MAX_KCAL)}, or left blank.`
          : null;

  function onSave() {
    if (!canSave) return;
    const odd: string[] = [];
    if (minutes > ODD_MINUTES) odd.push(minutesText(minutes));
    if (!kcalBlank && kcalNum > ODD_KCAL) odd.push(`${int(kcalNum)} kcal`);
    if (odd.length > 0) {
      confirmProceed('Check this workout', `${odd.join(' and ')} looks unusual. Save it anyway?`, 'Save', save);
      return;
    }
    save();
  }

  async function save() {
    if (kind == null) return;
    setSaving(true);
    try {
      await saveWorkout(
        {
          done_on: date,
          kind,
          duration_min: minutes,
          effort,
          kcal_burned: kcalBlank ? null : kcalNum,
          note: note.trim() ? note.trim().slice(0, NOTE_MAX) : null,
        },
        editingId ?? undefined
      );
      showToast(editingId ? 'Workout updated' : `${KIND_LABELS[kind]} logged`);
      router.back();
    } catch (e) {
      showError(e);
    } finally {
      setSaving(false);
    }
  }

  function onDelete() {
    if (!editingId) return;
    confirmDestructive(
      'Delete workout?',
      `This removes the ${kind ? KIND_LABELS[kind].toLowerCase() : 'workout'} logged for ${dayjs(date).format('D MMM')}.`,
      'Delete',
      async () => {
        try {
          await deleteWorkout(editingId);
          showToast('Workout deleted');
          router.back();
        } catch (e) {
          showError(e, 'Couldn’t delete — try again');
        }
      }
    );
  }

  if (!ready) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.leaf} />
      </View>
    );
  }
  if (missing) {
    return (
      <View style={styles.center}>
        <Text style={styles.missingTitle}>This workout no longer exists</Text>
        <PrimaryButton title="Back" onPress={() => router.back()} style={styles.missingButton} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} {...formScrollProps}>
        <Text style={styles.dateLabel}>{dateLabel(date)}</Text>

        <GroupHeader style={styles.firstHeader}>Type</GroupHeader>
        <View style={styles.chips}>
          {WORKOUT_KINDS.map((k) => (
            <Chip key={k.value} label={k.label} on={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </View>

        <GroupHeader>Duration</GroupHeader>
        <Card>
          <FieldRow label="Minutes" first minHeight={50}>
            <Stepper
              value={duration}
              onChange={setDuration}
              step={5}
              min={5}
              unit="min"
              accessibilityLabel="Duration in minutes"
            />
          </FieldRow>
        </Card>
        <View style={[styles.chips, styles.quick]}>
          {QUICK_MINUTES.map((m) => (
            <Chip key={m} label={`${m} min`} on={minutes === m} onPress={() => setDuration(String(m))} />
          ))}
        </View>

        <GroupHeader>Effort</GroupHeader>
        <Segmented options={EFFORT_OPTS} value={effort} onChange={setEffort} />
        <GroupFooter>{EFFORT_HINTS[effort]}</GroupFooter>

        <GroupHeader>Optional</GroupHeader>
        <Card>
          <FieldRow label="Calories burnt" suffix="kcal" first minHeight={50}>
            <TextInput
              style={styles.input}
              value={kcal}
              onChangeText={setKcal}
              placeholder="—"
              placeholderTextColor={colors.placeholder}
              selectionColor={colors.leaf}
              keyboardType="number-pad"
              inputMode="numeric"
              returnKeyType="done"
              accessibilityLabel="Calories burnt, optional"
            />
          </FieldRow>
          <FieldRow label="Note" minHeight={50}>
            <TextInput
              style={[styles.input, styles.noteInput]}
              value={note}
              onChangeText={setNote}
              placeholder="e.g. Push day"
              placeholderTextColor={colors.placeholder}
              selectionColor={colors.leaf}
              maxLength={NOTE_MAX}
              returnKeyType="done"
              accessibilityLabel="Note, optional"
            />
          </FieldRow>
        </Card>
        <GroupFooter>
          Calories burnt is for your reference only — it doesn’t change your calorie target or
          what’s left to eat. Your activity level in Targets already covers your training, and
          watch estimates are often well off.
        </GroupFooter>

        {editingId ? (
          <DestructiveButton title="Delete Workout" onPress={onDelete} style={styles.delete} />
        ) : null}
      </ScrollView>

      <StickyFooter>
        <PrimaryButton
          title={saving ? 'Saving…' : editingId ? 'Save Changes' : 'Save Workout'}
          onPress={onSave}
          disabled={!canSave}
          hint={!saving ? hint : null}
        />
      </StickyFooter>
    </View>
  );
}

function today(): string {
  return dayjs().format('YYYY-MM-DD');
}
function dateLabel(date: string): string {
  if (date === today()) return 'Today';
  if (date === dayjs().subtract(1, 'day').format('YYYY-MM-DD')) return 'Yesterday';
  return dayjs(date).format('ddd, D MMM YYYY');
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: STICKY_FOOTER_SPACE },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: colors.bg },
  missingTitle: { ...type.title3, color: colors.ink, marginBottom: 16 },
  missingButton: { alignSelf: 'stretch' },
  dateLabel: { ...type.title2, color: colors.ink, paddingHorizontal: 4 },
  firstHeader: { marginTop: 18 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quick: { marginTop: 10 },
  input: {
    ...type.headline,
    color: colors.ink,
    width: 96, // fixed: a web <input> otherwise takes its default ~20ch width and clips the unit
    textAlign: 'right',
    paddingVertical: 0,
  },
  noteInput: { ...type.body, width: 190 }, // fits beside "Note" on a 320 pt phone
  delete: { marginTop: 24 },
});
