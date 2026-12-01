import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Mất kết nối' };

/** Trang hien thi khi mat mang (service worker luu san de dung offline) */
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="card max-w-sm p-8 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 text-xl font-bold text-white">HR</div>
        <h1 className="text-lg font-semibold text-slate-900">Bạn đang ngoại tuyến</h1>
        <p className="mt-2 text-sm text-slate-600">
          Không kết nối được máy chủ. Hãy kiểm tra Wi-Fi hoặc dữ liệu di động, sau đó thử lại.
        </p>
        <a href="/" className="mt-6 inline-block rounded-md bg-brand-600 px-5 py-2 text-sm font-medium text-white hover:bg-brand-700">
          Thử lại
        </a>
      </div>
    </main>
  );
}
