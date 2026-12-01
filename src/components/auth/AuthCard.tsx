import type { ReactNode } from 'react';
import { ThemeModeToggle } from '@/components/providers/ThemeModeToggle';
import { getAppearance } from '@/services/appearance.service';

const FEATURES: { icon: string; title: string; text: string }[] = [
  { icon: '🕘', title: 'Chấm công & nghỉ phép', text: 'Chấm công trên web, lịch ca kéo-thả, đơn nghỉ và tăng ca duyệt nhiều cấp' },
  { icon: '💰', title: 'Lương tự động', text: 'Bảo hiểm, thuế TNCN, phụ cấp, thưởng — phiếu lương PDF gửi tận email' },
  { icon: '📊', title: 'Báo cáo tức thì', text: 'Bảng điều khiển theo vai trò, xuất Excel / PDF, báo cáo tự tạo' },
  { icon: '💬', title: 'Gắn kết đội ngũ', text: 'Bảng tin, ghi nhận đồng nghiệp, khảo sát eNPS, điểm thưởng đổi quà' },
];

/**
 * Khung trang xac thuc (dang nhap, quen / dat lai mat khau, thiet lap 2FA).
 * Bo cuc chia doi: ben trai la bang thuong hieu (theo mau chu dao), ben phai la form.
 * Dung luoi + min-h-dvh de luon can giua, ke ca tren dien thoai co thanh dia chi co gian.
 */
export async function AuthCard({
  title,
  subtitle,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const { app_name } = await getAppearance();
  const year = new Date().getFullYear();

  return (
    <main className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      {/* Bang thuong hieu */}
      <section
        aria-hidden="true"
        className="relative hidden overflow-hidden bg-brand-600 text-white lg:flex lg:flex-col lg:justify-between lg:p-12"
        style={{
          // Che do toi doi --color-white thanh mau nen; giu trang that trong bang thuong hieu
          ['--color-white' as string]: '#fff',
          backgroundImage:
            'radial-gradient(circle at 15% 20%, rgb(255 255 255 / 0.16), transparent 40%), radial-gradient(circle at 85% 85%, rgb(0 0 0 / 0.22), transparent 45%), linear-gradient(135deg, var(--brand-base), var(--brand-strong))',
        }}
      >
        {/* Luoi cham trang tri */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: 'radial-gradient(rgb(255 255 255) 1px, transparent 1px)', backgroundSize: '22px 22px' }}
        />
        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-base font-bold ring-1 ring-white/30 backdrop-blur">
            HR
          </span>
          <span className="text-lg font-semibold">{app_name}</span>
        </div>

        <div className="relative max-w-lg">
          <h2 className="text-4xl leading-tight font-semibold">Quản lý nhân sự toàn diện, trong một nơi.</h2>
          <p className="mt-4 text-base text-white/80">
            Từ chấm công, nghỉ phép, tính lương đến tuyển dụng, đánh giá và gắn kết đội ngũ.
          </p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <li key={f.title} className="rounded-xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-sm">
                <span className="text-2xl">{f.icon}</span>
                <p className="mt-2 font-medium">{f.title}</p>
                <p className="mt-1 text-sm text-white/75">{f.text}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-sm text-white/60">© {year} {app_name}</p>
      </section>

      {/* Khu vuc form */}
      <section className="relative grid place-items-center bg-slate-50 px-4 py-16 sm:px-8 lg:bg-white">
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
          <ThemeModeToggle />
        </div>
        <div className={`w-full ${wide ? 'max-w-lg' : 'max-w-sm'}`}>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-base font-bold text-white">HR</span>
            <span className="text-lg font-semibold text-slate-900">{app_name}</span>
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </main>
  );
}
