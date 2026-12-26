'use client';

import { useMemo, useState, type FocusEvent as ReactFocusEvent, type ReactNode, type RefObject } from 'react';
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual';
import { useDeviceLowMemoryMode } from './performance/device-performance-preferences';

type VirtualizedMessageListProps<T> = {
  items: readonly T[];
  scrollElementRef: RefObject<HTMLElement | null>;
  listRef: RefObject<HTMLOListElement | null>;
  className: string;
  estimatedRowHeight: number;
  scrollMargin: number;
  getItemKey(item: T): string;
  getItemClassName(item: T): string;
  renderItem(item: T): ReactNode;
  ariaLabel?: string;
  ariaLive?: 'off' | 'polite';
  ariaBusy?: boolean;
};

function focusedMessageKey(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return target.closest<HTMLElement>('[data-virtual-key]')?.dataset.virtualKey ?? null;
}

function measureMessageRow(element: HTMLLIElement): number {
  const style = window.getComputedStyle(element);
  const marginStart = Number.parseFloat(style.marginBlockStart) || 0;
  const marginEnd = Number.parseFloat(style.marginBlockEnd) || 0;
  return element.getBoundingClientRect().height + marginStart + marginEnd;
}

export function VirtualizedMessageList<T>({
  items,
  scrollElementRef,
  listRef,
  className,
  estimatedRowHeight,
  scrollMargin,
  getItemKey,
  getItemClassName,
  renderItem,
  ariaLabel,
  ariaLive = 'off',
  ariaBusy = false,
}: VirtualizedMessageListProps<T>) {
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const lowMemoryMode = useDeviceLowMemoryMode();
  const indexByKey = useMemo(
    () => new Map(items.map((item, index) => [getItemKey(item), index])),
    [getItemKey, items],
  );
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElementRef.current,
    estimateSize: () => estimatedRowHeight,
    scrollMargin,
    getItemKey: (index) => getItemKey(items[index]),
    measureElement: measureMessageRow,
    overscan: lowMemoryMode ? 2 : 8,
    anchorTo: 'end',
    followOnAppend: true,
    rangeExtractor: (range) => {
      const visibleIndexes = defaultRangeExtractor(range);
      const focusedIndex = focusedKey === null ? undefined : indexByKey.get(focusedKey);
      if (focusedIndex === undefined || visibleIndexes.includes(focusedIndex)) return visibleIndexes;
      return [...visibleIndexes, focusedIndex].sort((left, right) => left - right);
    },
  });

  const onFocusCapture = (event: ReactFocusEvent<HTMLOListElement>) => {
    setFocusedKey(focusedMessageKey(event.target));
  };
  const onBlurCapture = (event: ReactFocusEvent<HTMLOListElement>) => {
    const nextTarget = event.relatedTarget;
    if (nextTarget instanceof Node && event.currentTarget.contains(nextTarget)) {
      setFocusedKey(focusedMessageKey(nextTarget));
    } else {
      setFocusedKey(null);
    }
  };

  return (
    <ol
      ref={listRef}
      className={className}
      aria-label={ariaLabel}
      aria-live={ariaLive}
      aria-busy={ariaBusy}
      style={{ height: virtualizer.getTotalSize() }}
      onFocusCapture={onFocusCapture}
      onBlurCapture={onBlurCapture}
    >
      {virtualizer.getVirtualItems().map((virtualItem) => {
        const item = items[virtualItem.index];
        const key = getItemKey(item);
        return (
          <li
            key={virtualItem.key}
            ref={virtualizer.measureElement}
            className={getItemClassName(item)}
            data-index={virtualItem.index}
            data-virtual-key={key}
            aria-setsize={-1}
            style={{
              position: 'absolute',
              insetBlockStart: 0,
              insetInlineStart: 0,
              width: '100%',
              transform: `translateY(${virtualItem.start - scrollMargin}px)`,
            }}
          >
            {renderItem(item)}
          </li>
        );
      })}
    </ol>
  );
}
