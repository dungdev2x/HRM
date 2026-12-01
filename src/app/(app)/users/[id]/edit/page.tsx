import { ActionButton } from '@/components/ui/ActionButton';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EntityForm } from '@/components/ui/EntityForm';
import { DescriptionList } from '@/components/ui/misc';
import { PageHeader } from '@/components/ui/PageHeader';
import { requirePageAccess } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { findOr404, type PageParams } from '@/lib/page';
import { employeeOptions } from '@/services/lookup.service';
import { roleOptions } from '@/services/role.service';
import { getUserSecurityInfo, passwordPolicyHint } from '@/services/security.service';
import { getUser } from '@/services/user.service';
import { userFormSections } from '../../form-config';

export const metadata = { title: 'Sửa người dùng' };

export default async function EditUserPage({ params }: { params: PageParams }) {
  const me = await requirePageAccess('users', 'manage');
  const { id } = await params;
  const [user, employees, roles, security, hint] = await Promise.all([
    findOr404(getUser(Number(id))),
    employeeOptions({ includeInactive: true }),
    roleOptions(),
    getUserSecurityInfo(Number(id)),
    passwordPolicyHint(),
  ]);
  const sections = userFormSections(employees, roles, true).map((s) => ({
    ...s,
    fields: s.fields.map((f) => (f.name === 'password' ? { ...f, helpText: `Để trống nếu không đổi. ${hint}` } : f)),
  }));
  const endpoint = `/api/users/${user.id}/security`;

  return (
    <>
      <PageHeader title={`Sửa người dùng: ${user.email}`} breadcrumbs={[{ label: 'Người dùng', href: '/users' }, { label: 'Sửa' }]} />
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <EntityForm
            sections={sections}
            initialValues={{ ...user, password: '' }}
            endpoint={`/api/users/${id}`}
            method="PUT"
            redirectTo="/users"
            cancelHref="/users"
          />
        </Card>
        <Card title="Bảo mật đăng nhập">
          <div data-tour="user-security">
            <DescriptionList
              columns={2}
              items={[
                {
                  label: 'Xác thực 2 bước',
                  value: security.two_factor_enabled ? <Badge tone="green">Đang bật</Badge> : <Badge tone="gray">Chưa bật</Badge>,
                },
                {
                  label: 'Trạng thái đăng nhập',
                  value: security.is_locked ? (
                    <Badge tone="red">Tạm khóa đến {formatDateTime(security.locked_until)}</Badge>
                  ) : (
                    <Badge tone="green">Bình thường</Badge>
                  ),
                },
                { label: 'Đăng nhập gần nhất', value: formatDateTime(security.last_login_at) },
                { label: 'Đổi mật khẩu lần cuối', value: formatDateTime(security.password_changed_at) },
              ]}
            />
            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4">
              {security.is_locked && (
                <ActionButton endpoint={endpoint} body={{ action: 'unlock' }} variant="success" confirmMessage="Mở khóa đăng nhập cho người dùng này?">
                  Mở khóa
                </ActionButton>
              )}
              {user.id !== me.id && (
                <ActionButton endpoint={endpoint} body={{ action: 'logout_all' }} confirmMessage="Đăng xuất người dùng này khỏi mọi thiết bị?">
                  Đăng xuất mọi thiết bị
                </ActionButton>
              )}
              {security.two_factor_enabled && user.id !== me.id && (
                <ActionButton
                  endpoint={endpoint}
                  body={{ action: 'reset_2fa' }}
                  variant="danger"
                  confirmMessage="Tắt xác thực 2 bước của người dùng này (khi họ mất điện thoại)?"
                >
                  Đặt lại 2FA
                </ActionButton>
              )}
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
