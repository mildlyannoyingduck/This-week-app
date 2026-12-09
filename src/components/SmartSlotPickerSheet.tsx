import { CalendarClock, Clock, RefreshCw, Sparkles, X } from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { SUBJECT_META, SUGGEST_SESSION_CHIPS } from '../data/previewData';
import {
  FridayAnchor,
  FridayWeekOverrides,
  SlotSuggestion,
  SubjectId,
  TaskImportance,
  TimePreference,
  TimetableSlot,
} from '../types';
import {
  addDaysISO,
  formatDeadlineRelative,
  formatShortDateISO,
  getDayOfWeek,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import { computeProgressiveSelfStudyXp } from '../utils/progressionEngine';
import {
  getDayBusyIntervals,
  isSlotActiveOnDate,
  minutesToHHMM,
  resolveFridayModeForWeek,
  suggestMultiDaySeriesSlots,
  suggestSlotsForTask,
} from '../utils/schedulerEngine';
import { formatDuration, formatTime12h, getDurationMinutes, toMinutes } from '../utils/timeUtils';
import { CrystalSheet, LiquidSegmentedControl, LiquidSwitch } from './FluidControls';
import { GlassTimePicker } from './GlassTimePicker';

export interface SmartSlotPickerPayload {
  title: string;
  subject: SubjectId;
  durationMins: number;
  deadlineISO?: string;
  importance?: TaskImportance;
  autoBlockDefault?: boolean;
  badgeLabel?: string;
  subtitleNote?: string;
  initialMode?: 'auto' | 'manual';
  seriesDayIndex?: number;
  targetSessionId?: string;
  batchDayIndices?: number[];
  sessionDurationsByDay?: Record<number, number>;
  sessionNamesByDay?: Record<number, string>;
  allowSessionCount?: boolean;
  defaultSessionCount?: number;
}

interface SmartSlotPickerSheetProps {
  open: boolean;
  target: SmartSlotPickerPayload | null;
  slots: TimetableSlot[];
  fridayAnchor: FridayAnchor;
  fridayOverrides: FridayWeekOverrides;
  onConfirmSlot: (suggestion: SlotSuggestion) => void;
  onConfirmBatchSlots?: (suggestions: SlotSuggestion[]) => void;
  onClose: () => void;
}

export const SmartSlotPickerSheet = memo(function SmartSlotPickerSheet({
  open,
  target,
  slots,
  fridayAnchor,
  fridayOverrides,
  onConfirmSlot,
  onConfirmBatchSlots,
  onClose,
}: SmartSlotPickerSheetProps) {
  const todayISO = getTodayISO();
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');
  const [durMins, setDurMins] = useState<number>(60);
  const [timePref, setTimePref] = useState<TimePreference>('any');
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [pickedIdx, setPickedIdx] = useState<number>(0);
  const [scanSpin, setScanSpin] = useState<number>(0);
  const [sessionCount, setSessionCount] = useState<number>(1);

  // Manual controls
  const [manualDateISO, setManualDateISO] = useState<string>(todayISO);
  const [manualStart, setManualStart] = useState<string>('18:00');
  const [manualEnd, setManualEnd] = useState<string>('19:00');
  const [manualAutoBlock, setManualAutoBlock] = useState<boolean>(true);
  const [clockTarget, setClockTarget] = useState<'start' | 'end' | null>(null);

  useEffect(() => {
    if (!open || !target) return;
    const clampedDur = Math.max(15, target.durationMins || 60);
    const startMode = target.initialMode ?? 'auto';
    const initCount = Math.max(
      1,
      Math.min(14, target.batchDayIndices?.length ?? target.defaultSessionCount ?? 1),
    );
    setDurMins(clampedDur);
    setMode(startMode);
    setTimePref('any');
    setWeekOffset(0);
    setPickedIdx(0);
    setScanSpin(0);
    setSessionCount(initCount);
    const defaultDate = startMode === 'manual' ? todayISO : addDaysISO(todayISO, 1);
    setManualDateISO(defaultDate);
    setManualStart('18:00');
    setManualEnd(minutesToHHMM(Math.min(1410, toMinutes('18:00') + clampedDur)));
    setManualAutoBlock(target.autoBlockDefault ?? true);
  }, [open, target, todayISO]);

  const suggestions = useMemo(() => {
    if (!open || !target) return [];
    const targetDays = getWeekDaysForOffset(weekOffset, new Date());
    const fridayMode = resolveFridayModeForWeek(
      targetDays[0]?.dateISO ?? todayISO,
      fridayAnchor,
      fridayOverrides,
    );
    const list = suggestSlotsForTask({
      slots,
      subject: target.subject,
      durationMins: durMins,
      timePreference: timePref,
      autoBlockDefault: target.autoBlockDefault ?? true,
      fridayWeekMode: fridayMode,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset: weekOffset,
      deadlineISO: target.deadlineISO,
      importance: target.importance,
    });
    if (scanSpin === 0 || list.length <= 1) return list;
    const shift = scanSpin % list.length;
    return [...list.slice(shift), ...list.slice(0, shift)];
  }, [
    open,
    target,
    weekOffset,
    todayISO,
    fridayAnchor,
    fridayOverrides,
    slots,
    durMins,
    timePref,
    scanSpin,
  ]);

  const canAdjustSessions = Boolean(
    onConfirmBatchSlots &&
      (target?.allowSessionCount ||
        (target?.batchDayIndices && target.batchDayIndices.length > 0)),
  );

  const isBatchAutoMode = Boolean(sessionCount > 1 && onConfirmBatchSlots);

  const effectiveBatchDayIndices = useMemo(() => {
    if (sessionCount <= 1) return undefined;
    const seed = target?.batchDayIndices ? [...target.batchDayIndices] : [];
    if (seed.length >= sessionCount) return seed.slice(0, sessionCount);
    const used = new Set(seed);
    let nextIdx = seed.length > 0 ? Math.max(...seed) + 1 : 1;
    while (seed.length < sessionCount) {
      while (used.has(nextIdx)) nextIdx += 1;
      used.add(nextIdx);
      seed.push(nextIdx);
      nextIdx += 1;
    }
    return seed;
  }, [sessionCount, target?.batchDayIndices]);

  const batchSuggestions = useMemo(() => {
    if (!open || !target || !isBatchAutoMode || !effectiveBatchDayIndices) return [];
    const targetDays = getWeekDaysForOffset(weekOffset, new Date());
    const fridayMode = resolveFridayModeForWeek(
      targetDays[0]?.dateISO ?? todayISO,
      fridayAnchor,
      fridayOverrides,
    );
    return suggestMultiDaySeriesSlots({
      slots,
      subject: target.subject,
      dayCount: effectiveBatchDayIndices.length,
      dayIndices: effectiveBatchDayIndices,
      durationMins: durMins,
      sessionDurationsByDay: target.sessionDurationsByDay,
      sessionNamesByDay: target.sessionNamesByDay,
      timePreference: timePref,
      autoBlockDefault: target.autoBlockDefault ?? true,
      fridayWeekMode: fridayMode,
      fridayAnchor,
      fridayOverrides,
      scanWeekOffset: weekOffset,
      deadlineISO: target.deadlineISO,
      importance: target.importance,
    });
  }, [
    open,
    target,
    isBatchAutoMode,
    effectiveBatchDayIndices,
    weekOffset,
    todayISO,
    fridayAnchor,
    fridayOverrides,
    slots,
    durMins,
    timePref,
  ]);

  const manualConflictLabels = useMemo(() => {
    if (!open || mode !== 'manual' || !manualDateISO) return [];
    const sMin = toMinutes(manualStart);
    const eMin = toMinutes(manualEnd);
    if (eMin <= sMin) return [];
    const targetDay = getDayOfWeek(parseISODateLocal(manualDateISO));
    const resolver = { anchor: fridayAnchor, overrides: fridayOverrides };
    const daySlots = slots.filter((s) => {
      const sDay = s.specificDateISO ? getDayOfWeek(parseISODateLocal(s.specificDateISO)) : s.day;
      return sDay === targetDay && isSlotActiveOnDate(s, resolver, manualDateISO);
    });
    const busy = getDayBusyIntervals(daySlots, targetDay);
    return busy
      .filter((b) => b.startMin < eMin && b.endMin > sMin)
      .map((b) => {
        const matched = b.slotId ? daySlots.find((s) => s.id === b.slotId) : undefined;
        const name =
          b.kind === 'transit'
            ? matched
              ? `Travel (${matched.title})`
              : 'Travel buffer'
            : matched?.title ?? 'Busy slot';
        return `${name} (${formatTime12h(minutesToHHMM(b.startMin))}–${formatTime12h(minutesToHHMM(b.endMin))})`;
      });
  }, [open, mode, manualDateISO, manualStart, manualEnd, slots, fridayAnchor, fridayOverrides]);

  if (!target) return null;
  const subj = SUBJECT_META[target.subject];
  const selectedSug = suggestions[pickedIdx] ?? suggestions[0] ?? null;
  const effectiveSeriesDayIndex = target.seriesDayIndex ?? effectiveBatchDayIndices?.[0];

  const manualDur = getDurationMinutes(manualStart, manualEnd);
  const manualValid = manualDur > 0 && Boolean(manualDateISO);

  const handleConfirmManual = () => {
    if (!manualValid) return;
    const dObj = parseISODateLocal(manualDateISO);
    const sug: SlotSuggestion = {
      id: `manual-${Date.now()}`,
      day: getDayOfWeek(dObj),
      dateISO: manualDateISO,
      startTime: manualStart,
      endTime: manualEnd,
      durationMins: manualDur,
      reason: target.subtitleNote ?? 'Scheduled manually',
      autoBlock: manualAutoBlock,
      seriesDayIndex: effectiveSeriesDayIndex,
      targetSessionId: target.targetSessionId,
    };
    haptics.success();
    onConfirmSlot(sug);
  };

  return (
    <CrystalSheet
      open={open}
      onClose={onClose}
      zIndexClass="z-[85]"
      maxWidthClass="max-w-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-semibold ${subj.text}`}>
            {target.badgeLabel ?? `${subj.name} · Slot Finder`}
          </p>
          <h2 className="mt-0.5 truncate text-lg font-semibold text-[#07142B] dark:text-white">
            {target.title}
          </h2>
          {target.deadlineISO && (
            <p className="mt-0.5 text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
              Deadline: {formatShortDateISO(target.deadlineISO)} ({formatDeadlineRelative(target.deadlineISO, todayISO)})
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close slot picker"
          className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Mode Switcher: Auto-Fit vs Manual */}
      <LiquidSegmentedControl
        options={[
          { id: 'auto', label: 'Auto-Fit Gaps' },
          { id: 'manual', label: 'Pick Date & Time' },
        ]}
        value={mode}
        onChange={(val) => setMode(val)}
        size="md"
        className="mt-3"
      />

      {mode === 'auto' ? (
        <div className="mt-3 space-y-3">
          {/* Duration selector */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                Session length
              </p>
              <span className="tabular-nums text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                +{computeProgressiveSelfStudyXp(durMins)} XP
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {SUGGEST_SESSION_CHIPS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setDurMins(mins);
                    setPickedIdx(0);
                  }}
                  className={`min-h-[32px] rounded-full px-3 text-[11px] font-semibold transition-colors ${
                    durMins === mins
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                      : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100/85'
                  }`}
                >
                  {formatDuration(mins)}
                </button>
              ))}
            </div>
          </div>

          {/* Time Preference + Week Offset */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'any', label: 'Any' },
                  { id: 'morning', label: 'Morning' },
                  { id: 'afternoon', label: 'Afternoon' },
                  { id: 'night', label: 'Night' },
                ] as const
              ).map((pref) => (
                <button
                  key={pref.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setTimePref(pref.id);
                    setPickedIdx(0);
                  }}
                  className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold ${
                    timePref === pref.id
                      ? 'bg-cyan-500/25 text-blue-800 ring-1 ring-blue-500/50 dark:text-cyan-200 dark:ring-cyan-300/60'
                      : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-200/75'
                  }`}
                >
                  {pref.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {[0, 1].map((wOff) => (
                <button
                  key={wOff}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    setWeekOffset(wOff);
                    setPickedIdx(0);
                  }}
                  className={`min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold ${
                    weekOffset === wOff
                      ? 'bg-blue-600 text-white dark:bg-blue-500'
                      : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-200/75'
                  }`}
                >
                  {wOff === 0 ? 'This Week' : 'Next Week'}
                </button>
              ))}
            </div>
          </div>

          {/* Days / Slots / Sessions Selector */}
          {canAdjustSessions && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-[#0B234A]/70 dark:text-sky-200/75">
                  Days / Slots / Sessions
                </p>
                <span className="tabular-nums text-[11px] font-bold text-blue-700 dark:text-cyan-300">
                  {sessionCount} {sessionCount === 1 ? 'session (single slot)' : 'sessions'}
                </span>
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <div className="ios-glass-control grid flex-1 grid-cols-5 gap-1 rounded-full p-1">
                  {[1, 2, 3, 4, 5].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setSessionCount(cnt);
                        setPickedIdx(0);
                      }}
                      className={`tabular-nums min-h-[30px] rounded-full text-[11px] font-semibold transition-colors ${
                        sessionCount === cnt
                          ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                          : 'text-[#0B234A]/80 dark:text-sky-100/85'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
                <div className="ios-glass-control flex items-center gap-0.5 rounded-full p-1">
                  <button
                    type="button"
                    disabled={sessionCount <= 1}
                    onClick={() => {
                      haptics.tick();
                      setSessionCount((c) => Math.max(1, c - 1));
                    }}
                    aria-label="Decrease sessions"
                    className="inline-flex h-[30px] w-7 items-center justify-center rounded-full text-xs font-bold disabled:opacity-35"
                  >
                    -
                  </button>
                  <span className="tabular-nums min-w-[20px] text-center text-[11px] font-bold">
                    {sessionCount}
                  </span>
                  <button
                    type="button"
                    disabled={sessionCount >= 14}
                    onClick={() => {
                      haptics.tick();
                      setSessionCount((c) => Math.min(14, c + 1));
                    }}
                    aria-label="Increase sessions"
                    className="inline-flex h-[30px] w-7 items-center justify-center rounded-full text-xs font-bold disabled:opacity-35"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Suggested Windows List (Single Day OR Multi-Day Series Batch) */}
          {isBatchAutoMode ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                  Matched {sessionCount}-Session Schedule
                </p>
                <span className="tabular-nums text-[11px] font-semibold text-blue-700 dark:text-cyan-300">
                  {batchSuggestions.length} matched
                </span>
              </div>

              {batchSuggestions.length === 0 ? (
                <div className="ios-glass-control rounded-[20px] p-4 text-center text-xs text-[#0B234A]/75 dark:text-sky-200/80">
                  No open {formatDuration(durMins)} gaps found across the next 2 weeks. Try a shorter duration or Pick Date &amp; Time.
                </div>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                  {batchSuggestions.map((sug, idx) => {
                    const dayNum = sug.seriesDayIndex ?? idx + 1;
                    const sessionHeading = sug.sessionTitle
                      ? `S${dayNum} · ${sug.sessionTitle}`
                      : `S${dayNum}`;
                    return (
                      <div
                        key={sug.id}
                        className="ios-glass-control flex items-center justify-between gap-3 rounded-[18px] px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="tabular-nums truncate text-xs font-bold text-[#07142B] dark:text-white">
                            {sessionHeading} · {sug.day} {sug.dateISO ? formatShortDateISO(sug.dateISO) : ''}
                          </p>
                          <p className="tabular-nums text-[11px] font-semibold text-blue-700 dark:text-cyan-200">
                            {formatTime12h(sug.startTime)} – {formatTime12h(sug.endTime)} ({formatDuration(sug.durationMins)})
                          </p>
                        </div>
                        <span className="shrink-0 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Free Gap
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                disabled={batchSuggestions.length === 0}
                onClick={() => {
                  if (batchSuggestions.length === 0 || !onConfirmBatchSlots) return;
                  haptics.success();
                  onConfirmBatchSlots(batchSuggestions);
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>Schedule All {batchSuggestions.length} Sessions</span>
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#07142B] dark:text-white">
                    {effectiveSeriesDayIndex ? `Best Open Windows · S${effectiveSeriesDayIndex}` : 'Best Open Windows'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setScanSpin((c) => c + 1);
                      setPickedIdx(0);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-cyan-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Shuffle options</span>
                  </button>
                </div>

                {suggestions.length === 0 ? (
                  <div className="ios-glass-control rounded-[20px] p-4 text-center text-xs text-[#0B234A]/75 dark:text-sky-200/80">
                    No clean {formatDuration(durMins)} gap found in this week. Try shorter duration or Pick Date &amp; Time.
                  </div>
                ) : (
                  suggestions.slice(0, 4).map((sug, idx) => {
                    const isSelected = idx === pickedIdx;
                    return (
                      <button
                        key={sug.id}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setPickedIdx(idx);
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-[20px] border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-blue-500 bg-blue-500/15 dark:border-cyan-300 dark:bg-cyan-400/15'
                            : 'ios-glass-control border-transparent'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#07142B] dark:text-white">
                            {sug.day} · {sug.dateISO ? formatShortDateISO(sug.dateISO) : 'This week'}
                          </p>
                          <p className="tabular-nums mt-0.5 text-[11px] font-semibold text-blue-700 dark:text-cyan-200">
                            {formatTime12h(sug.startTime)} – {formatTime12h(sug.endTime)} ({formatDuration(sug.durationMins)})
                          </p>
                          <p className="mt-0.5 truncate text-[10.5px] text-[#0B234A]/70 dark:text-sky-200/75">
                            {sug.reason}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            isSelected
                              ? 'bg-blue-600 text-white dark:bg-cyan-400 dark:text-[#04143B]'
                              : 'bg-blue-500/12 text-blue-700 dark:text-sky-200'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Pick'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <button
                type="button"
                disabled={!selectedSug}
                onClick={() => {
                  if (!selectedSug) return;
                  haptics.success();
                  onConfirmSlot({
                    ...selectedSug,
                    seriesDayIndex: effectiveSeriesDayIndex,
                    targetSessionId: target.targetSessionId,
                  });
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
              >
                <Sparkles className="h-4 w-4" />
                <span>
                  {effectiveSeriesDayIndex
                    ? `Confirm & Schedule S${effectiveSeriesDayIndex}`
                    : 'Confirm & Schedule Session'}
                </span>
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#07142B] dark:text-white">
              Target Date
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="date"
                value={manualDateISO}
                onChange={(e) => setManualDateISO(e.target.value)}
                className="ios-glass-control min-h-[42px] flex-1 rounded-full px-4 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
              />
              {[0, 1, 2].map((dOff) => {
                const iso = addDaysISO(todayISO, dOff);
                return (
                  <button
                    key={dOff}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setManualDateISO(iso);
                    }}
                    className={`min-h-[38px] rounded-full px-3 text-[11px] font-semibold ${
                      manualDateISO === iso
                        ? 'bg-blue-600 text-white dark:bg-blue-500'
                        : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                    }`}
                  >
                    {dOff === 0 ? 'Today' : dOff === 1 ? 'Tmrw' : formatShortDateISO(iso)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setClockTarget('start')}
              className="ios-glass-control flex min-h-[54px] flex-col justify-center rounded-[20px] px-3.5 text-left"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                <Clock className="h-3 w-3" /> Start Time
              </span>
              <span className="tabular-nums text-sm font-bold text-[#07142B] dark:text-white">
                {formatTime12h(manualStart)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setClockTarget('end')}
              className="ios-glass-control flex min-h-[54px] flex-col justify-center rounded-[20px] px-3.5 text-left"
            >
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                <CalendarClock className="h-3 w-3" /> End Time
              </span>
              <span className="tabular-nums text-sm font-bold text-[#07142B] dark:text-white">
                {formatTime12h(manualEnd)}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SUGGEST_SESSION_CHIPS.map((mins) => {
              const active = manualDur === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    const nextEnd = Math.min(1425, toMinutes(manualStart) + mins);
                    setManualEnd(minutesToHHMM(nextEnd));
                  }}
                  className={`tabular-nums min-h-[32px] rounded-full px-3 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                      : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100/85'
                  }`}
                >
                  {formatDuration(mins)}
                </button>
              );
            })}
          </div>

          {manualValid && (
            <div
              className={`rounded-[18px] px-3.5 py-2 text-[11px] font-medium ${
                manualConflictLabels.length > 0
                  ? 'border border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200'
                  : 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {manualConflictLabels.length > 0
                ? `Overlaps: ${manualConflictLabels.slice(0, 2).join(', ')}`
                : 'Clean open window · No timetable overlaps'}
            </div>
          )}

          <div className="ios-glass-control flex items-center justify-between rounded-[20px] px-4 py-2.5">
            <span className="text-xs font-semibold text-[#07142B] dark:text-white">
              Enforce Focus Blocker during slot
            </span>
            <LiquidSwitch
              checked={manualAutoBlock}
              onToggle={() => setManualAutoBlock((v) => !v)}
              ariaLabel="Toggle blocker for scheduled slot"
            />
          </div>

          <button
            type="button"
            disabled={!manualValid}
            onClick={handleConfirmManual}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 text-sm font-semibold text-white shadow-md transition-transform active:scale-[0.98] disabled:opacity-45 dark:bg-blue-500"
          >
            <span>
              {manualValid
                ? `Schedule (${formatDuration(manualDur)} · +${computeProgressiveSelfStudyXp(manualDur)} XP)`
                : 'Schedule (Invalid range)'}
            </span>
          </button>

          {clockTarget && (
            <GlassTimePicker
              open={true}
              label={clockTarget === 'start' ? 'Pick Start Time' : 'Pick End Time'}
              value={clockTarget === 'start' ? manualStart : manualEnd}
              onChange={(val) => {
                if (clockTarget === 'start') {
                  setManualStart(val);
                  const nextEnd = Math.min(1425, toMinutes(val) + durMins);
                  setManualEnd(minutesToHHMM(nextEnd));
                } else {
                  setManualEnd(val);
                }
              }}
              onClose={() => setClockTarget(null)}
            />
          )}
        </div>
      )}
    </CrystalSheet>
  );
});
