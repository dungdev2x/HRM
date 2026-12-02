/**
 * Du lieu mau bo sung cho CSDL DA CO du lieu (khong can lam moi):
 *   1. Chay seed database/seeds/095, 096, 097 (cac khoi chi chay khi chua co du lieu)
 *   2. Tinh 4 ky luong gan nhat bang engine that (3 ky da chi tra, ky thang truoc o trang thai da tinh)
 *   3. Tao van ban tu mau hop dong, khoi tao tien trinh duyet cho don dang cho, dong bo diem thuong
 *
 *   npm run db:seed:extras               -> dung .env
 *   npm run db:seed:extras -- .env.tidb  -> dung file moi truong khac
 */
import dotenv from 'dotenv';
dotenv.config({ path: process.argv[2] ?? '.env', override: true, quiet: true });

const { createConnection } = await import('./connection.ts');
const seeds = [(await import('./seeds/095_fill_demo_modules.ts')).default, (await import('./seeds/096_account_personal_demo.ts')).default, (await import('./seeds/097_processes_demo.ts')).default];
const conn = await createConnection();
await conn.beginTransaction();
try {
  for (const seed of seeds) await seed(conn);
  await conn.commit();
  console.log('Seed bo sung: xong');
} catch (e) {
  await conn.rollback();
  await conn.end();
  throw e;
}
await conn.end();

const svc = await import('../src/services/payroll.service.ts');
const { queryOne } = await import('../src/lib/db.ts');
const admin = { id: 1, email: 'admin@hrm.local', full_name: 'Quản trị', role: 'admin', role_name: 'Quản trị hệ thống', employee_id: 1 };
const now = new Date();
for (let k = 4; k >= 1; k--) {
  const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
  const year = d.getFullYear(), month = d.getMonth() + 1;
  const code = `${year}-${String(month).padStart(2, '0')}`;
  let p = await queryOne<{ id: number; status: string }>('SELECT id, status FROM payroll_periods WHERE code = ?', [code]);
  const pay = new Date(year, month, 5);
  const id = p?.id ?? (await svc.createPeriod({ year, month, payment_date: `${pay.getFullYear()}-${String(pay.getMonth() + 1).padStart(2, '0')}-05`, note: null } as never));
  const st = p?.status ?? 'draft';
  if (st === 'draft' || st === 'calculated') console.log(code, await svc.calculatePeriod(id));
  if (k > 1 && (st === 'draft' || st === 'calculated')) { await svc.approvePeriod(id, admin as never); await svc.payPeriod(id, admin as never); console.log(code, 'paid'); }
}
const doc = await import('../src/services/document.service.ts');
const { query, execute } = await import('../src/lib/db.ts');
const has = await queryOne<{ n: number }>('SELECT COUNT(*) n FROM generated_documents');
if (!has?.n) {
  const tpl = await query<{ id: number; code: string }>('SELECT id, code FROM document_templates WHERE is_active = 1');
  const t = (c: string) => tpl.find((x) => x.code === c)?.id;
  const cons = await query<{ id: number; employee_id: number }>("SELECT c.id, c.employee_id FROM contracts c ORDER BY (c.employee_id IN (SELECT employee_id FROM users WHERE employee_id IS NOT NULL)) DESC, c.id LIMIT 6");
  const plan: [number | undefined, number, number | null, string][] = [
    [t('HDLD_XDTH'), cons[0]?.employee_id, cons[0]?.id ?? null, 'signed'],
    [t('HDLD_XDTH'), cons[1]?.employee_id, cons[1]?.id ?? null, 'pending_signature'],
    [t('HD_THUVIEC'), cons[5]?.employee_id, cons[5]?.id ?? null, 'draft'],
    [t('QD_TANGLUONG'), cons[2]?.employee_id, null, 'draft'],
    [t('QD_TANGLUONG'), cons[3]?.employee_id, null, 'cancelled'],
  ];
  for (const [tid, eid, cid, status] of plan) {
    if (!tid || !eid) continue;
    const id = await doc.createDocument({ template_id: tid, employee_id: eid, contract_id: cid } as never, admin as never);
    if (status !== 'draft') await doc.sendForSignature(id);
    if (status === 'signed') await execute("UPDATE generated_documents SET status='signed', signed_at = NOW() - INTERVAL 3 DAY, signer_name = (SELECT full_name FROM employees WHERE id = ?), signer_ip = '113.190.20.15', document_hash = SHA2(rendered_html, 256) WHERE id = ?", [eid, id]);
    if (status === 'cancelled') await doc.cancelDocument(id);
    console.log('doc', id, status);
  }
}
const huy = await queryOne<{ id: number; cid: number | null }>("SELECT e.id, (SELECT c.id FROM contracts c WHERE c.employee_id = e.id ORDER BY c.id DESC LIMIT 1) cid FROM employees e WHERE e.employee_code = 'NV0007'");
const tplHd = await queryOne<{ id: number }>("SELECT id FROM document_templates WHERE code = 'HDLD_XDTH'");
if (huy && tplHd && !(await queryOne('SELECT id FROM generated_documents WHERE employee_id = ?', [huy.id]))) {
  const id = await doc.createDocument({ template_id: tplHd.id, employee_id: huy.id, contract_id: huy.cid } as never, admin as never);
  await doc.sendForSignature(id);
  console.log('doc huy', id);
}
const eng = await import('../src/services/approval-engine.service.ts');
console.log('approvals backfilled', await eng.backfillPendingApprovals());
const pts = await import('../src/services/points.service.ts');
const f = new Date(now.getFullYear(), now.getMonth() - 4, 1);
console.log('points', await pts.syncAutomaticPoints(`${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-01`));
process.exit(0);
