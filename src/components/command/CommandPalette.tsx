'use client';

import { Combobox, ComboboxInput, ComboboxOption, ComboboxOptions, Dialog, DialogBackdrop, DialogPanel } from '@headlessui/react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/layout/icons';
import type { NavGroup } from '@/components/layout/navigation';
import { useTours } from '@/components/tour/TourProvider';
import { normalizeSearchText } from '@/components/ui/SelectField';

/** 1 dong trong bang lenh */
export interface PaletteItem {
  id: string;
  label: string;
  sublabel: string | null;
  href: string;
  kind: 'link' | 'tour';
  group: string;
  /** Chuoi bo dau dung de loc */
  search: string;
}

interface SearchGroupDto {
  key: string;
  label: string;
  items: { id: string; title: string; subtitle: string | null; href: string }[];
}

interface QuickActionDto {
  id: string;
  label: string;
  description: string;
  href: string;
  kind: 'link' | 'tour';
  keywords: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
}

const RECENT_KEY = 'hrm_palette_recent';
const MAX_RECENT = 5;

function readRecent(): PaletteItem[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? (JSON.parse(raw) as PaletteItem[]) : [];
    return Array.isArray(list) ? list.slice(0, MAX_RECENT).map((i) => ({ ...i, group: 'Gần đây' })) : [];
  } catch {
    return [];
  }
}

function saveRecent(item: PaletteItem): void {
  try {
    const list = readRecent().filter((i) => i.id !== item.id);
    localStorage.setItem(RECENT_KEY, JSON.stringify([{ ...item, group: 'Gần đây' }, ...list].slice(0, MAX_RECENT)));
  } catch {
    /* bo qua (che do rieng tu) */
  }
}

/** Dang dung o o nhap lieu -> khong bat phim tat "/" */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Phim tat hien thi theo he dieu hanh */
export function usePaletteShortcutLabel(): string {
  const [label, setLabel] = useState('Ctrl K');
  useEffect(() => {
    if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) setLabel('⌘ K');
  }, []);
  return label;
}

/**
 * Bang lenh (Ctrl/⌘ + K hoac "/"): di toi trang, hanh dong nhanh, tim kiem toan he thong.
 * open/onOpenChange do Topbar dieu khien de nut tim kiem cung mo duoc.
 */
export function CommandPalette({
  navigation,
  open,
  onOpenChange,
}: {
  navigation: NavGroup[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const { start } = useTours();
  const [queryText, setQueryText] = useState('');
  const [results, setResults] = useState<SearchGroupDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [actions, setActions] = useState<QuickActionDto[]>([]);
  const [recent, setRecent] = useState<PaletteItem[]>([]);
  const reqId = useRef(0);

  // Phim tat toan cuc
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === '/' && !open && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target)) {
        e.preventDefault();
        onOpenChange(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onOpenChange]);

  // Moi lan mo: nap hanh dong nhanh (1 lan) + muc gan day
  useEffect(() => {
    if (!open) return;
    setQueryText('');
    setResults([]);
    setRecent(readRecent());
    if (actions.length === 0) {
      fetch('/api/command-palette', { cache: 'no-store' })
        .then((r) => r.json() as Promise<ApiEnvelope<{ actions: QuickActionDto[] }>>)
        .then((j) => j.success && j.data && setActions(j.data.actions))
        .catch(() => undefined);
    }
  }, [open, actions.length]);

  // Tim kiem phia may chu (tre 200ms, toi thieu 2 ky tu)
  useEffect(() => {
    const q = queryText.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    const id = ++reqId.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { cache: 'no-store' })
        .then((r) => r.json() as Promise<ApiEnvelope<SearchGroupDto[]>>)
        .then((j) => {
          if (id !== reqId.current) return;
          setResults(j.success && j.data ? j.data : []);
          setSearching(false);
        })
        .catch(() => id === reqId.current && setSearching(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [queryText]);

  const navItems = useMemo<PaletteItem[]>(() => {
    const out: PaletteItem[] = [];
    const seen = new Set<string>();
    for (const g of navigation) {
      for (const s of g.sections) {
        for (const t of s.tabs) {
          if (seen.has(t.href)) continue;
          seen.add(t.href);
          const label = s.tabs.length > 1 && t.label !== s.label ? `${s.label} › ${t.label}` : t.label;
          out.push({ id: `nav:${t.href}`, label, sublabel: g.title, href: t.href, kind: 'link', group: 'Đi tới', search: normalizeSearchText(`${label} ${g.title}`) });
        }
      }
    }
    return out;
  }, [navigation]);

  const actionItems = useMemo<PaletteItem[]>(
    () =>
      actions.map((a) => ({
        id: `act:${a.id}`,
        label: a.label,
        sublabel: a.description,
        href: a.href,
        kind: a.kind,
        group: 'Hành động nhanh',
        search: normalizeSearchText(`${a.label} ${a.description} ${a.keywords}`),
      })),
    [actions],
  );

  const items = useMemo<PaletteItem[]>(() => {
    const term = normalizeSearchText(queryText.trim());
    if (!term) return [...recent, ...actionItems.slice(0, 6), ...navItems.slice(0, 8)];
    const words = term.split(/\s+/).filter(Boolean);
    const match = (i: PaletteItem): boolean => words.every((w) => i.search.includes(w));
    const searchItems: PaletteItem[] = results.flatMap((g) =>
      g.items.map((r) => ({ id: `res:${r.id}`, label: r.title, sublabel: r.subtitle, href: r.href, kind: 'link' as const, group: g.label, search: '' })),
    );
    return [...actionItems.filter(match).slice(0, 5), ...navItems.filter(match).slice(0, 8), ...searchItems];
  }, [queryText, recent, actionItems, navItems, results]);

  const choose = useCallback(
    (item: PaletteItem | null) => {
      if (!item) return;
      saveRecent(item);
      onOpenChange(false);
      if (item.kind === 'tour') start(item.href);
      else router.push(item.href);
    },
    [onOpenChange, router, start],
  );

  const groups = useMemo(() => {
    const map = new Map<string, PaletteItem[]>();
    for (const i of items) {
      const list = map.get(i.group) ?? [];
      list.push(i);
      map.set(i.group, list);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <Dialog open={open} onClose={() => onOpenChange(false)} className="relative z-[70]">
      <DialogBackdrop transition className="fixed inset-0 bg-slate-900/40 transition-opacity duration-150 data-closed:opacity-0" />
      <div className="fixed inset-0 overflow-y-auto p-4 pt-[10vh]">
        <DialogPanel
          transition
          className="mx-auto max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl transition duration-150 data-closed:scale-95 data-closed:opacity-0"
        >
          <Combobox<PaletteItem | null> onChange={choose} value={null}>
            <div className="flex items-center gap-2 border-b border-slate-200 px-4">
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-400">
                <path
                  fillRule="evenodd"
                  d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
                  clipRule="evenodd"
                />
              </svg>
              <ComboboxInput
                autoFocus
                className="h-12 w-full border-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:ring-0 focus:outline-none"
                placeholder="Tìm trang, nhân viên, đơn từ… hoặc gõ lệnh"
                onChange={(e) => setQueryText(e.target.value)}
                aria-label="Tìm kiếm"
              />
              {searching && <span className="text-xs text-slate-400">Đang tìm…</span>}
              <kbd className="hidden rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-400 sm:block">Esc</kbd>
            </div>
            <ComboboxOptions static className="max-h-[60vh] overflow-y-auto py-2" as="div">
              {groups.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-500">
                  {queryText.trim().length >= 2 && !searching ? (
                    <>Không tìm thấy kết quả cho “{queryText.trim()}”.</>
                  ) : (
                    <>Gõ ít nhất 2 ký tự để tìm nhân viên, hợp đồng, ứng viên, đơn nghỉ phép…</>
                  )}
                </div>
              ) : (
                groups.map(([group, list]) => (
                  <div key={group} className="px-2 pb-1">
                    <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{group}</p>
                    {list.map((item) => (
                      <ComboboxOption
                        key={`${group}-${item.id}`}
                        value={item}
                        className="group flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm select-none data-focus:bg-brand-50"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-500 group-data-focus:bg-brand-100 group-data-focus:text-brand-700">
                          <Icon
                            name={item.kind === 'tour' ? 'question' : group === 'Đi tới' ? 'home' : group === 'Gần đây' ? 'clock' : group === 'Hành động nhanh' ? 'userPlus' : 'idCard'}
                            className="h-4 w-4"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-slate-800 group-data-focus:text-brand-700">{item.label}</span>
                          {item.sublabel && <span className="block truncate text-xs text-slate-500">{item.sublabel}</span>}
                        </span>
                        <span className="hidden text-xs text-slate-400 group-data-focus:inline">↵</span>
                      </ComboboxOption>
                    ))}
                  </div>
                ))
              )}
            </ComboboxOptions>
          </Combobox>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
            <span>
              <kbd className="font-sans">↑↓</kbd> di chuyển
            </span>
            <span>
              <kbd className="font-sans">↵</kbd> mở
            </span>
            <span>
              <kbd className="font-sans">/</kbd> hoặc <kbd className="font-sans">Ctrl K</kbd> để mở nhanh
            </span>
            <span className="ml-auto">Mẹo: gõ “nghỉ phép”, tên hoặc mã nhân viên</span>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
