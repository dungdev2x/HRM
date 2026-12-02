import type { CSSProperties, ReactNode } from 'react';
import { ThemeModeToggle } from '@/components/providers/ThemeModeToggle';
import { getAppearance } from '@/services/appearance.service';

const HIGHLIGHTS: string[] = [
  'Chấm công trực tuyến, quản lý ca làm việc và phê duyệt nghỉ phép đa cấp',
  'Tính lương tự động, tuân thủ quy định BHXH và thuế TNCN hiện hành',
  'Báo cáo phân tích theo thời gian thực, kết xuất Excel và PDF',
];

/** Trong bang thuong hieu luon la nen mau dam -> giu "white" la trang that ca o che do toi */
const PANEL_VARS = { '--color-white': '#fff' } as CSSProperties;

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
      <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
    </svg>
  );
}

function LogoMark({ className = '' }: { className?: string }) {
  return (
    <span className={`flex h-10 w-10 items-center justify-center rounded-xl text-sm font-bold tracking-tight ${className}`}>
      HR
    </span>
  );
}

/** Minh hoa san pham (trang tri): vai the giao dien noi tren nen thuong hieu */
function ProductPreview() {
  const bars = [62, 78, 70, 88, 95, 84, 91];
  const days = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  return (
    <div className="relative mx-auto h-[270px] w-full max-w-[460px]" aria-hidden="true">
      {/* The chinh: bieu do cot */}
      <div className="absolute top-6 right-0 left-8 rounded-2xl bg-white/12 p-5 ring-1 ring-white/25 backdrop-blur-md">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-white/70">Tỷ lệ chuyên cần tháng này</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-white">96,4%</p>
          </div>
          <span className="rounded-full bg-[#34d399]/20 px-2 py-0.5 text-xs font-medium text-[#d1fae5] ring-1 ring-[#6ee7b7]/40">+3,1%</span>
        </div>
        <div className="mt-5 flex h-24 items-end gap-2.5">
          {bars.map((h, i) => (
            <div key={days[i]} className="flex flex-1 flex-col items-center gap-1.5">
              <div className={`w-full rounded-md ${i === 4 ? 'bg-white' : 'bg-white/35'}`} style={{ height: `${Math.round(h * 0.72)}px` }} />
              <span className="text-[10px] text-white/60">{days[i]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* The noi: cham cong */}
      <div className="absolute bottom-2 left-0 w-60 rounded-2xl bg-[#ffffff] p-4 shadow-2xl shadow-black/25">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#fcd34d] to-[#fb7185] text-sm font-semibold text-[#ffffff]">NA</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[#161a24]">Nguyễn Văn An</p>
            <p className="flex items-center gap-1.5 text-xs text-[#6b7286]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#10b981]" />
              Đã chấm công vào · 08:02
            </p>
          </div>
        </div>
      </div>

      {/* The noi: thong bao */}
      <div className="absolute top-0 right-4 flex items-center gap-2 rounded-xl bg-[#ffffff] px-3 py-2 shadow-xl shadow-black/20">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#ecfdf5] text-[#059669]">
          <CheckIcon />
        </span>
        <span className="text-xs font-medium text-[#252a37]">Đơn nghỉ phép đã được phê duyệt</span>
      </div>
    </div>
  );
}

/**
 * Khung trang xac thuc (dang nhap, quen / dat lai mat khau, thiet lap 2FA).
 * Man hinh lon: bang thuong hieu (minh hoa san pham) + khu form; man hinh nho: chi form.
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
    <main className="grid min-h-dvh bg-white lg:grid-cols-2">
      {/* ===== Bang thuong hieu ===== */}
      <section
        className="relative hidden overflow-hidden text-white lg:flex lg:flex-col"
        style={{
          ...PANEL_VARS,
          backgroundImage: 'linear-gradient(150deg, var(--brand-base) 0%, var(--brand-strong) 55%, color-mix(in srgb, var(--brand-strong) 70%, #000) 100%)',
        }}
      >
        {/* Quang sang + luoi cham trang tri */}
        <div className="pointer-events-none absolute -top-32 -left-24 h-96 w-96 rounded-full bg-white/20 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 -bottom-40 h-[28rem] w-[28rem] rounded-full bg-fuchsia-400/25 blur-3xl" aria-hidden="true" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.09]"
          style={{
            backgroundImage: 'linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
          }}
          aria-hidden="true"
        />

        <div className="relative flex items-center gap-3 px-10 pt-10 xl:px-14">
          <LogoMark className="bg-white/15 text-white ring-1 ring-white/30 backdrop-blur" />
          <span className="text-lg font-semibold">{app_name}</span>
        </div>

        <div className="relative flex flex-1 items-center px-10 py-6 xl:px-14">
          <div className="mx-auto w-full max-w-xl">
            <h2 className="text-4xl leading-[1.15] font-semibold tracking-tight xl:text-[2.75rem]">
              Nền tảng quản trị
              <br />
              <span className="text-white/75">nhân sự toàn diện.</span>
            </h2>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-white/75">
              Số hóa toàn bộ quy trình nhân sự trên một hệ thống thống nhất và bảo mật, từ tuyển dụng, chấm công, tính lương đến đánh giá hiệu suất.
            </p>
            <ul className="mt-6 space-y-3">
              {HIGHLIGHTS.map((h) => (
                <li key={h} className="flex items-start gap-3 text-[15px] text-white/85">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/30">
                    <CheckIcon />
                  </span>
                  {h}
                </li>
              ))}
            </ul>
            <div className="mt-10">
              <ProductPreview />
            </div>
          </div>
        </div>

        <div className="relative flex items-center justify-between px-10 pb-8 text-xs text-white/60 xl:px-14">
          <span>
            © {year} {app_name}
          </span>
          <span className="flex items-center gap-1.5">
            <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
              <path fillRule="evenodd" d="M10 1.9 3.5 4.5v4.9c0 4.1 2.8 7.6 6.5 8.7 3.7-1.1 6.5-4.6 6.5-8.7V4.5L10 1.9Z" clipRule="evenodd" />
            </svg>
            Bảo mật với xác thực hai lớp (2FA)
          </span>
        </div>
      </section>

      {/* ===== Khu vuc form ===== */}
      <section className="relative grid place-items-center overflow-hidden px-5 py-20 sm:px-10">
        {/* Quang mau nhe sau form */}
        <div
          className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[36rem] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(closest-side, color-mix(in srgb, var(--brand-base) 22%, transparent), transparent)' }}
          aria-hidden="true"
        />
        <div className="absolute top-5 right-5 sm:top-6 sm:right-6">
          <ThemeModeToggle />
        </div>

        <div className={`relative w-full ${wide ? 'max-w-lg' : 'max-w-[400px]'}`}>
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <LogoMark className="bg-brand-600 text-white" />
            <span className="text-lg font-semibold text-slate-900">{app_name}</span>
          </div>
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-slate-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </div>

        <p className="absolute bottom-6 text-xs text-slate-400 lg:hidden">
          © {year} {app_name}
        </p>
      </section>
    </main>
  );
}
