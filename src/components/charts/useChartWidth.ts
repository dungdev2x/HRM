'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/** Do chieu rong thuc cua khung bieu do de ve SVG dung kich thuoc pixel (chu khong bi co gian) */
export function useChartWidth<T extends HTMLElement>(fallback = 480): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (): void => setWidth(Math.max(200, Math.floor(el.getBoundingClientRect().width)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}
