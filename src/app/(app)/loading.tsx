/** Khung xuong hien ngay khi chuyen trang trong ung dung (giu nguyen sidebar / topbar) */
export default function AppLoading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Đang tải">
      <div className="space-y-2">
        <div className="h-7 w-56 rounded-md bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded-md bg-slate-100" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
      <div className="h-72 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}
