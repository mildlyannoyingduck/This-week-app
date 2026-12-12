import {
  ArrowRight,
  CheckCircle2,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getSlotVisualMeta, resolveSlotSessionKind, SESSION_KIND_META } from '../data/previewData';
import { ProgressionState, SoundscapePresetId, StudyTask, TimetableSlot } from '../types';
import { haptics } from '../utils/haptics';
import { isAbilityActive } from '../utils/progressionEngine';
import { soundscapeEngine } from '../utils/soundscapes';
import { formatDuration, getEffectiveDurationMinutes } from '../utils/timeUtils';
import {
  CrystalBoltIcon,
  CrystalFlameIcon,
  CrystalRainIcon,
  CrystalSparkleIcon,
  CrystalWaveIcon,
} from './CrystalIcons';
import { CrystalSheet } from './FluidControls';
import { SeriesCheckButton, SeriesRing } from './SeriesSessionPrimitives';

interface LiveFocusSessionModalProps {
  open: boolean;
  session: TimetableSlot | null;
  seriesTask: StudyTask | null;
  nextQueuedSession: TimetableSlot | null;
  seriesStreak: number;
  progression: ProgressionState;
  onToggleChecklistItem: (slotId: string, itemId: string) => void;
  onStartManualLock: (durationMins: number) => void;
  onReleaseLock: () => void;
  onCompleteSession: (slotId: string) => void;
  onSwitchSession: (nextSlot: TimetableSlot) => void;
  onClose: () => void;
}

const SOUNDS: Array<{ id: SoundscapePresetId; label: string }> = [
  { id: 'rain', label: 'Rain' },
  { id: 'hum', label: '40Hz' },
  { id: 'ocean', label: 'Ocean' },
];

export function LiveFocusSessionModal({
  open,
  session,
  seriesTask,
  nextQueuedSession,
  seriesStreak,
  progression,
  onToggleChecklistItem,
  onStartManualLock,
  onReleaseLock,
  onCompleteSession,
  onSwitchSession,
  onClose,
}: LiveFocusSessionModalProps) {
  const targetMins = session ? Math.max(15, getEffectiveDurationMinutes(session) || 60) : 60;
  const [secondsLeft, setSecondsLeft] = useState(targetMins * 60);
  const [running, setRunning] = useState(true);
  const [phase, setPhase] = useState<'timer' | 'checklist-wrap' | 'done'>('timer');
  const [autoLockArmed, setAutoLockArmed] = useState(true);
  const [activeSound, setActiveSound] = useState<SoundscapePresetId | null>(() =>
    soundscapeEngine.getActivePreset(),
  );

  useEffect(() => {
    if (!open || !session) return;
    const mins = Math.max(15, getEffectiveDurationMinutes(session) || 60);
    setSecondsLeft(mins * 60);
    setRunning(true);
    setPhase('timer');
    if (session.autoBlock) {
      setAutoLockArmed(true);
      onStartManualLock(mins);
    } else {
      setAutoLockArmed(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session?.id]);

  useEffect(() => {
    if (!open || phase !== 'timer' || !running) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setPhase('checklist-wrap');
          haptics.success();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [open, phase, running]);

  if (!open || !session) return null;

  const visual = getSlotVisualMeta(session);
  const kind = resolveSlotSessionKind(session);
  const totalSeconds = targetMins * 60;
  const elapsedPct = Math.round(((totalSeconds - secondsLeft) / Math.max(1, totalSeconds)) * 100);
  const mm = Math.floor(secondsLeft / 60);
  const ss = secondsLeft % 60;
  const checklist = session.checklist ?? [];
  const chkDone = checklist.filter((c) => c.done).length;
  const chkPct = checklist.length > 0 ? Math.round((chkDone / checklist.length) * 100) : 100;
  const soundAllowed = isAbilityActive(progression, 'focus_soundscapes');

  const handleFinishEarly = () => {
    haptics.tap();
    setRunning(false);
    setPhase('checklist-wrap');
  };

  const handleConfirmComplete = () => {
    haptics.success();
    onCompleteSession(session.id);
    if (autoLockArmed) {
      onReleaseLock();
    }
    soundscapeEngine.stop();
    setActiveSound(null);
    setPhase('done');
  };

  const handleSafeClose = () => {
    if (autoLockArmed && phase !== 'done') {
      onReleaseLock();
    }
    soundscapeEngine.stop();
    setActiveSound(null);
    onClose();
  };

  return (
    <CrystalSheet open={open} onClose={handleSafeClose} zIndexClass="z-[94]" maxWidthClass="max-w-md">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span style={{ color: visual.accentHex }}>{visual.name}</span>
            <span className="opacity-50">·</span>
            <span className="text-[#0B234A]/75 dark:text-sky-200/80">
              {SESSION_KIND_META[kind].label}
            </span>
            {seriesStreak > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                <CrystalFlameIcon className="h-3 w-3" />
                <span>{seriesStreak} streak</span>
              </span>
            )}
          </div>
          <h2 className="mt-0.5 truncate text-lg font-bold text-[#07142B] dark:text-white">
            {session.title}
          </h2>
          {seriesTask && (
            <p className="truncate text-[11px] text-[#0B234A]/70 dark:text-sky-200/75">
              Series: {seriesTask.title}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleSafeClose}
          className="ios-glass-control inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {phase === 'timer' && (
        <div className="mt-4 flex flex-col items-center">
          <SeriesRing
            size={172}
            ringStyle={seriesTask?.ringStyle ?? 'donut'}
            sessionPct={elapsedPct}
            checklistPct={chkPct}
            completedSessions={chkDone}
            totalSessions={Math.max(1, checklist.length)}
            centerTitle={`${String(Math.floor(mm / 60) > 0 ? Math.floor(mm / 60) + ':' : '')}${String(mm % 60).padStart(2, '0')}:${String(ss).padStart(2, '0')}`}
            centerSub={`${formatDuration(targetMins)} target`}
            statusLine={autoLockArmed ? 'Lock Armed' : 'Open Focus'}
            accentHex={visual.accentHex}
            secondaryHex="#22D3EE"
          />

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                haptics.tick();
                setRunning((v) => !v);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-blue-600 px-5 text-xs font-semibold text-white shadow-md active:scale-95"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {running ? 'Pause' : 'Resume'}
            </button>

            <button
              type="button"
              onClick={() => {
                haptics.tick();
                if (autoLockArmed) {
                  setAutoLockArmed(false);
                  onReleaseLock();
                } else {
                  setAutoLockArmed(true);
                  onStartManualLock(Math.max(5, Math.ceil(secondsLeft / 60)));
                }
              }}
              className={`ios-glass-control inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold ${
                autoLockArmed
                  ? 'border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                  : 'text-[#0B234A]/80 dark:text-sky-200'
              }`}
            >
              {autoLockArmed ? <ShieldCheck className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {autoLockArmed ? 'Blocker Armed' : 'Arm Lock'}
            </button>

            <button
              type="button"
              onClick={handleFinishEarly}
              className="ios-glass-control inline-flex min-h-[42px] items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Finish &amp; Check
            </button>
          </div>

          {soundAllowed && (
            <div className="mt-3 flex items-center gap-1.5">
              {SOUNDS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    haptics.tick();
                    if (activeSound === s.id) {
                      soundscapeEngine.stop();
                      setActiveSound(null);
                    } else {
                      soundscapeEngine.play(s.id);
                      setActiveSound(s.id);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ${
                    activeSound === s.id
                      ? 'bg-cyan-500 text-[#04143B]'
                      : 'ios-glass-control text-[#0B234A]/80 dark:text-sky-100'
                  }`}
                >
                  {s.id === 'rain' && <CrystalRainIcon className="h-3.5 w-3.5" />}
                  {s.id === 'hum' && <CrystalBoltIcon className="h-3.5 w-3.5" />}
                  {s.id === 'ocean' && <CrystalWaveIcon className="h-3.5 w-3.5" />}
                  <span>{s.label}</span>
                </button>
              ))}
              {activeSound && (
                <button
                  type="button"
                  onClick={() => {
                    soundscapeEngine.stop();
                    setActiveSound(null);
                  }}
                  aria-label="Stop ambience"
                  className="ios-glass-control inline-flex h-7 w-7 items-center justify-center rounded-full text-rose-500"
                >
                  <VolumeX className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Live Checklist inside Focus */}
          {checklist.length > 0 && (
            <div className="ios-glass-control mt-4 w-full rounded-[22px] p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#0B234A]/75 dark:text-sky-200/80">
                <span>Session Checklist (updates ring live)</span>
                <span className="tabular-nums">
                  {chkDone}/{checklist.length}
                </span>
              </div>
              <div className="max-h-36 space-y-1.5 overflow-y-auto">
                {checklist.map((item) => (
                  <div key={item.id} className="flex items-center gap-2.5 text-xs">
                    <SeriesCheckButton
                      done={item.done}
                      styleType={seriesTask?.checklistStyle ?? 'circle'}
                      accentHex={visual.accentHex}
                      onClick={() => onToggleChecklistItem(session.id, item.id)}
                    />
                    <span
                      className={
                        item.done
                          ? 'line-through opacity-60 text-[#0B234A] dark:text-sky-200'
                          : 'text-[#07142B] dark:text-white'
                      }
                    >
                      {item.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'checklist-wrap' && (
        <div className="mt-4 space-y-3">
          <div className="ios-glass-control rounded-[22px] p-4">
            <h3 className="text-sm font-bold text-[#07142B] dark:text-white">
              Wrap-Up Check · {session.title}
            </h3>
            <p className="mt-0.5 text-xs text-[#0B234A]/75 dark:text-sky-200/80">
              Tick off completed topics before locking in Series progress.
            </p>
            {checklist.length > 0 ? (
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto">
                {checklist.map((item) => (
                  <div key={item.id} className="flex items-center gap-2.5 text-xs">
                    <SeriesCheckButton
                      done={item.done}
                      styleType={seriesTask?.checklistStyle ?? 'circle'}
                      accentHex={visual.accentHex}
                      onClick={() => onToggleChecklistItem(session.id, item.id)}
                    />
                    <span className={item.done ? 'line-through opacity-60' : ''}>{item.text}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs italic opacity-70">No sub-steps attached — ready to complete!</p>
            )}
          </div>

          <button
            type="button"
            onClick={handleConfirmComplete}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-emerald-600 text-xs font-bold text-white shadow-lg shadow-emerald-600/25 active:scale-95"
          >
            <CheckCircle2 className="h-4 w-4" />
            Mark Session Complete &amp; Release Lock
          </button>
        </div>
      )}

      {phase === 'done' && (
        <div className="mt-4 space-y-3 text-center">
          <div className="ios-glass-hero rounded-[24px] p-5">
            <div className="flex justify-center">
              <CrystalSparkleIcon className="h-8 w-8" />
            </div>
            <h3 className="mt-1.5 text-base font-bold text-[#07142B] dark:text-white">
              {session.title} Completed!
            </h3>
            <p className="mt-1 text-xs text-[#0B234A]/75 dark:text-sky-200/80">
              App lock released · Ring &amp; XP updated.
            </p>
          </div>

          {nextQueuedSession ? (
            <button
              type="button"
              onClick={() => {
                haptics.tap();
                onSwitchSession(nextQueuedSession);
              }}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-600/25 active:scale-95"
            >
              <span>Next in Series: {nextQueuedSession.title}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="ios-glass-control min-h-[44px] w-full rounded-full text-xs font-semibold text-[#07142B] dark:text-white"
            >
              Done
            </button>
          )}
        </div>
      )}

      {/* Quiet Soundscapes hint if locked */}
      {!soundAllowed && phase === 'timer' && (
        <p className="mt-3 flex items-center justify-center gap-1 text-[10.5px] text-[#0B234A]/60 dark:text-sky-200/60">
          <Volume2 className="h-3 w-3" />
          Ambient Focus Soundscapes unlock at Platinum League
        </p>
      )}
    </CrystalSheet>
  );
}
