import { Text, View } from 'react-native';

import { trainingTotals } from '@/calc/workouts';
import type { Workout } from '@/types/db';
import { Card, Chevron, Row } from '@/ui/components';
import { minutesText, workoutDetail, workoutTitle } from '@/ui/workouts';

import type { HomeRouter } from './homeUtils';
import { styles } from './styles';

/**
 * Today's training — the last section on Today, below Body, so nothing above it moves
 * and "Log Food" stays the only floating action. Rows open the session for editing;
 * the last row adds one. The header shows this week's running total.
 *
 * Calories burnt (if entered) sits in the muted subtitle as "~280 kcal burnt", never in
 * the right-hand kcal slot that meal rows use, so it can't be read as intake.
 */
export function TodayTraining({
  today,
  week,
  todayISO,
  router,
}: {
  today: Workout[];
  /** This calendar week's sessions (Monday → today), for the header total. */
  week: Workout[];
  todayISO: string;
  router: HomeRouter;
}) {
  const wk = trainingTotals(week);
  const add = () => router.push({ pathname: '/workout', params: { date: todayISO } });
  return (
    <View>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Training</Text>
        {wk.sessions > 0 ? (
          <Text
            style={styles.trainingWeek}
            accessibilityLabel={`This week: ${wk.sessions} ${wk.sessions === 1 ? 'session' : 'sessions'}, ${minutesText(wk.minutes)}`}
          >
            This week · {wk.sessions} · {minutesText(wk.minutes)}
          </Text>
        ) : null}
      </View>
      <Card>
        {today.map((w, i) => (
          <Row
            key={w.sync_uuid}
            first={i === 0}
            onPress={() => router.push({ pathname: '/workout', params: { id: w.sync_uuid } })}
          >
            <View
              style={styles.trainingInfo}
              accessible
              accessibilityLabel={`${workoutTitle(w)}, ${workoutDetail(w)}. Edit`}
            >
              <Text style={styles.mealName}>{workoutTitle(w)}</Text>
              <Text style={styles.mealSub} numberOfLines={1}>
                {workoutDetail(w)}
              </Text>
            </View>
            <Chevron />
          </Row>
        ))}
        <Row first={today.length === 0} onPress={add}>
          <Text style={styles.trainingAddText}>
            {today.length > 0 ? '+ Add another workout' : '+ Add workout'}
          </Text>
          <Chevron />
        </Row>
      </Card>
    </View>
  );
}
