import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 text-center">
      <p className="text-6xl font-bold text-slate-300">404</p>
      <h1 className="text-lg font-semibold text-slate-800">Không tìm thấy trang</h1>
      <Link href="/" className="text-sm text-brand-600 hover:underline">
        Về trang chủ
      </Link>
    </main>
  );
}
