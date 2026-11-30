import { StyleSheet } from 'react-native';

import { colors, heroNumber, radius, type } from '@/ui/theme';

/** Today / Progress tab styles (True Black Vivid). */
export const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loading: { ...type.subhead, color: colors.muted, marginTop: 12 },

  // ── Header meta line ──
  metaText: { ...type.subhead, color: colors.muted },
  metaSep: { ...type.subhead, color: colors.muted, marginHorizontal: 6 },

  // ── Cards ──
  card: { backgroundColor: colors.surface, borderRadius: radius.lg },
  cardPressed: { backgroundColor: colors.fill },
  heroRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  caloriesCard: { marginTop: 20 },

  // ── Body cards ──
  bodyGrid: { flexDirection: 'row', gap: 12, marginTop: 12 },
  bodyCard: { flex: 1, minWidth: 0, paddingTop: 14, paddingHorizontal: 14, paddingBottom: 12, gap: 2 },
  bodyHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 22 },
  bodyLabel: { ...type.subhead, fontWeight: '600', color: colors.good },
  bodyLogPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 22,
    paddingLeft: 6,
    paddingRight: 8,
    borderRadius: 11,
    backgroundColor: colors.mint,
  },
  bodyLogText: { ...type.caption, fontWeight: '700', color: colors.leaf },
  bodyValRow: { flexDirection: 'row', alignItems: 'baseline', gap: 3, marginTop: 4 },
  bodyVal: heroNumber(28),
  bodyUnit: { ...type.subhead, fontWeight: '600', color: colors.muted },
  bodySub: { ...type.caption, color: colors.muted },
  bodyChange: { ...type.footnote, color: colors.muted },
  spark: { height: 40, marginTop: 8 },

  // ── Section titles ──
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: 30,
    marginBottom: 10,
    marginHorizontal: 4,
  },
  sectionTitle: { ...type.title2, color: colors.ink },
  sectionLink: { ...type.body, color: colors.leaf },

  // ── Trend cards ──
  trendCard: { paddingVertical: 14, paddingHorizontal: 16 },
  monthCard: { marginTop: 12, paddingBottom: 16 },
  trendSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 10 },
  trendEyebrow: { ...type.footnote, color: colors.muted },
  trendHero: heroNumber(28),
  trendUnit: { ...type.subhead, fontWeight: '600', color: colors.muted },
  trendStat: { ...type.footnote, color: colors.muted, textAlign: 'right' },
  trendStatCount: { color: colors.good, fontWeight: '600' },
  trendNote: { ...type.caption, color: colors.muted, marginTop: 6 },
  chart: { marginTop: 14, position: 'relative' },
  targetLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
  },
  targetLabel: { position: 'absolute', right: 0, fontSize: 11, color: colors.muted },
  bars: { ...StyleSheet.absoluteFillObject, flexDirection: 'row', alignItems: 'flex-end' },
  weekBars: { gap: 12, paddingRight: 38 },
  barHit: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barDimmed: { opacity: 0.35 },
  weekBar: {
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  dayLabels: { flexDirection: 'row', gap: 12, paddingRight: 38, marginTop: 6 },
  dayLabel: { flex: 1, textAlign: 'center', fontSize: 11, color: colors.muted },
  dayLabelToday: { color: colors.ink, fontWeight: '700' },
  monthBars: { gap: 3, paddingRight: 38 },
  monthBar: { borderRadius: 2 },
  rangeLabels: { flexDirection: 'row', justifyContent: 'space-between', paddingRight: 38, marginTop: 6 },
  rangeLabel: { fontSize: 11, color: colors.muted },
  selection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 12,
    minHeight: 52,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    backgroundColor: colors.fill,
  },
  selectionPressed: { opacity: 0.8 },
  selectionInfo: { flexShrink: 1, gap: 1 },
  selectionDay: { ...type.subhead, fontWeight: '600', color: colors.ink },
  selectionText: { ...type.footnote, color: colors.muted },
  selectionLink: { flexDirection: 'row', alignItems: 'center' },
  selectionLinkText: { ...type.subhead, color: colors.leaf },
  selectionChevron: { marginLeft: 2 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendSwatch: { width: 10, height: 10, borderRadius: 2 },
  legendText: { ...type.caption, color: colors.muted },

  // ── Meals ──
  mealRow: { gap: 10, paddingRight: 10, paddingVertical: 0 },
  mealOpen: { flex: 1, minWidth: 0, paddingVertical: 11 },
  mealOpenPressed: { opacity: 0.6 },
  mealInfo: { flex: 1, minWidth: 0, gap: 1 },
  mealName: { ...type.body, color: colors.ink },
  mealSub: { ...type.footnote, color: colors.muted },
  mealPlanned: { ...type.footnote, color: colors.plannedPillText },
  mealRight: { alignItems: 'flex-end', gap: 6 },
  mealKcal: { ...type.body, color: colors.ink, fontVariant: ['tabular-nums'] },
  mealKcalUnit: { ...type.footnote, color: colors.muted },
  mealAteIt: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.leaf,
    justifyContent: 'center',
  },
  mealAteItText: { ...type.footnote, color: '#ffffff', fontWeight: '600' },
  mealAdd: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealAddPressed: { opacity: 0.7 },

  // ── Training ──
  trainingWeek: { ...type.footnote, color: colors.muted },
  trainingInfo: { flex: 1, minWidth: 0, gap: 1, paddingVertical: 11 },
  trainingAddText: { ...type.body, color: colors.leaf },

  sectionGap: { height: 12 },

  // ── Empty state ──
  emptyCard: { padding: 18, gap: 6 },
  emptyTitle: { ...type.headline, color: colors.ink },
  emptyBody: { ...type.subhead, color: colors.muted, lineHeight: 20 },
});
