import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { HelpTourList } from './HelpTourList';

export const metadata = { title: 'Trợ giúp' };

export default async function HelpPage() {
  const user = await requirePageAccess();
  return (
    <>
      <PageHeader
        title="Trợ giúp & hướng dẫn sử dụng"
        description={`Các hướng dẫn dưới đây được chọn theo quyền của vai trò ${user.role_name}. Mỗi hướng dẫn tự đưa bạn qua từng màn hình và giải thích luồng công việc chính.`}
      />
      <HelpTourList />
      <div className="card mt-6 p-5 text-sm text-slate-600">
        <p className="font-medium text-slate-800">Mẹo</p>
        <ul className="mt-2 list-inside list-disc space-y-1">
          <li>Trong khi xem hướng dẫn: phím → để sang bước tiếp, ← để quay lại, Esc để thoát.</li>
          <li>Khi bạn được giao vai trò mới, hệ thống sẽ gợi ý lại các hướng dẫn phù hợp với vai trò đó.</li>
          <li>Mở lại hướng dẫn bất cứ lúc nào bằng biểu tượng dấu hỏi trên thanh trên cùng.</li>
        </ul>
      </div>
    </>
  );
}
