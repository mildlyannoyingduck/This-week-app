import { ArrowLeft, Bell, Check, Sparkles, TrendingDown, TrendingUp, Undo2, X } from 'lucide-react';
import {
  Component,
  ErrorInfo,
  ReactNode,
  TouchEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AppearanceSheet } from './components/AppearanceSheet';
import { AutoPlanDaySheet } from './components/AutoPlanDaySheet';
import { BottomNav } from './components/BottomNav';
import { BounceBackSheet } from './components/BounceBackSheet';
import { CountdownView } from './components/CountdownView';
import { DayView } from './components/DayView';
import { CrystalSheet, useBodyScrollLock } from './components/FluidControls';
import { FocusRushSheet } from './components/FocusRushSheet';
import { LeagueCrest } from './components/LeagueCrest';
import { LiquidRefractionDefs } from './components/LiquidRefractionDefs';
import { LiveFocusSessionModal } from './components/LiveFocusSessionModal';
import { MissedView } from './components/MissedView';
import { PapersView } from './components/PapersView';
import { PermissionsSheet } from './components/PermissionsSheet';
import { PlannerView } from './components/PlannerView';
import { ReviseLoopSheet } from './components/ReviseLoopSheet';
import { SlotCheckInModal } from './components/SlotCheckInModal';
import { SmartSlotPickerSheet } from './components/SmartSlotPickerSheet';
import { TimetableView } from './components/TimetableView';
import type { BounceBackApplyPayload } from './components/BounceBackSheet';
import type { PendingCheckInItem } from './components/SlotCheckInModal';
import type { SmartSlotPickerPayload } from './components/SmartSlotPickerSheet';
import { TopBar } from './components/TopBar';
import { WeeklyFocusSuggestSheet } from './components/WeeklyFocusSuggestSheet';
import { XPArenaOverlay } from './components/XPArenaOverlay';
import {
  buildCleanDefaultClassSlots,
  findSyllabusUnit,
  isSchoolSlot,
  SUBJECT_META,
} from './data/previewData';
import { useScheduleEngine } from './hooks/useScheduleEngine';
import {
  fetchNativePermissions,
  fetchNativeVaultSnapshot,
  syncNativeBlockerAndAlarms,
  syncNativeVaultSnapshot,
} from './native/thisWeekBridge';
import {
  AbilityId,
  AppearanceStudioConfig,
  CrestFrameId,
  DayCompletionLog,
  DayOfWeek,
  FridayAnchor,
  FridayWeekMode,
  FridayWeekOverrides,
  MissedLessonItem,
  NativePermissionStatus,
  PaperEntry,
  ProgressionState,
  ProgressLogEntry,
  RevisionStage,
  RingSkinId,
  SeriesTemplate,
  SlotCheckInEntry,
  SlotSuggestion,
  StudyChecklistItem,
  StudyTask,
  SubjectId,
  TabId,
  TimetableSlot,
  UndoEntry,
  VaultArtifactId,
} from './types';
import { AutoPlanDraftBlock } from './utils/autoPlanDay';
import {
  addDaysISO,
  diffDaysISO,
  formatShortDateISO,
  getCurrentWeekDays,
  getDayOfWeek,
  getMondayISOForDate,
  getTodayISO,
  getWeekDaysForOffset,
  parseISODateLocal,
} from './utils/dateUtils';
import { haptics } from './utils/haptics';
import { installGlobalWaterRipples } from './utils/liquidMotion';
import {
  ABILITIES,
  applyProgressDelta,
  ArenaBountyItem,
  AURORA_THEMES,
  computeMissedItemReward,
  computePaperLogReward,
  computePaperReviewReward,
  computeSlotPenalty,
  computeSlotReward,
  computeTaskReward,
  CREST_FRAMES,
  CRYSTAL_VALUES,
  crystalsFromXp,
  DEFAULT_STUDIO_CONFIG,
  evaluateArenaBounties,
  getLeagueSpec,
  isAbilityActive,
  isFocusRushActive,
  isLeagueAtLeast,
  processZenithWeeklyReset,
  RecalculationSummary,
  recalculateProgressionFromHistory,
  resolveEffectiveStudio,
  RING_SKINS,
  TACTICAL_GEAR,
  VAULT_ARTIFACTS,
  XP_RULES_VERSION,
  XP_VALUES,
} from './utils/progressionEngine';
import {
  getActiveSlotsForSchedule,
  getActiveSlotsForWeek,
  isSlotActiveOnDate,
  resolveFridayModeForWeek,
  SuggestedWeeklyTaskPlan,
  suggestSlotsForTask,
  suggestWeekRebalancePlan,
  WeekRebalanceProposalItem,
} from './utils/schedulerEngine';
import { evaluateSeriesMomentum, isSessionDoneForSeries } from './utils/seriesAnalytics';
import { createUndoEntry, popUndoEntry, pushUndoEntry } from './utils/undoStore';
import {
  applyVaultBundle,
  CANONICAL_FRIDAY_ANCHOR,
  exportVaultJson,
  hasAnySavedLocalData,
  loadCalmBackdrop,
  loadDailyLogs,
  loadFridayAnchor,
  loadFridayOverrides,
  loadGlassTransparency,
  loadManualLockUntil,
  loadMissedLessons,
  loadPapers,
  loadProgressionState,
  loadSeriesTemplates,
  loadSlots,
  loadStudioConfig,
  loadTasks,
  loadThemeDark,
  loadUnitCoveredMap,
  loadVaultFromIndexedDB,
  parseVaultBundle,
  parseVaultBundleWithReport,
  saveCalmBackdrop,
  saveDailyLogs,
  saveFridayAnchor,
  saveFridayOverrides,
  saveGlassTransparency,
  saveManualLockUntil,
  saveMissedLessons,
  savePapers,
  saveProgressionState,
  saveSeriesTemplates,
  saveSlots,
  saveStudioConfig,
  saveTasks,
  saveThemeDark,
  saveUnitCoveredMap,
  saveVaultToIndexedDB,
  ThisWeekBackupBundle,
} from './utils/storage';
import { formatDuration, formatTime12h, getDurationMinutes, getEffectiveDurationMinutes, toMinutes } from './utils/timeUtils';
import {
  computeDailyGrindDuel,
  computeDatePureMinutes,
  computeWeeklyGrindDuel,
  evaluateDailyStudyGrade,
  evaluateWeeklyStudyGrade,
  GRIND_REWARDS,
} from './utils/studyGrades';
import {
  applyA07PerfClass,
  applyGlassTransparencyVars,
  applyStudioAppearanceVars,
} from './utils/transparency';

const TAB_ORDER: TabId[] = ['day', 'timetable', 'planner', 'missed', 'papers'];

const PARTICLE_SEEDS = [
  { left: '6%', top: '76%', delay: '0s', dur: '9.5s', size: 7 },
  { left: '15%', top: '84%', delay: '1.4s', dur: '11s', size: 6 },
  { left: '24%', top: '68%', delay: '2.6s', dur: '8.5s', size: 8 },
  { left: '34%', top: '88%', delay: '0.7s', dur: '12s', size: 5 },
  { left: '43%', top: '72%', delay: '2.1s', dur: '10s', size: 7 },
  { left: '52%', top: '82%', delay: '3.6s', dur: '9s', size: 6 },
  { left: '61%', top: '65%', delay: '1.1s', dur: '11.5s', size: 8 },
  { left: '70%', top: '79%', delay: '3.0s', dur: '9.5s', size: 6 },
  { left: '79%', top: '87%', delay: '0.5s', dur: '10.5s', size: 7 },
  { left: '88%', top: '71%', delay: '2.4s', dur: '9s', size: 6 },
  { left: '12%', top: '48%', delay: '1.9s', dur: '11s', size: 5 },
  { left: '39%', top: '52%', delay: '0.4s', dur: '10s', size: 6 },
  { left: '67%', top: '46%', delay: '3.3s', dur: '11.5s', size: 7 },
  { left: '91%', top: '56%', delay: '1.5s', dur: '10.5s', size: 5 },
  { left: '27%', top: '34%', delay: '2.8s', dur: '12s', size: 6 },
];

class ViewErrorBoundary extends Component<
  {
    children: ReactNode;
    resetKey?: string;
    silentFallback?: boolean;
    modalMode?: boolean;
    onRecover?: () => void;
  },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('View boundary caught error:', error, info);
  }

  componentDidUpdate(prevProps: { resetKey?: string }): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    if (this.props.silentFallback) return null;
    if (this.props.modalMode) {
      const handleCloseRecovered = () => {
        this.setState({ hasError: false });
        this.props.onRecover?.();
      };
      return (
        <CrystalSheet open onClose={handleCloseRecovered} zIndexClass="z-[85]" maxWidthClass="max-w-sm">
          <div className="py-2 text-center">
            <p className="text-sm font-bold text-[#07142B] dark:text-white">
              Could not display this panel
            </p>
            <p className="mt-1 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
              Tap retry to reload safely or close to return.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCloseRecovered}
                className="ios-glass-control min-h-[38px] rounded-full px-4 text-xs font-semibold text-[#07142B] dark:text-white"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="min-h-[38px] rounded-full bg-blue-600 px-4 text-xs font-semibold text-white"
              >
                Retry Panel
              </button>
            </div>
          </div>
        </CrystalSheet>
      );
    }
    return (
      <div className="mx-auto my-8 max-w-md px-4">
        <div className="ios-glass rounded-[28px] p-5 text-center">
          <p className="text-sm font-bold text-[#07142B] dark:text-white">
            Could not display this view
          </p>
          <p className="mt-1 text-xs text-[#0B234A]/70 dark:text-sky-200/75">
            Tap retry to reload this panel without losing your data.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="mt-3 inline-flex min-h-[38px] items-center justify-center rounded-full bg-blue-600 px-4 text-xs font-semibold text-white"
          >
            Retry View
          </button>
        </div>
      </div>
    );
  }
}

export default function App() {
  const hadLocalDataAtBootRef = useRef<boolean | null>(null);
  if (hadLocalDataAtBootRef.current === null) {
    hadLocalDataAtBootRef.current = hasAnySavedLocalData();
  }
  const [vaultBootReady, setVaultBootReady] = useState<boolean>(() =>
    Boolean(hadLocalDataAtBootRef.current),
  );

  const [activeTab, setActiveTab] = useState<TabId>('day');
  const [tabDirection, setTabDirection] = useState<'right' | 'left' | 'none'>('none');
  const [isDark, setIsDark] = useState<boolean>(() => loadThemeDark());
  const [glassTransparency, setGlassTransparency] = useState<number>(() =>
    loadGlassTransparency(),
  );
  const [calmBackdrop, setCalmBackdrop] = useState<boolean>(() => loadCalmBackdrop());
  const [blockerModalOpen, setBlockerModalOpen] = useState<boolean>(false);
  const [appearanceOpen, setAppearanceOpen] = useState<boolean>(false);
  const [abilitiesOpen, setAbilitiesOpen] = useState<boolean>(false);
  const [examCountdownOpen, setExamCountdownOpen] = useState<boolean>(false);
  const [weeklyFocusSuggestOpen, setWeeklyFocusSuggestOpen] = useState<boolean>(false);
  const [autoPlanOpen, setAutoPlanOpen] = useState<boolean>(false);
  const [bounceBackOpen, setBounceBackOpen] = useState<boolean>(false);
  const [permissionsOpen, setPermissionsOpen] = useState<boolean>(false);
  const [nativePerms, setNativePerms] = useState<NativePermissionStatus | null>(null);
  const [isTimetableDragging, setIsTimetableDragging] = useState<boolean>(false);

  const [slots, setSlots] = useState<TimetableSlot[]>(() => loadSlots());
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [fridayAnchor, setFridayAnchor] = useState<FridayAnchor>(() => loadFridayAnchor());
  const [fridayOverrides, setFridayOverrides] = useState<FridayWeekOverrides>(() =>
    loadFridayOverrides(),
  );
  const [papers, setPapers] = useState<PaperEntry[]>(() => loadPapers());
  const [tasks, setTasks] = useState<StudyTask[]>(() => loadTasks());
  const [missedItems, setMissedItems] = useState<MissedLessonItem[]>(() =>
    loadMissedLessons(),
  );
  const [unitCoveredMap, setUnitCoveredMap] = useState<Record<string, boolean>>(() =>
    loadUnitCoveredMap(),
  );
  const [dailyLogs, setDailyLogs] = useState<Record<string, DayCompletionLog>>(() =>
    loadDailyLogs(),
  );
  const [manualLockUntil, setManualLockUntil] = useState<number>(() =>
    loadManualLockUntil(),
  );
  const [progression, setProgression] = useState<ProgressionState>(() =>
    loadProgressionState(),
  );
  const [studio, setStudio] = useState<AppearanceStudioConfig>(() => loadStudioConfig());

  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const [reviseLoopClassSlot, setReviseLoopClassSlot] = useState<TimetableSlot | null>(null);
  const [dismissedCheckInKeys, setDismissedCheckInKeys] = useState<Set<string>>(() => new Set());
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [undoToastLabel, setUndoToastLabel] = useState<string | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [userTemplates, setUserTemplates] = useState<SeriesTemplate[]>(() => loadSeriesTemplates());
  const [liveFocusSlotId, setLiveFocusSlotId] = useState<string | null>(null);
  const [rebalanceProposals, setRebalanceProposals] = useState<WeekRebalanceProposalItem[] | null>(
    null,
  );
  const [slotPickerState, setSlotPickerState] = useState<{
    payload: SmartSlotPickerPayload;
    onConfirm: (sug: SlotSuggestion) => void;
    onConfirmBatch?: (sugs: SlotSuggestion[]) => void;
  } | null>(null);
  const [leagueBanner, setLeagueBanner] = useState<{
    text: string;
    subtext?: string;
    tone: 'win' | 'loss' | 'promo';
  } | null>(null);

  useEffect(() => {
    return installGlobalWaterRipples();
  }, []);

  const leagueBannerTimerRef = useRef<number | null>(null);
  const pendingBannerRef = useRef<{
    text: string;
    tone: 'win' | 'loss' | 'promo';
    subtext?: string;
    haptic?: 'success' | 'tap';
  } | null>(null);

  const showLeagueBanner = useCallback(
    (text: string, tone: 'win' | 'loss' | 'promo', subtext?: string) => {
      setLeagueBanner({ text, tone, subtext });
      if (leagueBannerTimerRef.current) {
        window.clearTimeout(leagueBannerTimerRef.current);
      }
      leagueBannerTimerRef.current = window.setTimeout(() => {
        setLeagueBanner(null);
      }, 4200);
    },
    [],
  );

  useEffect(() => {
    const pending = pendingBannerRef.current;
    if (!pending) return;
    pendingBannerRef.current = null;
    if (pending.haptic === 'success') haptics.success();
    else if (pending.haptic === 'tap') haptics.tap();
    showLeagueBanner(pending.text, pending.tone, pending.subtext);
  }, [progression, showLeagueBanner]);

  const awardProgress = useCallback(
    (
      deltaXp: number,
      deltaCrystals: number,
      label: string,
      tone: ProgressLogEntry['tone'],
      silentToast = false,
    ) => {
      setProgression((prev) => {
        const res = applyProgressDelta(prev, deltaXp, deltaCrystals, label, tone);
        if (res.promotedTo) {
          pendingBannerRef.current = {
            text: `Promoted to ${res.promotedTo.name}!`,
            tone: 'promo',
            subtext: `+${CRYSTAL_VALUES.leaguePromoBonus} Crystals · 24h Demotion Shield active`,
            haptic: 'success',
          };
        } else if (res.demotedTo) {
          pendingBannerRef.current = {
            text: `Demoted to ${res.demotedTo.name}`,
            tone: 'loss',
            subtext: 'Earn trophies back to restore higher-tier gear',
            haptic: 'tap',
          };
        } else if (res.shieldSavedDemotion) {
          pendingBannerRef.current = {
            text: '24h Promotion Shield Protected Your League',
            tone: 'win',
            subtext: `${deltaXp} Trophy XP absorbed safely`,
          };
        } else if (!silentToast) {
          const actualXp = res.next.xp - prev.xp;
          const actualCry = res.next.crystals - prev.crystals;
          const signXp = deltaXp >= 0 ? `+${actualXp > 0 ? actualXp : deltaXp}` : `${deltaXp}`;
          const cryNote = actualCry > 0 ? ` · +${actualCry} Crystals` : '';
          pendingBannerRef.current = {
            text: `${label} (${signXp} XP${cryNote})`,
            tone: deltaXp >= 0 ? 'win' : 'loss',
          };
        }
        return res.next;
      });
    },
    [],
  );

  const syncEntityReward = useCallback(
    (
      entityKey: string,
      shouldAward: boolean,
      baseXp: number,
      baseCry: number,
      label: string,
      tone: ProgressLogEntry['tone'] = 'gain',
      silentToast = false,
    ) => {
      setProgression((prev) => {
        const entities = prev.rewardedEntities ?? {};
        const already = entities[entityKey];

        if (shouldAward) {
          if (already) return prev;
          const res = applyProgressDelta(prev, baseXp, baseCry, label, tone);
          const actualXp = res.next.xp - prev.xp;
          const actualCry = res.next.crystals - prev.crystals;
          const storedXp = actualXp > 0 ? actualXp : baseXp;
          const storedCry = actualCry > 0 ? actualCry : baseCry;

          if (res.promotedTo) {
            pendingBannerRef.current = {
              text: `Promoted to ${res.promotedTo.name}!`,
              tone: 'promo',
              subtext: `+${CRYSTAL_VALUES.leaguePromoBonus} Crystals · 24h Demotion Shield active`,
              haptic: 'success',
            };
          } else if (!silentToast) {
            pendingBannerRef.current = {
              text: `${label} (+${storedXp} XP${storedCry > 0 ? ` · +${storedCry} Crystals` : ''})`,
              tone: 'win',
            };
          }

          return {
            ...res.next,
            rewardedEntities: {
              ...(res.next.rewardedEntities ?? entities),
              [entityKey]: { xp: storedXp, cry: storedCry },
            },
          };
        }

        if (!already) return prev;
        const res = applyProgressDelta(
          prev,
          -already.xp,
          -already.cry,
          `Undid: ${label}`,
          'reversal',
        );
        const nextEntities = { ...(res.next.rewardedEntities ?? entities) };
        delete nextEntities[entityKey];

        if (!silentToast) {
          pendingBannerRef.current = {
            text: `Undid: ${label} (-${already.xp} XP)`,
            tone: 'loss',
          };
        }

        return {
          ...res.next,
          rewardedEntities: nextEntities,
        };
      });
    },
    [],
  );

  const effStudio = useMemo(
    () => resolveEffectiveStudio(studio, progression.currentLeague, progression),
    [studio, progression],
  );

  const todayISO = getTodayISO();
  const fridayWeekMode = useMemo(
    () =>
      resolveFridayModeForWeek(
        getMondayISOForDate(todayISO),
        fridayAnchor,
        fridayOverrides,
      ),
    [todayISO, fridayAnchor, fridayOverrides],
  );

  const activeSlots = useMemo(
    () =>
      getActiveSlotsForSchedule(
        slots,
        { anchor: fridayAnchor, overrides: fridayOverrides },
        todayISO,
      ),
    [slots, fridayAnchor, fridayOverrides, todayISO],
  );

  const nativeWeekSlots = useMemo(
    () =>
      getActiveSlotsForWeek(
        slots,
        getWeekDaysForOffset(0, new Date()),
        { anchor: fridayAnchor, overrides: fridayOverrides },
      ).allWeekSlots.map((s) => (isSchoolSlot(s) ? { ...s, autoBlock: false } : s)),
    [slots, fridayAnchor, fridayOverrides],
  );

  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const fridayAnchorRef = useRef(fridayAnchor);
  fridayAnchorRef.current = fridayAnchor;
  const fridayOverridesRef = useRef(fridayOverrides);
  fridayOverridesRef.current = fridayOverrides;
  const nativeWeekSlotsRef = useRef(nativeWeekSlots);
  nativeWeekSlotsRef.current = nativeWeekSlots;
  const progressionRef = useRef(progression);
  progressionRef.current = progression;
  const dailyLogsRef = useRef(dailyLogs);
  dailyLogsRef.current = dailyLogs;
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const missedItemsRef = useRef(missedItems);
  missedItemsRef.current = missedItems;
  const papersRef = useRef(papers);
  papersRef.current = papers;
  const unitCoveredMapRef = useRef(unitCoveredMap);
  unitCoveredMapRef.current = unitCoveredMap;

  const hasCompletedSlotForTask = useCallback((taskId: string) => {
    const linkedIds = new Set(
      slotsRef.current.filter((s) => s.linkedTaskId === taskId).map((s) => s.id),
    );
    if (linkedIds.size === 0) return false;
    return Object.values(dailyLogsRef.current).some((log) =>
      log.completedSlotIds.some((sid) => linkedIds.has(sid)),
    );
  }, []);

  const hasCompletedSlotForMissed = useCallback((missedId: string) => {
    const linkedIds = new Set(
      slotsRef.current.filter((s) => s.linkedMissedId === missedId).map((s) => s.id),
    );
    if (linkedIds.size === 0) return false;
    return Object.values(dailyLogsRef.current).some((log) =>
      log.completedSlotIds.some((sid) => linkedIds.has(sid)),
    );
  }, []);

  const handleSelectTab = useCallback((nextTab: TabId) => {
    if (nextTab === 'countdown') {
      setExamCountdownOpen(true);
      return;
    }
    const normalized: TabId = TAB_ORDER.includes(nextTab) ? nextTab : 'day';
    setActiveTab((prev) => {
      if (prev === normalized) return prev;
      const prevIdx = TAB_ORDER.indexOf(prev);
      const nextIdx = TAB_ORDER.indexOf(normalized);
      setTabDirection(nextIdx > prevIdx ? 'right' : 'left');
      return normalized;
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Direct-DOM Finger-Tracking Swipe (supports upper area & grid boundary swipes on Timetable)
  const mainRef = useRef<HTMLElement>(null);
  const swipeStartRef = useRef<{
    x: number;
    y: number;
    lockedAxis: 'x' | 'y' | null;
    gridEl: HTMLElement | null;
    gridStartLeft: number;
    canSwipeRightFromEdge: boolean;
    canSwipeLeftFromEdge: boolean;
  } | null>(null);
  const swipeCleanupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    swipeStartRef.current = null;
    if (mainRef.current) {
      mainRef.current.style.transition = '';
      mainRef.current.style.transform = '';
    }
  }, [activeTab]);

  const resetMainTransform = () => {
    const el = mainRef.current;
    if (!el || !el.style.transform) return;
    if (swipeCleanupTimerRef.current) {
      window.clearTimeout(swipeCleanupTimerRef.current);
    }
    el.style.transition = 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)';
    el.style.transform = '';
    swipeCleanupTimerRef.current = window.setTimeout(() => {
      if (mainRef.current) mainRef.current.style.transition = '';
    }, 270);
  };

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    if (isTimetableDragging || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input[type="range"], [data-no-tab-swipe]')) {
      swipeStartRef.current = null;
      return;
    }
    const gridEl = target?.closest('[data-grid-swipe-area]') as HTMLElement | null;
    let gridStartLeft = 0;
    let canSwipeRightFromEdge = true;
    let canSwipeLeftFromEdge = true;
    if (gridEl) {
      const maxScroll = Math.max(0, gridEl.scrollWidth - gridEl.clientWidth);
      gridStartLeft = gridEl.scrollLeft;
      if (maxScroll > 6) {
        canSwipeRightFromEdge = gridStartLeft <= 28;
        canSwipeLeftFromEdge = gridStartLeft >= maxScroll - 28;
      }
    }
    swipeStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      lockedAxis: null,
      gridEl,
      gridStartLeft,
      canSwipeRightFromEdge,
      canSwipeLeftFromEdge,
    };
  };

  const handleTouchMove = (e: TouchEvent<HTMLElement>) => {
    if (isTimetableDragging || !swipeStartRef.current || e.touches.length !== 1) {
      return;
    }
    const st = swipeStartRef.current;
    if (st.lockedAxis === 'y') return;

    const dx = e.touches[0].clientX - st.x;
    const dy = e.touches[0].clientY - st.y;

    if (!st.lockedAxis) {
      if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        if (st.gridEl) {
          const gridScrolled = Math.abs(st.gridEl.scrollLeft - st.gridStartLeft) > 10;
          const allowedBoundary =
            (dx > 0 && st.canSwipeRightFromEdge) ||
            (dx < 0 && st.canSwipeLeftFromEdge);
          if (gridScrolled || !allowedBoundary) {
            swipeStartRef.current = null;
            return;
          }
        }
        st.lockedAxis = 'x';
        if (mainRef.current) {
          if (swipeCleanupTimerRef.current) {
            window.clearTimeout(swipeCleanupTimerRef.current);
            swipeCleanupTimerRef.current = null;
          }
          mainRef.current.style.transition = 'none';
        }
      } else if (Math.abs(dy) > 14) {
        st.lockedAxis = 'y';
        return;
      } else {
        return;
      }
    }

    if (st.lockedAxis === 'x' && mainRef.current) {
      if (st.gridEl && Math.abs(st.gridEl.scrollLeft - st.gridStartLeft) > 12) {
        swipeStartRef.current = null;
        resetMainTransform();
        return;
      }
      const currIdx = TAB_ORDER.indexOf(activeTab);
      const atLeftEdge = currIdx === 0 && dx > 0;
      const atRightEdge = currIdx === TAB_ORDER.length - 1 && dx < 0;
      const damped = atLeftEdge || atRightEdge ? dx * 0.22 : dx * 0.55;
      const clamped = Math.max(-110, Math.min(110, damped));
      mainRef.current.style.transform = `translate3d(${clamped}px, 0, 0)`;
    }
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (isTimetableDragging || !swipeStartRef.current || e.changedTouches.length !== 1) {
      swipeStartRef.current = null;
      resetMainTransform();
      return;
    }

    const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
    const wasHorizontal = swipeStartRef.current.lockedAxis === 'x';
    swipeStartRef.current = null;
    if (wasHorizontal) {
      resetMainTransform();
    }

    if (wasHorizontal && Math.abs(dx) > 52) {
      const currIdx = TAB_ORDER.indexOf(activeTab);
      if (dx < 0 && currIdx < TAB_ORDER.length - 1) {
        haptics.tick();
        handleSelectTab(TAB_ORDER[currIdx + 1]);
      } else if (dx > 0 && currIdx > 0) {
        haptics.tick();
        handleSelectTab(TAB_ORDER[currIdx - 1]);
      }
    }
  };

  const clearExpiredManualLock = useCallback(() => {
    setManualLockUntil(0);
    saveManualLockUntil(0);
  }, []);

  const { now, activeLock, reminderToast, dismissReminderToast } = useScheduleEngine(
    activeSlots,
    manualLockUntil,
    clearExpiredManualLock,
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    document.body?.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    saveThemeDark(isDark);
  }, [isDark]);

  useEffect(() => {
    applyGlassTransparencyVars(glassTransparency);
    const id = window.setTimeout(() => {
      saveGlassTransparency(glassTransparency);
    }, 120);
    return () => window.clearTimeout(id);
  }, [glassTransparency]);

  const handleChangeTransparency = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(val)));
    applyGlassTransparencyVars(clamped);
    setGlassTransparency(clamped);
  }, []);

  useEffect(() => {
    applyA07PerfClass(calmBackdrop);
    saveCalmBackdrop(calmBackdrop);
  }, [calmBackdrop]);

  useEffect(() => {
    applyStudioAppearanceVars(studio, progression.currentLeague);
  }, [studio, progression.currentLeague]);

  useEffect(() => {
    saveProgressionState(progression);
  }, [progression]);

  useEffect(() => {
    saveStudioConfig(studio);
  }, [studio]);

  useEffect(() => {
    let active = true;
    fetchNativePermissions().then((status) => {
      if (!active) return;
      setNativePerms(status);
      if (
        status.isNativeAndroid &&
        (!status.notifications ||
          !status.usageAccess ||
          !status.overlayAccess ||
          !status.batteryUnrestricted)
      ) {
        setPermissionsOpen(true);
      }
    });

    const handleResume = () => {
      fetchNativePermissions().then((status) => {
        if (active) setNativePerms(status);
      });
    };
    window.addEventListener('focus', handleResume);
    return () => {
      active = false;
      window.removeEventListener('focus', handleResume);
    };
  }, []);

  useEffect(() => {
    saveSlots(slots);
    syncNativeBlockerAndAlarms(nativeWeekSlots, manualLockUntil);
  }, [slots, nativeWeekSlots, manualLockUntil]);

  useEffect(() => {
    saveFridayAnchor(fridayAnchor);
  }, [fridayAnchor]);

  useEffect(() => {
    saveFridayOverrides(fridayOverrides);
  }, [fridayOverrides]);

  useEffect(() => {
    savePapers(papers);
  }, [papers]);

  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    saveMissedLessons(missedItems);
  }, [missedItems]);

  useEffect(() => {
    saveUnitCoveredMap(unitCoveredMap);
  }, [unitCoveredMap]);

  useEffect(() => {
    saveDailyLogs(dailyLogs);
  }, [dailyLogs]);

  useEffect(() => {
    saveSeriesTemplates(userTemplates);
  }, [userTemplates]);

  const pushUndo = useCallback((label: string) => {
    const entry = createUndoEntry(label, {
      slots: slotsRef.current,
      tasks: tasksRef.current,
      missedItems: missedItemsRef.current,
      unitCoveredMap: unitCoveredMapRef.current,
    });
    setUndoStack((prev) => pushUndoEntry(prev, entry));
    setUndoToastLabel(label);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToastLabel(null);
    }, 5500);
  }, []);

  const handleUndo = useCallback(() => {
    const { entry, remaining } = popUndoEntry(undoStack);
    if (!entry) return;
    setUndoStack(remaining);
    setSlots(entry.slots);
    setTasks(entry.tasks);
    setMissedItems(entry.missedItems);
    setUnitCoveredMap(entry.unitCoveredMap);
    setUndoToastLabel(null);
    haptics.tick();
    showLeagueBanner(`Undid: ${entry.label}`, 'win');
  }, [showLeagueBanner, undoStack]);

  const handleSaveUserTemplate = useCallback(
    (tpl: SeriesTemplate) => {
      setUserTemplates((prev) => [tpl, ...prev.filter((x) => x.id !== tpl.id)]);
      showLeagueBanner(`Saved Template: ${tpl.name}`, 'win');
    },
    [showLeagueBanner],
  );

  const handleDeleteUserTemplate = useCallback((templateId: string) => {
    setUserTemplates((prev) => prev.filter((t) => t.id !== templateId));
  }, []);

  const applyBundleToReactState = useCallback(
    (bundle: ThisWeekBackupBundle): RecalculationSummary | null => {
      const d = bundle.data;
      const hasHistoricalActivity =
        Object.values(d.dailyLogs).some(
          (l) => l.completedSlotIds.length > 0 || l.completedMinutes > 0,
        ) ||
        d.tasks.some((t) => t.status === 'completed' || t.checklist.some((c) => c.done)) ||
        d.missedItems.some((m) => m.status === 'covered') ||
        d.papers.length > 0 ||
        Object.values(d.unitCoveredMap).some(Boolean);

      const needsRecalc =
        (d.progression?.xpRulesVersion ?? 1) < XP_RULES_VERSION ||
        ((d.progression?.xp ?? 0) === 0 && hasHistoricalActivity);

      let resolvedProgression = d.progression;
      let summary: RecalculationSummary | null = null;

      if (needsRecalc || hasHistoricalActivity) {
        const res = recalculateProgressionFromHistory({
          slots: d.slots,
          tasks: d.tasks,
          missedItems: d.missedItems,
          papers: d.papers,
          dailyLogs: d.dailyLogs,
          unitCoveredMap: d.unitCoveredMap,
          previous: d.progression,
        });
        resolvedProgression = res.next;
        summary = res.summary;
      }

      const normalizedBundle: ThisWeekBackupBundle = {
        ...bundle,
        data: {
          ...d,
          progression: resolvedProgression,
        },
      };

      applyVaultBundle(normalizedBundle);
      setSlots(d.slots);
      setFridayAnchor(CANONICAL_FRIDAY_ANCHOR);
      setFridayOverrides(d.fridayOverrides);
      setPapers(d.papers);
      setDailyLogs(d.dailyLogs);
      setTasks(d.tasks);
      setMissedItems(d.missedItems);
      setUnitCoveredMap(d.unitCoveredMap);
      setIsDark(d.isDark);
      applyGlassTransparencyVars(d.glassTransparency);
      setGlassTransparency(d.glassTransparency);
      setCalmBackdrop(d.calmBackdrop);
      if (resolvedProgression) setProgression(resolvedProgression);
      if (d.studio) setStudio(d.studio);
      return summary;
    },
    [],
  );

  // Auto-recovery if WebView localStorage was cleared between APK installs/updates
  useEffect(() => {
    if (hadLocalDataAtBootRef.current) {
      setVaultBootReady(true);
      return;
    }
    let cancelled = false;
    const timeoutId = window.setTimeout(() => {
      if (!cancelled) setVaultBootReady(true);
    }, 1800);
    Promise.all([fetchNativeVaultSnapshot(), loadVaultFromIndexedDB()])
      .then(([nativeRaw, idbRaw]) => {
        if (cancelled) return;
        const nativeBundle = nativeRaw ? parseVaultBundle(nativeRaw) : null;
        const idbBundle = idbRaw ? parseVaultBundle(idbRaw) : null;
        let chosen: ThisWeekBackupBundle | null = nativeBundle ?? idbBundle;
        if (nativeBundle && idbBundle) {
          chosen =
            nativeBundle.exportedAtISO >= idbBundle.exportedAtISO ? nativeBundle : idbBundle;
        }
        if (chosen) {
          const summary = applyBundleToReactState(chosen);
          if (summary && summary.totalXp > 0) {
            showLeagueBanner(
              `Restored & Calculated ${summary.totalXp} XP`,
              'promo',
              `${summary.league.name} · ${summary.totalCrystals} Crystals synced from history`,
            );
          }
        }
      })
      .catch(() => {
        // Ignore bridge/IDB read failures
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (!cancelled) setVaultBootReady(true);
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [applyBundleToReactState, showLeagueBanner]);

  // Automatic one-time XP rules v2 upgrade when migrating existing flat-45 XP data
  const upgradedRulesRef = useRef(false);
  useEffect(() => {
    if (!vaultBootReady || upgradedRulesRef.current) return;
    if ((progression.xpRulesVersion ?? 1) >= XP_RULES_VERSION) {
      upgradedRulesRef.current = true;
      return;
    }
    upgradedRulesRef.current = true;
    const { next, summary } = recalculateProgressionFromHistory({
      slots,
      tasks,
      missedItems,
      papers,
      dailyLogs,
      unitCoveredMap,
      previous: progression,
    });
    setProgression(next);
    if (summary.totalXp > 0 && summary.deltaFromPreviousXp !== 0) {
      showLeagueBanner(
        `XP Rebalanced: ${summary.totalXp} XP (${summary.league.shortName})`,
        summary.deltaFromPreviousXp >= 0 ? 'promo' : 'win',
        `Recalculated by duration & self-study value`,
      );
    }
  }, [
    vaultBootReady,
    progression,
    slots,
    tasks,
    missedItems,
    papers,
    dailyLogs,
    unitCoveredMap,
    showLeagueBanner,
  ]);

  // Zenith Crown Monday 00:00 Weekly Reset check
  const zenithCheckedMondayRef = useRef<string>('');
  const liveTodayISO = getTodayISO(now);
  useEffect(() => {
    if (!vaultBootReady) return;
    if ((progression.xpRulesVersion ?? 1) < XP_RULES_VERSION) return;
    const mondayISO = getMondayISOForDate(liveTodayISO);
    if (zenithCheckedMondayRef.current === mondayISO) return;
    zenithCheckedMondayRef.current = mondayISO;

    const res = processZenithWeeklyReset(progression, Date.now());
    if (res.resetOccurred || res.next !== progression) {
      setProgression(res.next);
      if (res.resetOccurred) {
        if (res.demotedToApex) {
          showLeagueBanner(
            `Zenith Season Ended → ${getLeagueSpec(res.next.currentLeague).shortName}`,
            'loss',
            'Cross 5,000 XP again to re-enter Zenith Crown',
          );
        } else {
          showLeagueBanner(
            `Zenith Monday Reset! +${res.crystalPayout} Crystals Banked`,
            'promo',
            `+${res.surplusXp} surplus XP converted · Active XP reset to 5,000 XP`,
          );
        }
      }
    }
  }, [vaultBootReady, liveTodayISO, progression, showLeagueBanner]);

  // Idempotent Daily & Weekly Grind Duel + Grade Auto-Rewards (Self-Study only)
  useEffect(() => {
    if (!vaultBootReady) return;
    const resolver = fridayAnchor
      ? { anchor: fridayAnchor, overrides: fridayOverrides }
      : ('bio-week' as const);

    const todayPure = computeDatePureMinutes(liveTodayISO, slots, dailyLogs, papers, resolver);
    const dailyGrade = evaluateDailyStudyGrade(todayPure.selfMins, todayPure.classMins);
    const dailyDuel = computeDailyGrindDuel(
      liveTodayISO,
      slots,
      dailyLogs,
      papers,
      fridayAnchor,
      fridayOverrides,
    );
    const weeklyDuel = computeWeeklyGrindDuel(
      liveTodayISO,
      slots,
      dailyLogs,
      papers,
      fridayAnchor,
      fridayOverrides,
    );
    const weeklyGrade = evaluateWeeklyStudyGrade(
      weeklyDuel.thisWeekSelfMins,
      weeklyDuel.marathonClassDaysCount,
    );

    const unlocks: { key: string; period: string; xp: number; cry: number; label: string }[] = [];

    if (dailyDuel.beaten) {
      unlocks.push({
        key: `grind:beat-day::${liveTodayISO}`,
        period: liveTodayISO,
        xp: GRIND_REWARDS.beatYesterdayXp,
        cry: GRIND_REWARDS.beatYesterdayCry,
        label: `Grind Duel: Beat Yesterday (${liveTodayISO})`,
      });
    }
    if (dailyGrade.letter === 'A' || dailyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:day-a::${liveTodayISO}`,
        period: liveTodayISO,
        xp: GRIND_REWARDS.dailyGradeAXp,
        cry: GRIND_REWARDS.dailyGradeACry,
        label: `Daily Grade A Hit (${liveTodayISO})`,
      });
    }
    if (dailyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:day-s::${liveTodayISO}`,
        period: liveTodayISO,
        xp: GRIND_REWARDS.dailyGradeSXp,
        cry: GRIND_REWARDS.dailyGradeSCry,
        label: `Daily Grade S Apex (${liveTodayISO})`,
      });
    }
    if (weeklyDuel.beaten) {
      unlocks.push({
        key: `grind:beat-week::${weeklyDuel.weekMondayISO}`,
        period: weeklyDuel.weekMondayISO,
        xp: GRIND_REWARDS.beatWeekXp,
        cry: GRIND_REWARDS.beatWeekCry,
        label: `Grind Duel: Beat Last Week (${weeklyDuel.weekMondayISO})`,
      });
    }
    if (weeklyGrade.letter === 'A' || weeklyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:week-a::${weeklyDuel.weekMondayISO}`,
        period: weeklyDuel.weekMondayISO,
        xp: GRIND_REWARDS.weeklyGradeAXp,
        cry: GRIND_REWARDS.weeklyGradeACry,
        label: `Weekly Grade A Hit (${weeklyDuel.weekMondayISO})`,
      });
    }
    if (weeklyGrade.letter === 'S') {
      unlocks.push({
        key: `grind:week-s::${weeklyDuel.weekMondayISO}`,
        period: weeklyDuel.weekMondayISO,
        xp: GRIND_REWARDS.weeklyGradeSXp,
        cry: GRIND_REWARDS.weeklyGradeSCry,
        label: `Weekly Grade S Elite (${weeklyDuel.weekMondayISO})`,
      });
    }

    if (unlocks.length === 0) return;

    setProgression((prev) => {
      if ((prev.xpRulesVersion ?? 1) < XP_RULES_VERSION) return prev;
      const existingClaimed = prev.claimedBounties ?? {};
      const pending = unlocks.filter((u) => existingClaimed[u.key] !== u.period);
      if (pending.length === 0) return prev;

      let state = prev;
      let totalXp = 0;
      let totalCry = 0;
      for (const item of pending) {
        const res = applyProgressDelta(state, item.xp, item.cry, item.label, 'bounty');
        totalXp += Math.max(item.xp, res.next.xp - state.xp);
        totalCry += Math.max(item.cry, res.next.crystals - state.crystals);
        state = {
          ...res.next,
          claimedBounties: {
            ...(res.next.claimedBounties ?? existingClaimed),
            [item.key]: item.period,
          },
        };
      }

      pendingBannerRef.current = {
        text: pending.length === 1 ? pending[0].label : `${pending.length} Grind Milestones Cleared!`,
        tone: 'promo',
        subtext: `+${totalXp} XP · +${totalCry} Crystals credited`,
        haptic: 'success',
      };
      return state;
    });
  }, [vaultBootReady, liveTodayISO, slots, dailyLogs, papers, fridayAnchor, fridayOverrides]);

  // Recurring Series Auto-Cloner (weekly / biweekly / week-a / week-b)
  const recurringCheckedDateRef = useRef<string>('');
  useEffect(() => {
    if (!vaultBootReady || recurringCheckedDateRef.current === liveTodayISO) return;
    recurringCheckedDateRef.current = liveTodayISO;

    const candidates = tasksRef.current.filter(
      (t) =>
        t.recurrencePattern &&
        t.recurrencePattern !== 'none' &&
        t.lastClonedISO !== liveTodayISO,
    );
    if (candidates.length === 0) return;

    const newTasks: StudyTask[] = [];
    const newSlots: TimetableSlot[] = [];
    const updatedSourceIds = new Set<string>();
    const stamp = Date.now();

    for (const src of candidates) {
      const rootId = src.parentSeriesId ?? src.id;
      const stepDays =
        src.recurrencePattern === 'biweekly' ||
        src.recurrencePattern === 'week-a' ||
        src.recurrencePattern === 'week-b'
          ? 14
          : 7;
      const baseAnchorISO = src.deadlineISO ?? addDaysISO(src.createdAtISO, stepDays);
      if (liveTodayISO < baseAnchorISO) continue;

      const family = tasksRef.current.filter((t) => t.id === rootId || t.parentSeriesId === rootId);
      const maxOcc = Math.max(1, ...family.map((f) => f.occurrenceIndex ?? 1));
      if ((src.occurrenceIndex ?? 1) < maxOcc) continue;
      const nextOcc = maxOcc + 1;
      const alreadyExists = family.some((f) => f.occurrenceIndex === nextOcc);
      if (alreadyExists) continue;

      const childId = `${rootId}-occ${nextOcc}-${stamp}`;
      const nextDeadlineISO = addDaysISO(baseAnchorISO, stepDays);
      const sourceSessions = slotsRef.current
        .filter((s) => s.linkedTaskId === src.id)
        .sort(
          (a, b) =>
            (a.seriesOrder ?? a.seriesDayIndex ?? 999) -
            (b.seriesOrder ?? b.seriesDayIndex ?? 999),
        );

      const idMap = new Map<string, string>();
      sourceSessions.forEach((ss, idx) => {
        idMap.set(ss.id, `session-${childId}-${idx + 1}`);
      });

      const clonedSessions: TimetableSlot[] = sourceSessions.map((ss, idx) => ({
        ...ss,
        id: idMap.get(ss.id) ?? `session-${childId}-${idx + 1}`,
        linkedTaskId: childId,
        isUnscheduled: true,
        isCompleted: false,
        specificDateISO: undefined,
        deadlineISO: nextDeadlineISO,
        dependsOn: ss.dependsOn?.map((depId) => idMap.get(depId) ?? depId).filter(Boolean),
        checklist: ss.checklist?.map((c, cIdx) => ({
          ...c,
          id: `chk-${childId}-${idx}-${cIdx}`,
          done: false,
        })),
      }));

      const cleanBaseTitle = src.title.replace(/\s+#\d+$/, '');
      const childTask: StudyTask = {
        ...src,
        id: childId,
        title: `${cleanBaseTitle} #${nextOcc}`,
        parentSeriesId: rootId,
        occurrenceIndex: nextOcc,
        deadlineISO: nextDeadlineISO,
        status: 'active',
        createdAtISO: liveTodayISO,
        lastClonedISO: undefined,
        seriesStreakCount: 0,
        postMortemHandled: false,
        checklist: (src.checklist ?? []).map((c, idx) => ({
          ...c,
          id: `chk-b-${childId}-${idx}`,
          done: false,
        })),
      };

      updatedSourceIds.add(src.id);
      newTasks.push(childTask);
      newSlots.push(...clonedSessions);
    }

    if (newTasks.length > 0) {
      setTasks((prev) => [
        ...prev.map((t) => (updatedSourceIds.has(t.id) ? { ...t, lastClonedISO: liveTodayISO } : t)),
        ...newTasks,
      ]);
      if (newSlots.length > 0) {
        setSlots((prev) => [...prev, ...newSlots]);
      }
      showLeagueBanner(
        `Cloned ${newTasks.length} Recurring Series`,
        'win',
        newTasks.map((t) => t.title).slice(0, 2).join(' · '),
      );
    }
  }, [liveTodayISO, showLeagueBanner, vaultBootReady]);

  // Auto-mirror full user vault (slots, tasks, papers, progression, studio)
  useEffect(() => {
    if (!vaultBootReady) return;
    const id = window.setTimeout(() => {
      const json = exportVaultJson({
        slots,
        fridayAnchor,
        fridayOverrides,
        papers,
        dailyLogs,
        tasks,
        missedItems,
        unitCoveredMap,
        isDark,
        glassTransparency,
        calmBackdrop,
        progression,
        studio,
      });
      void saveVaultToIndexedDB(json);
      void syncNativeVaultSnapshot(json);
    }, 320);
    return () => window.clearTimeout(id);
  }, [
    vaultBootReady,
    slots,
    fridayAnchor,
    fridayOverrides,
    papers,
    dailyLogs,
    tasks,
    missedItems,
    unitCoveredMap,
    isDark,
    glassTransparency,
    calmBackdrop,
    progression,
    studio,
  ]);

  const handleExportBackupJson = useCallback(
    () =>
      exportVaultJson({
        slots,
        fridayAnchor,
        fridayOverrides,
        papers,
        dailyLogs,
        tasks,
        missedItems,
        unitCoveredMap,
        isDark,
        glassTransparency,
        calmBackdrop,
        progression,
        studio,
      }),
    [
      slots,
      fridayAnchor,
      fridayOverrides,
      papers,
      dailyLogs,
      tasks,
      missedItems,
      unitCoveredMap,
      isDark,
      glassTransparency,
      calmBackdrop,
      progression,
      studio,
    ],
  );

  const handleImportBackupJson = useCallback(
    (rawJson: string): { ok: boolean; message: string } => {
      const report = parseVaultBundleWithReport(rawJson);
      if (!report) {
        return {
          ok: false,
          message: 'Invalid backup JSON. Please choose a valid This Week backup file or code.',
        };
      }
      const parsed = report.bundle;
      const legacyNote =
        report.removedLegacyRevisionSlots > 0
          ? ` Removed ${report.removedLegacyRevisionSlots} old 3-day revision slot${report.removedLegacyRevisionSlots === 1 ? '' : 's'}.`
          : '';
      const summary = applyBundleToReactState(parsed);
      const serialized = exportVaultJson({
        ...parsed.data,
        progression: summary
          ? recalculateProgressionFromHistory({
              slots: parsed.data.slots,
              tasks: parsed.data.tasks,
              missedItems: parsed.data.missedItems,
              papers: parsed.data.papers,
              dailyLogs: parsed.data.dailyLogs,
              unitCoveredMap: parsed.data.unitCoveredMap,
              previous: parsed.data.progression,
            }).next
          : parsed.data.progression,
      });
      void saveVaultToIndexedDB(serialized);
      void syncNativeVaultSnapshot(serialized);
      if (summary) {
        showLeagueBanner(
          `Restored & Synced ${summary.totalXp} XP`,
          'promo',
          `${summary.league.name} · +${summary.totalCrystals} Crystals from history`,
        );
        return {
          ok: true,
          message: `Restored ${parsed.data.slots.length} slots, ${parsed.data.tasks.length} tasks & recalculated ${summary.totalXp} XP (${summary.league.shortName}, ${summary.totalCrystals} Crystals).${legacyNote}`,
        };
      }
      return {
        ok: true,
        message: `Restored ${parsed.data.slots.length} slots, ${parsed.data.tasks.length} tasks & ${parsed.data.progression?.xp ?? 0} XP.${legacyNote}`,
      };
    },
    [applyBundleToReactState, showLeagueBanner],
  );

  const handleRecalculateHistoryXp = useCallback((): RecalculationSummary => {
    const { next, summary } = recalculateProgressionFromHistory({
      slots: slotsRef.current,
      tasks: tasksRef.current,
      missedItems: missedItemsRef.current,
      papers: papersRef.current,
      dailyLogs: dailyLogsRef.current,
      unitCoveredMap: unitCoveredMapRef.current,
      previous: progressionRef.current,
    });
    setProgression(next);
    showLeagueBanner(
      `Synced History: ${summary.totalXp} XP`,
      'promo',
      `${summary.league.name} · ${summary.totalCrystals} Crystals`,
    );
    return summary;
  }, [showLeagueBanner]);

  const liveBanner = useMemo((): { text: string; subject: SubjectId } | null => {
    const todayDow = getDayOfWeek(now);
    const currMin = now.getHours() * 60 + now.getMinutes();
    const todaySlots = activeSlots
      .filter((s) => s.day === todayDow)
      .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));

    const running = todaySlots.find((s) => {
      const start = toMinutes(s.startTime);
      const end = s.endTime === '00:00' && start > 0 ? 1440 : toMinutes(s.endTime);
      return currMin >= start && currMin < end;
    });

    if (running) {
      const start = toMinutes(running.startTime);
      const end = running.endTime === '00:00' && start > 0 ? 1440 : toMinutes(running.endTime);
      return {
        text: `${running.title} · ${formatDuration(end - currMin)} left`,
        subject: running.subject,
      };
    }

    const upcoming = todaySlots.find((s) => toMinutes(s.startTime) > currMin);
    if (upcoming) {
      const diff = toMinutes(upcoming.startTime) - currMin;
      return {
        text: `Next: ${upcoming.title} in ${formatDuration(diff)}`,
        subject: upcoming.subject,
      };
    }
    return null;
  }, [activeSlots, now]);

  const recalcDayLog = useCallback(
    (
      prev: Record<string, DayCompletionLog>,
      dateISO: string,
      nextCompletedIds: string[],
      nextIncompleteIds: string[],
      nextLoggedMap: Record<string, number>,
    ): Record<string, DayCompletionLog> => {
      const [y, m, d] = dateISO.split('-').map(Number);
      const dow = getDayOfWeek(new Date(y, m - 1, d));
      const resolver = {
        anchor: fridayAnchorRef.current,
        overrides: fridayOverridesRef.current,
      };
      const daySlots = slotsRef.current.filter((s) => {
        const sDow = s.specificDateISO
          ? getDayOfWeek(parseISODateLocal(s.specificDateISO))
          : s.day;
        return sDow === dow && isSlotActiveOnDate(s, resolver, dateISO);
      });

      const plannedMinutes = daySlots.reduce(
        (acc, s) => acc + getEffectiveDurationMinutes(s),
        0,
      );
      const completedMinutes = daySlots.reduce((acc, s) => {
        if (nextCompletedIds.includes(s.id)) {
          return acc + getEffectiveDurationMinutes(s);
        }
        if (nextIncompleteIds.includes(s.id) && nextLoggedMap[s.id]) {
          return acc + nextLoggedMap[s.id];
        }
        return acc;
      }, 0);

      return {
        ...prev,
        [dateISO]: {
          dateISO,
          completedSlotIds: nextCompletedIds,
          incompleteSlotIds: nextIncompleteIds,
          loggedMinutesBySlot: nextLoggedMap,
          plannedMinutes,
          completedMinutes,
          tasksTotal: daySlots.length,
          tasksDone: daySlots.filter((s) => nextCompletedIds.includes(s.id)).length,
        },
      };
    },
    [],
  );

  const handleToggleSlotComplete = useCallback(
    (dateISO: string, slotId: string) => {
      const wasCompleted = (dailyLogsRef.current[dateISO]?.completedSlotIds ?? []).includes(slotId);
      const becameCompleted = !wasCompleted;

      setDailyLogs((prev) => {
        const cur = prev[dateISO];
        const existingCompleted = cur?.completedSlotIds ?? [];
        const existingIncomplete = cur?.incompleteSlotIds ?? [];
        const existingLoggedMap = { ...(cur?.loggedMinutesBySlot ?? {}) };

        const isRemoving = existingCompleted.includes(slotId);
        const nextCompleted = isRemoving
          ? existingCompleted.filter((id) => id !== slotId)
          : [...existingCompleted, slotId];
        const nextIncomplete = existingIncomplete.filter((id) => id !== slotId);
        if (!isRemoving) {
          delete existingLoggedMap[slotId];
        }

        return recalcDayLog(prev, dateISO, nextCompleted, nextIncomplete, existingLoggedMap);
      });

      const completedSlot = slotsRef.current.find((s) => s.id === slotId);
      const checkInKey = `${dateISO}::${slotId}`;
      const entityKey = `slot:${checkInKey}`;

      if (completedSlot) {
        const isRescue = Boolean(completedSlot.isRescueSlot);
        const computedSlotReward = computeSlotReward(completedSlot, missedItemsRef.current);
        const fullXp = computedSlotReward.xp;
        const fullCry = computedSlotReward.cry;

        if (becameCompleted) {
          setProgression((prev) => {
            const existingCheckIn = prev.checkIns[checkInKey];
            const entities = prev.rewardedEntities ?? {};
            const alreadyRewarded = entities[entityKey];

            // Skip only if already finished/penalized and NOT a recoverable 'split'
            if (alreadyRewarded || (existingCheckIn && existingCheckIn.outcome !== 'split')) {
              return prev;
            }

            const doubleBonusXp = isRescue && completedSlot.doubleOrNothing ? 40 : 0;
            const xpToAdd =
              (existingCheckIn?.outcome === 'split'
                ? Math.max(5, fullXp - existingCheckIn.xpDelta)
                : fullXp) + doubleBonusXp;
            const prevPartialCry =
              existingCheckIn?.outcome === 'split'
                ? crystalsFromXp(existingCheckIn.xpDelta)
                : 0;
            const cryToAdd =
              existingCheckIn?.outcome === 'split'
                ? Math.max(2, fullCry - prevPartialCry)
                : fullCry;

            const label = isRescue
              ? completedSlot.doubleOrNothing
                ? `2× Rescue Victory: ${completedSlot.title}`
                : `Rescue Comeback: ${completedSlot.title}`
              : existingCheckIn?.outcome === 'split'
                ? `Finished Split: ${completedSlot.title}`
                : `Done: ${completedSlot.title}`;
            const tone: ProgressLogEntry['tone'] = isRescue ? 'comeback' : 'gain';

            const res = applyProgressDelta(prev, xpToAdd, cryToAdd, label, tone);
            const actualXp = res.next.xp - prev.xp;
            const actualCry = res.next.crystals - prev.crystals;
            const gainedXp = actualXp > 0 ? actualXp : xpToAdd;
            const gainedCry = actualCry > 0 ? actualCry : cryToAdd;

            const prevPartialXp =
              existingCheckIn?.outcome === 'split' ? existingCheckIn.xpDelta : 0;
            const checkInRecord: SlotCheckInEntry = {
              key: checkInKey,
              dateISO,
              slotId,
              outcome: 'completed',
              xpDelta: prevPartialXp + gainedXp,
              resolvedAtMs: Date.now(),
            };

            if (res.promotedTo) {
              pendingBannerRef.current = {
                text: `Promoted to ${res.promotedTo.name}!`,
                tone: 'promo',
                subtext: `+${CRYSTAL_VALUES.leaguePromoBonus} Crystals · 24h Demotion Shield active`,
                haptic: 'success',
              };
            } else {
              pendingBannerRef.current = {
                text: `${label} (+${gainedXp} XP${gainedCry > 0 ? ` · +${gainedCry} Crystals` : ''})`,
                tone: 'win',
              };
            }

            return {
              ...res.next,
              redemptionWins: isRescue ? (res.next.redemptionWins ?? 0) + 1 : res.next.redemptionWins,
              checkIns: { ...res.next.checkIns, [checkInKey]: checkInRecord },
              rewardedEntities: {
                ...(res.next.rewardedEntities ?? entities),
                [entityKey]: { xp: gainedXp, cry: gainedCry },
              },
            };
          });

          // Build completed slot set reflecting this toggle for linked task/missed sync
          const completedIdsAcrossLogs = new Set<string>();
          for (const [dIso, log] of Object.entries(dailyLogsRef.current)) {
            for (const sid of log?.completedSlotIds ?? []) {
              if (!(dIso === dateISO && !becameCompleted && sid === slotId)) {
                completedIdsAcrossLogs.add(sid);
              }
            }
          }
          if (becameCompleted) {
            completedIdsAcrossLogs.add(slotId);
          }

          if (completedSlot.linkedTaskId) {
            const linkedTask = tasksRef.current.find((t) => t.id === completedSlot.linkedTaskId);
            if (linkedTask) {
              const linkedTaskSlots = slotsRef.current.filter(
                (s) => s.linkedTaskId === linkedTask.id,
              );
              const doneAfter = linkedTaskSlots.filter((s) =>
                completedIdsAcrossLogs.has(s.id),
              ).length;
              const prevPct =
                linkedTaskSlots.length > 0
                  ? Math.round(((doneAfter - 1) / linkedTaskSlots.length) * 100)
                  : 0;
              const nextPct =
                linkedTaskSlots.length > 0
                  ? Math.round((doneAfter / linkedTaskSlots.length) * 100)
                  : 0;
              const crossedMilestone = [25, 50, 75, 100].find(
                (m) => prevPct < m && nextPct >= m,
              );
              if (crossedMilestone && linkedTaskSlots.length >= 2) {
                showLeagueBanner(
                  `${crossedMilestone}% Series Milestone · ${linkedTask.title}`,
                  'promo',
                  crossedMilestone === 100
                    ? 'Every session conquered — Series Boss defeated!'
                    : `${doneAfter}/${linkedTaskSlots.length} sessions locked in`,
                );
              }

              const allTaskSlotsDone =
                linkedTaskSlots.length > 0 &&
                linkedTaskSlots.every((s) => completedIdsAcrossLogs.has(s.id));
              const checklistReady =
                linkedTask.checklist.length === 0 || linkedTask.checklist.every((c) => c.done);

              if (linkedTask.status === 'active' && allTaskSlotsDone && checklistReady) {
                const taskReward = computeTaskReward(linkedTask, { alreadySlotRewarded: true });
                syncEntityReward(
                  `task:${linkedTask.id}`,
                  true,
                  taskReward.xp,
                  taskReward.cry,
                  `Task Wrap-Up: ${linkedTask.title}`,
                  'gain',
                  true,
                );
                setTasks((prev) =>
                  prev.map((t) => (t.id === linkedTask.id ? { ...t, status: 'completed' } : t)),
                );
                if (linkedTask.kind === 'paper-review' && linkedTask.linkedPaperId) {
                  setPapers((prev) =>
                    prev.map((p) =>
                      p.id === linkedTask.linkedPaperId ? { ...p, reviewStatus: 'reviewed' } : p,
                    ),
                  );
                }
              }
            }
          }

          if (completedSlot.linkedMissedId) {
            const linkedMissed = missedItemsRef.current.find(
              (m) => m.id === completedSlot.linkedMissedId,
            );
            if (linkedMissed && linkedMissed.status === 'active') {
              const linkedMissedSlots = slotsRef.current.filter(
                (s) => s.linkedMissedId === linkedMissed.id,
              );
              const allMissedSlotsDone =
                linkedMissedSlots.length > 0 &&
                linkedMissedSlots.every((s) => completedIdsAcrossLogs.has(s.id));
              const speed =
                linkedMissed.category === 'recording' ? linkedMissed.playbackSpeed ?? 1 : 1;
              const effectiveTotalMins = Math.max(
                15,
                Math.round(linkedMissed.estimatedMins / speed),
              );
              const completedMins = linkedMissedSlots.reduce((acc, s) => {
                if (completedIdsAcrossLogs.has(s.id)) {
                  return acc + getEffectiveDurationMinutes(s);
                }
                return acc;
              }, 0);

              if (allMissedSlotsDone || completedMins >= effectiveTotalMins) {
                const mReward = computeMissedItemReward(linkedMissed, {
                  alreadySlotRewarded: true,
                });
                syncEntityReward(
                  `missed:${linkedMissed.id}`,
                  true,
                  mReward.xp,
                  mReward.cry,
                  `Cleared Backlog: ${linkedMissed.title}`,
                  'gain',
                  true,
                );
                setMissedItems((prev) =>
                  prev.map((m) => (m.id === linkedMissed.id ? { ...m, status: 'covered' } : m)),
                );
              }
            }
          }
        } else {
          // Unticking a slot: reverse manual slot XP cleanly so user can re-tick accurately
          setProgression((prev) => {
            const entities = prev.rewardedEntities ?? {};
            const recorded = entities[entityKey];
            if (!recorded) return prev;

            const res = applyProgressDelta(
              prev,
              -recorded.xp,
              -recorded.cry,
              `Undid Slot: ${completedSlot.title}`,
              'reversal',
            );
            const nextEntities = { ...(res.next.rewardedEntities ?? entities) };
            delete nextEntities[entityKey];

            const nextCheckIns = { ...res.next.checkIns };
            if (nextCheckIns[checkInKey]?.outcome === 'completed') {
              delete nextCheckIns[checkInKey];
            }

            pendingBannerRef.current = {
              text: `Undid: ${completedSlot.title} (-${recorded.xp} XP)`,
              tone: 'loss',
            };

            return {
              ...res.next,
              checkIns: nextCheckIns,
              rewardedEntities: nextEntities,
            };
          });

          if (completedSlot.linkedTaskId) {
            const linkedTask = tasksRef.current.find((t) => t.id === completedSlot.linkedTaskId);
            if (linkedTask && linkedTask.status === 'completed') {
              const taskReward = computeTaskReward(linkedTask, { alreadySlotRewarded: true });
              syncEntityReward(
                `task:${linkedTask.id}`,
                false,
                taskReward.xp,
                taskReward.cry,
                `Task Wrap-Up: ${linkedTask.title}`,
                'reversal',
                true,
              );
              setTasks((prev) =>
                prev.map((t) => (t.id === linkedTask.id ? { ...t, status: 'active' } : t)),
              );
              if (linkedTask.kind === 'paper-review' && linkedTask.linkedPaperId) {
                setPapers((prev) =>
                  prev.map((p) =>
                    p.id === linkedTask.linkedPaperId ? { ...p, reviewStatus: 'needs-review' } : p,
                  ),
                );
              }
            }
          }

          if (completedSlot.linkedMissedId) {
            const linkedMissed = missedItemsRef.current.find(
              (m) => m.id === completedSlot.linkedMissedId,
            );
            if (linkedMissed && linkedMissed.status === 'covered') {
              const mReward = computeMissedItemReward(linkedMissed, {
                alreadySlotRewarded: true,
              });
              syncEntityReward(
                `missed:${linkedMissed.id}`,
                false,
                mReward.xp,
                mReward.cry,
                `Cleared Backlog: ${linkedMissed.title}`,
                'reversal',
                true,
              );
              setMissedItems((prev) =>
                prev.map((m) => (m.id === linkedMissed.id ? { ...m, status: 'active' } : m)),
              );
            }
          }
        }
      }
    },
    [recalcDayLog, showLeagueBanner, syncEntityReward],
  );

  const handleMarkSlotIncomplete = useCallback(
    (dateISO: string, slotId: string, partialMinutes: number) => {
      setDailyLogs((prev) => {
        const cur = prev[dateISO];
        const nextCompleted = (cur?.completedSlotIds ?? []).filter((id) => id !== slotId);
        const existingIncomplete = cur?.incompleteSlotIds ?? [];
        const nextIncomplete = existingIncomplete.includes(slotId)
          ? existingIncomplete
          : [...existingIncomplete, slotId];
        const nextLoggedMap = {
          ...(cur?.loggedMinutesBySlot ?? {}),
          [slotId]: Math.max(0, partialMinutes),
        };

        return recalcDayLog(prev, dateISO, nextCompleted, nextIncomplete, nextLoggedMap);
      });
    },
    [recalcDayLog],
  );

  const resolveDateISOForSlotDay = useCallback((day: TimetableSlot['day']): string => {
    const week = getCurrentWeekDays(new Date());
    return week.find((w) => w.day === day)?.dateISO ?? getTodayISO();
  }, []);

  const handleAddSlot = useCallback((newSlot: TimetableSlot, triggerReviseLoop?: boolean) => {
    const normalized = isSchoolSlot(newSlot)
      ? { ...newSlot, autoBlock: false, isSchool: true }
      : newSlot;
    setSlots((prev) => [...prev, normalized]);
    if (triggerReviseLoop && normalized.category === 'class' && !isSchoolSlot(normalized)) {
      setReviseLoopClassSlot(normalized);
    }
  }, []);

  const handleUpdateSlot = useCallback(
    (updatedSlot: TimetableSlot) => {
      const normalized = isSchoolSlot(updatedSlot)
        ? { ...updatedSlot, autoBlock: false, isSchool: true }
        : updatedSlot;
      const prevSlot = slotsRef.current.find((s) => s.id === normalized.id);
      if (prevSlot) {
        const prevMap = new Map((prevSlot.checklist ?? []).map((c) => [c.id, c.done]));
        for (const item of normalized.checklist ?? []) {
          const wasDone = prevMap.get(item.id) ?? false;
          if (wasDone !== item.done) {
            syncEntityReward(
              `chk-slot:${normalized.id}:${item.id}`,
              item.done,
              XP_VALUES.checklistSubItem,
              CRYSTAL_VALUES.checklistSubItem,
              `Step: ${item.text}`,
            );
          }
        }
      }
      setSlots((prev) =>
        prev.map((slot) => (slot.id === normalized.id ? normalized : slot)),
      );
    },
    [syncEntityReward],
  );

  const handleDeleteSlot = useCallback((slotId: string) => {
    const deletedSlot = slotsRef.current.find((s) => s.id === slotId);
    const remaining = slotsRef.current.filter((s) => s.id !== slotId);
    setSlots(remaining);

    if (deletedSlot?.linkedTaskId) {
      const stillHasSlots = remaining.some((s) => s.linkedTaskId === deletedSlot.linkedTaskId);
      if (!stillHasSlots) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === deletedSlot.linkedTaskId && t.deadlineISO
              ? { ...t, deadlineISO: undefined }
              : t,
          ),
        );
      }
    }

    if (deletedSlot?.linkedMissedId) {
      const stillHasSlots = remaining.some((s) => s.linkedMissedId === deletedSlot.linkedMissedId);
      if (!stillHasSlots) {
        setMissedItems((prev) =>
          prev.map((m) =>
            m.id === deletedSlot.linkedMissedId && m.deadlineISO
              ? { ...m, deadlineISO: undefined }
              : m,
          ),
        );
      }
    }
  }, []);

  const handleResetCleanSchedule = useCallback(() => {
    const baseline = buildCleanDefaultClassSlots(getTodayISO());
    setSlots(baseline);
  }, []);

  const handleChangeFridayModeForWeek = useCallback(
    (weekMondayISO: string, mode: FridayWeekMode) => {
      const autoMode = resolveFridayModeForWeek(weekMondayISO, CANONICAL_FRIDAY_ANCHOR, {});
      setFridayAnchor(CANONICAL_FRIDAY_ANCHOR);
      setFridayOverrides((prev) => {
        const next = { ...prev };
        if (mode === autoMode) {
          delete next[weekMondayISO];
        } else {
          next[weekMondayISO] = mode;
        }
        return next;
      });
    },
    [],
  );

  const handleResetFridayOverrideForWeek = useCallback((weekMondayISO: string) => {
    setFridayOverrides((prev) => {
      const next = { ...prev };
      delete next[weekMondayISO];
      return next;
    });
  }, []);

  const handleSkipSlotForDate = useCallback((slotId: string, dateISO: string) => {
    setSlots((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId) return slot;
        const existing = slot.skippedDates ?? [];
        if (existing.includes(dateISO)) return slot;
        return { ...slot, skippedDates: [...existing, dateISO] };
      }),
    );
  }, []);

  const handleRestoreSkippedSlotForDate = useCallback((slotId: string, dateISO: string) => {
    setSlots((prev) =>
      prev.map((slot) => {
        if (slot.id !== slotId || !slot.skippedDates) return slot;
        return {
          ...slot,
          skippedDates: slot.skippedDates.filter((d) => d !== dateISO),
        };
      }),
    );
  }, []);

  const handleMoveRecurringSlotOneWeekOnly = useCallback(
    (
      sourceSlot: TimetableSlot,
      fromDateISO: string,
      newDay: DayOfWeek,
      newDateISO: string,
      newStartTime: string,
      newEndTime: string,
    ) => {
      setSlots((prev) => {
        const updated = prev.map((s) => {
          if (s.id !== sourceSlot.id) return s;
          const skipped = s.skippedDates ?? [];
          return skipped.includes(fromDateISO)
            ? s
            : { ...s, skippedDates: [...skipped, fromDateISO] };
        });
        const movedCopy: TimetableSlot = {
          ...sourceSlot,
          id: `slot-move-${Date.now()}`,
          day: newDay,
          specificDateISO: newDateISO,
          startTime: newStartTime,
          endTime: newEndTime,
          skippedDates: undefined,
          weekPattern: undefined,
          expiresAtISO: undefined,
        };
        return [...updated, movedCopy];
      });
    },
    [],
  );

  const handleApproveReviseLoop = useCallback(
    (
      classSlot: TimetableSlot,
      stages: Record<RevisionStage, SlotSuggestion>,
    ) => {
      const existingLoop = tasks.find(
        (t) => t.kind === 'revision-loop' && t.sourceClassSlotId === classSlot.id,
      );
      const loopTaskId = existingLoop?.id ?? `task-loop-${Date.now()}`;

      const stageNames: Record<RevisionStage, string> = {
        r1: 'Fresh Spark',
        r2: '24h Recall',
        r3: 'Fade Guard',
        r4: 'Pre-Class Lock',
      };
      const stageLabels: Record<RevisionStage, string> = {
        r1: 'Fresh Spark (+0d)',
        r2: '24h Recall (+1d)',
        r3: 'Fade Guard (+4d)',
        r4: 'Pre-Class Lock (+6d)',
      };
      const stageChecklistTexts: Record<RevisionStage, string> = {
        r1: 'Same Day · Fresh Spark quick recall (30m)',
        r2: 'Next Day · 24h Recall active review (30m)',
        r3: 'Day +4 · Fade Guard problem recall (30m)',
        r4: 'Day +6 · Pre-Class Lock synthesis (30m)',
      };

      const stageOrder: RevisionStage[] = ['r1', 'r2', 'r3', 'r4'];
      const baseTs = Date.now();
      const newReviseSlots: TimetableSlot[] = stageOrder.map((stage, idx) => {
        const sug = stages[stage];
        return {
          id: `slot-rev-${classSlot.id}-${stage}-${baseTs + idx}`,
          day: sug.day,
          specificDateISO: sug.dateISO,
          startTime: sug.startTime,
          endTime: sug.endTime,
          category: 'self-study',
          sessionKind: 'study',
          subject: classSlot.subject,
          unitId: classSlot.unitId,
          title: `${stageNames[stage]} · ${classSlot.title}`,
          subtitle: stageLabels[stage],
          autoBlock: sug.autoBlock,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          plannedDurationMins: getDurationMinutes(sug.startTime, sug.endTime),
          linkedTaskId: loopTaskId,
          revisionStage: stage,
          seriesDayIndex: idx + 1,
          seriesOrder: idx + 1,
          sourceClassSlotId: classSlot.id,
          checklist: [
            {
              id: `chk-${stage}-${baseTs + idx}`,
              text: stageChecklistTexts[stage],
              done: false,
            },
          ],
        };
      });

      setSlots((prev) => [
        ...prev.filter((s) => !(s.sourceClassSlotId === classSlot.id && s.revisionStage)),
        ...newReviseSlots,
      ]);

      if (!existingLoop) {
        const loopTask: StudyTask = {
          id: loopTaskId,
          title: `${classSlot.title} · Recall Cadence`,
          subject: classSlot.subject,
          unitId: classSlot.unitId,
          kind: 'revision-loop',
          plannedDays: 4,
          sourceClassSlotId: classSlot.id,
          sourceClassTitle: classSlot.title,
          defaultSessionMins: 30,
          importance: 'medium',
          checklist: [],
          notes: `4-Pass Recall Cadence (+0 · +1 · +4 · +6d) linked to ${classSlot.day} ${classSlot.title}`,
          status: 'active',
          order: tasks.length,
          createdAtISO: getTodayISO(),
          autoBlockDefault: classSlot.autoBlock,
        };
        setTasks((prev) => [...prev, loopTask]);
      } else {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === existingLoop.id
              ? {
                  ...t,
                  title: `${classSlot.title} · Recall Cadence`,
                  plannedDays: 4,
                  notes: `4-Pass Recall Cadence (+0 · +1 · +4 · +6d) linked to ${classSlot.day} ${classSlot.title}`,
                }
              : t,
          ),
        );
      }

      setReviseLoopClassSlot(null);
    },
    [tasks],
  );

  const handleAddTask = useCallback((task: StudyTask) => {
    setTasks((prev) => [...prev, task]);
  }, []);

  const handleUpdateTask = useCallback(
    (updated: StudyTask) => {
      const prevTask = tasksRef.current.find((t) => t.id === updated.id);
      if (prevTask) {
        if (prevTask.status !== updated.status) {
          const alreadySlotRewarded = hasCompletedSlotForTask(updated.id);
          const taskReward = computeTaskReward(updated, { alreadySlotRewarded });
          syncEntityReward(
            `task:${updated.id}`,
            updated.status === 'completed',
            taskReward.xp,
            taskReward.cry,
            taskReward.isWrapUp ? `Task Wrap-Up: ${updated.title}` : `Task Done: ${updated.title}`,
          );
        }

        // Universal XP for Planner checklist sub-steps
        const prevMap = new Map(prevTask.checklist.map((c) => [c.id, c.done]));
        for (const item of updated.checklist) {
          const wasDone = prevMap.get(item.id);
          if (wasDone !== undefined && wasDone !== item.done) {
            syncEntityReward(
              `chk:${updated.id}:${item.id}`,
              item.done,
              XP_VALUES.checklistSubItem,
              CRYSTAL_VALUES.checklistSubItem,
              `Step: ${item.text}`,
            );
          }
        }
      }

      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (updated.kind === 'paper-review' && updated.linkedPaperId) {
        setPapers((prev) =>
          prev.map((p) =>
            p.id === updated.linkedPaperId
              ? {
                  ...p,
                  reviewStatus: updated.status === 'completed' ? 'reviewed' : 'needs-review',
                  mistakesChecklist: updated.checklist,
                }
              : p,
          ),
        );
      }
    },
    [hasCompletedSlotForTask, syncEntityReward],
  );

  const handleDeleteTask = useCallback((taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setSlots((prev) => prev.filter((s) => s.linkedTaskId !== taskId));
    setPapers((prev) =>
      prev.map((p) =>
        p.linkedReviewTaskId === taskId ? { ...p, linkedReviewTaskId: undefined } : p,
      ),
    );
  }, []);

  const handleReorderTasks = useCallback((orderedIds: string[]) => {
    setTasks((prev) =>
      prev.map((t) => {
        const nextOrder = orderedIds.indexOf(t.id);
        return nextOrder >= 0 ? { ...t, order: nextOrder } : t;
      }),
    );
  }, []);

  const handleApproveSuggestedSlot = useCallback(
    (task: StudyTask, sug: SlotSuggestion) => {
      const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
      const durMins = Math.max(15, getDurationMinutes(sug.startTime, sug.endTime));
      const existingQueued = slotsRef.current.find(
        (s) =>
          (sug.targetSessionId && s.id === sug.targetSessionId) ||
          (s.linkedTaskId === task.id &&
            s.isUnscheduled &&
            sug.seriesDayIndex !== undefined &&
            (s.seriesOrder === sug.seriesDayIndex || s.seriesDayIndex === sug.seriesDayIndex)),
      );

      if (existingQueued) {
        setSlots((prev) =>
          prev.map((s) =>
            s.id === existingQueued.id
              ? {
                  ...s,
                  isUnscheduled: false,
                  day: sug.day,
                  specificDateISO: targetDate,
                  startTime: sug.startTime,
                  endTime: sug.endTime,
                  autoBlock: sug.autoBlock,
                  plannedDurationMins: durMins,
                }
              : s,
          ),
        );
        return;
      }

      const linkedCount = slotsRef.current.filter((s) => s.linkedTaskId === task.id).length;
      const nextOrder = sug.seriesDayIndex ?? linkedCount + 1;
      const totalDays = Math.max(1, task.plannedDays ?? 1, nextOrder);
      const dayTag = `Session ${nextOrder}/${totalDays}`;
      const kindFallback =
        task.kind === 'homework'
          ? task.sourceClassTitle
            ? `Homework · ${task.sourceClassTitle}`
            : 'Class Homework'
          : task.kind === 'missed'
            ? task.sourceClassTitle
              ? `Missed · ${task.sourceClassTitle}`
              : 'Missed Catch-Up'
            : sug.reason;
      const newSlot: TimetableSlot = {
        id: `slot-task-${Date.now()}`,
        day: sug.day,
        specificDateISO: targetDate,
        startTime: sug.startTime,
        endTime: sug.endTime,
        category: task.kind === 'missed' ? 'class' : 'self-study',
        sessionKind: task.kind === 'missed' ? 'recording' : 'study',
        subject: task.subject,
        unitId: task.unitId,
        title: totalDays === 1 ? task.title : `${task.title} · Session ${nextOrder}`,
        subtitle: `${dayTag} · ${kindFallback || 'Series'}`,
        autoBlock: sug.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        plannedDurationMins: durMins,
        linkedTaskId: task.id,
        revisionStage: sug.revisionStage,
        seriesDayIndex: nextOrder,
        seriesOrder: nextOrder,
      };
      setSlots((prev) => [...prev, newSlot]);
    },
    [resolveDateISOForSlotDay],
  );

  const handleApproveSuggestedSlotsBatch = useCallback(
    (task: StudyTask, suggestions: SlotSuggestion[]) => {
      if (suggestions.length === 0) return;
      const baseTs = Date.now();
      const totalDays = Math.max(
        1,
        task.plannedDays ?? 1,
        ...suggestions.map((s, i) => s.seriesDayIndex ?? i + 1),
      );
      setSlots((prev) => {
        const next = [...prev];
        suggestions.forEach((sug, idx) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const dayNum = sug.seriesDayIndex ?? idx + 1;
          const durMins = Math.max(15, getDurationMinutes(sug.startTime, sug.endTime));
          const existingIdx = next.findIndex(
            (s) =>
              (sug.targetSessionId && s.id === sug.targetSessionId) ||
              (s.linkedTaskId === task.id &&
                s.isUnscheduled &&
                (s.seriesOrder === dayNum || s.seriesDayIndex === dayNum)),
          );
          if (existingIdx >= 0) {
            next[existingIdx] = {
              ...next[existingIdx],
              isUnscheduled: false,
              day: sug.day,
              specificDateISO: targetDate,
              startTime: sug.startTime,
              endTime: sug.endTime,
              autoBlock: sug.autoBlock,
              plannedDurationMins: durMins,
            };
          } else {
            const kindLabel =
              task.kind === 'homework'
                ? task.sourceClassTitle
                  ? `Homework · ${task.sourceClassTitle}`
                  : 'Class Homework'
                : task.kind === 'missed'
                  ? task.sourceClassTitle
                    ? `Missed · ${task.sourceClassTitle}`
                    : 'Missed Catch-Up'
                  : 'Series';
            next.push({
              id: `slot-task-${baseTs}-${idx}`,
              day: sug.day,
              specificDateISO: targetDate,
              startTime: sug.startTime,
              endTime: sug.endTime,
              category: task.kind === 'missed' ? 'class' : 'self-study',
              sessionKind: task.kind === 'missed' ? 'recording' : 'study',
              subject: task.subject,
              unitId: task.unitId,
              title: totalDays === 1 ? task.title : `${task.title} · Session ${dayNum}`,
              subtitle: `Session ${dayNum}/${totalDays} · ${kindLabel}`,
              autoBlock: sug.autoBlock,
              mode: 'online',
              travelBeforeMins: 0,
              travelAfterMins: 0,
              plannedDurationMins: durMins,
              linkedTaskId: task.id,
              revisionStage: sug.revisionStage,
              seriesDayIndex: dayNum,
              seriesOrder: dayNum,
            });
          }
        });
        return next;
      });
    },
    [resolveDateISOForSlotDay],
  );

  const handleUnscheduleSlot = useCallback((slotId: string) => {
    setSlots((prev) =>
      prev.map((s) => {
        if (s.id !== slotId) return s;
        const dur = Math.max(
          15,
          s.plannedDurationMins ?? getEffectiveDurationMinutes(s),
        );
        return {
          ...s,
          isUnscheduled: true,
          specificDateISO: undefined,
          plannedDurationMins: dur,
        };
      }),
    );
  }, []);

  const handleToggleQueuedSessionComplete = useCallback(
    (slotId: string) => {
      const target = slotsRef.current.find((s) => s.id === slotId);
      if (!target) return;
      const nextDone = !target.isCompleted;
      const reward = computeSlotReward(target, missedItemsRef.current);
      syncEntityReward(
        `queued:${target.id}`,
        nextDone,
        reward.xp,
        reward.cry,
        `${target.title}`,
      );
      setSlots((prev) =>
        prev.map((s) => (s.id === slotId ? { ...s, isCompleted: nextDone } : s)),
      );
    },
    [syncEntityReward],
  );

  const handleLinkSlotToSeries = useCallback(
    (slotId: string, seriesId: string | null) => {
      const targetSlot = slotsRef.current.find((s) => s.id === slotId);
      if (!targetSlot) return;
      const prevSeriesId = targetSlot.linkedTaskId;

      if (!seriesId) {
        // Detach to standalone
        setSlots((prev) => {
          const updated = prev.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  linkedTaskId: undefined,
                  seriesDayIndex: undefined,
                  seriesOrder: undefined,
                }
              : s,
          );
          if (!prevSeriesId) return updated;
          const remaining = updated
            .filter((s) => s.linkedTaskId === prevSeriesId)
            .sort((a, b) => (a.seriesOrder ?? a.seriesDayIndex ?? 999) - (b.seriesOrder ?? b.seriesDayIndex ?? 999));
          const orderMap = new Map(remaining.map((s, idx) => [s.id, idx + 1]));
          return updated.map((s) => {
            const nextOrd = orderMap.get(s.id);
            return nextOrd ? { ...s, seriesOrder: nextOrd, seriesDayIndex: nextOrd } : s;
          });
        });
        if (prevSeriesId) {
          const remainingCount = Math.max(
            1,
            slotsRef.current.filter((s) => s.linkedTaskId === prevSeriesId && s.id !== slotId).length,
          );
          setTasks((prev) =>
            prev.map((t) =>
              t.id === prevSeriesId ? { ...t, plannedDays: remainingCount } : t,
            ),
          );
        }
        return;
      }

      const targetSeries = tasksRef.current.find((t) => t.id === seriesId);
      if (!targetSeries) return;
      const existingCount = slotsRef.current.filter(
        (s) => s.linkedTaskId === seriesId && s.id !== slotId,
      ).length;
      const nextOrd = existingCount + 1;

      setSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                linkedTaskId: seriesId,
                seriesOrder: nextOrd,
                seriesDayIndex: nextOrd,
                unitId: s.unitId ?? targetSeries.unitId,
              }
            : s,
        ),
      );
      setTasks((prev) =>
        prev.map((t) =>
          t.id === seriesId
            ? { ...t, plannedDays: Math.max(t.plannedDays ?? 1, nextOrd) }
            : t,
        ),
      );
    },
    [],
  );

  const handleAddMissed = useCallback((item: MissedLessonItem) => {
    setMissedItems((prev) => [...prev, item]);
  }, []);

  const handleUpdateMissed = useCallback(
    (updated: MissedLessonItem) => {
      const prevItem = missedItemsRef.current.find((m) => m.id === updated.id);
      if (prevItem && prevItem.status !== updated.status) {
        const alreadySlotRewarded = hasCompletedSlotForMissed(updated.id);
        const mReward = computeMissedItemReward(updated, { alreadySlotRewarded });
        syncEntityReward(
          `missed:${updated.id}`,
          updated.status === 'covered',
          mReward.xp,
          mReward.cry,
          mReward.isWrapUp ? `Cleared Backlog: ${updated.title}` : `Caught Up: ${updated.title}`,
        );
      }
      setMissedItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    },
    [hasCompletedSlotForMissed, syncEntityReward],
  );

  const handleDeleteMissed = useCallback((id: string) => {
    setMissedItems((prev) => prev.filter((m) => m.id !== id));
    setSlots((prev) => prev.filter((s) => s.linkedMissedId !== id));
  }, []);

  const handleApproveMissedSlots = useCallback(
    (item: MissedLessonItem, sugs: SlotSuggestion[]) => {
      const catLabel = item.category === 'recording' ? 'Missed Rec' : 'Missed HW';
      const newSlots: TimetableSlot[] = sugs.map((sug, i) => ({
        id: `slot-missed-${Date.now() + i}`,
        day: sug.day,
        specificDateISO: sug.dateISO ?? resolveDateISOForSlotDay(sug.day),
        startTime: sug.startTime,
        endTime: sug.endTime,
        category: 'self-study',
        subject: item.subject,
        unitId: item.unitId,
        title: `${catLabel} · ${item.title}`,
        subtitle: sug.reason,
        autoBlock: sug.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedMissedId: item.id,
      }));
      setSlots((prev) => [...prev, ...newSlots]);
    },
    [resolveDateISOForSlotDay],
  );

  const handleToggleUnitCovered = useCallback(
    (unitId: string) => {
      const becameCovered = !unitCoveredMapRef.current[unitId];
      const unit = findSyllabusUnit(unitId);
      setUnitCoveredMap((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
      syncEntityReward(
        `unit:${unitId}`,
        becameCovered,
        XP_VALUES.unitCovered,
        CRYSTAL_VALUES.unitCovered,
        unit ? `Mastered ${unit.code}` : 'Syllabus Unit Covered',
      );
    },
    [syncEntityReward],
  );

  const handleAddPaper = useCallback(
    (entry: PaperEntry) => {
      setPapers((prev) => [...prev, entry]);
      const pReward = computePaperLogReward(entry);
      syncEntityReward(
        `paperlog:${entry.id}`,
        true,
        pReward.xp,
        pReward.cry,
        pReward.highScoreBonus
          ? `High Score Paper (${entry.combinedPercent}%): ${entry.paperName}`
          : `Logged Paper: ${entry.paperName}`,
      );
    },
    [syncEntityReward],
  );

  const handleUpdatePaper = useCallback((updated: PaperEntry) => {
    setPapers((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  }, []);

  const handleDeletePaper = useCallback((paperId: string) => {
    setPapers((prev) => prev.filter((p) => p.id !== paperId));
    setTasks((prev) =>
      prev.map((t) =>
        t.linkedPaperId === paperId ? { ...t, linkedPaperId: undefined } : t,
      ),
    );
  }, []);

  const handleStartManualLock = useCallback((durationMinutes: number) => {
    const untilMs = Date.now() + durationMinutes * 60 * 1000;
    setManualLockUntil(untilMs);
    saveManualLockUntil(untilMs);
    syncNativeBlockerAndAlarms(nativeWeekSlotsRef.current, untilMs);
  }, []);

  const openPlannerTask = useCallback(
    (taskId: string) => {
      setFocusedTaskId(taskId);
      handleSelectTab('planner');
    },
    [handleSelectTab],
  );

  const handleConvertSlotToSeries = useCallback(
    (slot: TimetableSlot) => {
      if (slot.linkedTaskId) {
        openPlannerTask(slot.linkedTaskId);
        return;
      }
      const dur = Math.max(
        30,
        slot.plannedDurationMins ?? getEffectiveDurationMinutes(slot),
      );
      const baseTs = Date.now();
      const newTaskId = `series-from-slot-${baseTs}`;
      const mappedKind: StudyTask['kind'] =
        slot.taskKind === 'homework'
          ? 'homework'
          : slot.taskKind === 'missed' || slot.sessionKind === 'recording'
            ? 'missed'
            : 'task';
      const createdTask: StudyTask = {
        id: newTaskId,
        title: slot.title,
        subject: slot.subject,
        unitId: slot.unitId,
        kind: mappedKind,
        plannedDays: 2,
        sourceClassSlotId: slot.sourceClassSlotId,
        defaultSessionMins: dur,
        deadlineISO: slot.deadlineISO,
        importance: slot.importance ?? 'medium',
        checklist: [],
        notes:
          slot.notes ??
          (slot.subtitle && slot.subtitle !== 'Focused revision block' ? slot.subtitle : ''),
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: slot.autoBlock,
      };
      const followUpSession: TimetableSlot = {
        id: `session-${newTaskId}-d2`,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        category: slot.category,
        sessionKind: slot.sessionKind ?? (slot.category === 'class' ? 'live' : 'study'),
        subject: slot.subject,
        unitId: slot.unitId,
        title: `${slot.title} · Part 2`,
        subtitle: 'Session 2/2',
        autoBlock: slot.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedTaskId: newTaskId,
        seriesDayIndex: 2,
        seriesOrder: 2,
        isUnscheduled: true,
        plannedDurationMins: dur,
        importance: slot.importance,
        deadlineISO: slot.deadlineISO,
      };
      setTasks((prev) => [...prev, createdTask]);
      setSlots((prev) => [
        ...prev.map((s) =>
          s.id === slot.id
            ? {
                ...s,
                linkedTaskId: newTaskId,
                seriesDayIndex: 1,
                seriesOrder: 1,
                plannedDurationMins: dur,
              }
            : s,
        ),
        followUpSession,
      ]);
      openPlannerTask(newTaskId);
    },
    [openPlannerTask],
  );

  const handleCreateOrOpenReviewTask = useCallback(
    (entry: PaperEntry, openPlanner = true) => {
      const existing = tasks.find(
        (t) => t.id === entry.linkedReviewTaskId || t.linkedPaperId === entry.id,
      );
      const weakNames = (entry.weakUnitIds ?? [])
        .map((id) => findSyllabusUnit(id))
        .filter(Boolean)
        .map((u) => `${u!.code}: ${u!.title}`)
        .join(', ');

      const defaultChecklist: StudyChecklistItem[] =
        (entry.mistakesChecklist && entry.mistakesChecklist.length > 0
          ? entry.mistakesChecklist
          : [
              {
                id: `rev-c1-${Date.now()}`,
                text: `Re-solve wrong MCQs & Part II questions (${entry.paperName})`,
                done: false,
              },
              {
                id: `rev-c2-${Date.now() + 1}`,
                text: weakNames ? `Review weak units: ${weakNames}` : 'Write mistake notes & key formulas',
                done: false,
              },
            ]);

      if (existing) {
        const nextTask: StudyTask = {
          ...existing,
          title: `Review: ${entry.paperName}`,
          subject: entry.subject,
          unitId: entry.weakUnitIds?.[0] ?? existing.unitId,
          checklist:
            entry.mistakesChecklist && entry.mistakesChecklist.length > 0
              ? entry.mistakesChecklist
              : existing.checklist,
          notes: weakNames
            ? `Weak units: ${weakNames}${entry.note ? ` · ${entry.note}` : ''}`
            : existing.notes,
          status: entry.reviewStatus === 'reviewed' ? 'completed' : 'active',
        };
        setTasks((prev) => prev.map((t) => (t.id === existing.id ? nextTask : t)));
        setPapers((prev) =>
          prev.map((p) =>
            p.id === entry.id
              ? {
                  ...p,
                  linkedReviewTaskId: existing.id,
                  reviewStatus: p.reviewStatus === 'reviewed' ? 'reviewed' : 'needs-review',
                }
              : p,
          ),
        );
        if (openPlanner) openPlannerTask(existing.id);
        return;
      }

      const taskId = `task-rev-${Date.now()}`;
      const newTask: StudyTask = {
        id: taskId,
        title: `Review: ${entry.paperName}`,
        subject: entry.subject,
        kind: 'paper-review',
        linkedPaperId: entry.id,
        unitId: entry.weakUnitIds?.[0],
        defaultSessionMins: 60,
        importance: entry.combinedPercent < 65 ? 'urgent' : 'high',
        checklist: defaultChecklist,
        notes: [
          `Score: ${entry.combinedPercent}% (${entry.date})`,
          weakNames ? `Weak units: ${weakNames}` : '',
          entry.note ?? '',
        ]
          .filter(Boolean)
          .join(' · '),
        status: entry.reviewStatus === 'reviewed' ? 'completed' : 'active',
        order: tasks.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: true,
      };
      setTasks((prev) => [...prev, newTask]);
      setPapers((prev) =>
        prev.map((p) =>
          p.id === entry.id
            ? {
                ...p,
                linkedReviewTaskId: taskId,
                reviewStatus: p.reviewStatus === 'reviewed' ? 'reviewed' : 'needs-review',
              }
            : p,
        ),
      );
      if (openPlanner) openPlannerTask(taskId);
    },
    [tasks, openPlannerTask],
  );

  const handleToggleReviewStatus = useCallback(
    (entry: PaperEntry) => {
      const nextStatus = entry.reviewStatus === 'reviewed' ? 'needs-review' : 'reviewed';
      haptics.tick();

      const chainUnlocked = isAbilityActive(progressionRef.current, 'review_chain_radar');
      const fastDays = diffDaysISO(getTodayISO(), entry.date);
      const isFast = chainUnlocked && Math.abs(fastDays) <= 2;
      const revReward = computePaperReviewReward(isFast);

      syncEntityReward(
        `review:${entry.id}`,
        nextStatus === 'reviewed',
        revReward.xp,
        revReward.cry,
        isFast ? `1.5× Fast Review: ${entry.paperName}` : `Reviewed: ${entry.paperName}`,
      );

      setPapers((prev) =>
        prev.map((p) => (p.id === entry.id ? { ...p, reviewStatus: nextStatus } : p)),
      );
      setTasks((prev) =>
        prev.map((t) =>
          t.id === entry.linkedReviewTaskId || t.linkedPaperId === entry.id
            ? { ...t, status: nextStatus === 'reviewed' ? 'completed' : 'active' }
            : t,
        ),
      );
    },
    [syncEntityReward],
  );

  const handleToggleTaskComplete = useCallback(
    (taskId: string) => {
      const target = tasksRef.current.find((t) => t.id === taskId);
      if (!target) return;
      const nextStatus = target.status === 'completed' ? 'active' : 'completed';
      const alreadySlotRewarded = hasCompletedSlotForTask(target.id);
      const taskReward = computeTaskReward(target, { alreadySlotRewarded });

      syncEntityReward(
        `task:${target.id}`,
        nextStatus === 'completed',
        taskReward.xp,
        taskReward.cry,
        taskReward.isWrapUp ? `Task Wrap-Up: ${target.title}` : `Task Done: ${target.title}`,
      );

      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, status: nextStatus } : t)),
      );
      if (target.kind === 'paper-review' && target.linkedPaperId) {
        setPapers((prev) =>
          prev.map((p) =>
            p.id === target.linkedPaperId
              ? { ...p, reviewStatus: nextStatus === 'completed' ? 'reviewed' : 'needs-review' }
              : p,
          ),
        );
      }
    },
    [hasCompletedSlotForTask, syncEntityReward],
  );

  const handleToggleMissedCovered = useCallback(
    (missedId: string) => {
      const target = missedItemsRef.current.find((m) => m.id === missedId);
      if (!target) return;
      const nextStatus = target.status === 'covered' ? 'active' : 'covered';
      const alreadySlotRewarded = hasCompletedSlotForMissed(target.id);
      const mReward = computeMissedItemReward(target, { alreadySlotRewarded });
      syncEntityReward(
        `missed:${target.id}`,
        nextStatus === 'covered',
        mReward.xp,
        mReward.cry,
        mReward.isWrapUp ? `Cleared Backlog: ${target.title}` : `Caught Up: ${target.title}`,
      );
      setMissedItems((prev) =>
        prev.map((m) => (m.id === missedId ? { ...m, status: nextStatus } : m)),
      );
    },
    [hasCompletedSlotForMissed, syncEntityReward],
  );

  const handleClaimBounty = useCallback((bounty: ArenaBountyItem) => {
    setProgression((prev) => {
      if ((prev.claimedBounties ?? {})[bounty.id] === bounty.periodKey) return prev;
      const res = applyProgressDelta(
        prev,
        bounty.rewardXp,
        bounty.rewardCrystals,
        `Bounty Claimed: ${bounty.title}`,
        'bounty',
      );
      if (res.promotedTo) {
        pendingBannerRef.current = {
          text: `Promoted to ${res.promotedTo.name}!`,
          tone: 'promo',
          subtext: `+${CRYSTAL_VALUES.leaguePromoBonus} Crystals · 24h Demotion Shield active`,
          haptic: 'success',
        };
      } else {
        pendingBannerRef.current = {
          text: `Bounty Claimed (+${bounty.rewardXp} XP · +${bounty.rewardCrystals} Crystals)`,
          tone: 'win',
          haptic: 'success',
        };
      }
      return {
        ...res.next,
        claimedBounties: {
          ...(res.next.claimedBounties ?? {}),
          [bounty.id]: bounty.periodKey,
        },
      };
    });
  }, []);

  // Ability Shop & Active Powers
  const handleUnlockAbility = useCallback(
    (abilityId: AbilityId) => {
      const spec = ABILITIES.find((a) => a.id === abilityId);
      if (!spec) return;
      setProgression((prev) => {
        if (!isLeagueAtLeast(prev.currentLeague, spec.requiredLeague)) return prev;
        if (prev.unlockedAbilities[abilityId]) return prev;
        if (prev.crystals < spec.unlockCostCrystals) return prev;
        return {
          ...prev,
          crystals: prev.crystals - spec.unlockCostCrystals,
          unlockedAbilities: { ...prev.unlockedAbilities, [abilityId]: true },
          streakShieldCharges:
            abilityId === 'streak_shield' ? prev.streakShieldCharges + 1 : prev.streakShieldCharges,
          focusRushCharges:
            abilityId === 'focus_rush' ? prev.focusRushCharges + 2 : prev.focusRushCharges,
        };
      });
      showLeagueBanner(`Unlocked ${spec.name}!`, 'promo');
    },
    [showLeagueBanner],
  );

  const handleBuyCharge = useCallback(
    (abilityId: 'streak_shield' | 'focus_rush') => {
      const spec = ABILITIES.find((a) => a.id === abilityId);
      const cost = spec?.chargeCostCrystals ?? 25;
      setProgression((prev) => {
        if (!isAbilityActive(prev, abilityId) || prev.crystals < cost) return prev;
        return {
          ...prev,
          crystals: prev.crystals - cost,
          streakShieldCharges:
            abilityId === 'streak_shield' ? prev.streakShieldCharges + 1 : prev.streakShieldCharges,
          focusRushCharges:
            abilityId === 'focus_rush' ? prev.focusRushCharges + 1 : prev.focusRushCharges,
        };
      });
    },
    [],
  );

  const handleActivateFocusRush = useCallback(
    (durationMinutes: 60 | 90) => {
      const nowMs = Date.now();
      const canActivate =
        isAbilityActive(progressionRef.current, 'focus_rush') &&
        (progressionRef.current.focusRushCharges > 0 ||
          progressionRef.current.focusRushUntilMs > nowMs);
      if (!canActivate) return;

      const baseStart = Math.max(nowMs, progressionRef.current.focusRushUntilMs);
      const nextUntil = baseStart + durationMinutes * 60 * 1000;
      const alreadyLive = progressionRef.current.focusRushUntilMs > nowMs;

      setProgression((prev) => ({
        ...prev,
        focusRushCharges: alreadyLive ? prev.focusRushCharges : Math.max(0, prev.focusRushCharges - 1),
        focusRushUntilMs: nextUntil,
      }));

      handleStartManualLock(durationMinutes);
      showLeagueBanner(
        `2× Focus Rush Active (${durationMinutes}m)`,
        'promo',
        'All study completions earn Double Trophy XP',
      );
    },
    [handleStartManualLock, showLeagueBanner],
  );

  // Scholar Vault Objects Shop & Tactical Gear
  const handleBuyVaultArtifact = useCallback(
    (artifactId: VaultArtifactId) => {
      const spec = VAULT_ARTIFACTS.find((a) => a.id === artifactId);
      if (!spec) return;
      setProgression((prev) => {
        if (!isLeagueAtLeast(prev.currentLeague, spec.requiredLeague)) return prev;
        if (prev.ownedArtifacts?.[artifactId]) {
          return { ...prev, equippedArtifact: artifactId };
        }
        if (prev.crystals < spec.costCrystals) return prev;
        const entry: ProgressLogEntry = {
          id: `vault-art-${Date.now()}`,
          timestampMs: Date.now(),
          deltaXp: 0,
          deltaCrystals: -spec.costCrystals,
          label: `Vault Object: ${spec.name}`,
          tone: 'shop',
        };
        pendingBannerRef.current = {
          text: `Acquired ${spec.name}!`,
          tone: 'promo',
          subtext: 'Equipped on your Home desk & Arena badge',
          haptic: 'success',
        };
        return {
          ...prev,
          crystals: prev.crystals - spec.costCrystals,
          ownedArtifacts: { ...(prev.ownedArtifacts ?? {}), [artifactId]: true },
          equippedArtifact: artifactId,
          history: [entry, ...prev.history].slice(0, 40),
        };
      });
    },
    [],
  );

  const handleEquipVaultArtifact = useCallback((artifactId: VaultArtifactId | null) => {
    setProgression((prev) => ({
      ...prev,
      equippedArtifact:
        artifactId && prev.ownedArtifacts?.[artifactId] ? artifactId : null,
    }));
  }, []);

  const handleBuyRingSkin = useCallback((skinId: RingSkinId) => {
    const spec = RING_SKINS.find((r) => r.id === skinId);
    if (!spec) return;
    if (skinId === 'classic' || progressionRef.current.ownedRingSkins?.[skinId]) {
      setStudio((prev) => ({ ...prev, ringSkin: skinId }));
      return;
    }
    setProgression((prev) => {
      if (prev.ownedRingSkins?.[skinId] || prev.crystals < spec.costCrystals) return prev;
      const entry: ProgressLogEntry = {
        id: `vault-ring-${Date.now()}`,
        timestampMs: Date.now(),
        deltaXp: 0,
        deltaCrystals: -spec.costCrystals,
        label: `Ring Skin: ${spec.name}`,
        tone: 'shop',
      };
      pendingBannerRef.current = {
        text: `Unlocked & Equipped ${spec.name}!`,
        tone: 'promo',
        haptic: 'success',
      };
      return {
        ...prev,
        crystals: prev.crystals - spec.costCrystals,
        ownedRingSkins: { ...(prev.ownedRingSkins ?? { classic: true }), [skinId]: true },
        history: [entry, ...prev.history].slice(0, 40),
      };
    });
    setStudio((prev) => ({ ...prev, ringSkin: skinId }));
  }, []);

  const handleBuyCrestFrame = useCallback((frameId: CrestFrameId) => {
    const spec = CREST_FRAMES.find((f) => f.id === frameId);
    if (!spec) return;
    if (frameId === 'none' || progressionRef.current.ownedCrestFrames?.[frameId]) {
      setStudio((prev) => ({ ...prev, crestFrame: frameId }));
      return;
    }
    setProgression((prev) => {
      if (!isLeagueAtLeast(prev.currentLeague, spec.requiredLeague)) return prev;
      if (prev.ownedCrestFrames?.[frameId] || prev.crystals < spec.costCrystals) return prev;
      const entry: ProgressLogEntry = {
        id: `vault-frame-${Date.now()}`,
        timestampMs: Date.now(),
        deltaXp: 0,
        deltaCrystals: -spec.costCrystals,
        label: `Crest Frame: ${spec.name}`,
        tone: 'shop',
      };
      pendingBannerRef.current = {
        text: `Unlocked & Equipped ${spec.name}!`,
        tone: 'promo',
        haptic: 'success',
      };
      return {
        ...prev,
        crystals: prev.crystals - spec.costCrystals,
        ownedCrestFrames: { ...(prev.ownedCrestFrames ?? { none: true }), [frameId]: true },
        history: [entry, ...prev.history].slice(0, 40),
      };
    });
    setStudio((prev) => ({ ...prev, crestFrame: frameId }));
  }, []);

  const handleBuyTacticalGear = useCallback(
    (gearId: 'pardon_scroll' | 'scholar_hourglass') => {
      const spec = TACTICAL_GEAR.find((g) => g.id === gearId);
      if (!spec) return;
      setProgression((prev) => {
        const curCharges =
          gearId === 'pardon_scroll'
            ? prev.pardonScrollCharges ?? 0
            : prev.hourglassCharges ?? 0;
        if (curCharges >= spec.maxCharges || prev.crystals < spec.costCrystals) return prev;
        const entry: ProgressLogEntry = {
          id: `vault-gear-${Date.now()}`,
          timestampMs: Date.now(),
          deltaXp: 0,
          deltaCrystals: -spec.costCrystals,
          label: `Bought Gear: ${spec.name}`,
          tone: 'shop',
        };
        pendingBannerRef.current = {
          text: `Stocked +1 ${spec.name}!`,
          tone: 'win',
          haptic: 'success',
        };
        return {
          ...prev,
          crystals: prev.crystals - spec.costCrystals,
          pardonScrollCharges:
            gearId === 'pardon_scroll' ? curCharges + 1 : prev.pardonScrollCharges ?? 0,
          hourglassCharges:
            gearId === 'scholar_hourglass' ? curCharges + 1 : prev.hourglassCharges ?? 0,
          history: [entry, ...prev.history].slice(0, 40),
        };
      });
    },
    [],
  );

  const handleUseScholarHourglass = useCallback(() => {
    const nowMs = Date.now();
    if ((progressionRef.current.hourglassCharges ?? 0) <= 0) return;

    setProgression((prev) => {
      if ((prev.hourglassCharges ?? 0) <= 0) return prev;
      const baseStart = Math.max(nowMs, prev.focusRushUntilMs);
      const nextUntil = baseStart + 90 * 60 * 1000;
      const res = applyProgressDelta(
        {
          ...prev,
          hourglassCharges: Math.max(0, (prev.hourglassCharges ?? 0) - 1),
          focusRushUntilMs: nextUntil,
        },
        25,
        0,
        'Scholar Hourglass Ignited (90m 2× Rush)',
        'gain',
        nowMs,
      );
      return res.next;
    });

    handleStartManualLock(90);
    showLeagueBanner(
      'Scholar Hourglass Ignited! (+25 XP · 90m 2× Rush)',
      'promo',
      'Double XP active & Focus Shield locked',
    );
  }, [handleStartManualLock, showLeagueBanner]);

  const handleRunSmartGapFiller = useCallback((): { addedCount: number; message: string } => {
    if (!isAbilityActive(progressionRef.current, 'smart_gap_filler')) {
      return {
        addedCount: 0,
        message: 'Unlock Smart Gap Filler at Gold Strategist first.',
      };
    }
    const candidates = missedItems.filter(
      (m) =>
        m.status === 'active' &&
        !m.rescheduleLocked &&
        !slots.some((s) => s.linkedMissedId === m.id),
    );
    if (candidates.length === 0) {
      return {
        addedCount: 0,
        message: 'Every unscheduled missed lesson already has a Timetable slot.',
      };
    }

    let workingSlots = [...slots];
    const addedSlots: TimetableSlot[] = [];

    for (const item of candidates.slice(0, 4)) {
      const sugs = suggestSlotsForTask({
        slots: workingSlots,
        subject: item.subject,
        durationMins: Math.max(30, item.estimatedMins),
        timePreference: 'any',
        autoBlockDefault: item.autoBlockDefault,
        fridayWeekMode,
        fridayAnchor,
        fridayOverrides,
        scanWeekOffset: 0,
        deadlineISO: item.deadlineISO,
        importance: item.importance,
      });
      const best = sugs[0];
      if (!best) continue;
      const newSlot: TimetableSlot = {
        id: `slot-gap-${Date.now()}-${addedSlots.length}`,
        day: best.day,
        specificDateISO: best.dateISO ?? resolveDateISOForSlotDay(best.day),
        startTime: best.startTime,
        endTime: best.endTime,
        category: 'self-study',
        subject: item.subject,
        unitId: item.unitId,
        title: `${item.category === 'recording' ? 'Missed Rec' : 'Missed HW'} · ${item.title}`,
        subtitle: `Auto-Gap · ${best.reason}`,
        autoBlock: best.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedMissedId: item.id,
      };
      workingSlots = [...workingSlots, newSlot];
      addedSlots.push(newSlot);
    }

    if (addedSlots.length === 0) {
      return {
        addedCount: 0,
        message: 'No open 45–90m gaps free this week — try Next Week manually.',
      };
    }

    setSlots(workingSlots);
    const msg = `Auto-slotted ${addedSlots.length} catch-up session${addedSlots.length > 1 ? 's' : ''} cleanly.`;
    showLeagueBanner(msg, 'win');
    return { addedCount: addedSlots.length, message: msg };
  }, [
    fridayAnchor,
    fridayOverrides,
    fridayWeekMode,
    missedItems,
    resolveDateISOForSlotDay,
    showLeagueBanner,
    slots,
  ]);

  // End-of-Slot Check-In Queue (scans today after endTime & yesterday evening if within anchor)
  const pendingCheckInQueue = useMemo<PendingCheckInItem[]>(() => {
    const todayStr = getTodayISO(now);
    const yesterdayStr = addDaysISO(todayStr, -1);
    const currMin = now.getHours() * 60 + now.getMinutes();
    const excusedSet = new Set(progression.excusedDateISOs ?? []);
    const queue: PendingCheckInItem[] = [];

    const checkDates: Array<{ dateISO: string; checkEndPassed: boolean }> = [];
    if (yesterdayStr >= progression.checkInAnchorISO && !excusedSet.has(yesterdayStr)) {
      checkDates.push({ dateISO: yesterdayStr, checkEndPassed: false });
    }
    if (todayStr >= progression.checkInAnchorISO && !excusedSet.has(todayStr)) {
      checkDates.push({ dateISO: todayStr, checkEndPassed: true });
    }

    for (const { dateISO, checkEndPassed } of checkDates) {
      const dow = getDayOfWeek(parseISODateLocal(dateISO));
      const daySlots = getActiveSlotsForSchedule(
        slots,
        { anchor: fridayAnchor, overrides: fridayOverrides },
        dateISO,
      ).filter((s) => s.day === dow);
      const completedSet = new Set(dailyLogs[dateISO]?.completedSlotIds ?? []);

      for (const slot of daySlots) {
        if (slot.rescheduleLocked) continue;
        const key = `${dateISO}::${slot.id}`;
        if (progression.checkIns[key] || completedSet.has(slot.id) || dismissedCheckInKeys.has(key)) {
          continue;
        }
        const startMin = toMinutes(slot.startTime);
        const endMin =
          slot.endTime === '00:00' && startMin > 0 ? 1440 : toMinutes(slot.endTime);
        if (!checkEndPassed || currMin >= endMin) {
          queue.push({ key, dateISO, slot });
        }
      }
    }

    return queue;
  }, [
    dailyLogs,
    dismissedCheckInKeys,
    fridayAnchor,
    fridayOverrides,
    now,
    progression.checkInAnchorISO,
    progression.checkIns,
    progression.excusedDateISOs,
    slots,
  ]);

  const handleApplyBounceBack = useCallback(
    (payload: BounceBackApplyPayload) => {
      const excusedSet = new Set(payload.excusedDateISOs);
      const todayStr = getTodayISO(now);
      const nowMs = Date.now();

      // 1. Excuse all unlogged slots in those downtime days & protect streak
      setProgression((prev) => {
        const mergedExcused = Array.from(
          new Set([...(prev.excusedDateISOs ?? []), ...payload.excusedDateISOs]),
        ).sort();
        const nextCheckIns = { ...prev.checkIns };
        for (const dateISO of payload.excusedDateISOs) {
          const dow = getDayOfWeek(parseISODateLocal(dateISO));
          const daySlots = getActiveSlotsForSchedule(
            slotsRef.current,
            { anchor: fridayAnchor, overrides: fridayOverrides },
            dateISO,
          ).filter((s) => s.day === dow);
          const completedSet = new Set(dailyLogsRef.current[dateISO]?.completedSlotIds ?? []);
          for (const slot of daySlots) {
            const key = `${dateISO}::${slot.id}`;
            if (!nextCheckIns[key] && !completedSet.has(slot.id)) {
              nextCheckIns[key] = {
                key,
                dateISO,
                slotId: slot.id,
                outcome: 'excused',
                xpDelta: 0,
                resolvedAtMs: nowMs,
              };
            }
          }
        }

        const logEntry = {
          id: `bounce-${nowMs}`,
          timestampMs: nowMs,
          deltaXp: 0,
          deltaCrystals: 0,
          label: `Bounce-Back Reset: ${payload.excusedDateISOs.length}d excused (0 XP penalty)`,
          tone: 'comeback' as const,
        };

        return {
          ...prev,
          excusedDateISOs: mergedExcused,
          checkIns: nextCheckIns,
          history: [logEntry, ...prev.history].slice(0, 40),
        };
      });

      // 2. Skip recurring slots on excused dates & drop uncompleted one-off self-study blocks in that window
      setSlots((prev) =>
        prev
          .filter((s) => {
            if (!s.specificDateISO || !excusedSet.has(s.specificDateISO)) return true;
            const completed = dailyLogsRef.current[s.specificDateISO]?.completedSlotIds ?? [];
            return completed.includes(s.id);
          })
          .map((s) => {
            if (s.specificDateISO) return s;
            const addSkips = payload.excusedDateISOs.filter((d) => {
              const dow = getDayOfWeek(parseISODateLocal(d));
              return s.day === dow;
            });
            if (addSkips.length === 0) return s;
            return {
              ...s,
              skippedDates: Array.from(new Set([...(s.skippedDates ?? []), ...addSkips])),
            };
          }),
      );

      // 3. Add selected missed classes to Missed Work queue
      if (payload.classSlotsToCatchUp.length > 0) {
        setMissedItems((prev) => {
          const existingKeys = new Set(prev.map((m) => `${m.subject}::${m.title}`));
          const additions: MissedLessonItem[] = [];
          payload.classSlotsToCatchUp.forEach(({ slot, dateISO }, idx) => {
            const title = `${slot.title} (${formatShortDateISO(dateISO)})`;
            const dupKey = `${slot.subject}::${title}`;
            if (existingKeys.has(dupKey)) return;
            existingKeys.add(dupKey);
            const dur = getEffectiveDurationMinutes(slot);
            additions.push({
              id: `missed-bb-${nowMs}-${idx}`,
              category: 'recording',
              subject: slot.subject,
              unitId: slot.unitId,
              title,
              notes: `Added from Bounce-Back (${formatShortDateISO(dateISO)})`,
              estimatedMins: Math.max(30, dur),
              playbackSpeed: 1.5,
              deadlineISO: addDaysISO(todayStr, 5),
              importance: 'high',
              status: 'active',
              autoBlockDefault: true,
              createdAtISO: todayStr,
            });
          });
          return [...prev, ...additions];
        });
      }

      // 4. Shift overdue Series deadlines forward cleanly from Today
      if (payload.shiftOverdueTasks) {
        const shiftedDeadline = addDaysISO(todayStr, 4);
        setTasks((prev) =>
          prev.map((t) =>
            t.status === 'active' && t.deadlineISO && t.deadlineISO < todayStr
              ? { ...t, deadlineISO: shiftedDeadline }
              : t,
          ),
        );
      }

      setBounceBackOpen(false);
      showLeagueBanner(
        'Bounce-Back Applied · Slate Cleared',
        'win',
        `${payload.excusedDateISOs.length}d protected with 0 XP penalty${
          payload.classSlotsToCatchUp.length > 0
            ? ` · ${payload.classSlotsToCatchUp.length} class${payload.classSlotsToCatchUp.length > 1 ? 'es' : ''} queued`
            : ''
        }`,
      );
    },
    [fridayAnchor, fridayOverrides, now, showLeagueBanner],
  );

  const handleCheckInComplete = useCallback(
    (item: PendingCheckInItem) => {
      handleToggleSlotComplete(item.dateISO, item.slot.id);
    },
    [handleToggleSlotComplete],
  );

  const handleCheckInSplit = useCallback(
    (item: PendingCheckInItem, percentDone: number) => {
      const dur = getEffectiveDurationMinutes(item.slot);
      const doneMins = Math.max(5, Math.round((dur * percentDone) / 100));
      const remainingMins = Math.max(15, dur - doneMins);

      const fullReward = computeSlotReward(item.slot, missedItemsRef.current);
      const partXp = Math.max(6, Math.round((fullReward.xp * percentDone) / 100));
      const partCry = crystalsFromXp(partXp);

      handleMarkSlotIncomplete(item.dateISO, item.slot.id, doneMins);
      const splitRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'split',
        xpDelta: partXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        checkIns: { ...prev.checkIns, [item.key]: splitRecord },
      }));

      awardProgress(partXp, partCry, `Split (${percentDone}%): ${item.slot.title}`, 'gain');

      setSlotPickerState({
        payload: {
          title: `Finish: ${item.slot.title}`,
          subject: item.slot.subject,
          durationMins: remainingMins,
          autoBlockDefault: item.slot.autoBlock,
          badgeLabel: `${SUBJECT_META[item.slot.subject].name} · Split Remainder (No Penalty)`,
          subtitleNote: `Remaining ${percentDone}% split finish`,
        },
        onConfirm: (sug) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const followSlot: TimetableSlot = {
            id: `slot-split-${Date.now()}`,
            day: sug.day,
            specificDateISO: targetDate,
            startTime: sug.startTime,
            endTime: sug.endTime,
            category: 'self-study',
            subject: item.slot.subject,
            unitId: item.slot.unitId,
            title: `${item.slot.title} (Part 2)`,
            subtitle: `Split finish · ${sug.reason}`,
            autoBlock: sug.autoBlock,
            mode: 'online',
            travelBeforeMins: 0,
            travelAfterMins: 0,
            linkedTaskId: item.slot.linkedTaskId,
            linkedMissedId: item.slot.linkedMissedId,
          };
          setSlots((prev) => [...prev, followSlot]);
          setSlotPickerState(null);
        },
      });
    },
    [awardProgress, handleMarkSlotIncomplete, resolveDateISOForSlotDay],
  );

  const handleCheckInMissedRescue = useCallback(
    (item: PendingCheckInItem, doubleOrNothing = false) => {
      const dur = getEffectiveDurationMinutes(item.slot);
      const pen = computeSlotPenalty(item.slot, missedItemsRef.current);
      const rescueWin =
        computeSlotReward({ ...item.slot, isRescueSlot: true }, missedItemsRef.current).xp +
        (doubleOrNothing ? 40 : 0);
      const rescueRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'missed-rescued',
        xpDelta: pen.firstMissXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        redemptionAttempts: (prev.redemptionAttempts ?? 0) + 1,
        checkIns: { ...prev.checkIns, [item.key]: rescueRecord },
      }));
      awardProgress(pen.firstMissXp, 0, `Missed: ${item.slot.title}`, 'penalty');

      setSlotPickerState({
        payload: {
          title: `Rescue: ${item.slot.title}`,
          subject: item.slot.subject,
          durationMins: Math.max(30, dur),
          autoBlockDefault: item.slot.autoBlock,
          badgeLabel: doubleOrNothing
            ? `2× Risk Rescue · +${rescueWin} XP / -100 XP`
            : `1-Time Rescue Slot · Final Chance (+${rescueWin} XP Comeback)`,
          subtitleNote: doubleOrNothing
            ? 'Double-or-Nothing wager active (+40 bonus / -100 bust)'
            : 'Final Rescue chance — do not miss',
        },
        onConfirm: (sug) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const rescueSlotId = `slot-rescue-${Date.now()}`;
          const rescueSlot: TimetableSlot = {
            id: rescueSlotId,
            day: sug.day,
            specificDateISO: targetDate,
            startTime: sug.startTime,
            endTime: sug.endTime,
            category: 'self-study',
            sessionKind: item.slot.sessionKind ?? 'study',
            subject: item.slot.subject,
            unitId: item.slot.unitId,
            title: `${item.slot.title}`,
            subtitle: doubleOrNothing ? `2× Rescue · ${sug.reason}` : `1× Rescue · ${sug.reason}`,
            autoBlock: sug.autoBlock,
            mode: 'online',
            travelBeforeMins: 0,
            travelAfterMins: 0,
            linkedTaskId: item.slot.linkedTaskId,
            linkedMissedId: item.slot.linkedMissedId,
            isRescueSlot: true,
            rescueSourceKey: item.key,
            doubleOrNothing,
          };
          setSlots((prev) => [...prev, rescueSlot]);
          setProgression((prev) => {
            const existing = prev.checkIns[item.key];
            if (!existing) return prev;
            return {
              ...prev,
              checkIns: {
                ...prev.checkIns,
                [item.key]: { ...existing, rescueSlotId },
              },
            };
          });
          setSlotPickerState(null);
          showLeagueBanner(
            doubleOrNothing ? '2× Risk Rescue Armed!' : '1-Time Rescue Slot Booked!',
            'win',
            `Complete it to win +${rescueWin} XP Comeback`,
          );
        },
      });
    },
    [awardProgress, resolveDateISOForSlotDay, showLeagueBanner],
  );

  const handleCheckInMissedDrop = useCallback(
    (item: PendingCheckInItem) => {
      const pen = computeSlotPenalty(item.slot, missedItemsRef.current);
      const droppedRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'missed-dropped',
        xpDelta: pen.firstMissXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        checkIns: { ...prev.checkIns, [item.key]: droppedRecord },
      }));
      awardProgress(pen.firstMissXp, 0, `Dropped: ${item.slot.title}`, 'penalty');
    },
    [awardProgress],
  );

  const handleCheckInDoubleBustLock = useCallback(
    (item: PendingCheckInItem) => {
      const pen = computeSlotPenalty(item.slot, missedItemsRef.current);
      const bustXp = item.slot.doubleOrNothing ? -100 : pen.doubleBustXp;
      const failedRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'failed-locked',
        xpDelta: bustXp,
        resolvedAtMs: Date.now(),
      };
      setProgression((prev) => ({
        ...prev,
        checkIns: { ...prev.checkIns, [item.key]: failedRecord },
      }));
      awardProgress(
        bustXp,
        0,
        item.slot.doubleOrNothing
          ? `2× Rescue Bust (-100 XP): ${item.slot.title}`
          : `Rescue Failed (Locked): ${item.slot.title}`,
        'penalty',
      );
      setSlots((prev) =>
        prev.map((s) => (s.id === item.slot.id ? { ...s, rescheduleLocked: true } : s)),
      );
      if (item.slot.linkedMissedId) {
        setMissedItems((prev) =>
          prev.map((m) =>
            m.id === item.slot.linkedMissedId ? { ...m, rescheduleLocked: true } : m,
          ),
        );
      }
    },
    [awardProgress],
  );

  const handleCheckInUsePardonScroll = useCallback((item: PendingCheckInItem) => {
    setProgression((prev) => {
      if ((prev.pardonScrollCharges ?? 0) <= 0) return prev;
      const excusedRecord: SlotCheckInEntry = {
        key: item.key,
        dateISO: item.dateISO,
        slotId: item.slot.id,
        outcome: 'missed-dropped',
        xpDelta: 0,
        resolvedAtMs: Date.now(),
      };
      const entry: ProgressLogEntry = {
        id: `pardon-${Date.now()}`,
        timestampMs: Date.now(),
        deltaXp: 0,
        deltaCrystals: 0,
        label: `Pardon Scroll: Excused ${item.slot.title} (0 XP penalty)`,
        tone: 'shop',
      };
      pendingBannerRef.current = {
        text: 'Pardon Scroll Used — 0 XP Penalty!',
        tone: 'win',
        subtext: `${item.slot.title} cleared cleanly`,
        haptic: 'success',
      };
      return {
        ...prev,
        pardonScrollCharges: Math.max(0, (prev.pardonScrollCharges ?? 0) - 1),
        checkIns: { ...prev.checkIns, [item.key]: excusedRecord },
        history: [entry, ...prev.history].slice(0, 40),
      };
    });
  }, []);

  const handleDismissCheckInsForNow = useCallback(() => {
    setDismissedCheckInKeys((prev) => {
      const next = new Set(prev);
      pendingCheckInQueue.forEach((it) => next.add(it.key));
      return next;
    });
  }, [pendingCheckInQueue]);

  const handleRequestSlotPicker = useCallback(
    (
      payload: SmartSlotPickerPayload,
      onConfirm: (sug: SlotSuggestion) => void,
      onConfirmBatch?: (sugs: SlotSuggestion[]) => void,
    ) => {
      setSlotPickerState({
        payload,
        onConfirm: (sug) => {
          onConfirm(sug);
          setSlotPickerState(null);
        },
        onConfirmBatch: onConfirmBatch
          ? (sugs) => {
              onConfirmBatch(sugs);
              setSlotPickerState(null);
            }
          : undefined,
      });
    },
    [],
  );

  const createTaskFromWeeklyPlan = useCallback(
    (plan: SuggestedWeeklyTaskPlan, chosenDurationMins: number): StudyTask | null => {
      if (plan.existingTaskId) {
        return tasksRef.current.find((t) => t.id === plan.existingTaskId) ?? null;
      }
      if (plan.linkedMissedId) {
        return null;
      }
      const newTask: StudyTask = {
        id: `task-auto-${Date.now()}`,
        title: plan.title,
        subject: plan.subject,
        unitId: plan.unitId,
        kind: plan.source === 'paper-review' ? 'paper-review' : 'task',
        linkedPaperId: plan.linkedPaperId,
        defaultSessionMins: chosenDurationMins,
        deadlineISO: plan.deadlineISO,
        importance: plan.importance,
        checklist: (plan.checklistTexts ?? []).map((txt, idx) => ({
          id: `chk-auto-${Date.now()}-${idx}`,
          text: txt,
          done: false,
        })),
        notes: plan.subtitle,
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: true,
      };
      setTasks((prev) => [...prev, newTask]);
      if (plan.source === 'paper-review' && plan.linkedPaperId) {
        setPapers((prev) =>
          prev.map((p) =>
            p.id === plan.linkedPaperId ? { ...p, linkedReviewTaskId: newTask.id } : p,
          ),
        );
      }
      return newTask;
    },
    [],
  );

  const handleSaveWeeklyFocusTaskOnly = useCallback(
    (plan: SuggestedWeeklyTaskPlan, chosenDurationMins: number) => {
      const created = createTaskFromWeeklyPlan(plan, chosenDurationMins);
      if (created) {
        showLeagueBanner(`Added "${created.title}" to Planner Queue`, 'win');
      }
    },
    [createTaskFromWeeklyPlan, showLeagueBanner],
  );

  const handleAcceptAndScheduleWeeklyFocus = useCallback(
    (plan: SuggestedWeeklyTaskPlan, chosenDurationMins: number) => {
      const existingTask =
        plan.existingTaskId
          ? tasksRef.current.find((t) => t.id === plan.existingTaskId) ?? null
          : null;
      const existingMissed =
        plan.linkedMissedId
          ? missedItemsRef.current.find((m) => m.id === plan.linkedMissedId) ?? null
          : null;

      let taskIdForSlot = existingTask?.id;
      if (!existingTask && !existingMissed) {
        const created = createTaskFromWeeklyPlan(plan, chosenDurationMins);
        taskIdForSlot = created?.id;
      }

      handleRequestSlotPicker(
        {
          title: plan.title,
          subject: plan.subject,
          durationMins: chosenDurationMins,
          deadlineISO: plan.deadlineISO,
          importance: plan.importance,
          autoBlockDefault: true,
          badgeLabel: `${SUBJECT_META[plan.subject].name} · Weekly Auto-Suggest`,
          subtitleNote: plan.subtitle,
        },
        (sug) => {
          const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
          const newSlot: TimetableSlot = {
            id: `slot-wsug-${Date.now()}`,
            day: sug.day,
            specificDateISO: targetDate,
            startTime: sug.startTime,
            endTime: sug.endTime,
            category: 'self-study',
            subject: plan.subject,
            unitId: plan.unitId,
            title: plan.title,
            subtitle: sug.reason,
            autoBlock: sug.autoBlock,
            mode: 'online',
            travelBeforeMins: 0,
            travelAfterMins: 0,
            linkedTaskId: taskIdForSlot,
            linkedMissedId: existingMissed?.id,
          };
          setSlots((prev) => [...prev, newSlot]);
        },
      );
    },
    [createTaskFromWeeklyPlan, handleRequestSlotPicker, resolveDateISOForSlotDay],
  );

  const handleToggleTheme = useCallback(() => setIsDark((prev) => !prev), []);
  const handleToggleCalmBackdrop = useCallback(() => setCalmBackdrop((prev) => !prev), []);
  const closeCompetingTopSheets = useCallback(() => {
    setBlockerModalOpen(false);
    setAppearanceOpen(false);
    setAbilitiesOpen(false);
    setPermissionsOpen(false);
    setExamCountdownOpen(false);
    setWeeklyFocusSuggestOpen(false);
    setAutoPlanOpen(false);
    setBounceBackOpen(false);
  }, []);
  const handleOpenBlocker = useCallback(() => {
    closeCompetingTopSheets();
    setBlockerModalOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseBlocker = useCallback(() => setBlockerModalOpen(false), []);
  const handleOpenAppearance = useCallback(() => {
    closeCompetingTopSheets();
    setAppearanceOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseAppearance = useCallback(() => setAppearanceOpen(false), []);
  const handleOpenAbilities = useCallback(() => {
    closeCompetingTopSheets();
    setAbilitiesOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseAbilities = useCallback(() => setAbilitiesOpen(false), []);
  const handleOpenExamCountdown = useCallback(() => {
    closeCompetingTopSheets();
    setExamCountdownOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseExamCountdown = useCallback(() => setExamCountdownOpen(false), []);
  const handleOpenWeeklyFocusSuggest = useCallback(() => {
    closeCompetingTopSheets();
    setWeeklyFocusSuggestOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseWeeklyFocusSuggest = useCallback(() => setWeeklyFocusSuggestOpen(false), []);
  const handleOpenAutoPlanDay = useCallback(() => {
    closeCompetingTopSheets();
    setAutoPlanOpen(true);
  }, [closeCompetingTopSheets]);
  const handleCloseAutoPlanDay = useCallback(() => setAutoPlanOpen(false), []);
  const handleApplyAutoPlanBlocks = useCallback(
    (blocksToAdd: AutoPlanDraftBlock[]) => {
      if (blocksToAdd.length === 0) return;
      const nowStamp = Date.now();
      const newSlots: TimetableSlot[] = blocksToAdd.map((b, idx) => ({
        id: `slot-auto-${nowStamp}-${idx}`,
        day: b.day,
        specificDateISO: b.dateISO,
        startTime: b.startTime,
        endTime: b.endTime,
        category: 'self-study',
        subject: b.subject,
        unitId: b.unitId,
        title: b.title,
        subtitle: `${b.subtitle} · Auto-Planned`,
        autoBlock: b.autoBlock,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedTaskId: b.linkedTaskId,
        linkedMissedId: b.linkedMissedId,
      }));
      setSlots((prev) => [...prev, ...newSlots]);
      setAutoPlanOpen(false);
      showLeagueBanner(
        `Locked ${newSlots.length} study ${newSlots.length === 1 ? 'block' : 'blocks'} into Today!`,
        'win',
        'Auto-Focus Guard armed on scheduled slots',
      );
    },
    [showLeagueBanner],
  );
  const handleOpenPermissions = useCallback(() => {
    closeCompetingTopSheets();
    setPermissionsOpen(true);
  }, [closeCompetingTopSheets]);
  const handleClosePermissions = useCallback(() => setPermissionsOpen(false), []);
  const handleOpenLiveBanner = useCallback(() => handleSelectTab('day'), [handleSelectTab]);

  useBodyScrollLock(examCountdownOpen);

  useEffect(() => {
    if (!examCountdownOpen || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExamCountdownOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [examCountdownOpen]);
  const handleGoToTimetable = useCallback(() => handleSelectTab('timetable'), [handleSelectTab]);
  const handleGoToPlanner = useCallback(() => handleSelectTab('planner'), [handleSelectTab]);
  const handleGoToMissed = useCallback(() => handleSelectTab('missed'), [handleSelectTab]);
  const handleGoToPapers = useCallback(() => handleSelectTab('papers'), [handleSelectTab]);
  const handleClearFocusedTask = useCallback(() => setFocusedTaskId(null), []);
  const handleToggleLinkedSlotComplete = useCallback(
    (slot: TimetableSlot) => {
      if (slot.isUnscheduled) {
        handleToggleQueuedSessionComplete(slot.id);
        return;
      }
      handleToggleSlotComplete(
        slot.specificDateISO ?? resolveDateISOForSlotDay(slot.day),
        slot.id,
      );
    },
    [handleToggleQueuedSessionComplete, handleToggleSlotComplete, resolveDateISOForSlotDay],
  );
  const handleMarkLinkedSlotIncomplete = useCallback(
    (slot: TimetableSlot, partialMins: number) =>
      handleMarkSlotIncomplete(
        slot.specificDateISO ?? resolveDateISOForSlotDay(slot.day),
        slot.id,
        partialMins,
      ),
    [handleMarkSlotIncomplete, resolveDateISOForSlotDay],
  );

  const handleStartFocusSession = useCallback((slot: TimetableSlot) => {
    setLiveFocusSlotId(slot.id);
    if (slot.autoBlock) {
      const mins = Math.max(15, getEffectiveDurationMinutes(slot) || 60);
      handleStartManualLock(mins);
    }
  }, [handleStartManualLock]);

  const handleLiveFocusToggleChecklistItem = useCallback(
    (slotId: string, itemId: string) => {
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot) return;
      handleUpdateSlot({
        ...slot,
        checklist: (slot.checklist ?? []).map((c) =>
          c.id === itemId ? { ...c, done: !c.done } : c,
        ),
      });
    },
    [handleUpdateSlot],
  );

  const handleLiveFocusCompleteSession = useCallback(
    (slotId: string) => {
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot) return;
      if (!isSessionDoneForSeries(slot, dailyLogsRef.current)) {
        handleToggleLinkedSlotComplete(slot);
      }
      clearExpiredManualLock();
    },
    [clearExpiredManualLock, handleToggleLinkedSlotComplete],
  );

  const handleRebalanceWeek = useCallback(() => {
    const proposals = suggestWeekRebalancePlan({
      slots: slotsRef.current,
      fridayAnchor: fridayAnchorRef.current,
      fridayOverrides: fridayOverridesRef.current,
    });
    if (proposals.length === 0) {
      showLeagueBanner('Week is already balanced cleanly', 'win');
      return;
    }
    setRebalanceProposals(proposals);
  }, [showLeagueBanner]);

  const handleApplyRebalance = useCallback(() => {
    if (!rebalanceProposals || rebalanceProposals.length === 0) {
      setRebalanceProposals(null);
      return;
    }
    pushUndo('Rebalance week');
    const byId = new Map(rebalanceProposals.map((p) => [p.slotId, p]));
    setSlots((prev) =>
      prev.map((s) => {
        const p = byId.get(s.id);
        if (!p) return s;
        return {
          ...s,
          day: p.newDay,
          specificDateISO: s.specificDateISO ? p.newDateISO : undefined,
          startTime: p.newStartTime,
          endTime: p.newEndTime,
        };
      }),
    );
    const movedCount = rebalanceProposals.length;
    setRebalanceProposals(null);
    haptics.success();
    showLeagueBanner(
      `Rebalanced ${movedCount} Session${movedCount > 1 ? 's' : ''}`,
      'win',
      'Tap Undo bottom pill anytime to revert',
    );
  }, [pushUndo, rebalanceProposals, showLeagueBanner]);

  const handleConvertMissedToCoverSeries = useCallback(
    (item: MissedLessonItem) => {
      pushUndo(`Convert "${item.title}" to Cover Series`);
      const baseTs = Date.now();
      const seriesId = `series-cover-${baseTs}`;
      const recMins = Math.max(
        30,
        Math.round((item.estimatedMins || 60) / (item.playbackSpeed ?? 1) / 5) * 5,
      );
      const revMins = 45;
      const qMins = 45;

      const s1Id = `session-${seriesId}-1`;
      const s2Id = `session-${seriesId}-2`;
      const s3Id = `session-${seriesId}-3`;

      const sessions: TimetableSlot[] = [
        {
          id: s1Id,
          day: 'Mon',
          startTime: '18:00',
          endTime: '19:00',
          category: 'self-study',
          sessionKind: item.category === 'recording' ? 'recording' : 'study',
          subject: item.subject,
          unitId: item.unitId,
          title: `Watch · ${item.title}`,
          subtitle: 'Session 1/3 · Cover Pipeline',
          autoBlock: item.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          linkedTaskId: seriesId,
          linkedMissedId: item.id,
          seriesDayIndex: 1,
          seriesOrder: 1,
          isUnscheduled: true,
          plannedDurationMins: recMins,
          playbackSpeed: item.playbackSpeed ?? 1.5,
          deadlineISO: item.deadlineISO,
          importance: item.importance,
        },
        {
          id: s2Id,
          day: 'Tue',
          startTime: '18:00',
          endTime: '18:45',
          category: 'self-study',
          sessionKind: 'revision',
          subject: item.subject,
          unitId: item.unitId,
          title: `Revise · ${item.title}`,
          subtitle: 'Session 2/3 · Notes & Recall',
          autoBlock: item.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          linkedTaskId: seriesId,
          seriesDayIndex: 2,
          seriesOrder: 2,
          isUnscheduled: true,
          plannedDurationMins: revMins,
          dependsOn: [s1Id],
          deadlineISO: item.deadlineISO,
          importance: item.importance,
          checklist: [
            {
              id: `chk-${seriesId}-r1`,
              text: 'Condense lecture mechanisms & formulas into key notes',
              done: false,
            },
            {
              id: `chk-${seriesId}-r2`,
              text: '10-minute closed-book blurt & weak spot check',
              done: false,
            },
          ],
        },
        {
          id: s3Id,
          day: 'Wed',
          startTime: '18:00',
          endTime: '18:45',
          category: 'self-study',
          sessionKind: 'questions',
          subject: item.subject,
          unitId: item.unitId,
          title: `Questions · ${item.title}`,
          subtitle: 'Session 3/3 · Timed Practice',
          autoBlock: item.autoBlockDefault,
          mode: 'online',
          travelBeforeMins: 0,
          travelAfterMins: 0,
          linkedTaskId: seriesId,
          seriesDayIndex: 3,
          seriesOrder: 3,
          isUnscheduled: true,
          plannedDurationMins: qMins,
          dependsOn: [s2Id],
          deadlineISO: item.deadlineISO,
          importance: item.importance,
          checklist: [
            {
              id: `chk-${seriesId}-q1`,
              text: 'Solve topic past paper MCQs & structured problems',
              done: false,
            },
          ],
        },
      ];

      const coverTask: StudyTask = {
        id: seriesId,
        title: `Cover · ${item.title}`,
        subject: item.subject,
        unitId: item.unitId,
        kind: 'missed',
        plannedDays: 3,
        defaultSessionMins: recMins,
        targetMinutes: recMins + revMins + qMins,
        deadlineISO: item.deadlineISO,
        importance: item.importance,
        checklist: [],
        notes:
          item.notes ||
          `Mixed Cover Pipeline (Recording → Revision → Past Questions) converted from Missed Work`,
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: getTodayISO(),
        autoBlockDefault: item.autoBlockDefault,
        iconEmoji: 'glyph:flask',
        tagline: 'Recording → Revision → Questions',
        coverMixPreset: 'full-cover',
      };

      setTasks((prev) => [...prev, coverTask]);
      setSlots((prev) => [...prev, ...sessions]);
      setMissedItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, status: 'covered' } : m)),
      );
      openPlannerTask(seriesId);
      showLeagueBanner(
        `Created Mixed Cover Series`,
        'win',
        'Includes Recording + Revision + Questions sessions',
      );
    },
    [openPlannerTask, pushUndo, showLeagueBanner],
  );

  const handleCreateWrapUpRescueSeries = useCallback(
    (task: StudyTask, unfinishedChecklist: StudyChecklistItem[]) => {
      pushUndo(`Create Wrap-Up · ${task.title}`);
      const baseTs = Date.now();
      const wrapId = `series-wrapup-${baseTs}`;
      const deadlineISO = addDaysISO(liveTodayISO, 3);
      const copiedChecklist = unfinishedChecklist.map((c, idx) => ({
        id: `chk-wrap-${baseTs}-${idx}`,
        text: c.text,
        done: false,
      }));
      const wrapTask: StudyTask = {
        id: wrapId,
        title: `Wrap-Up · ${task.title}`,
        subject: task.subject,
        unitId: task.unitId,
        kind: 'task',
        plannedDays: 1,
        defaultSessionMins: Math.max(30, task.defaultSessionMins || 45),
        targetMinutes: Math.max(30, task.defaultSessionMins || 45),
        deadlineISO,
        importance: 'high',
        checklist: [],
        notes: `Wrap-up rescue for ${copiedChecklist.length} remaining topic(s) from ${task.title}`,
        status: 'active',
        order: tasksRef.current.length,
        createdAtISO: liveTodayISO,
        autoBlockDefault: task.autoBlockDefault,
        iconEmoji: 'glyph:swords',
        tagline: 'Finish remaining backlog items',
      };
      const wrapSession: TimetableSlot = {
        id: `session-${wrapId}-1`,
        day: getDayOfWeek(parseISODateLocal(deadlineISO)),
        startTime: '18:00',
        endTime: '18:45',
        category: 'self-study',
        sessionKind: 'revision',
        subject: task.subject,
        unitId: task.unitId,
        title: `Finish Remaining · ${task.title}`,
        subtitle: 'Session 1/1 · Wrap-Up Rescue',
        autoBlock: task.autoBlockDefault,
        mode: 'online',
        travelBeforeMins: 0,
        travelAfterMins: 0,
        linkedTaskId: wrapId,
        seriesDayIndex: 1,
        seriesOrder: 1,
        isUnscheduled: true,
        plannedDurationMins: Math.max(30, task.defaultSessionMins || 45),
        isRescueSlot: true,
        deadlineISO,
        checklist: copiedChecklist,
      };
      setTasks((prev) => [...prev, wrapTask]);
      setSlots((prev) => [...prev, wrapSession]);
      openPlannerTask(wrapId);
      showLeagueBanner('Wrap-Up Rescue Series Created', 'win', `${copiedChecklist.length} items moved cleanly`);
    },
    [liveTodayISO, openPlannerTask, pushUndo, showLeagueBanner],
  );

  const liveFocusSession = useMemo(
    () => (liveFocusSlotId ? slots.find((s) => s.id === liveFocusSlotId) ?? null : null),
    [liveFocusSlotId, slots],
  );

  const liveFocusSeriesTask = useMemo(
    () =>
      liveFocusSession?.linkedTaskId
        ? tasks.find((t) => t.id === liveFocusSession.linkedTaskId) ?? null
        : null,
    [liveFocusSession, tasks],
  );

  const liveFocusMeta = useMemo(() => {
    if (!liveFocusSession?.linkedTaskId || !liveFocusSeriesTask) {
      return { nextQueued: null as TimetableSlot | null, streak: 0 };
    }
    const seriesSessions = slots
      .filter((s) => s.linkedTaskId === liveFocusSeriesTask.id)
      .sort(
        (a, b) =>
          (a.seriesOrder ?? a.seriesDayIndex ?? 999) -
          (b.seriesOrder ?? b.seriesDayIndex ?? 999),
      );
    const nextQueued =
      seriesSessions.find(
        (s) => s.id !== liveFocusSession.id && !isSessionDoneForSeries(s, dailyLogs),
      ) ?? null;
    const momentum = evaluateSeriesMomentum({
      task: liveFocusSeriesTask,
      sessions: seriesSessions,
      dailyLogs,
      todayISO: liveTodayISO,
    });
    return { nextQueued, streak: momentum.streakCount };
  }, [dailyLogs, liveFocusSeriesTask, liveFocusSession, liveTodayISO, slots]);

  const redemptionStats = useMemo(() => {
    const checkInVals = Object.values(progression.checkIns);
    const fallbackAttempts = checkInVals.filter(
      (c) => c.outcome === 'missed-rescued' || c.outcome === 'failed-locked',
    ).length;
    const fallbackWins = checkInVals.filter(
      (c) =>
        c.outcome === 'completed' &&
        slots.some((s) => s.id === c.slotId && s.isRescueSlot),
    ).length;
    const attempts = Math.max(progression.redemptionAttempts ?? 0, fallbackAttempts);
    const wins = Math.min(attempts, Math.max(progression.redemptionWins ?? 0, fallbackWins));
    return { attempts, wins };
  }, [progression.checkIns, progression.redemptionAttempts, progression.redemptionWins, slots]);

  const pendingMissedCount = useMemo(
    () => missedItems.filter((m) => m.status === 'active').length,
    [missedItems],
  );

  const unreviewedPapersCount = useMemo(
    () => papers.filter((p) => p.reviewStatus === 'needs-review').length,
    [papers],
  );

  const activeTasksCount = useMemo(
    () => tasks.filter((t) => t.status === 'active').length,
    [tasks],
  );

  const readyBountiesCount = useMemo(
    () =>
      evaluateArenaBounties({
        progression,
        slots,
        tasks,
        missedItems,
        papers,
        dailyLogs,
        unitCoveredMap,
        fridayAnchor,
        fridayOverrides,
      }).filter((b) => b.readyToClaim).length,
    [
      dailyLogs,
      fridayAnchor,
      fridayOverrides,
      missedItems,
      papers,
      progression,
      slots,
      tasks,
      unitCoveredMap,
    ],
  );

  const navBadges = useMemo<Partial<Record<TabId, number>>>(
    () => ({
      planner: activeTasksCount,
      missed: pendingMissedCount,
      papers: unreviewedPapersCount,
    }),
    [activeTasksCount, pendingMissedCount, unreviewedPapersCount],
  );

  const missingPermCount = useMemo(() => {
    if (!nativePerms) return 0;
    if (!nativePerms.isNativeAndroid) {
      return nativePerms.notifications ? 0 : 1;
    }
    return [
      nativePerms.notifications,
      nativePerms.usageAccess,
      nativePerms.overlayAccess,
      nativePerms.batteryUnrestricted,
    ].filter((granted) => !granted).length;
  }, [nativePerms]);

  const activeAurora = useMemo(
    () => AURORA_THEMES.find((a) => a.id === effStudio.auroraTheme) ?? AURORA_THEMES[0],
    [effStudio.auroraTheme],
  );

  const bgHex =
    effStudio.auroraTheme === 'custom'
      ? isDark
        ? effStudio.customBgHex
        : activeAurora.lightBg
      : isDark
        ? activeAurora.darkBg
        : activeAurora.lightBg;

  const orb1Color =
    effStudio.auroraTheme === 'custom' ? effStudio.customOrb1Hex : activeAurora.orb1;
  const orb2Color =
    effStudio.auroraTheme === 'custom' ? effStudio.customOrb2Hex : activeAurora.orb2;
  const isCustomOrAurora = effStudio.auroraTheme !== 'sapphire';

  return (
    <div
      className="relative min-h-screen overflow-x-hidden bg-[#EAF2FF] text-[#07142B] transition-colors duration-300 dark:bg-[#03091B] dark:text-white"
      style={isCustomOrAurora ? { backgroundColor: bgHex } : undefined}
    >
      <LiquidRefractionDefs />

      {/* GPU-Isolated Tri-Science Crystal Prism Aurora Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden [transform:translateZ(0)]"
      >
        <div className="arctic-grid-bg absolute inset-0 opacity-90" />
        <div
          className="absolute inset-0 opacity-90 dark:opacity-85"
          style={{
            background: isCustomOrAurora
              ? `radial-gradient(ellipse 84% 60% at 50% 34%, ${orb1Color} 0%, ${orb2Color} 45%, rgba(0,0,0,0) 78%)`
              : 'radial-gradient(ellipse 80% 56% at 50% 34%, rgba(14,165,233,0.24) 0%, rgba(16,185,129,0.16) 46%, rgba(245,158,11,0) 78%)',
          }}
        />
        <div
          className={`${calmBackdrop ? '' : 'animate-orb-a'} absolute -left-24 -top-24 h-[520px] w-[520px] rounded-full opacity-95`}
          style={{
            background: `radial-gradient(circle, ${isCustomOrAurora ? orb1Color : 'rgba(16,185,129,0.26)'} 0%, ${isCustomOrAurora ? orb2Color : 'rgba(34,211,238,0.20)'} 44%, rgba(37,99,235,0) 74%)`,
          }}
        />
        <div
          className={`${calmBackdrop ? '' : 'animate-orb-b'} absolute right-[-90px] top-[14%] h-[480px] w-[480px] rounded-full opacity-90`}
          style={{
            background: `radial-gradient(circle, ${isCustomOrAurora ? orb2Color : 'rgba(2,132,199,0.26)'} 0%, ${isCustomOrAurora ? orb1Color : 'rgba(245,158,11,0.16)'} 44%, rgba(16,185,129,0) 74%)`,
          }}
        />
        <div
          className={`${calmBackdrop ? '' : 'animate-orb-a'} absolute bottom-[-90px] left-[16%] h-[440px] w-[440px] rounded-full opacity-85`}
          style={{
            background: `radial-gradient(circle, ${isCustomOrAurora ? orb1Color : 'rgba(245,158,11,0.22)'} 0%, ${isCustomOrAurora ? orb2Color : 'rgba(34,211,238,0.16)'} 44%, rgba(59,130,246,0) 74%)`,
          }}
        />
        {/* Crisp Tri-Science Refraction Prism Ribbons for curved SVG lens bending */}
        <div
          className="absolute -left-[12%] top-[18%] h-44 w-[124%] -rotate-6 opacity-45 dark:opacity-30"
          style={{
            background:
              'linear-gradient(90deg, rgba(16,185,129,0.34) 0%, rgba(34,211,238,0.38) 50%, rgba(245,158,11,0.32) 100%)',
          }}
        />
        <div
          className="absolute -right-[10%] bottom-[16%] h-36 w-[116%] rotate-6 opacity-40 dark:opacity-28"
          style={{
            background:
              'linear-gradient(90deg, rgba(2,132,199,0.30) 0%, rgba(16,185,129,0.28) 52%, rgba(251,146,60,0.34) 100%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-55 dark:opacity-40"
          style={{
            background: isCustomOrAurora
              ? `linear-gradient(125deg, rgba(255,255,255,0.22) 0%, ${orb1Color} 40%, rgba(255,255,255,0) 72%, ${orb2Color} 100%)`
              : 'linear-gradient(125deg, rgba(255,255,255,0.34) 0%, rgba(34,211,238,0.14) 38%, rgba(255,255,255,0) 68%, rgba(245,158,11,0.14) 100%)',
          }}
        />

        {/* Diamond/Apex Live Particles Layer (lightweight GPU transform — stays ON in A07 60fps mode) */}
        {effStudio.liveParticles !== 'off' && (
          <div className="absolute inset-0 overflow-hidden">
            {PARTICLE_SEEDS.map((p, idx) => (
              <span
                key={idx}
                className="animate-particle absolute rounded-full"
                style={{
                  left: p.left,
                  top: p.top,
                  width: p.size,
                  height: p.size,
                  animationDelay: p.delay,
                  animationDuration: p.dur,
                  background:
                    effStudio.liveParticles === 'sparks'
                      ? '#34D399'
                      : effStudio.liveParticles === 'stardust'
                        ? '#FBBF24'
                        : '#67E8F9',
                  boxShadow:
                    effStudio.liveParticles === 'sparks'
                      ? '0 0 12px rgba(52,211,153,0.85)'
                      : effStudio.liveParticles === 'stardust'
                        ? '0 0 12px rgba(251,191,36,0.85)'
                        : '0 0 12px rgba(103,232,249,0.85)',
                }}
              />
            ))}
          </div>
        )}
      </div>

      <div className="relative z-10">
        <TopBar
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          blockerActive={activeLock.active}
          onOpenBlockerPreview={handleOpenBlocker}
          onOpenAppearance={handleOpenAppearance}
          appearanceOpen={appearanceOpen}
          onOpenAbilities={handleOpenAbilities}
          abilitiesOpen={abilitiesOpen}
          currentLeague={progression.currentLeague}
          crestFrame={effStudio.crestFrame}
          xp={progression.xp}
          rushActive={isFocusRushActive(progression)}
          readyBountiesCount={readyBountiesCount}
          hasMissingPermissions={missingPermCount > 0}
          liveBannerText={liveBanner?.text ?? null}
          liveBannerSubject={liveBanner?.subject ?? null}
          onOpenLiveBanner={handleOpenLiveBanner}
        />

        {/* League Promotion / Trophy Feedback Toast */}
        {leagueBanner && (
          <div className="animate-water-bubble-in mx-auto mt-2 max-w-md px-4">
            <div
              className={`ios-glass-modal flex items-center justify-between gap-2.5 rounded-full border px-4 py-2 text-xs ${
                leagueBanner.tone === 'promo'
                  ? 'border-amber-400/70'
                  : leagueBanner.tone === 'loss'
                    ? 'border-rose-500/60'
                    : 'border-emerald-400/60'
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                {leagueBanner.tone === 'promo' ? (
                  <LeagueCrest league={progression.currentLeague} size="xs" />
                ) : leagueBanner.tone === 'loss' ? (
                  <TrendingDown className="h-4 w-4 shrink-0 text-rose-500" />
                ) : (
                  <TrendingUp className="h-4 w-4 shrink-0 text-emerald-500" />
                )}
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#07142B] dark:text-white">
                    {leagueBanner.text}
                  </p>
                  {leagueBanner.subtext && (
                    <p className="truncate text-[10.5px] text-[#0B234A]/75 dark:text-sky-200/80">
                      {leagueBanner.subtext}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLeagueBanner(null)}
                aria-label="Dismiss trophy alert"
                className="tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Floating Pre-Slot / End-of-Slot Alert Toast */}
        {reminderToast && (
          <div className="animate-water-bubble-in mx-auto mt-2 max-w-md px-4">
            <div className="ios-glass-modal flex items-center justify-between gap-3 rounded-full px-4 py-2.5 text-xs">
              <div className="flex min-w-0 items-center gap-2.5">
                <Bell className="h-4 w-4 shrink-0 text-blue-600 dark:text-cyan-300" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#07142B] dark:text-white">
                    {reminderToast.title}
                  </p>
                  <p className="truncate text-[11px] text-[#0B234A]/75 dark:text-sky-200/80">
                    {reminderToast.subtitle} · {reminderToast.startTime}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={dismissReminderToast}
                aria-label="Dismiss reminder"
                className="tactile-press inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#07142B] dark:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <main
          ref={mainRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          <div
            key={activeTab}
            className={
              tabDirection === 'right'
                ? 'animate-tab-right'
                : tabDirection === 'left'
                  ? 'animate-tab-left'
                  : undefined
            }
          >
          <ViewErrorBoundary resetKey={activeTab}>
          {activeTab === 'day' && (
            <DayView
              todayISO={liveTodayISO}
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              papers={papers}
              dailyLogs={dailyLogs}
              activeLock={activeLock}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              unitCoveredMap={unitCoveredMap}
              progression={progression}
              studio={studio}
              pendingMissedCount={pendingMissedCount}
              unreviewedPapersCount={unreviewedPapersCount}
              onToggleSlotComplete={handleToggleSlotComplete}
              onToggleQueuedSessionComplete={handleToggleQueuedSessionComplete}
              onMarkSlotIncomplete={handleMarkSlotIncomplete}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={handleDeleteSlot}
              onUnscheduleSlot={handleUnscheduleSlot}
              onLinkSlotToSeries={handleLinkSlotToSeries}
              onToggleTaskComplete={handleToggleTaskComplete}
              onUpdateTask={handleUpdateTask}
              onConvertSlotToSeries={handleConvertSlotToSeries}
              onRequestSlotPicker={handleRequestSlotPicker}
              onScheduleStandaloneSlot={(session, sug) => {
                const targetDate = sug.dateISO ?? resolveDateISOForSlotDay(sug.day);
                handleUpdateSlot({
                  ...session,
                  isUnscheduled: false,
                  day: sug.day,
                  specificDateISO: targetDate,
                  startTime: sug.startTime,
                  endTime: sug.endTime,
                  autoBlock: sug.autoBlock,
                  plannedDurationMins: getDurationMinutes(sug.startTime, sug.endTime),
                });
              }}
              onToggleMissedCovered={handleToggleMissedCovered}
              onQuickAddSlot={handleAddSlot}
              onQuickAddTask={handleAddTask}
              onQuickAddMissed={handleAddMissed}
              onOpenBlockerPreview={handleOpenBlocker}
              onOpenAbilities={handleOpenAbilities}
              onOpenExamCountdown={handleOpenExamCountdown}
              onOpenWeeklyFocusSuggest={handleOpenWeeklyFocusSuggest}
              onAcceptWeeklyFocusPlan={handleAcceptAndScheduleWeeklyFocus}
              onGoToTimetable={handleGoToTimetable}
              onOpenPlannerForTask={openPlannerTask}
              onOpenPlanner={handleGoToPlanner}
              onOpenMissedPage={handleGoToMissed}
              onOpenPapers={handleGoToPapers}
              onOpenAutoPlanDay={handleOpenAutoPlanDay}
              onOpenBounceBack={() => setBounceBackOpen(true)}
              onStartFocusSession={handleStartFocusSession}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetableView
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              studio={studio}
              weekOffset={weekOffset}
              onChangeWeekOffset={setWeekOffset}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onChangeFridayModeForWeek={handleChangeFridayModeForWeek}
              onResetFridayOverrideForWeek={handleResetFridayOverrideForWeek}
              dailyLogs={dailyLogs}
              onResetCleanSchedule={handleResetCleanSchedule}
              isActive={true}
              onDragActiveChange={setIsTimetableDragging}
              onAddSlot={handleAddSlot}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={handleDeleteSlot}
              onUnscheduleSlot={handleUnscheduleSlot}
              onLinkSlotToSeries={handleLinkSlotToSeries}
              onSkipSlotForDate={handleSkipSlotForDate}
              onRestoreSkippedSlotForDate={handleRestoreSkippedSlotForDate}
              onMoveRecurringSlotOneWeekOnly={handleMoveRecurringSlotOneWeekOnly}
              onOpenReviseLoop={setReviseLoopClassSlot}
              onToggleSlotComplete={handleToggleSlotComplete}
              onOpenPlannerForTask={openPlannerTask}
              onConvertSlotToSeries={handleConvertSlotToSeries}
              onOpenMissedPage={handleGoToMissed}
              onOpenAutoPlanDay={handleOpenAutoPlanDay}
              onRebalanceWeek={handleRebalanceWeek}
              onStartFocusSession={handleStartFocusSession}
            />
          )}

          {activeTab === 'planner' && (
            <PlannerView
              tasks={tasks}
              missedItems={missedItems}
              slots={slots}
              dailyLogs={dailyLogs}
              fridayWeekMode={fridayWeekMode}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              unitCoveredMap={unitCoveredMap}
              focusRushActive={isFocusRushActive(progression)}
              focusedTaskId={focusedTaskId}
              onClearFocusedTask={handleClearFocusedTask}
              onAddTask={handleAddTask}
              onUpdateTask={handleUpdateTask}
              onDeleteTask={handleDeleteTask}
              onReorderTasks={handleReorderTasks}
              onAddSlot={handleAddSlot}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={handleDeleteSlot}
              onUnscheduleSlot={handleUnscheduleSlot}
              onLinkSlotToSeries={handleLinkSlotToSeries}
              onApproveSuggestedSlot={handleApproveSuggestedSlot}
              onApproveSuggestedSlotsBatch={handleApproveSuggestedSlotsBatch}
              onRequestSlotPicker={handleRequestSlotPicker}
              onToggleLinkedSlotComplete={handleToggleLinkedSlotComplete}
              onMarkLinkedSlotIncomplete={handleMarkLinkedSlotIncomplete}
              onDeleteLinkedSlot={handleDeleteSlot}
              onToggleUnitCovered={handleToggleUnitCovered}
              onOpenWeeklyFocusSuggest={handleOpenWeeklyFocusSuggest}
              onOpenFocusRush={handleOpenBlocker}
              studio={studio}
              userTemplates={userTemplates}
              onSaveUserTemplate={handleSaveUserTemplate}
              onDeleteUserTemplate={handleDeleteUserTemplate}
              onPushUndo={pushUndo}
              onStartFocusSession={handleStartFocusSession}
              onRebalanceWeek={handleRebalanceWeek}
              onCreateWrapUpRescueSeries={handleCreateWrapUpRescueSeries}
            />
          )}

          {activeTab === 'missed' && (
            <MissedView
              missedItems={missedItems}
              slots={slots}
              dailyLogs={dailyLogs}
              fridayWeekMode={fridayWeekMode}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              canSmartGapFill={isAbilityActive(progression, 'smart_gap_filler')}
              onOpenAbilities={handleOpenAbilities}
              onRunSmartGapFiller={handleRunSmartGapFiller}
              onAddMissed={handleAddMissed}
              onUpdateMissed={handleUpdateMissed}
              onDeleteMissed={handleDeleteMissed}
              onApproveMissedSlots={handleApproveMissedSlots}
              onRequestSlotPicker={handleRequestSlotPicker}
              onToggleLinkedSlotComplete={handleToggleLinkedSlotComplete}
              onDeleteLinkedSlot={handleDeleteSlot}
              onConvertToCoverSeries={handleConvertMissedToCoverSeries}
            />
          )}

          {activeTab === 'papers' && (
            <PapersView
              papers={papers}
              tasks={tasks}
              reviewChainActive={isAbilityActive(progression, 'review_chain_radar')}
              onOpenAbilities={handleOpenAbilities}
              onAddPaper={handleAddPaper}
              onUpdatePaper={handleUpdatePaper}
              onDeletePaper={handleDeletePaper}
              onCreateOrOpenReviewTask={handleCreateOrOpenReviewTask}
              onToggleReviewStatus={handleToggleReviewStatus}
              isDark={isDark}
            />
          )}
          </ViewErrorBoundary>

          </div>
        </main>

        <BottomNav
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          badges={navBadges}
        />

        {examCountdownOpen &&
          typeof document !== 'undefined' && (
            <ViewErrorBoundary
              modalMode
              resetKey={`countdown-${String(examCountdownOpen)}`}
              onRecover={handleCloseExamCountdown}
            >
              {createPortal(
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Exam Countdown"
                  className="animate-overlay-in sheet-scroll fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-[#EAF2FF]/[0.97] text-[#07142B] dark:bg-[#03091B]/[0.97] dark:text-white"
                >
                  <header className="ios-glass-topbar sticky top-0 z-20">
                    <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3.5 sm:px-6">
                      <button
                        type="button"
                        onClick={() => {
                          haptics.tick();
                          handleCloseExamCountdown();
                        }}
                        className="ios-glass-control inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[#07142B] transition-transform active:scale-95 dark:text-white"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Back</span>
                      </button>
                      <span className="font-brand text-sm font-bold tracking-tight text-[#07142B] dark:text-white sm:text-base">
                        Exam Countdown
                      </span>
                      <div className="w-16" aria-hidden="true" />
                    </div>
                  </header>

                  <CountdownView
                    activeLock={activeLock}
                    onOpenBlockerPreview={() => {
                      handleCloseExamCountdown();
                      handleOpenBlocker();
                    }}
                    isActive={true}
                    calmBackdrop={calmBackdrop}
                    unitCoveredMap={unitCoveredMap}
                    papers={papers}
                    missedItems={missedItems}
                    dailyLogs={dailyLogs}
                    progression={progression}
                    onOpenAbilities={() => {
                      handleCloseExamCountdown();
                      handleOpenAbilities();
                    }}
                  />
                </div>,
                document.body,
              )}
            </ViewErrorBoundary>
          )}

        {blockerModalOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`blocker-${String(blockerModalOpen)}`}
            onRecover={handleCloseBlocker}
          >
            <FocusRushSheet
              open
              activeLock={activeLock}
              progression={progression}
              missingPermissionsCount={missingPermCount}
              onStartManualLock={handleStartManualLock}
              onActivateFocusRush={handleActivateFocusRush}
              onOpenPermissions={handleOpenPermissions}
              onClose={handleCloseBlocker}
            />
          </ViewErrorBoundary>
        )}

        {abilitiesOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`arena-${String(abilitiesOpen)}-${progression.currentLeague}`}
            onRecover={handleCloseAbilities}
          >
            <XPArenaOverlay
              open
              progression={progression}
              studio={effStudio}
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              papers={papers}
              dailyLogs={dailyLogs}
              unitCoveredMap={unitCoveredMap}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              activeMissedCount={pendingMissedCount}
              onUnlockAbility={handleUnlockAbility}
              onBuyCharge={handleBuyCharge}
              onBuyVaultArtifact={handleBuyVaultArtifact}
              onEquipVaultArtifact={handleEquipVaultArtifact}
              onBuyRingSkin={handleBuyRingSkin}
              onBuyCrestFrame={handleBuyCrestFrame}
              onBuyTacticalGear={handleBuyTacticalGear}
              onUseScholarHourglass={handleUseScholarHourglass}
              onOpenFocusRush={() => {
                setAbilitiesOpen(false);
                setBlockerModalOpen(true);
              }}
              onRunSmartGapFiller={handleRunSmartGapFiller}
              onOpenWeeklyFocusSuggest={handleOpenWeeklyFocusSuggest}
              onClaimBounty={handleClaimBounty}
              onRecalculateHistoryXp={handleRecalculateHistoryXp}
              onClose={handleCloseAbilities}
            />
          </ViewErrorBoundary>
        )}

        {weeklyFocusSuggestOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`weekly-suggest-${String(weeklyFocusSuggestOpen)}`}
            onRecover={handleCloseWeeklyFocusSuggest}
          >
            <WeeklyFocusSuggestSheet
              open
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              papers={papers}
              unitCoveredMap={unitCoveredMap}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onSaveTaskOnly={handleSaveWeeklyFocusTaskOnly}
              onAcceptAndSchedule={handleAcceptAndScheduleWeeklyFocus}
              onClose={handleCloseWeeklyFocusSuggest}
            />
          </ViewErrorBoundary>
        )}

        {autoPlanOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`auto-plan-${String(autoPlanOpen)}`}
            onRecover={handleCloseAutoPlanDay}
          >
            <AutoPlanDaySheet
              open
              dateISO={liveTodayISO}
              slots={slots}
              tasks={tasks}
              missedItems={missedItems}
              papers={papers}
              dailyLogs={dailyLogs}
              unitCoveredMap={unitCoveredMap}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onApplyBlocks={handleApplyAutoPlanBlocks}
              onClose={handleCloseAutoPlanDay}
            />
          </ViewErrorBoundary>
        )}

        {appearanceOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`appearance-${String(appearanceOpen)}`}
            onRecover={handleCloseAppearance}
          >
            <AppearanceSheet
              open
              transparency={glassTransparency}
              onChangeTransparency={handleChangeTransparency}
              calmBackdrop={calmBackdrop}
              onToggleCalmBackdrop={handleToggleCalmBackdrop}
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              currentLeague={progression.currentLeague}
              progression={progression}
              studio={studio}
              onChangeStudio={setStudio}
              missingPermCount={missingPermCount}
              onOpenPermissions={handleOpenPermissions}
              onExportBackupJson={handleExportBackupJson}
              onImportBackupJson={handleImportBackupJson}
              onClose={handleCloseAppearance}
            />
          </ViewErrorBoundary>
        )}

        {permissionsOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`perms-${String(permissionsOpen)}`}
            onRecover={handleClosePermissions}
          >
            <PermissionsSheet
              open
              initialStatus={nativePerms}
              onStatusUpdated={setNativePerms}
              onClose={handleClosePermissions}
            />
          </ViewErrorBoundary>
        )}

        {reviseLoopClassSlot !== null && (
          <ViewErrorBoundary
            modalMode
            resetKey={`revise-${reviseLoopClassSlot.id}`}
            onRecover={() => setReviseLoopClassSlot(null)}
          >
            <ReviseLoopSheet
              open
              classSlot={reviseLoopClassSlot}
              allSlots={slots}
              fridayWeekMode={fridayWeekMode}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onApproveLoop={handleApproveReviseLoop}
              onClose={() => setReviseLoopClassSlot(null)}
            />
          </ViewErrorBoundary>
        )}

        {pendingCheckInQueue.length > 0 &&
          !slotPickerState &&
          !liveFocusSession &&
          !blockerModalOpen &&
          !appearanceOpen &&
          !abilitiesOpen &&
          !permissionsOpen &&
          !examCountdownOpen &&
          !weeklyFocusSuggestOpen &&
          !autoPlanOpen &&
          !bounceBackOpen && (
            <ViewErrorBoundary
              modalMode
              resetKey={`checkin-${pendingCheckInQueue[0]?.key ?? 'q'}`}
              onRecover={handleDismissCheckInsForNow}
            >
              <SlotCheckInModal
                queue={pendingCheckInQueue}
                missedItems={missedItems}
                pardonScrollCharges={progression.pardonScrollCharges ?? 0}
                redemptionStats={redemptionStats}
                onComplete={handleCheckInComplete}
                onSplitAndFinish={handleCheckInSplit}
                onMissedChooseRescue={handleCheckInMissedRescue}
                onMissedDrop={handleCheckInMissedDrop}
                onDoubleBustLock={handleCheckInDoubleBustLock}
                onUsePardonScroll={handleCheckInUsePardonScroll}
                onDismissForNow={handleDismissCheckInsForNow}
              />
            </ViewErrorBoundary>
          )}

        {liveFocusSession && (
          <ViewErrorBoundary
            modalMode
            resetKey={`live-focus-${liveFocusSession.id}`}
            onRecover={() => setLiveFocusSlotId(null)}
          >
            <LiveFocusSessionModal
              open
              session={liveFocusSession}
              seriesTask={liveFocusSeriesTask}
              nextQueuedSession={liveFocusMeta.nextQueued}
              seriesStreak={liveFocusMeta.streak}
              progression={progression}
              onToggleChecklistItem={handleLiveFocusToggleChecklistItem}
              onStartManualLock={handleStartManualLock}
              onReleaseLock={clearExpiredManualLock}
              onCompleteSession={handleLiveFocusCompleteSession}
              onSwitchSession={(nextSlot) => {
                setLiveFocusSlotId(nextSlot.id);
                if (nextSlot.autoBlock) {
                  handleStartManualLock(Math.max(15, getEffectiveDurationMinutes(nextSlot) || 60));
                }
              }}
              onClose={() => setLiveFocusSlotId(null)}
            />
          </ViewErrorBoundary>
        )}

        {rebalanceProposals && (
          <CrystalSheet
            open
            onClose={() => setRebalanceProposals(null)}
            maxWidthClass="max-w-lg"
          >
            <div className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4.5 w-4.5 text-cyan-600 dark:text-cyan-300" />
                  <h3 className="font-brand text-base font-bold text-[#07142B] dark:text-white">
                    Rebalance Week Preview ({rebalanceProposals.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setRebalanceProposals(null)}
                  aria-label="Close rebalance preview"
                  className="ios-glass-control inline-flex h-8 w-8 items-center justify-center rounded-full text-[#07142B] dark:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mb-3 text-xs text-[#0B234A]/75 dark:text-sky-200/75">
                Classes, school, and completed sessions stay anchored. Here is the smoother, conflict-free placement for upcoming self-study sessions:
              </p>
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {rebalanceProposals.map((item) => (
                  <div
                    key={item.slotId}
                    className="ios-glass-control flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#07142B] dark:text-white">
                        {item.title}
                      </p>
                      <p className="truncate text-[10.5px] text-[#0B234A]/65 dark:text-sky-200/65">
                        {item.oldDay} {item.oldTimeLabel}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold text-cyan-700 dark:text-cyan-300">
                        → {item.newDay} {formatTime12h(item.newStartTime)}
                      </p>
                      <p className="text-[10px] text-[#0B234A]/60 dark:text-sky-200/60">
                        {formatDuration(item.durationMins)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRebalanceProposals(null)}
                  className="ios-glass-control rounded-full px-4 py-2 text-xs font-semibold text-[#07142B] dark:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleApplyRebalance}
                  className="tactile-press inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-sm"
                >
                  <Check className="h-3.5 w-3.5" />
                  Apply Rebalance
                </button>
              </div>
            </div>
          </CrystalSheet>
        )}

        {slotPickerState && (
          <ViewErrorBoundary
            modalMode
            resetKey="slot-picker"
            onRecover={() => setSlotPickerState(null)}
          >
            <SmartSlotPickerSheet
              open
              target={slotPickerState.payload}
              slots={slots}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              onConfirmSlot={slotPickerState.onConfirm}
              onConfirmBatchSlots={slotPickerState.onConfirmBatch}
              onClose={() => setSlotPickerState(null)}
            />
          </ViewErrorBoundary>
        )}

        {bounceBackOpen && (
          <ViewErrorBoundary
            modalMode
            resetKey={`bounce-back-${String(bounceBackOpen)}`}
            onRecover={() => setBounceBackOpen(false)}
          >
            <BounceBackSheet
              open={bounceBackOpen}
              todayISO={liveTodayISO}
              slots={slots}
              dailyLogs={dailyLogs}
              fridayAnchor={fridayAnchor}
              fridayOverrides={fridayOverrides}
              progression={progression}
              onApply={handleApplyBounceBack}
              onClose={() => setBounceBackOpen(false)}
            />
          </ViewErrorBoundary>
        )}

        {undoToastLabel && undoStack.length > 0 && (
          <div className="fixed bottom-20 left-1/2 z-[65] -translate-x-1/2 px-3">
            <div className="ios-glass-modal animate-water-bubble-in flex items-center gap-2.5 rounded-full border border-cyan-500/40 px-3.5 py-2 text-xs shadow-lg">
              <span className="max-w-[200px] truncate font-semibold text-[#07142B] dark:text-white">
                {undoToastLabel}
              </span>
              <button
                type="button"
                onClick={handleUndo}
                className="tactile-press inline-flex items-center gap-1 rounded-full bg-cyan-500 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => setUndoToastLabel(null)}
                aria-label="Dismiss undo"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[#0B234A]/65 dark:text-sky-200/70"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
