/**
 * Weekly training on Progress: this week's sessions, minutes and strength days, the
 * user's own calories-burnt total (with how many sessions it covers), and 8 weekly
 * minute bars. Derived for display only (rule 5); nothing here touches intake math.
 */
import dayjs from 'dayjs';
import { StyleSheet, Text, View } from 'react-native';

import { averageWeeklyMinutes, type TrainingWeek } from '@/calc/workouts';
import { CardHeader, PrimaryButton } from '@/ui/components';
import { int } from '@/ui/format';
import { colors, heroNumber, radius, type } from '@/ui/theme';
import { minutesText } from '@/ui/workouts';

const H = 72;
const MAX_SCALE = 1.3;
/** WHO 2020 lower bound for moderate activity, drawn as a dashed reference. */
const WHO_MINUTES = 150;

export function TrainingCard({
  weeks,
  onAdd,
}: {
  weeks: TrainingWeek[];
  onAdd: () => void;
}) {
  const current = weeks[weeks.length - 1];
  const any = weeks.some((w) => w.sessions > 0);
  if (!current || !any) {
    return (
      <View style={[styles.card, styles.empty]}>
        <Text style={styles.emptyTitle}>No workouts yet</Text>
        <Text style={styles.emptyBody}>
          Log a workout and your weekly sessions and minutes will show up here.
        </Text>
        <PrimaryButton title="Add Workout" onPress={onAdd} style={styles.emptyButton} />
      </View>
    );
  }

  const avg = averageWeeklyMinutes(weeks);
  const scale = Math.max(WHO_MINUTES * 1.2, ...weeks.map((w) => w.minutes), 1);
  const refY = (WHO_MINUTES / scale) * H;
  const summary =
    `This week: ${current.sessions} ${current.sessions === 1 ? 'session' : 'sessions'}, ` +
    `${minutesText(current.minutes)}, ${current.strengthDays} strength ${current.strengthDays === 1 ? 'day' : 'days'}`;

  return (
    <View style={[styles.card, styles.body]}>
      <CardHeader
        label="Training"
        color={colors.good}
        detail={avg ? `Avg ${minutesText(Math.round(avg.avg))}/week` : 'This week'}
      />
      <View style={styles.stats} accessible accessibilityLabel={summary}>
        <Stat label="Sessions" value={String(current.sessions)} />
        <Stat label="Minutes" value={int(current.minutes)} />
        <Stat label="Strength days" value={String(current.strengthDays)} />
      </View>
      {current.kcalSessions > 0 ? (
        <Text style={styles.burn}>
          Calories burnt (your estimates): ~{int(current.kcalBurned)} kcal
          {current.kcalSessions < current.sessions
            ? ` · from ${current.kcalSessions} of ${current.sessions} sessions`
            : ''}
        </Text>
      ) : null}

      <View style={[styles.chart, { height: H }]}>
        <View style={[styles.refLine, { bottom: refY }]} />
        <Text style={[styles.refLabel, { bottom: refY + 3 }]} maxFontSizeMultiplier={MAX_SCALE}>
          {WHO_MINUTES}
        </Text>
        <View style={styles.bars}>
          {weeks.map((w, i) => (
            <View
              key={w.weekStart}
              style={styles.barSlot}
              accessible
              accessibilityLabel={`Week of ${dayjs(w.weekStart).format('D MMM')}: ${minutesText(w.minutes)}, ${w.sessions} sessions${i === weeks.length - 1 ? ', so far' : ''}`}
            >
              <View
                style={[
                  styles.bar,
                  {
                    height: Math.max(3, (w.minutes / scale) * H),
                    backgroundColor:
                      w.minutes === 0 ? colors.fill : i === weeks.length - 1 ? colors.lineStrong : colors.good,
                  },
                ]}
              />
            </View>
          ))}
        </View>
      </View>
      <View style={styles.rangeLabels} importantForAccessibility="no-hide-descendants">
        <Text style={styles.rangeLabel}>{dayjs(weeks[0].weekStart).format('D MMM')}</Text>
        <Text style={[styles.rangeLabel, styles.rangeNow]}>This week</Text>
      </View>
      <Text style={styles.note}>
        Minutes per week. Dashed line: WHO suggests 150–300 min of moderate activity a week
        (hard minutes count double) and strength work on 2+ days.
      </Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue} maxFontSizeMultiplier={MAX_SCALE}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg },
  body: { paddingVertical: 14, paddingHorizontal: 16 },
  stats: { flexDirection: 'row', marginTop: 10 },
  stat: { flex: 1, gap: 1 },
  statValue: heroNumber(26),
  statLabel: { ...type.footnote, color: colors.muted },
  burn: { ...type.footnote, color: colors.muted, marginTop: 10 },
  chart: { marginTop: 14, position: 'relative' },
  refLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
  },
  refLabel: { position: 'absolute', right: 0, fontSize: 11, color: colors.muted },
  bars: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingRight: 32,
  },
  barSlot: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  rangeLabels: { flexDirection: 'row', justifyContent: 'space-between', paddingRight: 32, marginTop: 6 },
  rangeLabel: { fontSize: 11, color: colors.muted },
  rangeNow: { color: colors.ink, fontWeight: '700' },
  note: { ...type.caption, color: colors.muted, marginTop: 10, lineHeight: 16 },
  empty: { padding: 18, gap: 6 },
  emptyTitle: { ...type.headline, color: colors.ink },
  emptyBody: { ...type.subhead, color: colors.muted, lineHeight: 20 },
  emptyButton: { marginTop: 8 },
});
