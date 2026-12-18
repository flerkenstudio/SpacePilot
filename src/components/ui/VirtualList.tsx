// VirtualList — lightweight virtual scrolling for large datasets.
// No external dependencies: uses native scroll events and absolute positioning.
//
// Features:
//   - Smooth scrolling with overscan buffer
//   - Stable item identity (keyed by item index/key)
//   - Keyboard navigation (ArrowUp/ArrowDown/Home/End)
//   - Search/filter compatible (parent filters before passing items)
//   - Empty/loading/error states via children/props
//   - Accessible (role="listbox", aria-label, keyboard focus)
//
// Usage:
//   <VirtualList
//     items={filteredItems}
//     itemHeight={64}
//     containerHeight={500}
//     overscan={5}
//     renderItem={(item, index, isSelected) => <Row key={item.path} ... />}
//     getItemKey={item => item.path}
//     selectedKey={selectedPath}
//     onSelect={key => setSelectedPath(key)}
//   />

import { useCallback, useMemo, useRef, useState } from 'react';

interface VirtualListProps<T> {
  items: T[];
  itemHeight: number;
  containerHeight: number;
  overscan?: number;
  renderItem: (item: T, index: number, isSelected: boolean) => JSX.Element;
  getItemKey: (item: T) => string;
  selectedKey?: string | null;
  onSelect?: (key: string) => void;
  className?: string;
  ariaLabel?: string;
}

export function VirtualList<T>({
  items,
  itemHeight,
  containerHeight,
  overscan = 5,
  renderItem,
  getItemKey,
  selectedKey = null,
  onSelect,
  className = '',
  ariaLabel = 'virtual list',
}: VirtualListProps<T>) {
  const [scrollTop, setScrollTop] = useState(0);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const totalHeight = items.length * itemHeight;
  const visibleCount = Math.ceil(containerHeight / itemHeight) + 1;

  // Calculate visible range based on scroll position.
  const visibleRange = useMemo(() => {
    const start = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
    const end = Math.min(items.length - 1, start + visibleCount + overscan * 2);
    return { start, end };
  }, [scrollTop, items.length, itemHeight, visibleCount, overscan]);

  const visibleItems = useMemo(() => {
    const { start, end } = visibleRange;
    return items.slice(start, end + 1).map((item, offset) => ({
      item,
      index: start + offset,
      key: getItemKey(item),
      isSelected: getItemKey(item) === selectedKey,
      offsetTop: start * itemHeight + offset * itemHeight,
    }));
  }, [items, visibleRange.start, visibleRange.end, itemHeight, getItemKey, selectedKey]);

  // Scroll to a specific index.
  const scrollToIndex = useCallback((index: number) => {
    if (!containerRef.current) return;
    const targetScrollTop = index * itemHeight - containerHeight / 2 + itemHeight / 2;
    containerRef.current.scrollTop = Math.max(0, Math.min(targetScrollTop, totalHeight - containerHeight));
  }, [itemHeight, containerHeight, totalHeight]);

  // Keyboard navigation.
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (focusedIndex === null && items.length > 0) {
        setFocusedIndex(0);
        return;
      }

      let next = focusedIndex;
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          next = Math.min(focusedIndex! + 1, items.length - 1);
          break;
        case 'ArrowUp':
          e.preventDefault();
          next = Math.max(focusedIndex! - 1, 0);
          break;
        case 'Home':
          e.preventDefault();
          next = 0;
          break;
        case 'End':
          e.preventDefault();
          next = items.length - 1;
          break;
        case 'Enter':
        case ' ':
          e.preventDefault();
          if (focusedIndex !== null) {
            const key = getItemKey(items[focusedIndex]);
            onSelect?.(key);
          }
          break;
        default:
          return;
      }

      if (next !== focusedIndex && next !== null) {
        setFocusedIndex(next);
        scrollToIndex(next);
      }
    },
    [focusedIndex, items.length, getItemKey, onSelect, scrollToIndex]
  );

  const handleScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      setScrollTop(e.currentTarget.scrollTop);
    },
    []
  );

  if (items.length === 0) {
    return (
      <div
        ref={containerRef}
        className={`w-full overflow-y-auto border border-surface-200 dark:border-surface-700 rounded-lg ${className}`}
        role="listbox"
        aria-label={ariaLabel}
        aria-multiselectable={onSelect ? 'true' : 'false'}
        tabIndex={0}
        onKeyDown={handleKeyDown}
      >
        <div style={{ height: totalHeight }} />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-y-auto border border-surface-200 dark:border-surface-700 rounded-lg ${className}`}
      role="listbox"
      aria-label={ariaLabel}
      aria-multiselectable={onSelect ? 'true' : 'false'}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onScroll={handleScroll}
      style={{ height: containerHeight }}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        {visibleItems.map(({ item, index, key, isSelected, offsetTop }) => (
          <div
            key={key}
            style={{
              position: 'absolute',
              top: offsetTop,
              left: 0,
              right: 0,
              height: itemHeight,
            }}
          >
            {renderItem(item, index, isSelected)}
          </div>
        ))}
      </div>
    </div>
  );
}
