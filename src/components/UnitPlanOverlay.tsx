import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  BookCheck,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Link2,
  Lock,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlink,
  X,
  Zap,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CLASS_SESSION_KINDS,
  IMPORTANCE_META,
  SELF_STUDY_SESSION_KINDS,
  SESSION_KIND_META,
  SUBJECT_META,
  SYLLABUS_UNITS,
  findSyllabusUnit,
  formatSessionKindLabel,
  isSchoolSlot,
  resolveSlotSessionKind,
} from '../data/previewData';
import {
  MissedLessonItem,
  SessionKind,
  SlotCategory,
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
import { minutesToHHMM } from '../utils/schedulerEngine';
import { formatDuration, formatTime12h, getDurationMinutes, getEffectiveDurationMinutes, toMinutes } from '../utils/timeUtils';
import { SubjectCrystalIcon } from './CrystalIcons';
import {
  CrystalSheet,
  LiquidAccordion,
  LiquidSegmentedControl,
  LiquidSwitch,
  useBodyScrollLock,
} from './FluidControls';

export type LinkedSlotStatus = 'completed' | 'partial' | 'overdue' | 'upcoming' | 'queued';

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
  allSlots?: TimetableSlot[];
  missedItems: MissedLessonItem[];
  todayISO: string;
  unitCoveredMap: Record<string, boolean>;
  alreadySlotRewarded: boolean;
  rushActive?: boolean;
  onClose: () => void;
  onUpdateTask: (task: StudyTask) => void;
  onDeleteTask: (taskId: string) => void;
  onAddSlot?: (slot: TimetableSlot) => void;
  onUpdateSlot?: (slot: TimetableSlot) => void;
  onUnscheduleSlot?: (slotId: string) => void;
  onLinkSlotToSeries?: (slotId: string, seriesId: string | null) => void;
  onSuggestSlot: (task: StudyTask, seriesOrder?: number, targetSession?: TimetableSlot) => void;
  onManualSlot?: (task: StudyTask, seriesOrder?: number, targetSession?: TimetableSlot) => void;
  onSuggestAllOpenDays?: (task: StudyTask, openSessionOrders: number[]) => void;
  onToggleLinkedSlotComplete: (slot: TimetableSlot) => void;
  onOpenPartialModal: (slot: TimetableSlot, currentLoggedMins: number) => void;
  onDeleteLinkedSlot: (slotId: string) => void;
  onToggleUnitCovered: (unitId: string) => void;
  onOpenFocusRush?: () => void;
}

const SESSION_DURATION_QUICK = [30, 45, 60, 90, 120];
const SPEED_OPTIONS: Array<1 | 1.25 | 1.5 | 2> = [1, 1.25, 1.5, 2];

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
    quote: 'One focused session at a time locks in lasting Biology mastery.',
  },
  chemistry: {
    orbA: 'radial-gradient(circle, rgba(2,132,199,0.40) 0%, rgba(34,211,238,0.15) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(14,165,233,0.30) 0%, rgba(16,185,129,0.10) 52%, transparent 76%)',
    ringGrad: ['#0284C7', '#0EA5E9', '#22D3EE'],
    cometHex: '#67E8F9',
    ctaGrad: 'from-sky-600 via-cyan-600 to-teal-500 shadow-sky-600/30',
    accentText: 'text-sky-700 dark:text-cyan-300',
    glowBorder: 'border-sky-400/55 dark:border-cyan-400/40',
    quote: 'Sharp sequential sessions turn tough equations into automatic marks.',
  },
  physics: {
    orbA: 'radial-gradient(circle, rgba(245,158,11,0.38) 0%, rgba(249,115,22,0.14) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(251,146,60,0.28) 0%, rgba(251,191,36,0.12) 52%, transparent 76%)',
    ringGrad: ['#EA580C', '#F59E0B', '#FBBF24'],
    cometHex: '#FDE68A',
    ctaGrad: 'from-amber-500 via-orange-500 to-amber-600 shadow-amber-500/30',
    accentText: 'text-amber-700 dark:text-amber-300',
    glowBorder: 'border-amber-400/55 dark:border-amber-400/40',
    quote: 'Build momentum session by session—speed follows clarity.',
  },
  other: {
    orbA: 'radial-gradient(circle, rgba(139,92,246,0.38) 0%, rgba(168,85,247,0.14) 52%, transparent 76%)',
    orbB: 'radial-gradient(circle, rgba(167,139,250,0.28) 0%, rgba(56,189,248,0.12) 52%, transparent 76%)',
    ringGrad: ['#7C3AED', '#8B5CF6', '#C084FC'],
    cometHex: '#DDD6FE',
    ctaGrad: 'from-violet-600 via-purple-600 to-fuchsia-500 shadow-violet-600/30',
    accentText: 'text-violet-700 dark:text-violet-300',
    glowBorder: 'border-violet-400/55 dark:border-violet-400/40',
    quote: 'Every connected session sharpens momentum across your week.',
  },
};

function getSeriesTypeLabel(task: StudyTask): string {
  if (task.kind === 'homework') {
    return task.sourceClassTitle ? `Homework · ${task.sourceClassTitle}` : 'Homework Series';
  }
  if (task.kind === 'missed') return 'Catch-Up Series';
  if (task.kind === 'paper-review') return 'Paper Review Series';
  if (task.kind === 'revision-loop') return 'Recall Cadence';
  return 'Study Series';
}

export const UnitPlanOverlay = memo(function UnitPlanOverlay({
  task,
  stats,
  allSlots = [],
  missedItems,
  todayISO,
  unitCoveredMap,
  alreadySlotRewarded,
  rushActive = false,
  onClose,
  onUpdateTask,
  onDeleteTask,
  onAddSlot,
  onUpdateSlot,
  onUnscheduleSlot,
  onLinkSlotToSeries,
  onSuggestSlot,
  onManualSlot,
  onSuggestAllOpenDays,
  onToggleLinkedSlotComplete,
  onOpenPartialModal,
  onDeleteLinkedSlot,
  onToggleUnitCovered,
  onOpenFocusRush,
}: UnitPlanOverlayProps) {
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [sessionCheckDrafts, setSessionCheckDrafts] = useState<Record<string, string>>({});
  const [generalDraft, setGeneralDraft] = useState('');
  const [lowerTab, setLowerTab] = useState<'notes' | 'settings'>('notes');
  const [flashSubId, setFlashSubId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');

  const isOpen = Boolean(task && stats);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const linkPickerOpenRef = useRef(linkPickerOpen);
  linkPickerOpenRef.current = linkPickerOpen;

  useEffect(() => {
    setConfirmDelete(false);
    setSessionCheckDrafts({});
    setGeneralDraft('');
    setLowerTab('notes');
    setLinkPickerOpen(false);
    setLinkSearch('');
  }, [task?.id]);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (linkPickerOpenRef.current) setLinkPickerOpen(false);
        else onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const computed = useMemo(() => {
    if (!task || !stats) return null;

    const subj = SUBJECT_META[task.subject];
    const stageTheme = SUBJECT_STAGE_THEME[task.subject];
    const unit = findSyllabusUnit(task.unitId);
    const imp = IMPORTANCE_META[task.importance ?? 'medium'];
    const deadlineLabel = formatDeadlineRelative(task.deadlineISO, todayISO);
    const unitCovered = unit ? Boolean(unitCoveredMap[unit.id]) : false;

    const entryBySlotId = new Map<string, LinkedSlotTimelineEntry>();
    for (const e of stats.timeline) {
      entryBySlotId.set(e.slot.id, e);
    }

    const rawConnected = allSlots
      .filter((s) => s.linkedTaskId === task.id)
      .sort((a, b) => {
        const oa = a.seriesOrder ?? a.seriesDayIndex ?? 999;
        const ob = b.seriesOrder ?? b.seriesDayIndex ?? 999;
        if (oa !== ob) return oa - ob;
        return (a.specificDateISO ?? '9999-12-31').localeCompare(
          b.specificDateISO ?? '9999-12-31',
        );
      });

    // Fallback to stats.timeline if allSlots prop wasn't passed
    const sessionSource =
      rawConnected.length > 0 ? rawConnected : stats.timeline.map((t) => t.slot);

    const sessions = sessionSource.map((slot, idx) => {
      const orderNum = slot.seriesOrder ?? slot.seriesDayIndex ?? idx + 1;
      const entry = entryBySlotId.get(slot.id) ?? null;
      const items = slot.checklist ?? [];
      const doneCount = items.filter((c) => c.done).length;
      const isQueued = Boolean(slot.isUnscheduled);
      const isDone = isQueued ? Boolean(slot.isCompleted) : entry?.status === 'completed';
      const durationMins = Math.max(
        15,
        isQueued && slot.plannedDurationMins
          ? slot.plannedDurationMins
          : getEffectiveDurationMinutes(slot),
      );
      const sessionKind = resolveSlotSessionKind(slot);
      return {
        slot,
        orderNum,
        entry,
        items,
        doneCount,
        isQueued,
        isDone,
        durationMins,
        sessionKind,
      };
    });

    const totalSessions = sessions.length;
    const completedSessionsCount = sessions.filter((s) => s.isDone).length;
    const unscheduledSessionOrders = sessions
      .filter((s) => s.isQueued && !s.isDone)
      .map((s) => s.orderNum);

    const sessionDoneSub = sessions.reduce((acc, s) => acc + s.doneCount, 0);
    const sessionTotalSub = sessions.reduce((acc, s) => acc + s.items.length, 0);
    const backlogDone = task.checklist.filter((c) => c.done).length;
    const backlogTotal = task.checklist.length;
    const doneSub = sessionDoneSub + backlogDone;
    const totalSub = sessionTotalSub + backlogTotal;
    const remainingSub = Math.max(0, totalSub - doneSub);

    const totalWorkUnits = totalSessions + totalSub;
    const doneWorkUnits = completedSessionsCount + doneSub;
    const overallPct =
      task.status === 'completed'
        ? 100
        : totalWorkUnits > 0
          ? Math.round((doneWorkUnits / totalWorkUnits) * 100)
          : 0;

    let remainingSlotsXp = 0;
    let remainingSlotsCry = 0;
    for (const s of sessions) {
      if (!s.isDone) {
        const r = computeSlotReward(s.slot, missedItems);
        remainingSlotsXp += rushActive ? r.xp * 2 : r.xp;
        remainingSlotsCry += r.cry;
      }
    }

    const wrapReward = computeTaskReward(task, {
      alreadySlotRewarded: alreadySlotRewarded || completedSessionsCount > 0,
    });
    const wrapXp = task.status === 'active' ? (rushActive ? wrapReward.xp * 2 : wrapReward.xp) : 0;
    const wrapCry = task.status === 'active' ? wrapReward.cry : 0;
    const checklistXpLeft = remainingSub * XP_VALUES.checklistSubItem * (rushActive ? 2 : 1);
    const checklistCryLeft = remainingSub * CRYSTAL_VALUES.checklistSubItem;
    const unitXpLeft = unit && !unitCovered ? XP_VALUES.unitCovered * (rushActive ? 2 : 1) : 0;
    const unitCryLeft = unit && !unitCovered ? CRYSTAL_VALUES.unitCovered : 0;

    const totalXpAvailable = remainingSlotsXp + wrapXp + checklistXpLeft + unitXpLeft;
    const totalCryAvailable = remainingSlotsCry + wrapCry + checklistCryLeft + unitCryLeft;

    const upNextSession = sessions.find((s) => !s.isDone) ?? sessions[0] ?? null;
    const firstQueuedSession = sessions.find((s) => s.isQueued && !s.isDone) ?? upNextSession;

    let momentumHook = stageTheme.quote;
    if (task.status === 'completed') {
      momentumHook = `Series completed cleanly · ${formatDuration(stats.loggedMinutes)} deep focus banked.`;
    } else if (totalSessions > 0 && completedSessionsCount === totalSessions) {
      momentumHook = `All ${totalSessions} sessions checked off — wrap up the series to claim +${wrapXp} XP!`;
    } else if (totalSessions > 0 && totalSessions - completedSessionsCount === 1) {
      momentumHook = `Final session left (${upNextSession?.slot.title ?? 'Next'}) — lock it in to bank +${totalXpAvailable} XP!`;
    } else if (upNextSession) {
      momentumHook = `Up next: ${upNextSession.slot.title} (${formatSessionKindLabel(upNextSession.slot)})`;
    }

    const linkableStandalone = allSlots.filter(
      (s) => !s.linkedTaskId && !isSchoolSlot(s),
    );

    return {
      subj,
      stageTheme,
      unit,
      imp,
      deadlineLabel,
      unitCovered,
      sessions,
      totalSessions,
      completedSessionsCount,
      unscheduledSessionOrders,
      doneSub,
      totalSub,
      overallPct,
      wrapXp,
      totalXpAvailable,
      totalCryAvailable,
      upNextSession,
      firstQueuedSession,
      momentumHook,
      linkableStandalone,
    };
  }, [
    task,
    stats,
    allSlots,
    missedItems,
    todayISO,
    unitCoveredMap,
    alreadySlotRewarded,
    rushActive,
  ]);

  useEffect(() => {
    if (computed?.upNextSession) {
      setSelectedSessionId(computed.upNextSession.slot.id);
    } else {
      setSelectedSessionId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  if (!task || !stats || !computed || typeof document === 'undefined') return null;

  const activeSession =
    computed.sessions.find((s) => s.slot.id === selectedSessionId) ??
    computed.upNextSession ??
    computed.sessions[0] ??
    null;

  const targetScheduleSession =
    activeSession && activeSession.isQueued
      ? activeSession
      : computed.firstQueuedSession ?? activeSession;

  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const clampedPct = Math.max(0, Math.min(100, computed.overallPct));
  const ringOffset = ringCircumference * (1 - clampedPct / 100);
  const cometAngleRad = ((clampedPct / 100) * 360 - 90) * (Math.PI / 180);
  const cometX = 56 + ringRadius * Math.cos(cometAngleRad);
  const cometY = 56 + ringRadius * Math.sin(cometAngleRad);

  const handleAddSessionChecklistItem = (slot: TimetableSlot) => {
    if (!onUpdateSlot) return;
    const draft = (sessionCheckDrafts[slot.id] ?? '').trim();
    if (!draft) return;
    haptics.tick();
    const existing = slot.checklist ?? [];
    onUpdateSlot({
      ...slot,
      checklist: [
        ...existing,
        {
          id: `chk-${Date.now()}-${existing.length}`,
          text: draft,
          done: false,
        },
      ],
    });
    setSessionCheckDrafts((prev) => ({ ...prev, [slot.id]: '' }));
  };

  const handleToggleSessionChecklistItem = (
    slot: TimetableSlot,
    itemId: string,
    currentlyDone: boolean,
  ) => {
    if (!onUpdateSlot) return;
    haptics.tick();
    if (!currentlyDone) {
      setFlashSubId(itemId);
      window.setTimeout(() => setFlashSubId(null), 700);
    }
    onUpdateSlot({
      ...slot,
      checklist: (slot.checklist ?? []).map((c) =>
        c.id === itemId ? { ...c, done: !c.done } : c,
      ),
    });
  };

  const handleResetSessionChecks = (slot: TimetableSlot) => {
    if (!onUpdateSlot) return;
    const list = slot.checklist ?? [];
    if (list.length === 0) return;
    haptics.tap();
    const base = Date.now();
    onUpdateSlot({
      ...slot,
      checklist: list.map((c, idx) => ({
        id: `chk-${base}-${idx}`,
        text: c.text,
        done: false,
      })),
    });
  };

  const handleChangeSessionKind = (slot: TimetableSlot, nextKind: SessionKind) => {
    if (!onUpdateSlot) return;
    haptics.tick();
    const nextCategory: SlotCategory = SESSION_KIND_META[nextKind].category;
    onUpdateSlot({
      ...slot,
      category: nextCategory,
      sessionKind: nextKind,
      playbackSpeed: nextKind === 'recording' ? (slot.playbackSpeed ?? 1.25) : undefined,
    });
  };

  const handleChangeSessionDuration = (slot: TimetableSlot, mins: number) => {
    if (!onUpdateSlot) return;
    haptics.tick();
    if (slot.isUnscheduled) {
      onUpdateSlot({ ...slot, plannedDurationMins: mins });
    } else {
      const startM = toMinutes(slot.startTime);
      const endM = Math.min(1440, startM + mins);
      onUpdateSlot({
        ...slot,
        endTime: minutesToHHMM(endM),
        plannedDurationMins: mins,
      });
    }
  };

  const handleAddNewSession = () => {
    if (!onAddSlot) return;
    haptics.tick();
    const nextIdx = computed.totalSessions + 1;
    const dur = Math.max(15, task.defaultSessionMins || 60);
    const newId = `session-${task.id}-${Date.now()}`;
    const newSession: TimetableSlot = {
      id: newId,
      day: 'Mon',
      startTime: '18:00',
      endTime: minutesToHHMM(Math.min(1440, toMinutes('18:00') + dur)),
      category: 'self-study',
      sessionKind: 'study',
      subject: task.subject,
      unitId: task.unitId,
      title: `Session ${nextIdx}`,
      subtitle: `${task.title} · ${nextIdx}`,
      autoBlock: task.autoBlockDefault,
      mode: 'online',
      travelBeforeMins: 0,
      travelAfterMins: 0,
      linkedTaskId: task.id,
      seriesDayIndex: nextIdx,
      seriesOrder: nextIdx,
      isUnscheduled: true,
      plannedDurationMins: dur,
      importance: task.importance,
      deadlineISO: task.deadlineISO,
    };
    onAddSlot(newSession);
    onUpdateTask({ ...task, plannedDays: nextIdx });
    setSelectedSessionId(newId);
  };

  const handleMoveSessionOrder = (currentIndex: number, delta: -1 | 1) => {
    if (!onUpdateSlot) return;
    const swapIndex = currentIndex + delta;
    if (swapIndex < 0 || swapIndex >= computed.sessions.length) return;
    haptics.tick();
    const a = computed.sessions[currentIndex].slot;
    const b = computed.sessions[swapIndex].slot;
    const orderA = currentIndex + 1;
    const orderB = swapIndex + 1;
    onUpdateSlot({ ...a, seriesOrder: orderB, seriesDayIndex: orderB });
    onUpdateSlot({ ...b, seriesOrder: orderA, seriesDayIndex: orderA });
  };

  const handleRemoveSessionFromSeries = (slot: TimetableSlot) => {
    haptics.tap();
    onDeleteLinkedSlot(slot.id);
    const nextCount = Math.max(0, computed.totalSessions - 1);
    onUpdateTask({ ...task, plannedDays: Math.max(1, nextCount) });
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

  const handleToggleGeneralItem = (itemId: string, currentlyDone: boolean) => {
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

  const filteredLinkable = computed.linkableStandalone.filter((s) => {
    const q = linkSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.title.toLowerCase().includes(q) ||
      SUBJECT_META[s.subject].name.toLowerCase().includes(q) ||
      formatSessionKindLabel(s).toLowerCase().includes(q)
    );
  });

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${task.title} series view`}
      className="animate-overlay-in fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#E4F1FF] text-[#07142B] dark:bg-[#020612] dark:text-white"
    >
      {/* Ambient Subject Prism Atmosphere */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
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
      <header className="ios-glass-topbar relative z-20 shrink-0 px-4 py-2.5 sm:px-6">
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

          {task.status === 'active' && targetScheduleSession ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onSuggestSlot(task, targetScheduleSession.orderNum, targetScheduleSession.slot);
              }}
              className={`tactile-press inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r px-3.5 text-xs font-bold text-white shadow-md whitespace-nowrap ${computed.stageTheme.ctaGrad}`}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Schedule S{targetScheduleSession.orderNum}</span>
            </button>
          ) : task.status === 'completed' ? (
            <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
              <Check className="h-4 w-4 stroke-[2.75]" />
              <span>Completed</span>
            </span>
          ) : (
            <div className="w-16 shrink-0" />
          )}
        </div>
      </header>

      <div className="sheet-scroll relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-4xl space-y-4 px-4 pb-32 pt-4 sm:px-6">
        {/* 1. HERO SERIES CARD */}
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
                  {computed.completedSessionsCount}/{computed.totalSessions}{' '}
                  {computed.totalSessions === 1 ? 'Session' : 'Sessions'}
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
                <span className="truncate">{computed.momentumHook}</span>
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
                  <span className="text-[#0B234A]/60 dark:text-sky-200/70">Checks </span>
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

          {/* Interactive Connected Sessions Rail */}
          {computed.sessions.length > 0 && (
            <div className="mt-4 border-t border-white/35 pt-3.5 dark:border-sky-300/15">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                <span>Connected Sessions</span>
                <span className="tabular-nums">
                  {computed.completedSessionsCount} of {computed.totalSessions} complete
                </span>
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {computed.sessions.map((s) => {
                  const isSelected = activeSession?.slot.id === s.slot.id;
                  const slotStatus = s.entry?.status;
                  const tone = s.isDone
                    ? 'border-emerald-500/60 bg-emerald-500/18 text-emerald-800 dark:text-emerald-200'
                    : slotStatus === 'overdue'
                      ? 'border-orange-500/60 bg-orange-500/15 text-orange-800 dark:text-orange-200'
                      : !s.isQueued
                        ? 'border-sky-500/50 bg-sky-500/14 text-blue-800 dark:text-cyan-200'
                        : 'border-white/45 bg-white/30 text-[#0B234A]/75 dark:border-sky-300/20 dark:bg-sky-950/35 dark:text-sky-200/80';

                  return (
                    <button
                      key={`rail-${s.slot.id}`}
                      type="button"
                      onClick={() => {
                        haptics.tick();
                        setSelectedSessionId(s.slot.id);
                      }}
                      className={`tactile-press inline-flex min-h-[36px] max-w-[190px] items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-transform whitespace-nowrap ${tone} ${
                        isSelected
                          ? 'ring-2 ring-blue-500/75 dark:ring-cyan-300/80'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      {s.isDone && <Check className="h-3 w-3 shrink-0 stroke-[3]" />}
                      <span className="tabular-nums shrink-0 opacity-75">S{s.orderNum}</span>
                      <span className="truncate">{s.slot.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 2. CONNECTED SESSIONS LIST */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#07142B] dark:text-white">
                Sessions ({computed.totalSessions})
              </h2>
              <p className="text-[11px] text-[#0B234A]/68 dark:text-sky-200/75">
                Name each session, pick Class or Self-Study mode, add checkboxes & schedule
              </p>
            </div>

            {task.status === 'active' &&
              onSuggestAllOpenDays &&
              computed.unscheduledSessionOrders.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onSuggestAllOpenDays(task, computed.unscheduledSessionOrders);
                  }}
                  className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-blue-700 dark:text-cyan-300 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Auto-Fit {computed.unscheduledSessionOrders.length} Queued</span>
                </button>
              )}
          </div>

          <div className="space-y-2.5">
            {computed.sessions.map((sObj, idx) => {
              const { slot, orderNum, entry, items, doneCount, isQueued, isDone, durationMins, sessionKind } = sObj;
              const isSelected = activeSession?.slot.id === slot.id;
              const isPartial = entry?.status === 'partial';
              const isOverdue = entry?.status === 'overdue';
              const slotReward = computeSlotReward(slot, missedItems);
              const xpPreview = rushActive ? slotReward.xp * 2 : slotReward.xp;
              const kindMeta = SESSION_KIND_META[sessionKind];
              const isClassCat = slot.category === 'class';

              const cardSurface = isDone
                ? 'border-emerald-400/50 bg-emerald-500/10 dark:border-emerald-400/30 dark:bg-emerald-500/12'
                : isSelected
                  ? 'border-blue-400/65 bg-white/55 shadow-md dark:border-cyan-300/45 dark:bg-sky-950/55'
                  : 'border-white/55 bg-white/38 dark:border-sky-300/18 dark:bg-sky-950/32';

              return (
                <div
                  key={`session-card-${slot.id}`}
                  className={`ios-glass rounded-[26px] border transition-colors ${cardSurface}`}
                >
                  {/* Session Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 p-4">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.success();
                          onToggleLinkedSlotComplete(slot);
                        }}
                        aria-label={isDone ? `Unmark ${slot.title}` : `Complete ${slot.title}`}
                        className={`tactile-press relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-extrabold transition-colors before:absolute before:-inset-1.5 before:content-[''] ${
                          isDone
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : isOverdue
                              ? 'border-orange-500 bg-orange-500/20 text-orange-700 dark:text-orange-200'
                              : isSelected
                                ? 'border-blue-500 bg-blue-600 text-white dark:border-cyan-300 dark:bg-cyan-400 dark:text-[#04143B]'
                                : 'border-blue-500/35 bg-white/40 text-[#07142B] dark:border-sky-300/30 dark:bg-sky-950/40 dark:text-white'
                        }`}
                      >
                        {isDone ? <Check className="h-4 w-4 stroke-[3]" /> : `S${orderNum}`}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          setSelectedSessionId(isSelected ? null : slot.id);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p
                          className={`truncate text-sm font-bold text-[#07142B] dark:text-white ${
                            isDone ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {slot.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#0B234A]/72 dark:text-sky-200/75">
                          <span className={`font-bold ${kindMeta.badgeText}`}>
                            {formatSessionKindLabel(slot)}
                          </span>
                          <span className="opacity-35" aria-hidden="true">·</span>
                          <span className="tabular-nums font-semibold">
                            {formatDuration(durationMins)}
                          </span>
                          <span className="opacity-35" aria-hidden="true">·</span>
                          {!isQueued && entry ? (
                            <span
                              className={`tabular-nums font-semibold ${
                                isOverdue
                                  ? 'text-orange-600 dark:text-orange-300'
                                  : isDone
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-blue-700 dark:text-cyan-300'
                              }`}
                            >
                              {entry.slot.day} {formatShortDateISO(entry.dateISO)}{' '}
                              {formatTime12h(entry.slot.startTime)}
                              {isPartial ? ` (${formatDuration(entry.loggedMins)})` : ''}
                            </span>
                          ) : (
                            <span className="font-medium opacity-80">
                              Queued (+{xpPreview} XP)
                            </span>
                          )}
                          {items.length > 0 && (
                            <>
                              <span className="opacity-35" aria-hidden="true">·</span>
                              <span className="tabular-nums font-semibold">
                                {doneCount}/{items.length} checks
                              </span>
                            </>
                          )}
                        </div>
                      </button>
                    </div>

                    {/* Session Controls */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isQueued ? (
                        <>
                          {!isDone && (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                onOpenPartialModal(
                                  slot,
                                  entry?.loggedMins || Math.round(durationMins / 2),
                                );
                              }}
                              title="Log partial minutes"
                              className="tactile-press inline-flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {onUnscheduleSlot && !isDone && (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                onUnscheduleSlot(slot.id);
                              }}
                              title="Unschedule (keep session & checkboxes in series)"
                              className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold whitespace-nowrap"
                            >
                              <span>Unschedule</span>
                            </button>
                          )}
                        </>
                      ) : (
                        task.status === 'active' &&
                        !isDone && (
                          <>
                            {onManualSlot && (
                              <button
                                type="button"
                                onClick={() => {
                                  haptics.tap();
                                  onManualSlot(task, orderNum, slot);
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
                                onSuggestSlot(task, orderNum, slot);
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
                          setSelectedSessionId(isSelected ? null : slot.id);
                        }}
                        aria-label={`Edit ${slot.title}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#0B234A]/65 dark:text-sky-200/75"
                      >
                        {isSelected ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Full Session Editor */}
                  <LiquidAccordion open={isSelected}>
                    <div className="space-y-3 border-t border-white/35 px-4 pb-4 pt-3 dark:border-sky-300/15">
                      {/* Session Name */}
                      <div>
                        <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                          Session Name (Displayed on Timetable & Today)
                        </label>
                        <input
                          type="text"
                          value={slot.title}
                          disabled={!onUpdateSlot}
                          onChange={(e) =>
                            onUpdateSlot?.({ ...slot, title: e.target.value })
                          }
                          placeholder="e.g., Lec 04 Recording, 2022 Essay Q1–Q4..."
                          className="ios-glass-control mt-1 min-h-[42px] w-full rounded-full px-4 text-xs font-semibold focus:outline-none"
                        />
                      </div>

                      {/* Two-Tier Category Selector */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                            Main Mode
                          </label>
                          <div className="ios-glass-control mt-1 grid grid-cols-2 gap-1 rounded-full p-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleChangeSessionKind(
                                  slot,
                                  isClassCat ? sessionKind : 'live',
                                )
                              }
                              className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                                isClassCat
                                  ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                                  : 'text-[#0B234A]/75 dark:text-sky-200/80'
                              }`}
                            >
                              Class
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleChangeSessionKind(
                                  slot,
                                  !isClassCat ? sessionKind : 'study',
                                )
                              }
                              className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                                !isClassCat
                                  ? 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500'
                                  : 'text-[#0B234A]/75 dark:text-sky-200/80'
                              }`}
                            >
                              Self-Study
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                            {isClassCat ? 'Class Format' : 'Study Focus'}
                          </label>
                          <div
                            className={`ios-glass-control mt-1 grid gap-1 rounded-full p-1 ${
                              isClassCat ? 'grid-cols-3' : 'grid-cols-2'
                            }`}
                          >
                            {(isClassCat
                              ? CLASS_SESSION_KINDS
                              : SELF_STUDY_SESSION_KINDS
                            ).map((k) => {
                              const meta = SESSION_KIND_META[k];
                              const active = sessionKind === k;
                              return (
                                <button
                                  key={k}
                                  type="button"
                                  onClick={() => handleChangeSessionKind(slot, k)}
                                  className={`min-h-[34px] rounded-full px-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                    active
                                      ? meta.pillActive
                                      : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                  }`}
                                >
                                  {k === 'live' ? 'Live' : meta.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Playback Speed for Recordings */}
                      {sessionKind === 'recording' && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                            Playback Speed
                          </span>
                          <div className="ios-glass-control grid grid-cols-4 gap-1 rounded-full p-1">
                            {SPEED_OPTIONS.map((sp) => (
                              <button
                                key={sp}
                                type="button"
                                onClick={() => {
                                  haptics.tick();
                                  onUpdateSlot?.({ ...slot, playbackSpeed: sp });
                                }}
                                className={`tabular-nums min-h-[30px] rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
                                  (slot.playbackSpeed ?? 1) === sp
                                    ? 'bg-sky-600 text-white shadow-sm dark:bg-cyan-500'
                                    : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                }`}
                              >
                                {sp}×
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Duration + Auto-Lock */}
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                            Duration
                          </label>
                          <div className="ios-glass-control mt-1 grid grid-cols-5 gap-1 rounded-full p-1">
                            {SESSION_DURATION_QUICK.map((m) => (
                              <button
                                key={m}
                                type="button"
                                onClick={() => handleChangeSessionDuration(slot, m)}
                                className={`tabular-nums min-h-[32px] rounded-full text-[11px] font-semibold transition-colors ${
                                  durationMins === m
                                    ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500'
                                    : 'text-[#0B234A]/75 dark:text-sky-200/80'
                                }`}
                              >
                                {formatDuration(m)}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-end">
                          <div className="ios-glass-control flex min-h-[42px] w-full items-center justify-between rounded-full px-3.5 text-xs font-medium">
                            <span className="inline-flex items-center gap-1.5">
                              <Lock className="h-3.5 w-3.5 text-emerald-500" />
                              <span>Auto-Lock Phone</span>
                            </span>
                            <LiquidSwitch
                              checked={slot.autoBlock}
                              onToggle={() =>
                                onUpdateSlot?.({ ...slot, autoBlock: !slot.autoBlock })
                              }
                              ariaLabel="Toggle Auto-Lock Phone"
                              activeColorClass="bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Session Checkboxes */}
                      <div className="space-y-2 border-t border-white/30 pt-2.5 dark:border-sky-300/15">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                          <span>Session Checkboxes</span>
                          <div className="flex items-center gap-2">
                            {doneCount > 0 && (
                              <button
                                type="button"
                                onClick={() => handleResetSessionChecks(slot)}
                                className="text-blue-700 hover:underline dark:text-cyan-300"
                              >
                                Reset Checks
                              </button>
                            )}
                            <span className="tabular-nums text-emerald-700 dark:text-emerald-300">
                              +{XP_VALUES.checklistSubItem} XP each
                            </span>
                          </div>
                        </div>

                        {items.length > 0 ? (
                          <div className="space-y-1.5">
                            {items.map((item) => (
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
                                  onClick={() =>
                                    handleToggleSessionChecklistItem(slot, item.id, item.done)
                                  }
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
                                    onUpdateSlot?.({
                                      ...slot,
                                      checklist: items.filter((c) => c.id !== item.id),
                                    })
                                  }
                                  aria-label="Remove checkbox item"
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#0B234A]/50 hover:text-amber-600 dark:text-sky-200/50"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-[#0B234A]/65 dark:text-sky-200/70">
                            No checkboxes in this session yet (e.g., Q1–Q10, summary notes, watch up to 1:15).
                          </p>
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={sessionCheckDrafts[slot.id] ?? ''}
                            onChange={(e) =>
                              setSessionCheckDrafts((prev) => ({
                                ...prev,
                                [slot.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && (sessionCheckDrafts[slot.id] ?? '').trim()) {
                                e.preventDefault();
                                handleAddSessionChecklistItem(slot);
                              }
                            }}
                            placeholder="Add checkbox inside this session..."
                            className="ios-glass-control min-h-[42px] flex-1 rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddSessionChecklistItem(slot)}
                            disabled={!(sessionCheckDrafts[slot.id] ?? '').trim()}
                            className="ios-glass-control tactile-press min-h-[42px] rounded-full px-4 text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
                          >
                            + Add
                          </button>
                        </div>
                      </div>

                      {/* Session Notes */}
                      <div>
                        <input
                          type="text"
                          value={slot.notes ?? ''}
                          onChange={(e) =>
                            onUpdateSlot?.({
                              ...slot,
                              notes: e.target.value || undefined,
                            })
                          }
                          placeholder="Session notes (e.g., timestamps, tute pages, weak spots)..."
                          className="ios-glass-control min-h-[40px] w-full rounded-full px-4 text-xs placeholder:text-[#0B234A]/45 focus:outline-none dark:placeholder:text-sky-200/45"
                        />
                      </div>

                      {/* Reorder / Detach / Remove Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          {computed.sessions.length > 1 && (
                            <>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveSessionOrder(idx, -1)}
                                className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-35"
                                title="Move session up"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === computed.sessions.length - 1}
                                onClick={() => handleMoveSessionOrder(idx, 1)}
                                className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-35"
                                title="Move session down"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {onLinkSlotToSeries && (
                            <button
                              type="button"
                              onClick={() => {
                                haptics.tap();
                                onLinkSlotToSeries(slot.id, null);
                              }}
                              className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-[#0B234A]/80 dark:text-sky-200/85"
                            >
                              <Unlink className="h-3 w-3" />
                              <span>Detach</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveSessionFromSeries(slot)}
                            className="ios-glass-control tactile-press inline-flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11px] font-semibold text-orange-600 dark:text-orange-300"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </LiquidAccordion>
                </div>
              );
            })}
          </div>

          {/* Add New Session / Link Existing Standalone Session */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {onAddSlot && (
              <button
                type="button"
                onClick={handleAddNewSession}
                className="ios-glass-control tactile-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-blue-700 dark:text-cyan-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Session {computed.totalSessions + 1}</span>
              </button>
            )}
            {onLinkSlotToSeries && computed.linkableStandalone.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setLinkPickerOpen(true);
                }}
                className="ios-glass-control tactile-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-[#07142B] dark:text-sky-100"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Link Existing Session ({computed.linkableStandalone.length})</span>
              </button>
            )}
          </div>
        </section>

        {/* 3. SECONDARY SECTION (Notes & Backlog | Series Details) */}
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
              {task.checklist.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-[#0B234A]/70 dark:text-sky-200/75">
                    Series Backlog Items
                    {activeSession && onUpdateSlot
                      ? ` (tap → S${activeSession.orderNum} to move into selected session)`
                      : ''}
                  </p>
                  {task.checklist.map((item) => (
                    <div
                      key={item.id}
                      className="ios-glass-control flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleGeneralItem(item.id, item.done)}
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
                        {activeSession && onUpdateSlot && (
                          <button
                            type="button"
                            onClick={() => {
                              haptics.tick();
                              const targetSlot = activeSession.slot;
                              onUpdateSlot({
                                ...targetSlot,
                                checklist: [
                                  ...(targetSlot.checklist ?? []),
                                  { id: item.id, text: item.text, done: item.done },
                                ],
                              });
                              onUpdateTask({
                                ...task,
                                checklist: task.checklist.filter((c) => c.id !== item.id),
                              });
                            }}
                            className="rounded-full bg-blue-500/15 px-2.5 py-1 text-[10.5px] font-bold text-blue-700 dark:text-cyan-300 whitespace-nowrap"
                          >
                            &rarr; S{activeSession.orderNum}
                          </button>
                        )}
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
                  placeholder="Add series backlog sub-topic..."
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
                placeholder="Series study notes, syllabus goals, or key references..."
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
                    Series Focus
                  </label>
                  <div className="ios-glass-control mt-1 grid grid-cols-3 gap-1 rounded-full p-1">
                    {(
                      [
                        { id: 'task', label: 'Unit / Topic' },
                        { id: 'homework', label: 'Homework' },
                        { id: 'missed', label: 'Catch-Up' },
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                    Default Mins / New Session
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
      </div>

      {/* Link Existing Standalone Session Sheet */}
      <CrystalSheet
        open={linkPickerOpen}
        onClose={() => setLinkPickerOpen(false)}
        zIndexClass="z-[70]"
        maxWidthClass="max-w-md"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">Link Existing Session</h3>
            <p className="text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
              Connect a standalone Class or Self-Study session into {task.title}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLinkPickerOpen(false)}
            aria-label="Close link picker"
            className="ios-glass-control inline-flex h-9 w-9 items-center justify-center rounded-full"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={linkSearch}
          onChange={(e) => setLinkSearch(e.target.value)}
          placeholder="Search sessions..."
          className="ios-glass-control mt-3 min-h-[42px] w-full rounded-full px-4 text-xs focus:outline-none"
        />

        <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-0.5">
          {filteredLinkable.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#0B234A]/65 dark:text-sky-200/70">
              No standalone sessions match.
            </p>
          ) : (
            filteredLinkable.map((cand) => {
              const sMeta = SUBJECT_META[cand.subject];
              return (
                <button
                  key={cand.id}
                  type="button"
                  onClick={() => {
                    haptics.success();
                    onLinkSlotToSeries?.(cand.id, task.id);
                    setLinkPickerOpen(false);
                    setSelectedSessionId(cand.id);
                  }}
                  className="ios-glass-control tactile-press flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[20px] px-3.5 py-2 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#07142B] dark:text-white">
                      {cand.title}
                    </p>
                    <p className="truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
                      <span className={`font-semibold ${sMeta.text}`}>{sMeta.short}</span>
                      {' · '}
                      {formatSessionKindLabel(cand)}
                      {' · '}
                      {cand.isUnscheduled
                        ? `Queued (${formatDuration(cand.plannedDurationMins ?? 60)})`
                        : cand.specificDateISO
                          ? `${formatShortDateISO(cand.specificDateISO)} ${formatTime12h(cand.startTime)}`
                          : `Weekly ${cand.day} ${formatTime12h(cand.startTime)}`}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-bold text-blue-700 dark:text-cyan-300">
                    + Link
                  </span>
                </button>
              );
            })
          )}
        </div>
      </CrystalSheet>

      {/* Slim Pinned Floating Bottom Command Dock */}
      <div
        className="pointer-events-none absolute inset-x-3 z-30"
        style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      >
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

          {task.status === 'active' && targetScheduleSession && (
            <div className="flex shrink-0 items-center gap-1.5">
              {onManualSlot && (
                <button
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    onManualSlot(
                      task,
                      targetScheduleSession.orderNum,
                      targetScheduleSession.slot,
                    );
                  }}
                  className="ios-glass-control tactile-press inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-[#07142B] whitespace-nowrap dark:text-white"
                >
                  <Clock className="h-4 w-4" />
                  <span className="hidden sm:inline">Manual S{targetScheduleSession.orderNum}</span>
                  <span className="sm:hidden">Manual</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  onSuggestSlot(
                    task,
                    targetScheduleSession.orderNum,
                    targetScheduleSession.slot,
                  );
                }}
                className={`tactile-press inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r px-4 text-xs font-bold text-white shadow-lg whitespace-nowrap ${computed.stageTheme.ctaGrad}`}
              >
                <CalendarPlus className="h-4 w-4" />
                <span>Auto S{targetScheduleSession.orderNum}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
});
