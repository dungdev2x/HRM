import { LIST_OPERATORS, optionsOf, type ConditionFieldDef, type ConditionFieldType, type OptionCatalog } from './fields';
import {
  COMBINATOR_LABELS,
  OPERATOR_LABELS,
  type ApprovalFacts,
  type ConditionNodeData,
  type ConditionRule,
  type RuleValue,
} from './types';

/**
 * ============================================================
 * XET DIEU KIEN
 * ============================================================
 *
 * evaluateRule(rule, facts, type):
 *   1. Lay gia tri thuc te `actual = facts[rule.field]`.
 *   2. Neu don khong co du lieu cho truong (null / undefined):
 *        - '≠' va 'không thuộc'  -> DUNG  (gia tri rong chac chan khac moi gia tri cu the)
 *        - moi toan tu khac       -> SAI   (khong du can cu de khang dinh)
 *   3. Chuan hoa ca 2 ve theo kieu truong:
 *        number/money -> so; boolean -> true/false; enum -> chuoi (id); text -> chuoi thuong, bo khoang trang dau/cuoi.
 *   4. So sanh theo toan tu.
 *
 * evaluateCondition(node, facts):
 *   AND: moi luat deu dung; OR: it nhat 1 luat dung. Khong co luat -> SAI (tranh nhanh "Có" vo dieu kien).
 */

type Scalar = string | number | boolean;

/** Chuan hoa 1 gia tri ve dang so sanh duoc theo kieu truong; null neu khong hop le */
export function normalizeValue(value: unknown, type: ConditionFieldType): Scalar | null {
  if (value === null || value === undefined || value === '') return null;
  switch (type) {
    case 'number':
    case 'money': {
      const n = typeof value === 'number' ? value : Number(String(value).replace(/[\s,_]/g, ''));
      return Number.isFinite(n) ? n : null;
    }
    case 'boolean':
      if (typeof value === 'boolean') return value;
      if (value === 1 || value === '1' || value === 'true') return true;
      if (value === 0 || value === '0' || value === 'false') return false;
      return null;
    case 'enum':
      return String(value);
    case 'text':
      return String(value).trim().toLowerCase();
  }
}

/** Danh sach gia tri cua luat (cho 'in' / 'not_in'); chap nhan mang hoac chuoi "a, b, c" */
export function ruleValueList(value: RuleValue, type: ConditionFieldType): Scalar[] {
  const raw: unknown[] = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : value === null ? [] : [value];
  return raw.map((v) => normalizeValue(typeof v === 'string' ? v.trim() : v, type)).filter((v): v is Scalar => v !== null);
}

export function evaluateRule(rule: ConditionRule, facts: ApprovalFacts, type: ConditionFieldType): boolean {
  const actual = normalizeValue(facts[rule.field], type);
  if (actual === null) return rule.operator === 'neq' || rule.operator === 'not_in';

  if (LIST_OPERATORS.has(rule.operator)) {
    const list = ruleValueList(rule.value, type);
    const found = list.some((v) => v === actual);
    return rule.operator === 'in' ? found : !found;
  }

  const expected = normalizeValue(Array.isArray(rule.value) ? rule.value[0] : rule.value, type);
  if (expected === null) return rule.operator === 'neq';

  switch (rule.operator) {
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'gt':
      return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case 'gte':
      return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case 'lt':
      return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case 'lte':
      return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
    case 'contains':
      return String(actual).includes(String(expected));
    default:
      return false;
  }
}

/**
 * Xet 1 nut dieu kien. `fieldType` tra ve kieu cua truong; truong khong con trong bo dang ky
 * (vd luong cu tham chieu truong da bo) duoc coi nhu khong co du lieu.
 */
export function evaluateCondition(
  data: ConditionNodeData,
  facts: ApprovalFacts,
  fieldType: (key: string) => ConditionFieldType | undefined,
): boolean {
  if (data.rules.length === 0) return false;
  const results = data.rules.map((r) => {
    const type = fieldType(r.field);
    return type ? evaluateRule(r, facts, type) : r.operator === 'neq' || r.operator === 'not_in';
  });
  return data.combinator === 'or' ? results.some(Boolean) : results.every(Boolean);
}

// ------------------------------------------------------------------
// Mo ta bang loi (hien tren nut & dong thoi gian)
// ------------------------------------------------------------------

const numberFormat = new Intl.NumberFormat('vi-VN');

export function formatRuleValue(value: RuleValue, field: ConditionFieldDef | undefined, catalog: OptionCatalog = {}): string {
  if (!field) return Array.isArray(value) ? value.join(', ') : String(value ?? '');
  const labelOf = (v: string | number | boolean): string => {
    if (field.type === 'boolean') return normalizeValue(v, 'boolean') ? 'Có' : 'Không';
    if (field.type === 'enum') return optionsOf(field, catalog).find((o) => o.value === String(v))?.label ?? String(v);
    if (field.type === 'number' || field.type === 'money') {
      const n = normalizeValue(v, 'number');
      return n === null ? String(v) : `${numberFormat.format(n as number)}${field.unit ? ` ${field.unit}` : ''}`;
    }
    return `“${String(v)}”`;
  };
  if (Array.isArray(value)) return value.map(labelOf).join(', ');
  if (value === null || value === '') return '…';
  return labelOf(value);
}

export function describeRule(rule: ConditionRule, field: ConditionFieldDef | undefined, catalog: OptionCatalog = {}): string {
  const label = field?.label ?? rule.field;
  const value = formatRuleValue(rule.value, field, catalog);
  return `${label} ${OPERATOR_LABELS[rule.operator]} ${LIST_OPERATORS.has(rule.operator) ? `{${value}}` : value}`;
}

export function describeCondition(
  data: ConditionNodeData,
  findFieldDef: (key: string) => ConditionFieldDef | undefined,
  catalog: OptionCatalog = {},
): string {
  if (data.rules.length === 0) return 'Chưa có luật';
  return data.rules.map((r) => describeRule(r, findFieldDef(r.field), catalog)).join(` ${COMBINATOR_LABELS[data.combinator]} `);
}
