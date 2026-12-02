import 'server-only';
import { execute, insertRow, query, queryOne, transaction, updateRow } from '@/lib/db';
import { AppError, ConflictError, NotFoundError } from '@/lib/errors';
import {
  compilePayrollComponents,
  componentAmount,
  compileFormulaSet,
  collectIdentifiers,
  parseFormula,
  PAYROLL_VARIABLE_CODES,
  PAYROLL_VARIABLES,
  toValidationResult,
} from '@/lib/formula';
import type { SelectOption, SessionUser } from '@/types';
import type { PayrollPeriod } from '@/types/payroll';
import type {
  FormulaPreviewResult,
  FormulaValidationResult,
  PayrollFormulaComponent,
  PayrollFormulaVersion,
  PayrollFormulaVersionWithStats,
  PayslipComponentValue,
} from '@/types/payroll-formula';
import type { FormulaComponentInput, FormulaPreviewInput, FormulaValidateInput, FormulaVersionInput } from '@/validations/payroll-formula';
import { applyFormulaSet, getPeriod, loadPayrollContexts } from './payroll.service';

// ============================================================
// Phien ban cong thuc
// ============================================================

const SELECT_VERSION = `
  SELECT v.*, u.full_name AS creator_name,
    (SELECT COUNT(*) FROM payroll_formula_components c WHERE c.version_id = v.id) AS component_count,
    (SELECT COUNT(*) FROM payroll_formula_components c WHERE c.version_id = v.id AND c.is_active = 1) AS active_count,
    (SELECT COUNT(*) FROM payroll_periods pp WHERE pp.formula_version_id = v.id) AS period_count,
    (SELECT COUNT(*) FROM payroll_periods pp WHERE pp.formula_version_id = v.id AND pp.status IN ('approved', 'paid')) AS locked_period_count
  FROM payroll_formula_versions v
  LEFT JOIN users u ON u.id = v.created_by`;

function normalizeVersion(v: PayrollFormulaVersionWithStats): PayrollFormulaVersionWithStats {
  return {
    ...v,
    component_count: Number(v.component_count),
    active_count: Number(v.active_count),
    period_count: Number(v.period_count),
    locked_period_count: Number(v.locked_period_count),
  };
}

export async function listVersions(): Promise<PayrollFormulaVersionWithStats[]> {
  const rows = await query<PayrollFormulaVersionWithStats>(`${SELECT_VERSION} ORDER BY v.effective_from DESC, v.id DESC`);
  return rows.map(normalizeVersion);
}

export async function getVersion(id: number): Promise<PayrollFormulaVersionWithStats> {
  const row = await queryOne<PayrollFormulaVersionWithStats>(`${SELECT_VERSION} WHERE v.id = ?`, [id]);
  if (!row) throw new NotFoundError('Phiên bản công thức');
  return normalizeVersion(row);
}

/** Phien ban da dung cho ky luong da duyet / chi tra thi khong duoc sua: so lieu da phat hanh phai tai lap duoc */
function assertVersionEditable(v: PayrollFormulaVersionWithStats): void {
  if (v.locked_period_count > 0) {
    throw new ConflictError(
      `Phiên bản "${v.name}" đã dùng cho ${v.locked_period_count} kỳ lương đã duyệt / chi trả nên không thể thay đổi. Hãy tạo phiên bản mới.`,
    );
  }
}

export async function createVersion(input: FormulaVersionInput, user: SessionUser): Promise<number> {
  return transaction(async (conn) => {
    const id = await insertRow(
      'payroll_formula_versions',
      { name: input.name, effective_from: input.effective_from, note: input.note, created_by: user.id },
      conn,
    );
    if (input.copy_from_id) {
      const source = await queryOne<{ id: number }>('SELECT id FROM payroll_formula_versions WHERE id = ?', [input.copy_from_id], conn);
      if (!source) throw new NotFoundError('Phiên bản nguồn');
      await execute(
        `INSERT INTO payroll_formula_components (version_id, code, name, kind, formula, is_taxable, is_insurable, sort_order, is_active, description)
         SELECT ?, code, name, kind, formula, is_taxable, is_insurable, sort_order, is_active, description
         FROM payroll_formula_components WHERE version_id = ?`,
        [id, input.copy_from_id],
        conn,
      );
    }
    return id;
  });
}

export async function updateVersion(id: number, input: FormulaVersionInput): Promise<void> {
  const v = await getVersion(id);
  assertVersionEditable(v);
  await updateRow('payroll_formula_versions', id, { name: input.name, effective_from: input.effective_from, note: input.note });
}

export async function deleteVersion(id: number): Promise<void> {
  const v = await getVersion(id);
  assertVersionEditable(v);
  await execute('DELETE FROM payroll_formula_versions WHERE id = ?', [id]);
}

export async function versionOptions(): Promise<SelectOption[]> {
  const rows = await query<PayrollFormulaVersion>('SELECT id, name, effective_from FROM payroll_formula_versions ORDER BY effective_from DESC, id DESC');
  return rows.map((r) => ({ value: String(r.id), label: r.name }));
}

// ============================================================
// Thanh phan
// ============================================================

export async function listComponents(versionId: number): Promise<PayrollFormulaComponent[]> {
  return query<PayrollFormulaComponent>('SELECT * FROM payroll_formula_components WHERE version_id = ? ORDER BY sort_order, id', [versionId]);
}

async function getComponent(id: number): Promise<PayrollFormulaComponent> {
  const row = await queryOne<PayrollFormulaComponent>('SELECT * FROM payroll_formula_components WHERE id = ?', [id]);
  if (!row) throw new NotFoundError('Thành phần lương');
  return row;
}

/**
 * Kiem tra bo thanh phan sau khi thay doi: chi chan luu neu chinh thanh phan dang sua bi loi
 * (cu phap, tham chieu, phu thuoc vong). Loi san co cua thanh phan khac khong chan thao tac nay.
 */
function assertComponentValid(components: Pick<PayrollFormulaComponent, 'code' | 'formula' | 'is_active'>[], code: string): void {
  const compiled = compileFormulaSet(components, PAYROLL_VARIABLE_CODES);
  const self = compiled.components.find((c) => c.code === code);
  if (self?.error) {
    const where = self.error.end > self.error.start ? ` (cột ${self.error.start + 1})` : '';
    throw new AppError(`Công thức chưa hợp lệ: ${self.error.message}${where}`, 422, { formula: [self.error.message] });
  }
  // Ma trung / trung ten bien la loi cap bo nhung gan voi thanh phan nay
  const setError = compiled.setErrors.find((m) => m.includes(`"${code}"`));
  if (setError) throw new AppError(setError, 422, { code: [setError] });
}

function toRow(input: FormulaComponentInput): Record<string, unknown> {
  const earning = input.kind === 'earning';
  return {
    code: input.code,
    name: input.name,
    kind: input.kind,
    formula: input.formula,
    // Co thue / BH chi co y nghia voi khoan thu nhap
    is_taxable: earning ? input.is_taxable : false,
    is_insurable: earning ? input.is_insurable : false,
    sort_order: input.sort_order,
    is_active: input.is_active,
    description: input.description,
  };
}

export async function createComponent(versionId: number, input: FormulaComponentInput): Promise<number> {
  assertVersionEditable(await getVersion(versionId));
  const existing = await listComponents(versionId);
  if (existing.some((c) => c.code === input.code)) {
    throw new ConflictError(`Mã thành phần "${input.code}" đã tồn tại trong phiên bản này`);
  }
  assertComponentValid([...existing, { code: input.code, formula: input.formula, is_active: input.is_active }], input.code);
  return insertRow('payroll_formula_components', { version_id: versionId, ...toRow(input) });
}

export async function updateComponent(id: number, input: FormulaComponentInput): Promise<void> {
  const current = await getComponent(id);
  assertVersionEditable(await getVersion(current.version_id));
  const others = (await listComponents(current.version_id)).filter((c) => c.id !== id);
  if (others.some((c) => c.code === input.code)) {
    throw new ConflictError(`Mã thành phần "${input.code}" đã tồn tại trong phiên bản này`);
  }
  if (current.code !== input.code && others.some((c) => compileReferences(c.formula).has(current.code))) {
    throw new ConflictError(`Không thể đổi mã "${current.code}" vì đang được thành phần khác sử dụng trong công thức`);
  }
  assertComponentValid([...others, { code: input.code, formula: input.formula, is_active: input.is_active }], input.code);
  await updateRow('payroll_formula_components', id, toRow(input));
}

export async function deleteComponent(id: number): Promise<void> {
  const current = await getComponent(id);
  assertVersionEditable(await getVersion(current.version_id));
  const users = (await listComponents(current.version_id)).filter((c) => c.id !== id && compileReferences(c.formula).has(current.code));
  if (users.length) {
    throw new ConflictError(`Không thể xóa "${current.code}" vì đang được dùng trong: ${users.map((u) => u.code).join(', ')}`);
  }
  await execute('DELETE FROM payroll_formula_components WHERE id = ?', [id]);
}

/** Ten duoc tham chieu trong 1 cong thuc; cong thuc loi cu phap thi do theo chuoi (bo ghi chu) cho an toan */
function compileReferences(formula: string): Set<string> {
  try {
    return collectIdentifiers(parseFormula(formula));
  } catch {
    return new Set(formula.replace(/\/\/.*$/gm, '').toUpperCase().match(/[A-Z_][A-Z0-9_]*/g) ?? []);
  }
}

// ============================================================
// Kiem tra & chay thu
// ============================================================

export function validateFormulas(input: FormulaValidateInput): FormulaValidationResult {
  return toValidationResult(compileFormulaSet(input.components, PAYROLL_VARIABLE_CODES));
}

/** Chay thu bo cong thuc cua 1 phien ban cho 1 nhan vien trong 1 ky luong (khong ghi du lieu) */
export async function previewFormulas(input: FormulaPreviewInput): Promise<FormulaPreviewResult> {
  const version = await getVersion(input.version_id);
  const period: PayrollPeriod = await getPeriod(input.period_id);
  const employee = await queryOne<{ id: number; employee_code: string; full_name: string }>(
    'SELECT id, employee_code, full_name FROM employees WHERE id = ? AND deleted_at IS NULL',
    [input.employee_id],
  );
  if (!employee) throw new NotFoundError('Nhân viên');

  const components = (await listComponents(version.id)).filter((c) => c.is_active);
  const compiled = compilePayrollComponents(components);

  const { config, contexts } = await transaction((conn) => loadPayrollContexts(period, conn, employee.id));
  const ctx = contexts[0];
  if (!ctx) throw new AppError(`Nhân viên ${employee.full_name} không thuộc diện tính lương trong kỳ ${period.name} (chưa vào làm hoặc đã nghỉ việc)`, 422);

  // Tinh ca bo (ke ca khi co thanh phan loi) de nguoi dung thay duoc buoc nao sai
  const set = components.length ? { version: { id: version.id, name: version.name }, components, compiled } : null;
  const { base, result, variables, evaluation } = applyFormulaSet(ctx, config, set);

  const byCode = new Map(components.map((c) => [c.code, c]));
  const steps: FormulaPreviewResult['steps'] = [];
  for (const s of evaluation?.steps ?? []) {
    const c = byCode.get(s.code)!;
    steps.push({
      code: c.code,
      name: c.name,
      kind: c.kind,
      formula: c.formula,
      value: s.value,
      amount: s.value === null ? null : componentAmount(c.kind, s.value),
      inputs: s.inputs,
      error: s.error ? { code: c.code, ...s.error } : null,
    });
  }
  // Thanh phan khong vao duoc thu tu tinh (loi cu phap / phu thuoc vong) cung duoc liet ke
  for (const c of compiled.components) {
    if (!c.error) continue;
    const meta = byCode.get(c.code)!;
    steps.push({
      code: c.code,
      name: meta.name,
      kind: meta.kind,
      formula: meta.formula,
      value: null,
      amount: null,
      inputs: {},
      error: { code: c.code, ...c.error },
    });
  }

  return {
    employee: { id: employee.id, code: employee.employee_code, name: employee.full_name },
    period: { id: period.id, code: period.code, name: period.name },
    version: { id: version.id, name: version.name },
    variables: PAYROLL_VARIABLES.map((v) => ({ code: v.code, label: v.label, value: variables[v.code] })),
    steps,
    totals: {
      gross_before: base.gross_income,
      gross_after: result.gross_income,
      net_before: base.net_salary,
      net_after: result.net_salary,
      pit_before: base.personal_income_tax,
      pit_after: result.personal_income_tax,
    },
  };
}

/** Gia tri thanh phan cong thuc da luu tren phieu luong */
export async function listPayslipComponentValues(payslipId: number): Promise<PayslipComponentValue[]> {
  return query<PayslipComponentValue>('SELECT * FROM payslip_component_values WHERE payslip_id = ? ORDER BY sort_order, id', [payslipId]);
}
