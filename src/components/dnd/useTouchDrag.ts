'use client';

import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';

/**
 * Keo-tha cho man hinh cam ung (HTML5 drag & drop khong hoat dong tren dien thoai).
 * Giu ngon tay ~350ms de "nhac" the len, keo toi vung tha (phan tu co thuoc tinh data-drop-id), tha tay de tha.
 * Chuot / but van dung HTML5 drag & drop gon gang hon nen hook chi xu ly pointerType = 'touch'.
 */
export interface TouchDragOptions<T> {
  onDrop: (payload: T, dropId: string) => void;
  onHover?: (dropId: string | null) => void;
  /** Thoi gian giu de bat dau keo (ms) */
  holdMs?: number;
}

interface ActiveDrag<T> {
  payload: T;
  ghost: HTMLDivElement;
  hoverId: string | null;
}

const MOVE_TOLERANCE = 8;

function dropIdAt(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y);
  const target = el?.closest<HTMLElement>('[data-drop-id]');
  return target?.dataset.dropId ?? null;
}

export function useTouchDrag<T>({ onDrop, onHover, holdMs = 350 }: TouchDragOptions<T>) {
  const active = useRef<ActiveDrag<T> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  const handlers = useRef({ onDrop, onHover });
  handlers.current = { onDrop, onHover };

  const cleanup = useCallback(() => {
    window.clearTimeout(timer.current);
    start.current = null;
    if (active.current) {
      active.current.ghost.remove();
      active.current = null;
      document.body.style.removeProperty('touch-action');
      document.body.style.removeProperty('user-select');
      handlers.current.onHover?.(null);
    }
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent): void => {
      if (e.pointerType !== 'touch') return;
      const s = start.current;
      if (!active.current) {
        // Di chuyen truoc khi du thoi gian giu -> nguoi dung dang cuon trang
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > MOVE_TOLERANCE) {
          window.clearTimeout(timer.current);
          start.current = null;
        }
        return;
      }
      e.preventDefault();
      const a = active.current;
      a.ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 12}px)`;
      const id = dropIdAt(e.clientX, e.clientY);
      if (id !== a.hoverId) {
        a.hoverId = id;
        handlers.current.onHover?.(id);
      }
    };
    const onUp = (e: PointerEvent): void => {
      if (e.pointerType !== 'touch') return;
      const a = active.current;
      if (a) {
        const id = dropIdAt(e.clientX, e.clientY);
        const payload = a.payload;
        cleanup();
        if (id) handlers.current.onDrop(payload, id);
      } else cleanup();
    };
    // Chan cuon trang khi dang keo (pointermove khong ngan duoc cu chi cuon da bat dau)
    const onTouchMove = (e: TouchEvent): void => {
      if (active.current) e.preventDefault();
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', cleanup);
    return () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', cleanup);
      cleanup();
    };
  }, [cleanup]);

  /** Gan vao onPointerDown cua phan tu co the keo */
  return useCallback(
    (payload: T, label: string) => (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType !== 'touch') return;
      start.current = { x: e.clientX, y: e.clientY };
      const { clientX, clientY } = e;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        const ghost = document.createElement('div');
        ghost.textContent = label;
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.cssText =
          'position:fixed;left:0;top:0;z-index:70;pointer-events:none;padding:6px 10px;border-radius:8px;' +
          'background:#4f46e5;color:#fff;font-size:13px;font-weight:600;box-shadow:0 8px 24px rgba(0,0,0,.25);' +
          `transform:translate(${clientX + 12}px, ${clientY + 12}px)`;
        document.body.appendChild(ghost);
        document.body.style.setProperty('touch-action', 'none');
        document.body.style.setProperty('user-select', 'none');
        active.current = { payload, ghost, hoverId: null };
        if (navigator.vibrate) navigator.vibrate(15);
      }, holdMs);
    },
    [holdMs],
  );
}
