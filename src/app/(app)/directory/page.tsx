import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { FilterBar } from '@/components/ui/FilterBar';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { spNumber, type PageSearchParams } from '@/lib/page';
import { firstLetterOfGivenName, listDirectory } from '@/services/directory.service';
import { departmentOptions, positionOptions } from '@/services/lookup.service';
import { DirectoryGrid } from './DirectoryGrid';

export const metadata = { title: 'Danh bạ nhân viên' };

const LETTERS = 'ABCDEGHIKLMNOPQRSTUVXY'.split('');

export default async function DirectoryPage({ searchParams }: { searchParams: PageSearchParams }) {
  await requirePageAccess('directory');
  const sp = await searchParams;
  const letter = sp.letter && /^[A-Z]$/.test(sp.letter) ? sp.letter : undefined;
  const [all, entries, departments, positions] = await Promise.all([
    listDirectory({ search: sp.search, department_id: spNumber(sp.department_id), position_id: spNumber(sp.position_id) }),
    listDirectory({ search: sp.search, department_id: spNumber(sp.department_id), position_id: spNumber(sp.position_id), letter }),
    departmentOptions(),
    positionOptions(),
  ]);
  const available = new Set(all.map((e) => firstLetterOfGivenName(e.full_name)));
  const letterHref = (l?: string): string => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== 'letter') q.set(k, v);
    if (l) q.set('letter', l);
    const s = q.toString();
    return s ? `/directory?${s}` : '/directory';
  };

  return (
    <>
      <PageHeader title="Danh bạ nhân viên" description={`${all.length} người đang làm việc · chỉ hiển thị thông tin liên hệ công việc`} />
      <Card flush className="mb-6">
        <FilterBar
          basePath="/directory"
          values={sp}
          hidden={letter ? { letter } : {}}
          fields={[
            { name: 'search', label: 'Tìm kiếm', type: 'search', placeholder: 'Tên, mã NV, email, số điện thoại, chức vụ...' },
            { name: 'department_id', label: 'Phòng ban', type: 'select', options: departments },
            { name: 'position_id', label: 'Chức vụ', type: 'select', options: positions },
          ]}
        />
        <nav className="flex flex-wrap items-center gap-1 px-5 py-3 text-sm" aria-label="Lọc theo chữ cái đầu của tên" data-tour="directory-letters">
          <Link href={letterHref()} className={`rounded px-2 py-0.5 ${!letter ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            Tất cả
          </Link>
          {LETTERS.map((l) =>
            available.has(l) ? (
              <Link
                key={l}
                href={letterHref(l)}
                className={`w-7 rounded py-0.5 text-center ${letter === l ? 'bg-brand-600 text-white' : 'text-slate-700 hover:bg-slate-100'}`}
              >
                {l}
              </Link>
            ) : (
              <span key={l} className="w-7 py-0.5 text-center text-slate-300">
                {l}
              </span>
            ),
          )}
        </nav>
      </Card>
      <DirectoryGrid entries={entries} />
    </>
  );
}
