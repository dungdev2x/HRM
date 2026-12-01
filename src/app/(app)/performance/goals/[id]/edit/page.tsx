import { redirect } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDate, formatNumber } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { canManageGoalsOf, getGoal, reviewCycleOptions } from '@/services/performance.service';
import { goalFormSections, goalProgressFormSections } from '../../../form-config';
import { assignableEmployeeOptions } from '../../goal-options';

export const metadata = { title: 'Cập nhật mục tiêu' };

export default async function EditGoalPage({ params }: { params: PageParams }) {
  const user = await requirePageAccess('performance');
  const { id } = await params;
  const goal = await findOr404(getGoal(Number(id)));
  const manage = await canManageGoalsOf(user, goal.employee_id);
  const own = user.employee_id !== null && goal.employee_id === user.employee_id;
  if (!manage && !own) redirect('/forbidden');
  const initial = goal as unknown as Record<string, unknown>;

  return (
    <>
      <PageHeader
        title={goal.title}
        description={`${goal.employee_name} · ${goal.cycle_name}`}
        breadcrumbs={[{ label: 'Mục tiêu KPI', href: '/performance/goals' }, { label: manage ? 'Sửa' : 'Cập nhật tiến độ' }]}
      />
      {manage ? (
        <Card>
          <EntityForm
            sections={goalFormSections(await reviewCycleOptions(), await assignableEmployeeOptions(user))}
            initialValues={initial}
            endpoint={`/api/performance-goals/${goal.id}`}
            method="PUT"
            redirectTo="/performance/goals"
            cancelHref="/performance/goals"
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Thông tin mục tiêu">
            <DescriptionList
              items={[
                { label: 'Kỳ đánh giá', value: goal.cycle_name },
                { label: 'Trọng số', value: `${formatNumber(goal.weight)}%` },
                { label: 'Chỉ tiêu', value: `${formatNumber(goal.target_value)}${goal.unit ? ` ${goal.unit}` : ''}` },
                { label: 'Hạn hoàn thành', value: formatDate(goal.due_date) },
                { label: 'Mô tả', value: goal.description, full: true },
              ]}
            />
          </Card>
          <Card title="Cập nhật tiến độ">
            <EntityForm
              sections={goalProgressFormSections()}
              initialValues={initial}
              endpoint={`/api/performance-goals/${goal.id}/progress`}
              method="PUT"
              redirectTo="/performance/goals"
              cancelHref="/performance/goals"
            />
          </Card>
        </div>
      )}
    </>
  );
}
