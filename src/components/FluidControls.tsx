import { memo, ReactNode, TouchEvent, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { haptics } from '../utils/haptics';

interface LiquidSwitchProps {
  checked: boolean;
  onToggle: () => void;
  ariaLabel?: string;
  activeColorClass?: string;
}

/**
 * Pure GPU-Composited Toggle Switch (zero JS spring overhead on Galaxy A07)
 */
export const LiquidSwitch = memo(function LiquidSwitch({
  checked,
  onToggle,
  ariaLabel,
  activeColorClass = 'bg-blue-600 shadow-[0_0_14px_rgba(37,99,235,0.4)] dark:bg-sky-400 dark:shadow-[0_0_16px_rgba(56,189,248,0.45)]',
}: LiquidSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => {
        haptics.tick();
        onToggle();
      }}
      className={`relative flex h-7 w-[52px] shrink-0 items-center rounded-full border p-1 transition-colors duration-220 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 active:scale-95 ${
        checked
          ? `border-white/75 ${activeColorClass}`
          : 'border-white/55 bg-blue-400/18 dark:border-sky-300/25 dark:bg-sky-400/15'
      }`}
    >
      <span
        style={{
          transform: checked ? 'translate3d(22px, 0, 0)' : 'translate3d(0, 0, 0)',
        }}
        className="relative h-5 w-5 rounded-full bg-white shadow-[0_2px_8px_rgba(7,20,43,0.28),inset_0_-1px_1px_rgba(59,130,246,0.22)] transition-transform duration-260 ease-[cubic-bezier(0.22,1,0.36,1)]"
      >
        <span className="absolute left-1 top-1 h-1.5 w-2 rounded-full bg-sky-100/90" />
      </span>
    </button>
  );
});

export interface LiquidSegmentedOption<T extends string> {
  id: T;
  label: string;
}

interface LiquidSegmentedControlProps<T extends string> {
  options: LiquidSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  size?: 'sm' | 'md';
  activeClassName?: string;
}

/**
 * Fluid gliding-capsule segmented control (GPU translate3d, 60fps across mobile & desktop)
 */
export function LiquidSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className = '',
  size = 'sm',
  activeClassName = 'bg-blue-600 shadow-sm dark:bg-blue-500',
}: LiquidSegmentedControlProps<T>) {
  const count = Math.max(1, options.length);
  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.id === value),
  );

  const heightCls = size === 'md' ? 'min-h-[38px] text-xs' : 'min-h-[32px] text-[11.5px]';

  return (
    <div
      style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      className={`ios-glass-control relative grid items-center rounded-full p-1 ${className}`}
    >
      <div
        aria-hidden="true"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
        }}
        className={`pointer-events-none absolute bottom-1 left-1 top-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${activeClassName}`}
      />
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              if (!active) {
                haptics.tick();
                onChange(opt.id);
              }
            }}
            className={`relative z-10 flex ${heightCls} items-center justify-center rounded-full px-3 font-semibold whitespace-nowrap transition-colors duration-200 active:scale-[0.97] ${
              active
                ? 'text-white'
                : 'text-[#0B234A]/75 hover:text-[#07142B] dark:text-sky-200/80 dark:hover:text-white'
            }`}
          >
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface LiquidAccordionProps {
  open: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Smooth CSS-Grid accordion expand/collapse without height jumps
 */
export const LiquidAccordion = memo(function LiquidAccordion({
  open,
  children,
  className = '',
}: LiquidAccordionProps) {
  return (
    <div
      aria-hidden={!open}
      className={`liquid-accordion ${open ? 'is-open' : ''} ${className}`}
    >
      <div className="liquid-accordion-inner">{children}</div>
    </div>
  );
});

interface CrystalSheetProps {
  open: boolean;
  onClose: () => void;
  zIndexClass?: string;
  maxWidthClass?: string;
  scrimClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
}

let openSheetLockCount = 0;
let savedBodyOverflow = '';

/**
 * Shared ref-counted body scroll lock across CrystalSheet and fullscreen overlays.
 * Never saves 'hidden' as the restore value so overlapping modals can never strand a locked page.
 */
export function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;
    if (openSheetLockCount === 0) {
      const cur = document.body.style.overflow;
      savedBodyOverflow = cur === 'hidden' ? '' : cur;
      document.body.style.overflow = 'hidden';
    }
    openSheetLockCount += 1;

    return () => {
      openSheetLockCount = Math.max(0, openSheetLockCount - 1);
      if (openSheetLockCount === 0) {
        document.body.style.overflow = savedBodyOverflow;
      }
    };
  }, [locked]);
}

/**
 * Viewport-Portaled Modal / Bottom Sheet with fluid enter + exit glides:
 * - Portals into `document.body` so ancestor tab/panel transforms NEVER trap `position: fixed`.
 * - Flex-column `max-h-[86dvh]` layout with internal `overscroll-contain` scroll + optional pinned `footer`.
 */
export function CrystalSheet({
  open,
  onClose,
  zIndexClass = 'z-50',
  maxWidthClass = 'max-w-lg',
  scrimClassName = 'bg-[#040E28]/36 dark:bg-[#020618]/60',
  footer,
  children,
}: CrystalSheetProps) {
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const panelRef = useRef<HTMLDivElement>(null);
  const startYRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const deltaYRef = useRef<number>(0);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const t = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 185);
    return () => window.clearTimeout(t);
  }, [open, rendered]);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!rendered || typeof document === 'undefined') return null;

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    startYRef.current = e.touches[0].clientY;
    startTimeRef.current = performance.now();
    deltaYRef.current = 0;
    if (panelRef.current) {
      panelRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (startYRef.current === null || e.touches.length !== 1 || !panelRef.current) return;
    const rawDy = e.touches[0].clientY - startYRef.current;
    const dy = rawDy >= 0 ? rawDy : rawDy * 0.14;
    deltaYRef.current = rawDy;
    panelRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
  };

  const handleTouchEnd = () => {
    const dy = deltaYRef.current;
    const elapsed = Math.max(1, performance.now() - startTimeRef.current);
    const velocity = dy / elapsed;
    startYRef.current = null;
    deltaYRef.current = 0;
    if (dy > 76 || (dy > 32 && velocity > 0.45)) {
      haptics.tick();
      onCloseRef.current();
      return;
    }
    if (panelRef.current) {
      panelRef.current.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
      panelRef.current.style.transform = '';
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className={`${closing ? 'animate-scrim-out pointer-events-none' : 'animate-scrim-in'} fixed inset-0 ${zIndexClass} flex items-end justify-center overscroll-contain sm:items-center sm:p-4 ${scrimClassName}`}
      onClick={(e) => {
        if (e.target === e.currentTarget && !closing) {
          haptics.tick();
          onCloseRef.current();
        }
      }}
    >
      <div
        ref={panelRef}
        className={`${closing ? 'animate-sheet-out' : 'animate-sheet-in'} ios-glass-modal flex max-h-[86dvh] w-full ${maxWidthClass} flex-col overflow-hidden rounded-t-[32px] text-[#07142B] dark:text-white sm:max-h-[88dvh] sm:rounded-[34px]`}
      >
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className="flex shrink-0 cursor-grab touch-none justify-center pt-2.5 pb-1 active:cursor-grabbing sm:hidden"
        >
          <div className="h-1.5 w-11 rounded-full bg-blue-950/22 dark:bg-sky-200/35" />
        </div>

        <div
          className={`sheet-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y px-5 pt-2 sm:px-6 sm:pt-5 ${
            footer ? 'pb-4 sm:pb-4' : 'pb-[calc(1.35rem+env(safe-area-inset-bottom))] sm:pb-6'
          }`}
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-white/35 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] dark:border-sky-300/15 sm:px-6 sm:pb-5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
