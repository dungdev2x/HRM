import { TabNav } from '@/components/ui/misc';

export type PolicyTab = 'config' | 'simulate' | 'rollover';

/** Thanh tab cua nhom trang Chinh sach phep nam */
export function PolicyTabs({ active, query = '' }: { active: PolicyTab; query?: string }) {
  const q = query ? `?${query}` : '';
  return (
    <TabNav
      tabs={[
        { href: `/leave/policy${q}`, label: 'Cấu hình chính sách', active: active === 'config' },
        { href: `/leave/policy/simulate${q}`, label: 'Mô phỏng theo nhân viên', active: active === 'simulate' },
        { href: `/leave/policy/rollover${q}`, label: 'Kết chuyển cuối năm', active: active === 'rollover' },
      ]}
    />
  );
}
