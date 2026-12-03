import {
  ArrowLeft,
  Award,
  BookCheck,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  IMPORTANCE_META,
  SUBJECT_META,
  SYLLABUS_UNITS,
  findSyllabusUnit,
} from '../data/previewData';
import {
  MissedLessonItem,
  StudyTask,
  SubjectId,
  TaskImportance,
  TimetableSlot,
} from '../types';
import { addDaysISO, formatDeadlineRelative, formatShortDateISO } from '../utils/dateUtils';
import { haptics } from '../utils/haptics';
import {
  CRYSTAL_VALUES,
  XP_VALUES,
  computeSlotReward,
  computeTaskReward,
} from '../utils/progressionEngine';
import { formatDuration, formatTime12h } from '../utils/timeUtils';
import { SubjectCrystalIcon } from './CrystalIcons';
import { LiquidAccordion, LiquidSegmentedControl } from './FluidControls';

export type LinkedSlotStatus = 'completed' | 'partial' | 'overdue' | 'upcoming';

export interface LinkedSlotTimelineEntry {
  slot: TimetableSlot;
  dateISO: string;
  durationMins: number;
  loggedMins: number;
  status: LinkedSlotStatus;
  isUpNext: boolean;
}

export interface UnitPlanOverlayStats {
  timeline: LinkedSlotTimelineEntry[];
  completedCount: number;
  incompleteCount: number;
  overdueCount: number;
  upcomingCount: number;
  loggedMinutes: number;
  scheduledMinutes: number;
}

interface UnitPlanOverlayProps {
  task: StudyTask | null;
  stats: UnitPlanOverlayStats | null;
  missedItems: MissedLessonItem[];
  todayISO: string;
  unitCoveredMap: Record<string, boolean>;
  alreadySlotRewarded: boolean;
  rushActive?: boolean;
  onClose: () => void;
  onUpdateTask: (task: StudyTask) => void;
  onDeleteTask: (taskId: string) => void;
  onSuggestSlot: (task: StudyTask, seriesDayIndex?: number) => void;
  onManualSlot?: (task: StudyTask, seriesDayIndex?: number) => void;
  onSuggestAllOpenDays?: (task: StudyTask, openDayIndices: number[]) => void;
  onToggleLinkedSlotComplete: (slot: TimetableSlot) => void;
  onOpenPartialModal: (slot: TimetableSlot, currentLoggedMins: number) => void;
  onDeleteLinkedSlot: (slotId: string) => void;
  onToggleUnitCovered: (unitId: string) => void;
  onOpenFocusRush?: () => void;
}

const SUBJECT_STAGE_THEME: Record<
  SubjectId,
  {
    orbA: string;
    orbB: string;
    ringGrad: [string, string, string];
    cometHex: string;
    ctaGrad: string;
    accentText: string;
    glowBorder: string;
    quote: string;
  }
> = {
  biology: {
    orbA: 'radial-gradient(circle, rgba(16,185,129,0.36) 0%, rgba(34,211,238,0.12) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(52,211,153,0.28) 0%, rgba(6,182,212,0.10) 52%, transparent 76%)',
    ringGrad: ['#10B981', '#34D399', '#22D3EE'],
    cometHex: '#6EE7B7',
    ctaGrad: 'from-emerald-600 via-teal-600 to-cyan-500 shadow-emerald-600/30',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    glowBorder: 'border-emerald-400/55 dark:border-emerald-400/40',
    quote: 'One focused day at a time locks in lasting Biology mastery.',
  },
  chemistry: {
    orbA: 'radial-gradient(circle, rgba(2,132,199,0.40) 0%, rgba(34,211,238,0.15) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(14,165,233,0.30) 0%, rgba(16,185,129,0.10) 52%, transparent 76%)',
    ringGrad: ['#0284C7', '#0EA5E9', '#22D3EE'],
    cometHex: '#67E8F9',
    ctaGrad: 'from-sky-600 via-cyan-600 to-teal-500 shadow-sky-600/30',
    accentText: 'text-sky-700 dark:text-cyan-300',
    glowBorder: 'border-sky-400/55 dark:border-cyan-400/40',
    quote: 'Sharp daily reps turn tough equations into automatic marks.',
  },
  physics: {
    orbA: 'radial-gradient(circle, rgba(245,158,11,0.38) 0%, rgba(249,115,22,0.14) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(251,146,60,0.28) 0%, rgba(251,191,36,0.12) 52%, transparent 76%)',
    ringGrad: ['#EA580C', '#F59E0B', '#FBBF24'],
    cometHex: '#FDE68A',
    ctaGrad: 'from-amber-500 via-orange-500 to-amber-600 shadow-amber-500/30',
    accentText: 'text-amber-700 dark:text-amber-300',
    glowBorder: 'border-amber-400/55 dark:border-amber-400/40',
    quote: 'Solve first principles step by step—speed follows clarity.',
  },
  other: {
    orbA: 'radial-gradient(circle, rgba(139,92,246,0.38) 0%, rgba(168,85,247,0.14) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(167,139,250,0.28) 0%, rgba(56,189,248,0.12) 52%, transparent 76%)',
    ringGrad: ['#7C3AED', '#8B5CF6', '#C084FC'],
    cometHex: '#DDD6FE',
    ctaGrad: 'from-violet-600 via-purple-600 to-fuchsia-500 shadow-violet-600/30',
    accentText: 'text-violet-700 dark:text-violet-300',
    glowBorder: 'border-violet-400/55 dark:border-violet-400/40',
    quote: 'Every focused session sharpens momentum across your week.',
  },
};

function getSeriesTypeLabel(task: StudyTask): string {
  if (task.kind === 'homework') {
    return task.sourceClassTitle ? `Homework · ${task.sourceClassTitle}` : 'Homework';
  }
  if (task.kind === 'missed') return 'Missed Work';
  if (task.kind === 'paper-review') return 'Paper Review';
  if (task.kind === 'revision-loop') return 'Recall Cadence';
  return 'Unit Covering';
}

export const UnitPlanOverlay = memo(function UnitPlanOverlay({
  task,
  stats,
  missedItems,
  todayISO,
  unitCoveredMap,
  alreadySlotRewarded,
  rushActive = false,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onSuggestSlot,
  onManualSlot,
  onSuggestAllOpenDays,
  onToggleLinkedSlotComplete,
  onOpenPartialModal,
  onDeleteLinkedSlot,
  onToggleUnitCovered,
  onOpenFocusRush,
}: UnitPlanOverlayProps) {
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(1);
  const [dayTaskDraft, setDayTaskDraft] = useState('');
  const [generalDraft, setGeneralDraft] = useState('');
  const [lowerTab, setLowerTab] = useState<'notes' | 'settings'>('notes');
  const [flashSubId, setFlashSubId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isOpen = Boolean(task && stats);

  useEffect(() => {
    setConfirmDelete(false);
    setDayTaskDraft('');
    setGeneralDraft('');
    setLowerTab('notes');
  }, [task?.id]);

  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose]);

  const computed = useMemo(() => {
    if (!task || !stats) return null;

    const subj = SUBJECT_META[task.subject];
    const stageTheme = SUBJECT_STAGE_THEME[task.subject];
    const unit = findSyllabusUnit(task.unitId);
    const imp = IMPORTANCE_META[task.importance ?? 'medium'];
    const deadlineLabel = formatDeadlineRelative(task.deadlineISO, todayISO);
    const unitCovered = unit ? Boolean(unitCoveredMap[unit.id]) : false;

    const maxChecklistDay = task.checklist.reduce(
      (max, c) => (c.dayIndex && c.dayIndex > max ? c.dayIndex : max),
      0,
    );
    const maxSlotDay = stats.timeline.reduce(
      (max, e) => (e.slot.seriesDayIndex && e.slot.seriesDayIndex > max ? e.slot.seriesDayIndex : max),
      0,
    );
    const totalDays = Math.max(
      1,
      task.plannedDays ?? 1,
      maxChecklistDay,
      maxSlotDay,
      stats.timeline.length,
    );

    // Map each Day 1..totalDays to its slot (explicit seriesDayIndex first, then chronological fallback)
    const slotByDay = new Map<number, LinkedSlotTimelineEntry>();
    const unmappedEntries: LinkedSlotTimelineEntry[] = [];
    for (const entry of stats.timeline) {
      const idx = entry.slot.seriesDayIndex;
      if (idx && idx >= 1 && idx <= totalDays && !slotByDay.has(idx)) {
        slotByDay.set(idx, entry);
      } else {
        unmappedEntries.push(entry);
      }
    }
    let fallbackCursor = 1;
    for (const entry of unmappedEntries) {
      while (slotByDay.has(fallbackCursor) && fallbackCursor <= totalDays) {
        fallbackCursor += 1;
      }
      if (fallbackCursor <= totalDays) {
        slotByDay.set(fallbackCursor, entry);
      }
    }

    const days = Array.from({ length: totalDays }, (_, i) => {
      const dayNumber = i + 1;
      const entry = slotByDay.get(dayNumber) ?? null;
      const dayItems = task.checklist.filter((c) => c.dayIndex === dayNumber);
      const doneCount = dayItems.filter((c) => c.done).length;
      const isDayDone =
        entry?.status === 'completed' ||
        (entry === null && dayItems.length > 0 && doneCount === dayItems.length);
      return {
        dayNumber,
        entry,
        items: dayItems,
        doneCount,
        isDayDone,
      };
    });

    const unassignedChecklist = task.checklist.filter((c) => !c.dayIndex || c.dayIndex < 1);

    const completedDaysCount = days.filter((d) => d.isDayDone).length;
    const unscheduledDayIndices = days.filter((d) => !d.entry).map((d) => d.dayNumber);

    const doneSub = task.checklist.filter((c) => c.done).length;
    const totalSub = task.checklist.length;
    const remainingSub = Math.max(0, totalSub - doneSub);

    const totalWorkUnits = totalDays + totalSub;
    const doneWorkUnits = completedDaysCount + doneSub;
    const overallPct =
      task.status === 'completed'
        ? 100
        : totalWorkUnits > 0
          ? Math.round((doneWorkUnits / totalWorkUnits) * 100)
          : 0;

    let remainingSlotsXp = 0;
    let remainingSlotsCry = 0;
    for (const entry of stats.timeline) {
      if (entry.status !== 'completed') {
        const r = computeSlotReward(entry.slot, missedItems);
        remainingSlotsXp += rushActive ? r.xp * 2 : r.xp;
        remainingSlotsCry += r.cry;
      }
    }

    const wrapReward = computeTaskReward(task, {
      alreadySlotRewarded: alreadySlotRewarded || stats.timeline.length > 0,
    });
    const wrapXp = task.status === 'active' ? (rushActive ? wrapReward.xp * 2 : wrapReward.xp) : 0;
    const wrapCry = task.status === 'active' ? wrapReward.cry : 0;
    const checklistXpLeft = remainingSub * XP_VALUES.checklistSubItem * (rushActive ? 2 : 1);
    const checklistCryLeft = remainingSub * CRYSTAL_VALUES.checklistSubItem;
    const unitXpLeft = unit && !unitCovered ? XP_VALUES.unitCovered * (rushActive ? 2 : 1) : 0;
    const unitCryLeft = unit && !unitCovered ? CRYSTAL_VALUES.unitCovered : 0;

    const totalXpAvailable = remainingSlotsXp + wrapXp + checklistXpLeft + unitXpLeft;
    const totalCryAvailable = remainingSlotsCry + wrapCry + checklistCryLeft + unitCryLeft;

    const defaultActiveDay =
      days.find((d) => !d.isDayDone)?.dayNumber ??
      days[0]?.dayNumber ??
      1;

    let momentumHook = stageTheme.quote;
    if (task.status === 'completed') {
      momentumHook = `Series completed cleanly · ${formatDuration(stats.loggedMinutes)} deep focus banked.`;
    } else if (completedDaysCount === totalDays && totalDays > 0) {
      momentumHook = `All ${totalDays} planned days checked off — wrap up the series to claim +${wrapXp} XP!`;
    } else if (totalDays - completedDaysCount === 1) {
      momentumHook = `Final day left in this series — lock it in to bank +${totalXpAvailable} XP!`;
    } else if (overallPct >= 50) {
      momentumHook = `Strong momentum (${overallPct}%) — keep stacking days for +${totalXpAvailable} XP.`;
    } else if (unscheduledDayIndices.length > 0) {
      momentumHook = `Tap any Day below to add specific tasks and drop it into a free slot.`;
    }

    return {
      subj,
      stageTheme,
      unit,
      imp,
      deadlineLabel,
      unitCovered,
      totalDays,
      days,
      unassignedChecklist,
      completedDaysCount,
      unscheduledDayIndices,
      doneSub,
      totalSub,
      overallPct,
      wrapXp,
      totalXpAvailable,
      totalCryAvailable,
      defaultActiveDay,
      momentumHook,
    };
  }, [
    task,
    stats,
    missedItems,
    todayISO,
    unitCoveredMap,
    alreadySlotRewarded,
    rushActive,
  ]);

  // Keep selectedDayIdx aligned when switching between Series tasks
  useEffect(() => {
    if (computed) {
      setSelectedDayIdx(computed.defaultActiveDay);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  if (!task || !stats || !computed || typeof document === 'undefined') return null;

  const activeDayIdx = Math.min(Math.max(1, selectedDayIdx), computed.totalDays);
  const selectedDayObj = computed.days.find((d) => d.dayNumber === activeDayIdx) ?? computed.days[0];
  const nextScheduleDayIdx =
    selectedDayObj && !selectedDayObj.entry
      ? selectedDayObj.dayNumber
      : computed.unscheduledDayIndices[0] ?? activeDayIdx;

  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.max(0, Math.min(100, computed.overallPct));
  const ringOffset = ringCircumference * (1 - clampedPct / 100);
  const cometAngleRad = ((clampedPct / 100) * 360 - 90) * (Math.PI / 180);
  const cometX = 56 + ringRadius * Math.cos(cometAngleRad);
  const cometY = 56 + ringRadius * Math.sin(cometAngleRad);

  const handleAddTaskForDay = (dayNum: number) => {
    const clean = dayTaskDraft.trim();
    if (!clean) return;
    haptics.tick();
    onUpdateTask({
      ...task,
      checklist: [
        ...task.checklist,
        {
          id: `chk-${Date.now()}-${dayNum}`,
          text: clean,
          done: false,
          dayIndex: dayNum,
        },
      ],
    });
    setDayTaskDraft('');
  };

  const handleAddGeneralTask = () => {
    const clean = generalDraft.trim();
    if (!clean) return;
    haptics.tick();
    onUpdateTask({
      ...task,
      checklist: [
        ...task.checklist,
        {
          id: `chk-${Date.now()}`,
          text: clean,
          done: false,
        },
      ],
    });
    setGeneralDraft('');
  };

  const handleToggleChecklistItem = (itemId: string, currentlyDone: boolean) => {
    haptics.tick();
    if (!currentlyDone) {
      setFlashSubId(itemId);
      window.setTimeout(() => setFlashSubId(null), 700);
    }
    onUpdateTask({
      ...task,
      checklist: task.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
    });
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${task.title} series view`}
      className="animate-overlay-in sheet-scroll fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-[#E4F1FF] text-[#07142B] dark:bg-[#020612] dark:text-white"
    >
      {/* Ambient Subject Prism Atmosphere */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="animate-orb-a absolute -left-24 -top-24 h-96 w-96 rounded-full opacity-85"
          style={{ background: computed.stageTheme.orbA }}
        />
        <div
          className="animate-orb-b absolute -bottom-24 -right-24 h-[26rem] w-[26rem] rounded-full opacity-85"
          style={{ background: computed.stageTheme.orbB }}
        />
        <div className="arctic-grid-bg absolute inset-0 opacity-50" />
      </div>

      {/* Slim Sticky Command Top Bar */}
      <header className="ios-glass-topbar sticky top-0 z-20 px-4 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              haptics.tap();
              onClose();
            }}
            className="ios-glass-control tactile-press inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>

          <div className="flex min-w-0 flex-1 items-center justify-center gap-2 text-xs font-bold">
            <SubjectCrystalIcon subject={task.subject} className="h-4 w-4 shrink-0" />
            <span className={`truncate ${computed.subj.text}`}>
              {computed.subj.name} · {getSeriesTypeLabel(task)}
            </span>
            {rushActive && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-extrabold text-amber-600 dark:text-amber-300">
                <Zap className="h-3 w-3 fill-current" />
                2×
              </span>
            )}
          </div>

          {task.status === 'active' ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onSuggestSlot(task, nextScheduleDayIdx);
              }}
              className={`tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r px-3.5 text-xs font-bold text-white shadow-md whitespace-nowrap ${computed.stageTheme.ctaGrad}`}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Day {nextScheduleDayIdx}</span>
            </button>
          ) : (
            <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
              <Check className="h-4 w-4 stroke-[2.75]" />
              <span>Completed</span>
            </span>
          )}
        </div>
      </header>

      <div className="relative z-10 mx-auto max-w-4xl space-y-4 px-4 pb-32 pt-4 sm:px-6">
        {/* 1. HERO SERIES CARD (Series Title as the Focal Anchor) */}
        <section
          className={`ios-glass-hero ios-glass-prism-rim relative overflow-hidden rounded-[32px] border p-5 sm:p-6 ${computed.stageTheme.glowBorder}`}
        >
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            {/* Compact Orbiting Progress Ring */}
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28" viewBox="0 0 112 112" aria-hidden="true">
                <defs>
                  <linearGradient id="seriesRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={computed.stageTheme.ringGrad[0]} />
                    <stop offset="55%" stopColor={computed.stageTheme.ringGrad[1]} />
                    <stop offset="100%" stopColor={computed.stageTheme.ringGrad[2]} />
                  </linearGradient>
                </defs>
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8.5"
                  className="text-[#0B234A]/10 dark:text-white/10"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#seriesRingGrad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 56 56)"
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
                {clampedPct > 0 && clampedPct < 100 && (
                  <g>
                    <circle
                      cx={cometX}
                      cy={cometY}
                      r="5.5"
                      fill={computed.stageTheme.cometHex}
                      fillOpacity="0.35"
                    />
                    <circle cx={cometX} cy={cometY} r="3.2" fill="#FFFFFF" />
                  </g>
                )}
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="tabular-nums text-xl font-extrabold tracking-tight text-[#07142B] dark:text-white">
                  {computed.overallPct}%
                </span>
                <span className="tabular-nums text-[10px] font-semibold text-[#0B234A]/65 dark:text-sky-200/75">
                  {computed.completedDaysCount}/{computed.totalDays}{' '}
                  {computed.totalDays === 1 ? 'Day' : 'Days'}
                </span>
              </div>
            </div>

            {/* Series Name Hero + Clean Unboxed Metadata */}
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 text-xs font-semibold sm:justify-start">
                <span className={computed.stageTheme.accentText}>{computed.subj.name}</span>
                <span className="opacity-35" aria-hidden="true">·</span>
                <span className="text-[#0B234A]/80 dark:text-sky-100/85">
                  {getSeriesTypeLabel(task)}
                </span>
                <span className="opacity-35" aria-hidden="true">·</span>
                <span className="text-[#0B234A]/80 dark:text-sky-100/85">
                  {computed.deadlineLabel ? computed.deadlineLabel : 'No deadline'}
                </span>
                {computed.totalXpAvailable > 0 && (
                  <>
                    <span className="opacity-35" aria-hidden="true">·</span>
                    <span className="tabular-nums inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                      <Sparkles className="h-3 w-3" />+{computed.totalXpAvailable} XP
                    </span>
                  </>
                )}
              </div>

              <h1 className="heading-balance font-brand mt-1 text-2xl font-bold tracking-tight text-[#07142B] dark:text-white sm:text-3xl">
                {task.title}
              </h1>

              {computed.unit && (
                <p className={`mt-0.5 text-xs font-semibold ${computed.stageTheme.accentText}`}>
                  {computed.unit.code}: {computed.unit.title}
                </p>
              )}

              <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-[#0B234A]/78 dark:text-sky-100/80 sm:justify-start">
                <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                <span>{computed.momentumHook}</span>
              </div>

              {/* Clean Tabular Summary Readout */}
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/35 pt-3 text-xs dark:border-sky-300/15 sm:justify-start">
                <div>
                  <span className="text-[#0B234A]/60 dark:text-sky-200/70">Studied </span>
                  <span className={`tabular-nums font-bold ${computed.stageTheme.accentText}`}>
                    {formatDuration(stats.loggedMinutes)}
                  </span>
                </div>
                <div>
                  <span className="text-[#0B234A]/60 dark:text-sky-200/70">Booked </span>
                  <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                    {formatDuration(stats.scheduledMinutes)}
                  </span>
                </div>
                <div>
                  <span className="text-[#0B234A]/60 dark:text-sky-200/70">Tasks </span>
                  <span className="tabular-nums font-bold text-[#07142B] dark:text-white">
                    {computed.doneSub}/{computed.totalSub}
                  </span>
                </div>
                {onOpenFocusRush && task.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      onOpenFocusRush();
                    }}
                    className="inline-flex items-center gap-1 font-bold text-amber-700 hover:underline dark:text-amber-300 whitespace-nowrap"
                  >
                    <Zap className="h-3 w-3" />
                    <span>{rushActive ? '2× Rush Live' : '2× Focus Rush'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Interactive Day Chain Rail */}
          <div className="mt-4 border-t border-white/35 pt-3.5 dark:border-sky-300/15">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
              <span>Series Days</span>
              <span className="tabular-nums">
                {computed.completedDaysCount} of {computed.totalDays} complete
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {computed.days.map((d) => {
                const isSelected = d.dayNumber === activeDayIdx;
                const slotStatus = d.entry?.status;
                const tone = d.isDayDone
                  ? 'border-emerald-500/60 bg-emerald-500/18 text-emerald-800 dark:text-emerald-200'
                  : slotStatus === 'overdue'
                    ? 'border-orange-500/60 bg-orange-500/15 text-orange-800 dark:text-orange-200'
                    : d.entry
                      ? 'border-sky-500/50 bg-sky-500/14 text-blue-800 dark:text-cyan-200'
                      : 'border-white/45 bg-white/30 text-[#0B234A]/75 dark:border-sky-300/20 dark:bg-sky-950/35 dark:text-sky-200/80';

                return (
                  <button
                    key={`rail-d${d.dayNumber}`}
                    type="button"
                    onClick={() => {
                      haptics.tick();
                      setSelectedDayIdx(d.dayNumber);
                    }}
                    className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-transform whitespace-nowrap ${tone} ${
                      isSelected
                        ? 'ring-2 ring-blue-500/75 dark:ring-cyan-300/80'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {d.isDayDone && <Check className="h-3 w-3 stroke-[3]" />}
                    <span>Day {d.dayNumber}</span>
                    {d.items.length > 0 && (
                      <span className="tabular-nums text-[10px] opacity-75">
                        {d.doneCount}/{d.items.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. CLICKABLE DAY CARDS (Click any day to add & track specific tasks for that day) */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#07142B] dark:text-white">
                Day-by-Day Plan ({computed.totalDays} {computed.totalDays === 1 ? 'Day' : 'Days'})
              </h2>
              <p className="text-[11px] text-[#0B234A]/68 dark:text-sky-200/75">
                Tap any day card to add specific questions, papers, or revision tasks for that day
              </p>
            </div>

            {task.status === 'active' &&
              onSuggestAllOpenDays &&
              computed.unscheduledDayIndices.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onSuggestAllOpenDays(task, computed.unscheduledDayIndices);
                  }}
                  className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Auto-Fit {computed.unscheduledDayIndices.length} Open Days</span>
                </button>
              )}
          </div>

          <div className="space-y-2.5">
            {computed.days.map((dayObj) => {
              const isSelected = dayObj.dayNumber === activeDayIdx;
              const entry = dayObj.entry;
              const isDone = dayObj.isDayDone;
              const isPartial = entry?.status === 'partial';
              const isOverdue = entry?.status === 'overdue';
              const slotReward = entry ? computeSlotReward(entry.slot, missedItems) : null;
              const xpPreview = slotReward ? (rushActive ? slotReward.xp * 2 : slotReward.xp) : 0;

              const cardSurface = isDone
                ? 'border-emerald-400/50 bg-emerald-500/10 dark:border-emerald-400/30 dark:bg-emerald-500/12'
                : isSelected
                  ? 'border-blue-400/65 bg-white/55 shadow-md dark:border-cyan-300/45 dark:bg-sky-950/55'
                  : 'border-white/55 bg-white/38 dark:border-sky-300/18 dark:bg-sky-950/32';

              return (
                <div
                  key={`day-card-${dayObj.dayNumber}`}
                  className={`ios-glass rounded-[26px] border transition-colors ${cardSurface}`}
                >
                  {/* Clickable Day Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 p-4">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setSelectedDayIdx(dayObj.dayNumber);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold ${
                          isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : isOverdue
                              ? 'border-orange-500 bg-orange-500/20 text-orange-700 dark:text-orange-200'
                              : isSelected
                                ? 'border-blue-500 bg-blue-600 text-white dark:border-cyan-300 dark:bg-cyan-400 dark:text-[#04143B]'
                                : 'border-blue-500/35 bg-white/40 text-[#07142B] dark:border-sky-300/30 dark:bg-sky-950/40 dark:text-white'
                        }`}
                      >
                        {isDone ? <Check className="h-4 w-4 stroke-[3]" /> : `D${dayObj.dayNumber}`}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-bold text-[#07142B] dark:text-white">
                            {task.kind === 'revision-loop'
                              ? `Pass ${dayObj.dayNumber} · ${
                                  dayObj.dayNumber === 1
                                    ? 'Fresh Spark'
                                    : dayObj.dayNumber === 2
                                      ? '24h Recall'
                                      : dayObj.dayNumber === 3
                                        ? 'Fade Guard'
                                        : dayObj.dayNumber === 4
                                          ? 'Pre-Class Lock'
                                          : 'Recall'
                                }`
                              : `Day ${dayObj.dayNumber}`}
                          </span>
                          {entry ? (
                            <span className="tabular-nums text-xs font-semibold text-blue-700 dark:text-cyan-300">
                              {entry.slot.day} {formatShortDateISO(entry.dateISO)} ·{' '}
                              {formatTime12h(entry.slot.startTime)} ({formatDuration(entry.durationMins)})
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-[#0B234A]/65 dark:text-sky-200/70">
                              Unscheduled
                            </span>
                          )}
                          {dayObj.items.length > 0 && (
                            <>
                              <span className="opacity-35" aria-hidden="true">·</span>
                              <span className="tabular-nums text-xs font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                                {dayObj.doneCount}/{dayObj.items.length} tasks
                              </span>
                            </>
                          )}
                        </div>

                        <p className="mt-0.5 truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                          {entry
                            ? isDone
                              ? `Completed (${formatDuration(entry.loggedMins)})`
                              : isPartial
                                ? `Partial (${formatDuration(entry.loggedMins)} logged)`
                                : isOverdue
                                  ? `Overdue · Finish or reschedule (+${xpPreview} XP)`
                                  : entry.isUpNext
                                    ? `Up Next · +${xpPreview} XP`
                                    : `Scheduled · +${xpPreview} XP`
                            : dayObj.items.length > 0
                              ? dayObj.items.map((i) => i.text).join(' · ')
                              : 'Tap to add tasks for this day & pick a time slot'}
                        </p>
                      </div>
                    </button>

                    {/* Day Slot Controls */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      {entry ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              haptics.success();
                              onToggleLinkedSlotComplete(entry.slot);
                            }}
                            className={`tactile-press inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-semibold whitespace-nowrap ${
                              entry.status === 'completed'
                                ? 'bg-emerald-500 text-white'
                                : 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>{entry.status === 'completed' ? 'Done' : 'Complete'}</span>
                          </button>

                          {entry.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                onOpenPartialModal(
                                  entry.slot,
                                  entry.loggedMins || Math.round(entry.durationMins / 2),
                                );
                              }}
                              title="Log partial minutes"
                              className="tactile-press inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              haptics.tap();
                              onDeleteLinkedSlot(entry.slot.id);
                            }}
                            title="Remove timetable slot"
                            className="tactile-press inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky-500/10 text-[#0B234A]/65 dark:text-sky-200/75"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        task.status === 'active' && (
                          <>
                            {onManualSlot && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.tap();
                                  onManualSlot(task, dayObj.dayNumber);
                                }}
                                className="ios-glass-control tactile-press inline-flex min-h-[38px] items-center gap-1 rounded-full px-3 text-xs font-semibold whitespace-nowrap"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                <span>Manual</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                onSuggestSlot(task, dayObj.dayNumber);
                              }}
                              className={`tactile-press inline-flex min-h-[38px] items-center gap-1 rounded-full bg-gradient-to-r px-3.5 text-xs font-semibold text-white shadow-sm whitespace-nowrap ${computed.stageTheme.ctaGrad}`}
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                              <span>Auto</span>
                            </button>
                          </>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setSelectedDayIdx(dayObj.dayNumber);
                        }}
                        aria-label={`Open Day ${dayObj.dayNumber} tasks`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#0B234A]/60 dark:text-sky-200/70"
                      >
                        {isSelected ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Single-Day Specific Tasks Workspace (smooth LiquidAccordion glide) */}
                  <LiquidAccordion open={isSelected}>
                    <div className="border-t border-white/35 px-4 pb-4 pt-3 dark:border-sky-300/15">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                        <span>Day {dayObj.dayNumber} Tasks</span>
                        <span className="tabular-nums text-emerald-700 dark:text-emerald-300">
                          +{XP_VALUES.checklistSubItem} XP per item
                        </span>
                      </div>

                      {dayObj.items.length > 0 ? (
                        <div className="mt-2 space-y-1.5">
                          {dayObj.items.map((item) => (
                            <div
                              key={item.id}
                              className="ios-glass-control relative flex items-center justify-between gap-2 overflow-hidden rounded-full px-3.5 py-1.5"
                            >
                              {flashSubId === item.id && (
                                <span
                                  aria-hidden="true"
                                  className="animate-glint-pass pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-emerald-300/45 to-transparent"
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => handleToggleChecklistItem(item.id, item.done)}
                                className="flex min-h-[38px] min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                                    item.done
                                      ? 'animate-check-pop border-emerald-500 bg-emerald-500 text-white'
                                      : 'border-sky-400/60'
                                  }`}
                                >
                                  {item.done && <Check className="h-3 w-3 stroke-[2.75]" />}
                                </span>
                                <span
                                  className={`truncate text-xs ${
                                    item.done ? 'line-through opacity-55' : 'font-semibold'
                                  }`}
                                >
                                  {item.text}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTask({
                                    ...task,
                                    checklist: task.checklist.filter((c) => c.id !== item.id),
                                  })
                                }
                                aria-label="Remove day task"
                                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-amber-600 dark:text-sky-200/50"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                          No specific tasks added for Day {dayObj.dayNumber} yet (e.g., question 10, essay paper, revise).
                        </p>
                      )}

                      <div className="mt-2.5 flex gap-2">
                        <input
                          type="text"
                          value={dayTaskDraft}
                          onChange={(e) => setDayTaskDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && dayTaskDraft.trim()) {
                              e.preventDefault();
                              handleAddTaskForDay(dayObj.dayNumber);
                            }
                          }}
                          placeholder={`Add task for Day ${dayObj.dayNumber} (e.g., question 10, essay paper)...`}
                          className="ios-glass-control min-h-[42px] flex-1 rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddTaskForDay(dayObj.dayNumber)}
                          disabled={!dayTaskDraft.trim()}
                          className="ios-glass-control tactile-press min-h-[42px] rounded-full px-4 text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  </LiquidAccordion>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              haptics.tick();
              const nextTotal = computed.totalDays + 1;
              onUpdateTask({ ...task, plannedDays: nextTotal });
              setSelectedDayIdx(nextTotal);
            }}
            className="ios-glass-control tactile-press flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-blue-700 dark:text-cyan-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Day {computed.totalDays + 1}</span>
          </button>
        </section>

        {/* 3. CLEAN SECONDARY SECTION (Notes & Unassigned | Series Settings) */}
        <section className="ios-glass rounded-[28px] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <LiquidSegmentedControl
              options={[
                { id: 'notes', label: 'Notes & Backlog' },
                { id: 'settings', label: 'Series Details' },
              ]}
              value={lowerTab}
              onChange={(val) => setLowerTab(val)}
              size="md"
              className="min-w-[230px]"
            />

            {computed.unit && (
              <button
                type="button"
                onClick={() => {
                  haptics.success();
                  onToggleUnitCovered(computed.unit!.id);
                }}
                className={`tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap ${
                  computed.unitCovered
                    ? 'bg-emerald-500 text-white'
                    : 'ios-glass-control text-blue-700 dark:text-cyan-300'
                }`}
              >
                {computed.unitCovered ? (
                  <>
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>{computed.unit.code} Covered</span>
                  </>
                ) : (
                  <>
                    <Award className="h-3.5 w-3.5" />
                    <span>Mark {computed.unit.code} Covered</span>
                  </>
                )}
              </button>
            )}
          </div>

          {lowerTab === 'notes' ? (
            <div className="mt-3.5 space-y-3">
              {computed.unassignedChecklist.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Unassigned Series Items (tap &rarr; Day {activeDayIdx} to move into selected day)
                  </p>
                  {computed.unassignedChecklist.map((item) => (
                    <div
                      key={item.id}
                      className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleChecklistItem(item.id, item.done)}
                        className="flex min-h-[36px] min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                            item.done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-sky-400/60'
                          }`}
                        >
                          {item.done && <Check className="h-3 w-3 stroke-[2.75]" />}
                        </span>
                        <span
                          className={`truncate text-xs ${
                            item.done ? 'line-through opacity-55' : 'font-medium'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            onUpdateTask({
                              ...task,
                              checklist: task.checklist.map((c) =>
                                c.id === item.id ? { ...c, dayIndex: activeDayIdx } : c,
                              ),
                            });
                          }}
                          className="rounded-full bg-blue-500/15 px-2.5 py-1 text-[10.5px] font-bold text-blue-700 dark:text-cyan-300 whitespace-nowrap"
                        >
                          &rarr; Day {activeDayIdx}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateTask({
                              ...task,
                              checklist: task.checklist.filter((c) => c.id !== item.id),
                            })
                          }
                          aria-label="Remove item"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-amber-600 dark:text-sky-200/50"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={generalDraft}
                  onChange={(e) => setGeneralDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && generalDraft.trim()) {
                      e.preventDefault();
                      handleAddGeneralTask();
                    }
                  }}
                  placeholder="Add general backlog sub-topic (or assign directly inside a Day above)..."
                  className="ios-glass-control min-h-[42px] flex-1 rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                />
                <button
                  type="button"
                  onClick={handleAddGeneralTask}
                  disabled={!generalDraft.trim()}
                  className="ios-glass-control tactile-press min-h-[42px] rounded-full px-4 text-xs font-semibold disabled:opacity-45"
                >
                  Add
                </button>
              </div>

              <textarea
                rows={3}
                value={task.notes}
                onChange={(e) => onUpdateTask({ ...task, notes: e.target.value })}
                placeholder="Series study notes, weak formulas, page numbers, or where you paused..."
                className="ios-glass-control w-full rounded-[22px] px-4 py-3 text-xs focus:outline-none"
              />
            </div>
          ) : (
            <div className="mt-3.5 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                  Series Name
                </label>
                <input
                  type="text"
                  value={task.title}
                  onChange={(e) => onUpdateTask({ ...task, title: e.target.value })}
                  className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Task Type
                  </label>
                  <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-full p-1">
                    {(
                      [
                        { id: 'task', label: 'Unit' },
                        { id: 'homework', label: 'Homework' },
                        { id: 'missed', label: 'Missed' },
                      ] as const
                    ).map((opt) => {
                      const active =
                        opt.id === 'task'
                          ? task.kind !== 'homework' && task.kind !== 'missed'
                          : task.kind === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            haptics.tick();
                            onUpdateTask({ ...task, kind: opt.id });
                          }}
                          className={`min-h-[32px] rounded-full text-[11px] font-semibold transition-colors ${
                            active
                              ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                              : 'text-[#0B234A]/75 dark:text-sky-200/80'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {SYLLABUS_UNITS[task.subject].length > 0 && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                      Syllabus Unit
                    </label>
                    <select
                      value={task.unitId ?? ''}
                      onChange={(e) =>
                        onUpdateTask({ ...task, unitId: e.target.value || undefined })
                      }
                      className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-3.5 text-xs font-semibold text-[#07142B] focus:outline-none dark:text-white"
                    >
                      <option
                        value=""
                        className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                      >
                        No Syllabus Unit
                      </option>
                      {SYLLABUS_UNITS[task.subject].map((u) => (
                        <option
                          key={u.id}
                          value={u.id}
                          className="bg-[#DCE8FA] text-[#07142B] dark:bg-[#081533] dark:text-white"
                        >
                          {u.code}: {u.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Deadline (Optional)
                  </label>
                  {task.deadlineISO && (
                    <button
                      type="button"
                      onClick={() => onUpdateTask({ ...task, deadlineISO: undefined })}
                      className="text-[11px] font-semibold text-orange-600 dark:text-orange-300"
                    >
                      Set No Deadline
                    </button>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateTask({ ...task, deadlineISO: undefined })}
                    className={`min-h-[34px] rounded-full px-3 text-[11px] font-semibold ${
                      !task.deadlineISO
                        ? 'bg-blue-600 text-white dark:bg-blue-500'
                        : 'ios-glass-control text-[#0B234A]/75 dark:text-sky-100'
                    }`}
                  >
                    No Deadline
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateTask({ ...task, deadlineISO: addDaysISO(todayISO, 3) })
                    }
                    className="ios-glass-control min-h-[34px] rounded-full px-3 text-[11px] font-semibold"
                  >
                    3 Days
                  </button>
                  <input
                    type="date"
                    value={task.deadlineISO ?? ''}
                    min={todayISO}
                    onChange={(e) =>
                      onUpdateTask({ ...task, deadlineISO: e.target.value || undefined })
                    }
                    className="ios-glass-control tabular-nums min-h-[36px] flex-1 rounded-full px-3 text-xs font-semibold focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Priority
                  </label>
                  <div className="ios-glass-control mt-1 grid grid-cols-4 gap-1 rounded-full p-1">
                    {(['low', 'medium', 'high', 'urgent'] as TaskImportance[]).map((impKey) => (
                      <button
                        key={impKey}
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          onUpdateTask({ ...task, importance: impKey });
                        }}
                        className={`min-h-[32px] rounded-full text-[10.5px] font-semibold transition-colors ${
                          (task.importance ?? 'medium') === impKey
                            ? IMPORTANCE_META[impKey].activeClass
                            : IMPORTANCE_META[impKey].text
                        }`}
                      >
                        {IMPORTANCE_META[impKey].short}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Planned Days
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={21}
                    value={computed.totalDays}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(21, Math.round(Number(e.target.value) || 1)));
                      onUpdateTask({ ...task, plannedDays: val });
                    }}
                    className="ios-glass-control tabular-nums mt-1 min-h-[40px] w-full rounded-full px-3 text-center text-xs font-bold focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Mins / Day
                  </label>
                  <input
                    type="number"
                    min={15}
                    step={15}
                    value={task.defaultSessionMins}
                    onChange={(e) => {
                      const val = Math.max(15, Math.round(Number(e.target.value) || 30));
                      onUpdateTask({ ...task, defaultSessionMins: val });
                    }}
                    className="ios-glass-control tabular-nums mt-1 min-h-[40px] w-full rounded-full px-3 text-center text-xs font-bold focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Slim Floating Bottom Command Dock */}
      <div className="pointer-events-none fixed bottom-3 left-3 right-3 z-30">
        <div className="ios-glass-dock ios-glass-prism-rim pointer-events-auto mx-auto flex max-w-2xl items-center gap-2 rounded-full p-2">
          <button
            type="button"
            onClick={() => {
              if (!confirmDelete) {
                haptics.tick();
                setConfirmDelete(true);
                window.setTimeout(() => setConfirmDelete(false), 3000);
                return;
              }
              haptics.tap();
              onDeleteTask(task.id);
              onClose();
            }}
            aria-label={confirmDelete ? 'Confirm delete series' : 'Delete series'}
            className={`tactile-press inline-flex h-[46px] shrink-0 items-center justify-center gap-1 rounded-full transition-colors ${
              confirmDelete
                ? 'bg-amber-600 px-3 text-[11px] font-bold text-white shadow-md'
                : 'ios-glass-control w-[46px] text-amber-700 dark:text-amber-300'
            }`}
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            {confirmDelete && <span className="whitespace-nowrap">Confirm?</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              haptics.success();
              onUpdateTask({
                ...task,
                status: task.status === 'active' ? 'completed' : 'active',
              });
              onClose();
            }}
            className={`tactile-press inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-bold shadow-lg ${
              task.status === 'active'
                ? 'bg-emerald-600 text-white shadow-emerald-600/25 dark:bg-emerald-500'
                : 'ios-glass-control text-[#07142B] dark:text-white'
            }`}
          >
            {task.status === 'active' ? (
              <>
                <BookCheck className="h-4 w-4" />
                <span className="truncate">Complete Series (+{computed.wrapXp} XP)</span>
              </>
            ) : (
              <>
                <RotateCcw className="h-4 w-4" />
                <span>Reopen Series</span>
              </>
            )}
          </button>

          {task.status === 'active' && (
            <div className="flex shrink-0 items-center gap-1.5">
              {onManualSlot && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onManualSlot(task, nextScheduleDayIdx);
                  }}
                  className="ios-glass-control tactile-press inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-[#07142B] whitespace-nowrap dark:text-white"
                >
                  <Clock className="h-4 w-4" />
                  <span className="hidden sm:inline">Manual D{nextScheduleDayIdx}</span>
                  <span className="sm:hidden">Manual</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onSuggestSlot(task, nextScheduleDayIdx);
                }}
                className={`tactile-press inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r px-4 text-xs font-bold text-white shadow-lg whitespace-nowrap ${computed.stageTheme.ctaGrad}`}
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Auto D{nextScheduleDayIdx}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
});
