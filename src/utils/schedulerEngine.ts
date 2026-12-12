import { DAYS_ORDER, SUBJECT_META, SYLLABUS_UNITS } from '../data/previewData';
import {
  DayOfWeek,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  MissedLessonItem,
  PaperEntry,
  RevisionStage,
  SlotSuggestion,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimePreference,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  addWeeksISO,
  diffDaysISO,
  formatShortDateISO,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
  WeekDayInfo,
} from './dateUtils';
import {
  formatDuration,
  formatTime12h,
  getEffectiveDurationMinutes,
  toExtendedEndMinutes,
  toMinutes,
} from './timeUtils';

export type FridayWeekResolver =
  | FridayWeekMode
  | { anchor: FridayAnchor; overrides?: FridayWeekOverrides };

export function resolveFridayModeForWeek(
  weekMondayISO: string,
  anchor: FridayAnchor,
  overrides: FridayWeekOverrides = {},
): FridayWeekMode {
  if (overrides[weekMondayISO]) {
    return overrides[weekMondayISO];
  }
  const weekDiff = Math.round(diffDaysISO(anchor.mondayISO, weekMondayISO) / 7);
  if (Math.abs(weekDiff) % 2 === 0) {
    return anchor.mode;
  }
  return anchor.mode === 'bio-week' ? 'chem-only-week' : 'bio-week';
}

export function getFridayModeForDate(
  dateISO: string,
  resolver: FridayWeekResolver = 'bio-week',
): FridayWeekMode {
  if (typeof resolver === 'string') return resolver;
  const mondayISO = getMondayISOForDate(dateISO);
  return resolveFridayModeForWeek(mondayISO, resolver.anchor, resolver.overrides);
}

export interface BusyInterval {
  startMin: number;
  endMin: number;
  kind: 'slot' | 'transit';
  slotId?: string;
}

export interface SlotTravelVisual {
  slotId: string;
  beforeStartMin: number | null;
  beforeMins: number;
  afterEndMin: number | null;
  afterMins: number;
}

export function isSlotActiveOnDate(
  slot: TimetableSlot,
  fridayResolver: FridayWeekResolver = 'bio-week',
  dateISO: string = getTodayISO(),
): boolean {
  if (slot.isUnscheduled) {
    return false;
  }
  if (slot.specificDateISO) {
    return slot.specificDateISO === dateISO;
  }
  if (slot.skippedDates && slot.skippedDates.includes(dateISO)) {
    return false;
  }
  if (slot.expiresAtISO && dateISO >= slot.expiresAtISO) {
    return false;
  }
  const fridayMode = getFridayModeForDate(dateISO, fridayResolver);
  if (slot.weekPattern === 'week-a' && fridayMode !== 'bio-week') {
    return false;
  }
  if (slot.weekPattern === 'week-b' && fridayMode !== 'chem-only-week') {
    return false;
  }
  return true;
}

export function getActiveSlotsForSchedule(
  slots: TimetableSlot[],
  fridayResolver: FridayWeekResolver = 'bio-week',
  dateISO: string = getTodayISO(),
): TimetableSlot[] {
  const dow = getDayOfWeek(parseISODateLocal(dateISO));
  return slots.filter((slot) => {
    if (slot.isUnscheduled) {
      return false;
    }
    if (slot.specificDateISO) {
      return slot.specificDateISO === dateISO;
    }
    if (slot.day === dow) {
      return isSlotActiveOnDate(slot, fridayResolver, dateISO);
    }
    // Preserve other recurring slots during single-day schedule callers where week context isn't expanded
    return true;
  });
}

export function getActiveSlotsForWeek(
  slots: TimetableSlot[],
  weekDays: WeekDayInfo[],
  fridayResolver: FridayWeekResolver = 'bio-week',
): {
  slotsByDay: Record<DayOfWeek, TimetableSlot[]>;
  allWeekSlots: TimetableSlot[];
  skippedThisWeek: { slot: TimetableSlot; dateISO: string }[];
} {
  const slotsByDay: Record<DayOfWeek, TimetableSlot[]> = {
    Mon: [],
    Tue: [],
    Wed: [],
    Thu: [],
    Fri: [],
    Sat: [],
    Sun: [],
  };
  const allWeekSlots: TimetableSlot[] = [];
  const skippedThisWeek: { slot: TimetableSlot; dateISO: string }[] = [];

  for (const wd of weekDays) {
    for (const slot of slots) {
      if (slot.isUnscheduled) continue;
      const targetDay = slot.specificDateISO
        ? getDayOfWeek(parseISODateLocal(slot.specificDateISO))
        : slot.day;
      if (targetDay !== wd.day) continue;

      if (!slot.specificDateISO && slot.skippedDates?.includes(wd.dateISO)) {
        skippedThisWeek.push({ slot, dateISO: wd.dateISO });
        continue;
      }

      if (isSlotActiveOnDate(slot, fridayResolver, wd.dateISO)) {
        const normalized = slot.specificDateISO ? { ...slot, day: wd.day } : slot;
        slotsByDay[wd.day].push(normalized);
        allWeekSlots.push(normalized);
      }
    }
    slotsByDay[wd.day].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }

  return { slotsByDay, allWeekSlots, skippedThisWeek };
}

export function minutesToHHMM(totalMins: number): string {
  const wrapped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getEffectiveEndMin(slot: TimetableSlot): number {
  return toExtendedEndMinutes(slot.startTime, slot.endTime);
}

export function getPreviousDayOfWeek(day: DayOfWeek): DayOfWeek {
  const idx = DAYS_ORDER.indexOf(day);
  return DAYS_ORDER[(idx + 6) % 7];
}

export function getNextDayOfWeek(day: DayOfWeek): DayOfWeek {
  const idx = DAYS_ORDER.indexOf(day);
  return DAYS_ORDER[(idx + 1) % 7];
}

export function computePhysicalTravelVisuals(
  slots: TimetableSlot[],
  day: DayOfWeek,
): Record<string, SlotTravelVisual> {
  const physicalSlots = slots
    .filter((s) => {
      if (s.isUnscheduled) return false;
      const effectiveDay = s.specificDateISO
        ? getDayOfWeek(parseISODateLocal(s.specificDateISO))
        : s.day;
      return effectiveDay === day && s.mode === 'physical';
    })
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

  const visuals: Record<string, SlotTravelVisual> = {};

  for (let i = 0; i < physicalSlots.length; i++) {
    const curr = physicalSlots[i];
    const prev = i > 0 ? physicalSlots[i - 1] : null;
    const next = i < physicalSlots.length - 1 ? physicalSlots[i + 1] : null;

    const currStart = toMinutes(curr.startTime);
    const currEnd = Math.min(1440, getEffectiveEndMin(curr));

    const chainedFromPrev =
      prev !== null && currStart - Math.min(1440, getEffectiveEndMin(prev)) <= 120;
    const chainedToNext =
      next !== null && toMinutes(next.startTime) - currEnd <= 120;

    const beforeMins = chainedFromPrev ? 0 : (curr.travelBeforeMins ?? 120);
    const afterMins = chainedToNext ? 0 : (curr.travelAfterMins ?? 120);

    visuals[curr.id] = {
      slotId: curr.id,
      beforeStartMin: beforeMins > 0 ? Math.max(0, currStart - beforeMins) : null,
      beforeMins,
      afterEndMin: afterMins > 0 ? Math.min(1440, currEnd + afterMins) : null,
      afterMins,
    };
  }

  return visuals;
}

export function getDayBusyIntervals(
  slots: TimetableSlot[],
  day: DayOfWeek,
  extraBusy: BusyInterval[] = [],
  prevDaySlots?: TimetableSlot[],
): BusyInterval[] {
  const daySlots = slots.filter((s) => {
    if (s.isUnscheduled) return false;
    const effectiveDay = s.specificDateISO
      ? getDayOfWeek(parseISODateLocal(s.specificDateISO))
      : s.day;
    return effectiveDay === day;
  });
  const travelVisuals = computePhysicalTravelVisuals(slots, day);
  const raw: BusyInterval[] = [...extraBusy];

  // Include overnight carryover intervals spilling from previous day past 00:00
  const prevDay = getPreviousDayOfWeek(day);
  const overnightSources = prevDaySlots ?? slots;
  for (const ps of overnightSources) {
    if (ps.isUnscheduled) continue;
    const pDay = ps.specificDateISO
      ? getDayOfWeek(parseISODateLocal(ps.specificDateISO))
      : ps.day;
    if (pDay !== prevDay) continue;
    const pEnd = getEffectiveEndMin(ps);
    if (pEnd > 1440) {
      raw.push({
        startMin: 0,
        endMin: Math.min(1440, pEnd - 1440),
        kind: 'slot',
        slotId: ps.id,
      });
    }
  }

  for (const slot of daySlots) {
    const startMin = toMinutes(slot.startTime);
    const endMin = Math.min(1440, getEffectiveEndMin(slot));
    raw.push({ startMin, endMin, kind: 'slot', slotId: slot.id });

    const tv = travelVisuals[slot.id];
    if (tv) {
      if (tv.beforeStartMin !== null && tv.beforeMins > 0) {
        raw.push({
          startMin: tv.beforeStartMin,
          endMin: startMin,
          kind: 'transit',
          slotId: slot.id,
        });
      }
      if (tv.afterEndMin !== null && tv.afterMins > 0) {
        raw.push({
          startMin: endMin,
          endMin: tv.afterEndMin,
          kind: 'transit',
          slotId: slot.id,
        });
      }
    }
  }

  if (raw.length === 0) return [];
  raw.sort((a, b) => a.startMin - b.startMin);

  const merged: BusyInterval[] = [{ ...raw[0] }];
  for (let i = 1; i < raw.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = raw[i];
    if (curr.startMin <= prev.endMin) {
      prev.endMin = Math.max(prev.endMin, curr.endMin);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function getSearchRanges(pref: TimePreference): { min: number; max: number }[] {
  switch (pref) {
    case 'morning':
      return [{ min: 5 * 60, max: 12 * 60 }];
    case 'afternoon':
      return [{ min: 12 * 60, max: 18 * 60 }];
    case 'night':
      return [{ min: 18 * 60, max: 1440 }];
    case 'late-night':
      return [
        { min: 22 * 60, max: 1440 },
        { min: 0, max: 5 * 60 + 30 },
      ];
    default:
      // Zero restriction: full 24h scan (12:00 AM through midnight next night)
      return [{ min: 0, max: 1440 }];
  }
}

interface DayCandidate {
  startMin: number;
  endMin: number;
  reason: string;
  score: number;
  deadlineFit: 'before-deadline' | 'after-deadline' | 'no-deadline';
}

function findDayCandidates(options: {
  slots: TimetableSlot[];
  prevDaySlots?: TimetableSlot[];
  nextDaySlots?: TimetableSlot[];
  day: DayOfWeek;
  durationMins: number;
  pref: TimePreference;
  minStartAfterMin?: number;
  extraBusy?: BusyInterval[];
  nextDayExtraBusy?: BusyInterval[];
  importance?: TaskImportance;
  offsetFromToday?: number;
  daysUntilDeadline?: number | null;
  allowOvernight?: boolean;
}): DayCandidate[] {
  const {
    slots,
    prevDaySlots,
    nextDaySlots,
    day,
    durationMins,
    pref,
    minStartAfterMin = 0,
    extraBusy = [],
    nextDayExtraBusy = [],
    importance = 'medium',
    offsetFromToday = 0,
    daysUntilDeadline = null,
    allowOvernight = false,
  } = options;

  const busy = getDayBusyIntervals(slots, day, extraBusy, prevDaySlots);
  const ranges = getSearchRanges(pref);

  const daySlots = slots.filter((s) => {
    if (s.isUnscheduled) return false;
    const effectiveDay = s.specificDateISO
      ? getDayOfWeek(parseISODateLocal(s.specificDateISO))
      : s.day;
    return effectiveDay === day;
  });
  const dayLoadMins = daySlots.reduce(
    (acc, s) => acc + Math.max(0, Math.min(1440, getEffectiveEndMin(s)) - toMinutes(s.startTime)),
    0,
  );

  const deadlineFit: DayCandidate['deadlineFit'] =
    daysUntilDeadline === null
      ? 'no-deadline'
      : offsetFromToday <= daysUntilDeadline
        ? 'before-deadline'
        : 'after-deadline';

  const candidates: DayCandidate[] = [];
  const seenStarts = new Set<number>();

  // If overnight is allowed, find the earliest busy block on D+1 to see how far past midnight is clear
  let overnightCeiling = 1440;
  if (allowOvernight) {
    const nextDay = getNextDayOfWeek(day);
    const nextBusy = getDayBusyIntervals(nextDaySlots ?? slots, nextDay, nextDayExtraBusy, daySlots);
    const firstNextBusy = nextBusy.find((b) => b.endMin > 0);
    const earliestNextBusyMin = firstNextBusy
      ? Math.max(0, firstNextBusy.startMin - 15)
      : 6 * 60;
    overnightCeiling = 1440 + Math.min(8 * 60, earliestNextBusyMin);
  }

  for (const range of ranges) {
    const searchMin = Math.max(range.min, minStartAfterMin);
    const searchMax =
      allowOvernight && range.max === 1440 ? overnightCeiling : range.max;
    if (searchMax - searchMin < durationMins) continue;

    const gaps: { start: number; end: number }[] = [];
    let cursor = searchMin;

    for (const block of busy) {
      if (block.endMin <= cursor) continue;
      if (block.startMin >= searchMax) break;
      if (block.startMin > cursor) {
        gaps.push({ start: cursor, end: Math.min(block.startMin, searchMax) });
      }
      const breather = block.kind === 'transit' ? 15 : 10;
      cursor = Math.max(cursor, block.endMin + breather);
    }
    if (cursor < searchMax) {
      gaps.push({ start: cursor, end: searchMax });
    }

    for (const gap of gaps) {
      if (gap.end - gap.start < durationMins) continue;

      const earliestSnapped = Math.ceil(gap.start / 5) * 5;
      const anchors = [earliestSnapped];
      if (pref === 'any' || pref === 'late-night') {
        for (const anchor of [5 * 60 + 30, 8 * 60 + 30, 14 * 60, 20 * 60, 22 * 60]) {
          if (anchor > earliestSnapped + 15 && anchor + durationMins <= gap.end) {
            anchors.push(anchor);
          }
        }
      }

      for (const startMin of anchors) {
        const endMin = startMin + durationMins;
        if (endMin > gap.end || seenStarts.has(startMin)) continue;
        // Double-check against day busy intervals (within 0..1440)
        const clampedEnd = Math.min(1440, endMin);
        const collides = busy.some((b) => startMin < b.endMin && clampedEnd > b.startMin);
        if (collides) continue;

        seenStarts.add(startMin);

        const priorBlock = daySlots
          .filter((s) => Math.min(1440, getEffectiveEndMin(s)) <= startMin)
          .sort((a, b) => Math.min(1440, getEffectiveEndMin(b)) - Math.min(1440, getEffectiveEndMin(a)))[0];

        const isOvernightSpan = endMin > 1440;
        const isVeryEarlyOrLate = startMin < 5 * 60 || startMin >= 23 * 60;
        let reason = isOvernightSpan
          ? `Overnight unbroken ${formatDuration(durationMins)} span (past 12 AM)`
          : `Free ${formatDuration(Math.min(1440, gap.end) - gap.start)} window`;
        if (!isOvernightSpan) {
          if (importance === 'urgent' && offsetFromToday <= 1) {
            reason = `Urgent priority · earliest open gap`;
          } else if (priorBlock) {
            reason = `Open gap after ${priorBlock.title}`;
          } else if (startMin < 5 * 60) {
            reason = `Late-night / pre-dawn quiet window`;
          } else if (startMin < 8 * 60) {
            reason = `Early 5:30 AM+ head-start window`;
          } else if (dayLoadMins <= 120) {
            reason = `Light study day · ${formatDuration(durationMins)} clean block`;
          } else if (startMin < 12 * 60) {
            reason = `Fresh morning window`;
          } else if (startMin >= 18 * 60) {
            reason = `Night focus block`;
          }
        }

        if (deadlineFit === 'before-deadline' && daysUntilDeadline !== null) {
          const bufferDays = daysUntilDeadline - offsetFromToday;
          if (bufferDays === 0) {
            reason += ' · On deadline day';
          } else if (bufferDays >= 1) {
            reason += ` · ${bufferDays}d before deadline`;
          }
        } else if (deadlineFit === 'after-deadline') {
          reason = `After deadline · ${reason}`;
        }

        const loadPenalty = dayLoadMins / 60;
        let score = 100;

        if (deadlineFit === 'before-deadline') {
          score += 240;
          if (daysUntilDeadline !== null && daysUntilDeadline <= 1) {
            score += 90 - offsetFromToday * 40;
          } else if (daysUntilDeadline !== null && daysUntilDeadline <= 3) {
            score += 50 - offsetFromToday * 16;
          }
        } else if (deadlineFit === 'after-deadline') {
          score -= 180 + (offsetFromToday - (daysUntilDeadline ?? 0)) * 20;
        }

        if (importance === 'urgent') {
          score += 140 - offsetFromToday * 28 - startMin / 120;
          score -= loadPenalty * 1.2;
        } else if (importance === 'high') {
          score += 75 - offsetFromToday * 14 - loadPenalty * 2.5 - startMin / 200;
        } else if (importance === 'medium') {
          score += 25 - offsetFromToday * 5 - loadPenalty * 4.2;
          if (isVeryEarlyOrLate && pref === 'any') score -= 18;
        } else {
          score -= offsetFromToday * 1.5 + loadPenalty * 6.5;
          if (isVeryEarlyOrLate && pref === 'any') score -= 35;
        }

        if (isOvernightSpan) score -= 22;
        if (pref === 'any' && importance !== 'urgent' && startMin === 0) {
          score -= 16;
        }

        candidates.push({ startMin, endMin, reason, score, deadlineFit });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

function getActiveSlotsForExactDate(
  slots: TimetableSlot[],
  dateISO: string,
  resolver: FridayWeekResolver,
): TimetableSlot[] {
  const day = getDayOfWeek(parseISODateLocal(dateISO));
  return slots
    .filter((s) => {
      if (s.isUnscheduled) return false;
      const sDay = s.specificDateISO ? getDayOfWeek(parseISODateLocal(s.specificDateISO)) : s.day;
      return sDay === day && isSlotActiveOnDate(s, resolver, dateISO);
    })
    .map((s) => (s.specificDateISO ? { ...s, day } : s));
}

export function suggestSlotsForTask(options: {
  slots: TimetableSlot[];
  subject: SubjectId;
  durationMins: number;
  timePreference: TimePreference;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  startFromDay?: DayOfWeek;
  now?: Date;
  extraBusyByDay?: Partial<Record<DayOfWeek, BusyInterval[]>>;
  allowOvernight?: boolean;
  excludedDays?: DayOfWeek[];
}): SlotSuggestion[] {
  const {
    slots,
    durationMins,
    timePreference,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
    scanWeekOffset = 0,
    deadlineISO,
    importance = 'medium',
    now = new Date(),
    extraBusyByDay = {},
    allowOvernight = false,
    excludedDays = [],
  } = options;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : fridayWeekMode;

  const todayISO = getTodayISO(now);
  const scanBaseISO =
    scanWeekOffset > 0
      ? addWeeksISO(getMondayISOForDate(todayISO), scanWeekOffset)
      : todayISO;
  const currentMin =
    scanWeekOffset > 0 || options.startFromDay
      ? 0
      : now.getHours() * 60 + now.getMinutes() + 10;

  const scoredResults: (SlotSuggestion & { _score: number })[] = [];

  for (let offset = 0; offset < 7; offset++) {
    const dateISO = addDaysISO(scanBaseISO, offset);
    const day = getDayOfWeek(parseISODateLocal(dateISO));
    if (excludedDays.includes(day)) continue;
    const offsetFromToday = diffDaysISO(todayISO, dateISO);
    const daysUntilDeadline = deadlineISO ? diffDaysISO(todayISO, deadlineISO) : null;

    const activeDaySchedule = getActiveSlotsForExactDate(slots, dateISO, resolver);
    const prevDateISO = addDaysISO(dateISO, -1);
    const prevDaySchedule = getActiveSlotsForExactDate(slots, prevDateISO, resolver);
    const nextDateISO = addDaysISO(dateISO, 1);
    const nextDaySchedule = getActiveSlotsForExactDate(slots, nextDateISO, resolver);
    const nextDay = getDayOfWeek(parseISODateLocal(nextDateISO));
    const minAfter = scanWeekOffset === 0 && offset === 0 ? currentMin : 0;

    const dayCands = findDayCandidates({
      slots: activeDaySchedule,
      prevDaySlots: prevDaySchedule,
      nextDaySlots: nextDaySchedule,
      day,
      durationMins,
      pref: timePreference,
      minStartAfterMin: minAfter,
      extraBusy: extraBusyByDay[day] ?? [],
      nextDayExtraBusy: extraBusyByDay[nextDay] ?? [],
      importance,
      offsetFromToday: Math.max(0, offsetFromToday),
      daysUntilDeadline,
      allowOvernight,
    });

    const dateTag = dateISO === todayISO ? 'Today' : `${day} ${formatShortDateISO(dateISO)}`;

    for (const cand of dayCands) {
      scoredResults.push({
        id: `sug-${dateISO}-${cand.startMin}-${scoredResults.length}`,
        day,
        dateISO,
        startTime: minutesToHHMM(cand.startMin),
        endTime: minutesToHHMM(cand.endMin),
        durationMins,
        reason: `${dateTag} · ${cand.reason}`,
        autoBlock: autoBlockDefault,
        deadlineFit: cand.deadlineFit,
        _score: cand.score,
      });
    }
  }

  if (scoredResults.length === 0 && timePreference !== 'any') {
    return suggestSlotsForTask({ ...options, timePreference: 'any' });
  }

  // If still nothing found and allowOvernight wasn't tried yet, allow overnight cross-midnight bridge automatically
  if (scoredResults.length === 0 && !allowOvernight) {
    return suggestSlotsForTask({ ...options, timePreference: 'any', allowOvernight: true });
  }

  scoredResults.sort((a, b) => b._score - a._score);

  const picked: SlotSuggestion[] = [];
  const usedDates = new Set<string>();
  for (const item of scoredResults) {
    if (picked.length >= 4) break;
    const key = item.dateISO ?? item.day;
    if (!usedDates.has(key) || scoredResults.length <= 4) {
      const { _score: _, ...clean } = item;
      picked.push(clean);
      usedDates.add(key);
    }
  }
  for (const item of scoredResults) {
    if (picked.length >= 4) break;
    if (!picked.some((p) => p.id === item.id)) {
      const { _score: _, ...clean } = item;
      picked.push(clean);
    }
  }

  return picked;
}

export function suggestMultiSessionPlan(options: {
  slots: TimetableSlot[];
  subject: SubjectId;
  totalRemainingMins: number;
  chunkMins: number;
  timePreference: TimePreference;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  now?: Date;
  allowOvernight?: boolean;
}): SlotSuggestion[] {
  const {
    slots,
    subject,
    totalRemainingMins,
    chunkMins,
    timePreference,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
    scanWeekOffset = 0,
    deadlineISO,
    importance = 'high',
    now = new Date(),
    allowOvernight = false,
  } = options;

  const plan: SlotSuggestion[] = [];
  const extraBusyByDay: Partial<Record<DayOfWeek, BusyInterval[]>> = {};
  let left = Math.max(15, totalRemainingMins);
  let guard = 0;

  while (left > 0 && guard < 8) {
    guard += 1;
    const dur = Math.min(left, chunkMins);
    const cands = suggestSlotsForTask({
      slots,
      subject,
      durationMins: dur,
      timePreference,
      autoBlockDefault,
      fridayWeekMode,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset,
      deadlineISO,
      importance,
      now,
      extraBusyByDay,
      allowOvernight,
    });

    const best = cands[0];
    if (!best) break;

    plan.push({
      ...best,
      id: `multi-${best.dateISO ?? best.day}-${best.startTime}-${guard}-${Date.now()}`,
    });

    const startMin = toMinutes(best.startTime);
    const endMin = toExtendedEndMinutes(best.startTime, best.endTime);
    extraBusyByDay[best.day] = [
      ...(extraBusyByDay[best.day] ?? []),
      { startMin, endMin: Math.min(1440, endMin), kind: 'slot' },
    ];
    if (endMin > 1440) {
      const nextDay = getNextDayOfWeek(best.day);
      extraBusyByDay[nextDay] = [
        ...(extraBusyByDay[nextDay] ?? []),
        { startMin: 0, endMin: endMin - 1440, kind: 'slot' },
      ];
    }
    left -= dur;
  }

  return plan;
}

export function suggestMultiDaySeriesSlots(options: {
  slots: TimetableSlot[];
  subject: SubjectId;
  dayCount: number;
  dayIndices?: number[];
  durationMins: number;
  timePreference: TimePreference;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  sessionDurationsByDay?: Record<number, number>;
  sessionNamesByDay?: Record<number, string>;
  now?: Date;
  allowOvernight?: boolean;
  excludedDays?: DayOfWeek[];
}): SlotSuggestion[] {
  const {
    slots,
    durationMins,
    timePreference,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
    scanWeekOffset = 0,
    deadlineISO,
    importance = 'medium',
    sessionDurationsByDay,
    sessionNamesByDay,
    now = new Date(),
    allowOvernight = false,
    excludedDays = [],
  } = options;

  const targetDayIndices =
    options.dayIndices && options.dayIndices.length > 0
      ? options.dayIndices
      : Array.from({ length: Math.max(1, Math.min(21, options.dayCount)) }, (_, i) => i + 1);

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : fridayWeekMode;

  const todayISO = getTodayISO(now);
  const currentMin = now.getHours() * 60 + now.getMinutes() + 10;
  const daysUntilDeadline = deadlineISO ? diffDaysISO(todayISO, deadlineISO) : null;
  const startOffset = Math.max(0, scanWeekOffset * 7);

  const extraBusyByDate: Record<string, BusyInterval[]> = {};
  const usedDates = new Set<string>();
  const picked: SlotSuggestion[] = [];

  for (let i = 0; i < targetDayIndices.length; i++) {
    const seriesDayIdx = targetDayIndices[i];
    const effectiveDurMins = Math.max(15, sessionDurationsByDay?.[seriesDayIdx] ?? durationMins);
    const customLabel = sessionNamesByDay?.[seriesDayIdx];
    const allCands: Array<SlotSuggestion & { _score: number }> = [];

    for (let offset = startOffset; offset < startOffset + 14; offset++) {
      const dateISO = addDaysISO(todayISO, offset);
      const day = getDayOfWeek(parseISODateLocal(dateISO));
      if (excludedDays.includes(day)) continue;

      const activeDaySchedule = getActiveSlotsForExactDate(slots, dateISO, resolver);
      const prevDateISO = addDaysISO(dateISO, -1);
      const prevDaySchedule = getActiveSlotsForExactDate(slots, prevDateISO, resolver);
      const nextDateISO = addDaysISO(dateISO, 1);
      const nextDaySchedule = getActiveSlotsForExactDate(slots, nextDateISO, resolver);

      const dayCands = findDayCandidates({
        slots: activeDaySchedule,
        prevDaySlots: prevDaySchedule,
        nextDaySlots: nextDaySchedule,
        day,
        durationMins: effectiveDurMins,
        pref: timePreference,
        minStartAfterMin: dateISO === todayISO ? currentMin : 0,
        extraBusy: extraBusyByDate[dateISO] ?? [],
        nextDayExtraBusy: extraBusyByDate[nextDateISO] ?? [],
        importance,
        offsetFromToday: offset,
        daysUntilDeadline,
        allowOvernight,
      });

      const dateTag = offset === 0 ? 'Today' : `${day} ${formatShortDateISO(dateISO)}`;
      for (const cand of dayCands) {
        const sameDayPenalty = usedDates.has(dateISO) ? -220 : 0;
        const prevPickedDate = picked[picked.length - 1]?.dateISO;
        const chronologicalBonus =
          prevPickedDate && dateISO > prevPickedDate
            ? 35
            : prevPickedDate && dateISO < prevPickedDate
              ? -90
              : 0;
        allCands.push({
          id: `series-d${seriesDayIdx}-${dateISO}-${cand.startMin}-${Date.now()}`,
          day,
          dateISO,
          startTime: minutesToHHMM(cand.startMin),
          endTime: minutesToHHMM(cand.endMin),
          durationMins: effectiveDurMins,
          reason: `${customLabel ? customLabel : `Session ${seriesDayIdx}`} · ${dateTag} · ${cand.reason}`,
          autoBlock: autoBlockDefault,
          deadlineFit: cand.deadlineFit,
          seriesDayIndex: seriesDayIdx,
          sessionTitle: customLabel,
          _score: cand.score + sameDayPenalty + chronologicalBonus,
        });
      }
    }

    if (allCands.length === 0 && timePreference !== 'any') {
      return suggestMultiDaySeriesSlots({
        ...options,
        timePreference: 'any',
      });
    }

    allCands.sort((a, b) => b._score - a._score);
    const best = allCands[0];
    if (!best) break;

    const { _score: _, ...clean } = best;
    picked.push(clean);
    if (clean.dateISO) {
      usedDates.add(clean.dateISO);
      const sMin = toMinutes(clean.startTime);
      const eMin = toExtendedEndMinutes(clean.startTime, clean.endTime);
      extraBusyByDate[clean.dateISO] = [
        ...(extraBusyByDate[clean.dateISO] ?? []),
        { startMin: sMin, endMin: Math.min(1440, eMin), kind: 'slot' },
      ];
      if (eMin > 1440) {
        const nextDateISO = addDaysISO(clean.dateISO, 1);
        extraBusyByDate[nextDateISO] = [
          ...(extraBusyByDate[nextDateISO] ?? []),
          { startMin: 0, endMin: eMin - 1440, kind: 'slot' },
        ];
      }
    }
  }

  return picked;
}

export function suggestRecallCadence(options: {
  classSlot: TimetableSlot;
  allSlots: TimetableSlot[];
  r1Mins: number;
  r2Mins: number;
  r3Mins: number;
  r4Mins: number;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
}): Record<RevisionStage, SlotSuggestion> {
  const {
    classSlot,
    allSlots,
    r1Mins,
    r2Mins,
    r3Mins,
    r4Mins,
    autoBlockDefault,
    fridayWeekMode = 'bio-week',
    fridayAnchor,
    fridayOverrides,
  } = options;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : fridayWeekMode;
  const activeSlots = getActiveSlotsForSchedule(allSlots, resolver, getTodayISO());
  const classIdx = DAYS_ORDER.indexOf(classSlot.day);
  const classEndMin = getEffectiveEndMin(classSlot);
  const afterCommuteMins =
    classSlot.mode === 'physical' ? (classSlot.travelAfterMins ?? 120) : 0;
  const r1ReadyMin = classEndMin + afterCommuteMins + 10;

  const usedDayIndices = new Set<number>();
  const extraBusyByDay: Partial<Record<DayOfWeek, BusyInterval[]>> = {};

  const pickFirstFreeDayInCycle = (
    preferredOffsets: number[],
    durationMins: number,
    pref: TimePreference = 'any',
    minStartAfterMin = 0,
  ): {
    dayIdx: number;
    day: DayOfWeek;
    picked: { startMin: number; endMin: number; reason: string };
    offsetFromClass: number;
  } => {
    const allCycleOffsets = [1, 2, 3, 4, 5, 6, 0];
    const orderedOffsets = [
      ...preferredOffsets,
      ...allCycleOffsets.filter((o) => !preferredOffsets.includes(o)),
    ];

    for (const offset of orderedOffsets) {
      const idx = (classIdx + offset) % 7;
      if (usedDayIndices.has(idx)) continue;
      const day = DAYS_ORDER[idx];
      const cands = findDayCandidates({
        slots: activeSlots,
        day,
        durationMins,
        pref,
        minStartAfterMin: offset === 0 ? minStartAfterMin : 0,
        importance: offset <= 1 ? 'high' : 'medium',
        extraBusy: extraBusyByDay[day] ?? [],
      });
      if (cands.length > 0) {
        return {
          dayIdx: idx,
          day,
          picked: cands[0],
          offsetFromClass: offset,
        };
      }
    }

    // Last-resort scan across ALL days on full 24h without overlapping existing slots
    for (const offset of orderedOffsets) {
      const idx = (classIdx + offset) % 7;
      if (usedDayIndices.has(idx)) continue;
      const day = DAYS_ORDER[idx];
      const freeCands = findDayCandidates({
        slots: activeSlots,
        day,
        durationMins,
        pref: 'any',
        minStartAfterMin: 0,
        extraBusy: extraBusyByDay[day] ?? [],
        allowOvernight: true,
      });
      if (freeCands.length > 0) {
        return {
          dayIdx: idx,
          day,
          picked: freeCands[0],
          offsetFromClass: offset,
        };
      }
    }

    // Even if every day already had a recall session, pick the cleanest non-overlapping gap on the week
    for (const offset of orderedOffsets) {
      const idx = (classIdx + offset) % 7;
      const day = DAYS_ORDER[idx];
      const freeCands = findDayCandidates({
        slots: activeSlots,
        day,
        durationMins,
        pref: 'any',
        minStartAfterMin: 0,
        extraBusy: extraBusyByDay[day] ?? [],
        allowOvernight: true,
      });
      if (freeCands.length > 0) {
        return {
          dayIdx: idx,
          day,
          picked: freeCands[0],
          offsetFromClass: offset,
        };
      }
    }

    const fallbackOffset =
      orderedOffsets.find((o) => !usedDayIndices.has((classIdx + o) % 7)) ?? 0;
    const fallbackIdx = (classIdx + fallbackOffset) % 7;
    const fallbackDay = DAYS_ORDER[fallbackIdx];
    const defaultStart = fallbackOffset === 0 ? Math.min(21 * 60, Math.max(6 * 60, r1ReadyMin)) : 17 * 60;
    return {
      dayIdx: fallbackIdx,
      day: fallbackDay,
      picked: {
        startMin: defaultStart,
        endMin: Math.min(24 * 60, defaultStart + durationMins),
        reason: `${fallbackDay} · Tight week fallback`,
      },
      offsetFromClass: fallbackOffset,
    };
  };

  // Pass 1 (+0d): Same Day after class + travel buffer; if packed, spill to +1d morning
  let r1Idx = classIdx;
  let r1Day = DAYS_ORDER[r1Idx];
  let r1Cands = findDayCandidates({
    slots: activeSlots,
    day: r1Day,
    durationMins: r1Mins,
    pref: 'any',
    minStartAfterMin: r1ReadyMin,
    importance: 'high',
  });
  let r1Note =
    classSlot.mode === 'physical'
      ? `Same day · after ${formatDuration(afterCommuteMins)} commute`
      : 'Same day · right after class';

  if (r1Cands.length === 0) {
    r1Idx = (classIdx + 1) % 7;
    r1Day = DAYS_ORDER[r1Idx];
    r1Cands = findDayCandidates({
      slots: activeSlots,
      day: r1Day,
      durationMins: r1Mins,
      pref: 'morning',
      minStartAfterMin: 5 * 60 + 30,
      importance: 'high',
    });
    if (r1Cands.length === 0) {
      r1Cands = findDayCandidates({
        slots: activeSlots,
        day: r1Day,
        durationMins: r1Mins,
        pref: 'any',
        minStartAfterMin: 0,
        importance: 'high',
        allowOvernight: true,
      });
    }
    r1Note = 'Next morning · late return shift';
  }

  let r1Picked: { startMin: number; endMin: number; reason: string } | undefined = r1Cands[0];
  if (!r1Picked) {
    const anyDay = pickFirstFreeDayInCycle([1, 2, 3, 4, 5, 6, 0], r1Mins, 'any');
    r1Idx = anyDay.dayIdx;
    r1Day = anyDay.day;
    r1Picked = { ...anyDay.picked, reason: anyDay.picked.reason };
  }
  usedDayIndices.add(r1Idx);
  extraBusyByDay[r1Day] = [
    ...(extraBusyByDay[r1Day] ?? []),
    { startMin: r1Picked.startMin, endMin: r1Picked.endMin, kind: 'slot' },
  ];

  // Pass 2 (+1d): Next Day — strictly NO MERGE if Pass 1 spilled onto +1d; move to first open day in cycle (+2d, +3d...)
  const r2Res = pickFirstFreeDayInCycle([1, 2, 3, 5, 4, 6], r2Mins, 'any');
  usedDayIndices.add(r2Res.dayIdx);
  extraBusyByDay[r2Res.day] = [
    ...(extraBusyByDay[r2Res.day] ?? []),
    { startMin: r2Res.picked.startMin, endMin: r2Res.picked.endMin, kind: 'slot' },
  ];

  // Pass 3 (+4d): Mid-cycle recall — fourth day after class (+4d), or nearest free unmerged day
  const r3Res = pickFirstFreeDayInCycle([4, 3, 5, 2, 6, 1], r3Mins, 'any');
  usedDayIndices.add(r3Res.dayIdx);
  extraBusyByDay[r3Res.day] = [
    ...(extraBusyByDay[r3Res.day] ?? []),
    { startMin: r3Res.picked.startMin, endMin: r3Res.picked.endMin, kind: 'slot' },
  ];

  // Pass 4 (+6d): Final synthesis — sixth day after class (+6d), or nearest free unmerged day
  const r4Res = pickFirstFreeDayInCycle([6, 5, 4, 3, 2, 1], r4Mins, 'any');
  usedDayIndices.add(r4Res.dayIdx);

  const nowTs = Date.now();
  return {
    r1: {
      id: `r1-${nowTs}`,
      day: r1Day,
      startTime: minutesToHHMM(r1Picked.startMin),
      endTime: minutesToHHMM(r1Picked.endMin),
      durationMins: r1Mins,
      reason: `Fresh Spark · ${r1Note} (${formatTime12h(minutesToHHMM(r1Picked.startMin))})`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r1',
      note: r1Note,
    },
    r2: {
      id: `r2-${nowTs + 1}`,
      day: r2Res.day,
      startTime: minutesToHHMM(r2Res.picked.startMin),
      endTime: minutesToHHMM(r2Res.picked.endMin),
      durationMins: r2Mins,
      reason:
        r2Res.offsetFromClass === 1
          ? `24h Recall (+1d) · ${r2Res.picked.reason}`
          : `24h Recall (shifted +${r2Res.offsetFromClass}d · no overlap) · ${r2Res.picked.reason}`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r2',
    },
    r3: {
      id: `r3-${nowTs + 2}`,
      day: r3Res.day,
      startTime: minutesToHHMM(r3Res.picked.startMin),
      endTime: minutesToHHMM(r3Res.picked.endMin),
      durationMins: r3Mins,
      reason: `Fade Guard (+${r3Res.offsetFromClass}d) · ${r3Res.picked.reason}`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r3',
    },
    r4: {
      id: `r4-${nowTs + 3}`,
      day: r4Res.day,
      startTime: minutesToHHMM(r4Res.picked.startMin),
      endTime: minutesToHHMM(r4Res.picked.endMin),
      durationMins: r4Mins,
      reason: `Pre-Class Lock (+${r4Res.offsetFromClass}d) · ${r4Res.picked.reason}`,
      autoBlock: autoBlockDefault,
      revisionStage: 'r4',
    },
  };
}

export const suggestThreeStepRevisionLoop = (options: {
  classSlot: TimetableSlot;
  allSlots: TimetableSlot[];
  r1Mins: number;
  r2Mins: number;
  r3Mins: number;
  r4Mins?: number;
  autoBlockDefault: boolean;
  fridayWeekMode?: FridayWeekMode;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
}) => suggestRecallCadence({ ...options, r4Mins: options.r4Mins ?? 30 });

export interface SubjectWeeklyStudyStats {
  subject: SubjectId;
  selfStudyMins: number;
  selfStudyCount: number;
  classMins: number;
  plannedTotalMins: number;
  coveredUnits: number;
  totalUnits: number;
  activeTasksCount: number;
  pendingMissedCount: number;
  unreviewedPapersCount: number;
}

export interface SuggestedWeeklyTaskPlan {
  id: string;
  source: 'existing-task' | 'missed-item' | 'paper-review' | 'syllabus-unit' | 'general-drill';
  subject: SubjectId;
  title: string;
  subtitle: string;
  durationMins: number;
  importance: TaskImportance;
  deadlineISO?: string;
  unitId?: string;
  existingTaskId?: string;
  linkedMissedId?: string;
  linkedPaperId?: string;
  checklistTexts?: string[];
}

export interface WeeklyFocusSuggestionResult {
  recommendedSubject: SubjectId;
  activeSubject: SubjectId;
  reason: string;
  selfStudyRankings: SubjectWeeklyStudyStats[];
  suggestedTasks: SuggestedWeeklyTaskPlan[];
  primaryTask: SuggestedWeeklyTaskPlan;
}

const IMPORTANCE_WEIGHT: Record<TaskImportance, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export function suggestLeastSelfStudyFocus(options: {
  slots: TimetableSlot[];
  tasks: StudyTask[];
  missedItems: MissedLessonItem[];
  papers: PaperEntry[];
  unitCoveredMap: Record<string, boolean>;
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  preferredSubject?: SubjectId;
  now?: Date;
}): WeeklyFocusSuggestionResult {
  const {
    slots,
    tasks,
    missedItems,
    papers,
    unitCoveredMap,
    fridayAnchor,
    fridayOverrides,
    preferredSubject,
    now = new Date(),
  } = options;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const weekDays = getWeekDaysForOffset(0, now);
  const { allWeekSlots } = getActiveSlotsForWeek(slots, weekDays, resolver);

  const subjects: SubjectId[] = ['biology', 'physics', 'chemistry'];
  const statsList: SubjectWeeklyStudyStats[] = subjects.map((subj) => {
    const subjWeekSlots = allWeekSlots.filter((s) => s.subject === subj);
    const selfStudySlots = subjWeekSlots.filter((s) => s.category === 'self-study');
    const classSlots = subjWeekSlots.filter((s) => s.category === 'class');

    const selfStudyMins = selfStudySlots.reduce(
      (acc, s) => acc + getEffectiveDurationMinutes(s),
      0,
    );
    const classMins = classSlots.reduce(
      (acc, s) => acc + getEffectiveDurationMinutes(s),
      0,
    );

    const subjUnits = SYLLABUS_UNITS[subj];
    const coveredUnits = subjUnits.filter((u) => unitCoveredMap[u.id]).length;

    return {
      subject: subj,
      selfStudyMins,
      selfStudyCount: selfStudySlots.length,
      classMins,
      plannedTotalMins: selfStudyMins + classMins,
      coveredUnits,
      totalUnits: subjUnits.length,
      activeTasksCount: tasks.filter((t) => t.status === 'active' && t.subject === subj).length,
      pendingMissedCount: missedItems.filter(
        (m) => m.status === 'active' && !m.rescheduleLocked && m.subject === subj,
      ).length,
      unreviewedPapersCount: papers.filter(
        (p) => p.reviewStatus === 'needs-review' && p.subject === subj,
      ).length,
    };
  });

  // Sort strictly ascending by self-study minutes planned this week;
  // tie-break by pending backlog count, then lower syllabus % covered, then lower total class load.
  const selfStudyRankings = [...statsList].sort((a, b) => {
    if (a.selfStudyMins !== b.selfStudyMins) {
      return a.selfStudyMins - b.selfStudyMins;
    }
    const backlogA = a.activeTasksCount + a.pendingMissedCount + a.unreviewedPapersCount;
    const backlogB = b.activeTasksCount + b.pendingMissedCount + b.unreviewedPapersCount;
    if (backlogA !== backlogB) {
      return backlogB - backlogA;
    }
    const covA = a.totalUnits > 0 ? a.coveredUnits / a.totalUnits : 1;
    const covB = b.totalUnits > 0 ? b.coveredUnits / b.totalUnits : 1;
    if (covA !== covB) {
      return covA - covB;
    }
    return a.classMins - b.classMins;
  });

  const recommendedSubject = selfStudyRankings[0].subject;
  const activeSubject = preferredSubject ?? recommendedSubject;

  const activeStat =
    selfStudyRankings.find((s) => s.subject === activeSubject) ?? selfStudyRankings[0];
  const mostStudied = selfStudyRankings[selfStudyRankings.length - 1];
  const subjMeta = SUBJECT_META[activeSubject];

  let reason = '';
  if (activeSubject === recommendedSubject) {
    if (activeStat.selfStudyMins === 0 && mostStudied.selfStudyMins > 0) {
      reason = `${subjMeta.name} has 0m self-study planned this week vs ${SUBJECT_META[mostStudied.subject].name} (${formatDuration(mostStudied.selfStudyMins)}).`;
    } else if (activeStat.selfStudyMins < mostStudied.selfStudyMins) {
      reason = `${subjMeta.name} has the least weekly self-study (${formatDuration(activeStat.selfStudyMins)} vs ${SUBJECT_META[mostStudied.subject].name}: ${formatDuration(mostStudied.selfStudyMins)}).`;
    } else if (activeStat.selfStudyMins === 0) {
      reason = `No self-study blocks scheduled this week yet — ${subjMeta.name} stands out with ${activeStat.activeTasksCount + activeStat.pendingMissedCount + activeStat.unreviewedPapersCount} pending items / ${activeStat.totalUnits - activeStat.coveredUnits} uncovered units.`;
    } else {
      reason = `${subjMeta.name} matches your lightest self-study balance (${formatDuration(activeStat.selfStudyMins)} this week).`;
    }
  } else {
    reason = `${subjMeta.name} currently has ${formatDuration(activeStat.selfStudyMins)} self-study planned this week.`;
  }

  const suggestedTasks: SuggestedWeeklyTaskPlan[] = [];

  // 1. Existing active Planner tasks for the subject (needs-slot & due-soonest first)
  const subjActiveTasks = tasks
    .filter((t) => t.status === 'active' && t.subject === activeSubject)
    .sort((a, b) => {
      const aHasSlot = slots.some((s) => s.linkedTaskId === a.id);
      const bHasSlot = slots.some((s) => s.linkedTaskId === b.id);
      if (aHasSlot !== bHasSlot) return aHasSlot ? 1 : -1;
      if (a.deadlineISO && b.deadlineISO && a.deadlineISO !== b.deadlineISO) {
        return a.deadlineISO.localeCompare(b.deadlineISO);
      }
      if (a.deadlineISO && !b.deadlineISO) return -1;
      if (!a.deadlineISO && b.deadlineISO) return 1;
      const impDiff =
        IMPORTANCE_WEIGHT[a.importance ?? 'medium'] - IMPORTANCE_WEIGHT[b.importance ?? 'medium'];
      if (impDiff !== 0) return impDiff;
      return a.order - b.order;
    });

  for (const t of subjActiveTasks.slice(0, 3)) {
    const hasSlot = slots.some((s) => s.linkedTaskId === t.id);
    suggestedTasks.push({
      id: `wsug-task-${t.id}`,
      source: 'existing-task',
      subject: activeSubject,
      title: t.title,
      subtitle: hasSlot
        ? 'Active Planner task · Book an extra reinforcement session'
        : 'Active Planner task · Needs a Timetable self-study slot',
      durationMins: t.defaultSessionMins || 60,
      importance: t.importance ?? 'high',
      deadlineISO: t.deadlineISO,
      unitId: t.unitId,
      existingTaskId: t.id,
    });
  }

  // 2. Pending missed lesson/homework for the subject
  const subjMissed = missedItems
    .filter((m) => m.status === 'active' && !m.rescheduleLocked && m.subject === activeSubject)
    .sort((a, b) => {
      const impDiff = IMPORTANCE_WEIGHT[a.importance] - IMPORTANCE_WEIGHT[b.importance];
      if (impDiff !== 0) return impDiff;
      return (a.deadlineISO ?? '9999').localeCompare(b.deadlineISO ?? '9999');
    });

  for (const m of subjMissed.slice(0, 2)) {
    suggestedTasks.push({
      id: `wsug-missed-${m.id}`,
      source: 'missed-item',
      subject: activeSubject,
      title: `${m.category === 'recording' ? 'Catch Up Rec' : 'Finish HW'}: ${m.title}`,
      subtitle: 'Pending item from your Missed queue',
      durationMins: Math.max(15, m.estimatedMins || 60),
      importance: m.importance,
      deadlineISO: m.deadlineISO,
      unitId: m.unitId,
      linkedMissedId: m.id,
    });
  }

  // 3. Unreviewed past papers for the subject
  const subjPapers = papers.filter(
    (p) => p.reviewStatus === 'needs-review' && p.subject === activeSubject,
  );
  for (const p of subjPapers.slice(0, 2)) {
    suggestedTasks.push({
      id: `wsug-paper-${p.id}`,
      source: 'paper-review',
      subject: activeSubject,
      title: `Review Paper: ${p.paperName}`,
      subtitle: `Scored ${p.combinedPercent}% · Needs mistake review`,
      durationMins: 60,
      importance: p.combinedPercent < 65 ? 'urgent' : 'high',
      unitId: p.weakUnitIds?.[0],
      linkedPaperId: p.id,
      checklistTexts: [
        `Re-solve missed MCQ & Part II questions (${p.paperName})`,
        'Write key concept notes for weak syllabus points',
      ],
    });
  }

  // 4. Next uncovered syllabus units
  const uncoveredUnits = SYLLABUS_UNITS[activeSubject].filter((u) => !unitCoveredMap[u.id]);
  for (const u of uncoveredUnits.slice(0, 2)) {
    suggestedTasks.push({
      id: `wsug-unit-${u.id}`,
      source: 'syllabus-unit',
      subject: activeSubject,
      title: `Cover ${u.code}: ${u.title}`,
      subtitle: `Next uncovered ${subjMeta.name} syllabus unit (${activeStat.coveredUnits}/${activeStat.totalUnits} done)`,
      durationMins: 60,
      importance: 'high',
      unitId: u.id,
      checklistTexts: [
        `Summarize theory & core mechanisms for ${u.code}`,
        `Complete 20 timed MCQ & structured questions`,
      ],
    });
  }

  // 5. Fallback general timed drill
  suggestedTasks.push({
    id: `wsug-drill-${activeSubject}`,
    source: 'general-drill',
    subject: activeSubject,
    title: `${subjMeta.name} Timed Past Paper & Recall Drill`,
    subtitle: 'Focused weekly self-study boost for A/L exam readiness',
    durationMins: 60,
    importance: 'medium',
    checklistTexts: [
      `Timed 30-min ${subjMeta.name} MCQ / structured set`,
      'Check marking scheme & log weak topics',
    ],
  });

  return {
    recommendedSubject,
    activeSubject,
    reason,
    selfStudyRankings,
    suggestedTasks,
    primaryTask: suggestedTasks[0],
  };
}

export interface DayHeatmapCell {
  dateISO: string;
  day: DayOfWeek;
  busyHours: number;
  maxFreeGapMins: number;
  tone: 'green' | 'amber' | 'red';
}

export function getWeekConflictHeatmap(options: {
  slots: TimetableSlot[];
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  scanWeekOffset?: number;
  now?: Date;
}): DayHeatmapCell[] {
  const { slots, fridayAnchor, fridayOverrides, scanWeekOffset = 0, now = new Date() } = options;
  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';
  const todayISO = getTodayISO(now);
  const baseISO =
    scanWeekOffset > 0 ? addWeeksISO(getMondayISOForDate(todayISO), scanWeekOffset) : todayISO;

  const cells: DayHeatmapCell[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const dateISO = addDaysISO(baseISO, offset);
    const day = getDayOfWeek(parseISODateLocal(dateISO));
    const active = getActiveSlotsForExactDate(slots, dateISO, resolver);
    const prev = getActiveSlotsForExactDate(slots, addDaysISO(dateISO, -1), resolver);
    const busy = getDayBusyIntervals(active, day, [], prev);
    const busyMins = busy.reduce((acc, b) => acc + Math.max(0, b.endMin - b.startMin), 0);

    let cursor = 6 * 60;
    let maxFreeGapMins = 0;
    for (const b of busy) {
      if (b.startMin > cursor) {
        maxFreeGapMins = Math.max(maxFreeGapMins, b.startMin - cursor);
      }
      cursor = Math.max(cursor, b.endMin);
    }
    if (23 * 60 + 30 > cursor) {
      maxFreeGapMins = Math.max(maxFreeGapMins, 23 * 60 + 30 - cursor);
    }

    const tone: DayHeatmapCell['tone'] =
      busyMins >= 10 * 60 || maxFreeGapMins < 60
        ? 'red'
        : busyMins >= 6 * 60 || maxFreeGapMins < 120
          ? 'amber'
          : 'green';

    cells.push({
      dateISO,
      day,
      busyHours: Number((busyMins / 60).toFixed(1)),
      maxFreeGapMins,
      tone,
    });
  }
  return cells;
}

export interface SchedulePreflightResult {
  hasConflict: boolean;
  conflictDetail?: string;
  loadWarning?: string;
  deadlineSummary?: string;
  prereqWarning?: string;
}

export function evaluateSchedulePreflight(params: {
  slots: TimetableSlot[];
  day: DayOfWeek;
  dateISO?: string;
  startTime: string;
  endTime: string;
  excludeSlotId?: string;
  deadlineISO?: string;
  deepSessionsThisWeekCount?: number;
  unfinishedPrereqTitles?: string[];
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
}): SchedulePreflightResult {
  const {
    slots,
    day,
    dateISO,
    startTime,
    endTime,
    excludeSlotId,
    deadlineISO,
    unfinishedPrereqTitles = [],
    fridayAnchor,
    fridayOverrides,
  } = params;

  const resolver: FridayWeekResolver = fridayAnchor
    ? { anchor: fridayAnchor, overrides: fridayOverrides }
    : 'bio-week';

  const targetDate = dateISO ?? getTodayISO();
  const activeDaySlots = (
    dateISO
      ? getActiveSlotsForExactDate(slots, dateISO, resolver)
      : slots.filter((s) => !s.isUnscheduled && s.day === day)
  ).filter((s) => s.id !== excludeSlotId);

  const busy = getDayBusyIntervals(activeDaySlots, day);
  const startMin = toMinutes(startTime);
  const endMin = Math.min(1440, toExtendedEndMinutes(startTime, endTime));
  const hit = busy.find((b) => startMin < b.endMin && endMin > b.startMin);
  const hitSlot = hit?.slotId ? slots.find((s) => s.id === hit.slotId) : undefined;

  const conflictDetail = hit
    ? hitSlot
      ? `Overlaps ${hitSlot.title} (${formatTime12h(hitSlot.startTime)}–${formatTime12h(hitSlot.endTime)})`
      : `Overlaps booked buffer (${formatTime12h(minutesToHHMM(hit.startMin))}–${formatTime12h(minutesToHHMM(hit.endMin))})`
    : undefined;

  const selfStudyCountThisWeek = slots.filter(
    (s) => !s.isUnscheduled && s.category === 'self-study' && !s.isCompleted,
  ).length;
  const loadWarning =
    selfStudyCountThisWeek >= 4
      ? `${selfStudyCountThisWeek + 1}th active study session this week`
      : undefined;

  let deadlineSummary: string | undefined;
  if (deadlineISO) {
    const diff = diffDaysISO(targetDate, deadlineISO);
    if (diff > 0) deadlineSummary = `${diff}d before deadline`;
    else if (diff === 0) deadlineSummary = 'On deadline day';
    else deadlineSummary = `${Math.abs(diff)}d after deadline`;
  }

  const prereqWarning =
    unfinishedPrereqTitles.length > 0
      ? `Prereq "${unfinishedPrereqTitles[0]}" not done yet`
      : undefined;

  return {
    hasConflict: Boolean(conflictDetail),
    conflictDetail,
    loadWarning,
    deadlineSummary,
    prereqWarning,
  };
}

export interface WeekRebalanceProposalItem {
  slotId: string;
  title: string;
  subject: SubjectId;
  oldDay: DayOfWeek;
  oldTimeLabel: string;
  newDay: DayOfWeek;
  newDateISO?: string;
  newStartTime: string;
  newEndTime: string;
  durationMins: number;
}

export function suggestWeekRebalancePlan(options: {
  slots: TimetableSlot[];
  fridayAnchor?: FridayAnchor;
  fridayOverrides?: FridayWeekOverrides;
  now?: Date;
}): WeekRebalanceProposalItem[] {
  const { slots, fridayAnchor, fridayOverrides, now = new Date() } = options;

  // Fixed anchor slots (classes, school, completed sessions) stay locked
  const lockedSlots = slots.filter(
    (s) => !s.isUnscheduled && (s.category === 'class' || s.isCompleted || s.rescheduleLocked),
  );
  const movableSlots = slots
    .filter(
      (s) =>
        !s.isUnscheduled &&
        s.category === 'self-study' &&
        !s.isCompleted &&
        !s.rescheduleLocked,
    )
    .sort((a, b) => (a.deadlineISO ?? '9999').localeCompare(b.deadlineISO ?? '9999'));

  if (movableSlots.length === 0) return [];

  const simulatedSlots: TimetableSlot[] = [...lockedSlots];
  const proposals: WeekRebalanceProposalItem[] = [];

  for (const s of movableSlots) {
    const dur = Math.max(15, getEffectiveDurationMinutes(s) || 60);
    const cands = suggestSlotsForTask({
      slots: simulatedSlots,
      subject: s.subject,
      durationMins: dur,
      timePreference: 'any',
      autoBlockDefault: s.autoBlock,
      fridayAnchor,
      fridayOverrides,
      deadlineISO: s.deadlineISO,
      importance: s.importance ?? 'medium',
      now,
      allowOvernight: s.allowOvernight,
    });
    const best = cands[0];
    if (!best) {
      simulatedSlots.push(s);
      continue;
    }

    const updatedSlot: TimetableSlot = {
      ...s,
      day: best.day,
      specificDateISO: s.specificDateISO ? best.dateISO : undefined,
      startTime: best.startTime,
      endTime: best.endTime,
    };
    simulatedSlots.push(updatedSlot);

    if (
      best.day !== s.day ||
      best.startTime !== s.startTime ||
      (s.specificDateISO && best.dateISO !== s.specificDateISO)
    ) {
      proposals.push({
        slotId: s.id,
        title: s.title,
        subject: s.subject,
        oldDay: s.day,
        oldTimeLabel: `${formatTime12h(s.startTime)}–${formatTime12h(s.endTime)}`,
        newDay: best.day,
        newDateISO: s.specificDateISO ? best.dateISO : undefined,
        newStartTime: best.startTime,
        newEndTime: best.endTime,
        durationMins: dur,
      });
    }
  }

  return proposals;
}


