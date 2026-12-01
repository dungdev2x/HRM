import { LinkButton } from '@/components/ui/Button';

export default function ForbiddenPage() {
  return (
    <div className="card mx-auto mt-16 max-w-lg p-10 text-center">
      <p className="text-5xl font-bold text-slate-300">403</p>
      <h1 className="mt-3 text-lg font-semibold text-slate-800">Bạn không có quyền truy cập trang này</h1>
      <p className="mt-1 text-sm text-slate-500">Liên hệ quản trị viên nếu bạn cần được cấp quyền.</p>
      <LinkButton href="/" className="mt-6">
        Về trang chủ
      </LinkButton>
    </div>
  );
}
