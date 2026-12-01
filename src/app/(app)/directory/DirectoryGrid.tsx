'use client';

import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { useState } from 'react';
import { apiRequest } from '@/lib/client-api';
import { formatDate } from '@/lib/format';
import type { DirectoryEntry } from '@/types/selfservice';

interface DirectoryProfile extends DirectoryEntry {
  direct_reports: { id: number; full_name: string; position_name: string | null }[];
}

const AVATAR_TONES = ['bg-blue-100 text-blue-700', 'bg-emerald-100 text-emerald-700', 'bg-amber-100 text-amber-800', 'bg-violet-100 text-violet-700', 'bg-rose-100 text-rose-700'];

function Avatar({ name, url, size = 'md' }: { name: string; url: string | null; size?: 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'h-16 w-16 text-2xl' : 'h-12 w-12 text-lg';
  const given = name.trim().split(/\s+/).pop() ?? name;
  const tone = AVATAR_TONES[name.length % AVATAR_TONES.length];
  if (url && /\.(png|jpe?g|webp)$/i.test(url)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" className={`${cls} shrink-0 rounded-full object-cover`} />;
  }
  return <span className={`${cls} ${tone} flex shrink-0 items-center justify-center rounded-full font-semibold`}>{given.charAt(0).toUpperCase()}</span>;
}

/** Luoi the danh ba; bam vao the de xem thong tin cong viec + cap duoi truc tiep */
export function DirectoryGrid({ entries }: { entries: DirectoryEntry[] }) {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<DirectoryProfile | null>(null);
  const [loading, setLoading] = useState(false);

  async function show(id: number): Promise<void> {
    setOpen(true);
    setLoading(true);
    const res = await apiRequest<DirectoryProfile>(`/api/directory/${id}`);
    setLoading(false);
    setProfile(res.success ? res.data : null);
  }

  if (entries.length === 0) {
    return <p className="card p-10 text-center text-sm text-slate-400">Không tìm thấy nhân viên phù hợp</p>;
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4" data-tour="directory-grid">
        {entries.map((e) => (
          <li key={e.id} className="card flex flex-col p-4 transition-shadow hover:shadow-md">
            <button type="button" onClick={() => show(e.id)} className="flex items-start gap-3 text-left">
              <Avatar name={e.full_name} url={e.avatar_url} />
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-900">{e.full_name}</span>
                <span className="block truncate text-sm text-slate-600">{e.position_name ?? 'Chưa có chức vụ'}</span>
                <span className="block truncate text-xs text-slate-400">{e.department_name ?? 'Chưa phân phòng'}</span>
              </span>
            </button>
            <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
              {e.email ? (
                <a href={`mailto:${e.email}`} className="block truncate text-brand-700 hover:underline">
                  ✉ {e.email}
                </a>
              ) : (
                <span className="block text-slate-300">✉ —</span>
              )}
              {e.phone ? (
                <a href={`tel:${e.phone}`} className="block text-slate-700 hover:text-brand-700">
                  ☎ {e.phone}
                </a>
              ) : (
                <span className="block text-slate-300">☎ —</span>
              )}
              {e.manager_name && <span className="block truncate text-xs text-slate-500">Quản lý: {e.manager_name}</span>}
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={open} onClose={() => setOpen(false)} className="relative z-50">
        <DialogBackdrop transition className="fixed inset-0 bg-slate-900/40 transition-opacity data-closed:opacity-0" />
        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <DialogPanel transition className="w-full max-w-md rounded-xl bg-white shadow-xl transition data-closed:scale-95 data-closed:opacity-0">
              {loading || !profile ? (
                <p className="p-10 text-center text-sm text-slate-400">{loading ? 'Đang tải...' : 'Không tải được thông tin'}</p>
              ) : (
                <div className="p-6">
                  <div className="flex items-center gap-4">
                    <Avatar name={profile.full_name} url={profile.avatar_url} size="lg" />
                    <div className="min-w-0">
                      <DialogTitle className="text-lg font-semibold text-slate-900">{profile.full_name}</DialogTitle>
                      <p className="text-sm text-slate-600">{profile.position_name ?? 'Chưa có chức vụ'}</p>
                      <p className="text-xs text-slate-400">
                        {profile.employee_code} · {profile.department_name ?? 'Chưa phân phòng'}
                      </p>
                    </div>
                  </div>
                  <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Email</dt>
                      <dd className="truncate">{profile.email ? <a className="text-brand-700 hover:underline" href={`mailto:${profile.email}`}>{profile.email}</a> : '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Điện thoại</dt>
                      <dd>{profile.phone ? <a className="text-brand-700 hover:underline" href={`tel:${profile.phone}`}>{profile.phone}</a> : '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Quản lý trực tiếp</dt>
                      <dd>{profile.manager_name ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Ngày vào làm</dt>
                      <dd>{formatDate(profile.hire_date)}</dd>
                    </div>
                  </dl>
                  <div className="mt-5">
                    <p className="mb-2 text-xs font-medium text-slate-500">Cấp dưới trực tiếp ({profile.direct_reports.length})</p>
                    {profile.direct_reports.length === 0 ? (
                      <p className="text-sm text-slate-400">Không có</p>
                    ) : (
                      <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">
                        {profile.direct_reports.map((r) => (
                          <li key={r.id}>
                            <button type="button" onClick={() => show(r.id)} className="text-left text-slate-700 hover:text-brand-700">
                              {r.full_name} <span className="text-xs text-slate-400">{r.position_name}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div className="mt-6 text-right">
                    <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-slate-300 px-4 py-1.5 text-sm text-slate-600 hover:bg-slate-50">
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </DialogPanel>
          </div>
        </div>
      </Dialog>
    </>
  );
}
