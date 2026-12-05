import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

export interface LiquidTabItem<T extends string = string> {
  id: T;
  label: string;
  code?: string;
  icon?: React.ReactNode;
}

interface LiquidTabsProps<T extends string = string> {
  items: LiquidTabItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
  fullWidthGrid?: boolean;
  className?: string;
}

interface PillGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
}

export function LiquidTabs<T extends string = string>({
  items,
  activeId,
  onSelect,
  ariaLabel,
  size = 'md',
  fullWidthGrid = false,
  className = '',
}: LiquidTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<PillGeometry>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
  });

  const measureActive = useCallback(() => {
    const container = containerRef.current;
    const activeEl = tabRefs.current[activeId];
    if (!container || !activeEl) {
      setPill((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    setPill({
      left: activeEl.offsetLeft,
      top: activeEl.offsetTop,
      width: activeEl.offsetWidth,
      height: activeEl.offsetHeight,
      visible: true,
    });
  }, [activeId]);

  useLayoutEffect(() => {
    measureActive();
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => {
      measureActive();
    });
    ro.observe(container);
    for (const key of Object.keys(tabRefs.current)) {
      const el = tabRefs.current[key];
      if (el) ro.observe(el);
    }
    return () => ro.disconnect();
  }, [measureActive, items]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`glass-surface relative overflow-hidden rounded-xl p-1 ${
        fullWidthGrid
          ? 'grid grid-cols-3 gap-1'
          : 'flex flex-wrap items-center gap-1 sm:flex-nowrap'
      } ${className}`}
    >
      {/* Fluid gliding liquid indicator pill */}
      <div
        aria-hidden="true"
        className="liquid-tab-pill pointer-events-none absolute left-0 top-0 rounded-lg"
        style={{
          width: `${pill.width}px`,
          height: `${pill.height}px`,
          transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
          opacity: pill.visible ? 1 : 0,
        }}
      />

      {items.map((item) => {
        const isActive = activeId === item.id;
        return (
          <button
            key={item.id}
            ref={(el) => {
              tabRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(item.id)}
            className={`relative z-10 flex min-w-0 items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors ${
              fullWidthGrid ? 'w-full' : 'flex-1 sm:flex-initial'
            } ${
              size === 'sm'
                ? 'px-2 py-1.5 font-mono text-[11px]'
                : 'px-2.5 py-2 text-xs sm:px-3 sm:text-sm'
            } ${
              isActive
                ? 'text-[#FAF6F0] dark:text-[#00F0FF]'
                : 'text-[#3D5245] hover:text-[#0F3D24] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
            {item.code && (
              <span className="hidden font-mono text-[10px] opacity-65 xl:inline">
                [{item.code}]
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
