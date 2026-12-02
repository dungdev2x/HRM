/**
 * Engine cong thuc: bien dich va tinh mot BO thanh phan (vd tat ca thanh phan cua 1 phien ban).
 *
 *   compileFormulaSet()   phan tich tung cong thuc -> AST, phan loai tham chieu (bien co san /
 *                         thanh phan khac / khong ton tai), kiem tra ma trung, sap xep topo, phat hien
 *                         phu thuoc vong.
 *   evaluateFormulaSet()  tinh lan luot theo thu tu topo; gia tri cua thanh phan truoc duoc dung lam
 *                         bien cho thanh phan sau.
 *
 * Module nay thuan (khong truy cap DB / server) nen dung duoc ca o trinh duyet (kiem tra truc tiep khi go)
 * lan o may chu (tinh luong) va trong unit test.
 */
import type { FormulaNode } from './ast';
import { FormulaError, toErrorInfo, type FormulaErrorInfo } from './errors';
import { evaluate } from './evaluator';
import { FUNCTION_NAMES } from './functions';
import { collectIdentifierNodes, formatCycle, topologicalSort } from './graph';
import { parseFormula } from './parser';
import { KEYWORDS } from './tokenizer';

/** Quy tac ma thanh phan: IN HOA, bat dau bang chu cai, toi da 40 ky tu */
export const COMPONENT_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,39}$/;

export interface ComponentSource {
  code: string;
  formula: string;
  /** Thanh phan dang tat thi van duoc kiem tra cu phap nhung khong tham gia tinh */
  is_active?: boolean;
}

export interface CompiledComponent {
  code: string;
  formula: string;
  active: boolean;
  ast: FormulaNode | null;
  /** Bien co san duoc dung truc tiep */
  variables: string[];
  /** Thanh phan khac duoc dung truc tiep */
  components: string[];
  /** Loi dau tien (cu phap, tham chieu, phu thuoc vong); null neu hop le */
  error: FormulaErrorInfo | null;
}

export interface CompileResult {
  /** true khi moi thanh phan dang hoat dong deu hop le va khong co phu thuoc vong */
  ok: boolean;
  /** Theo thu tu khai bao */
  components: CompiledComponent[];
  /** Thu tu tinh cua cac thanh phan dang hoat dong, hop le */
  order: string[];
  /** Chu trinh phu thuoc (neu co), vd ["A", "B", "A"] */
  cycle: string[] | null;
  /** Loi o muc bo thanh phan (ma trung, ma khong hop le...) */
  setErrors: string[];
}

const RESERVED = new Set<string>([...KEYWORDS, ...FUNCTION_NAMES]);

/**
 * Bien dich bo thanh phan.
 * @param sources thanh phan theo thu tu hien thi (sort_order)
 * @param knownVariables ten cac bien co san (LUONG_CB, NGAY_CONG...)
 */
export function compileFormulaSet(sources: ComponentSource[], knownVariables: Iterable<string>): CompileResult {
  const variables = new Set(knownVariables);
  const setErrors: string[] = [];
  const seen = new Set<string>();
  const activeCodes = new Set(sources.filter((s) => s.is_active !== false).map((s) => s.code));
  const allCodes = new Set(sources.map((s) => s.code));

  const components: CompiledComponent[] = sources.map((src) => {
    const c: CompiledComponent = {
      code: src.code,
      formula: src.formula,
      active: src.is_active !== false,
      ast: null,
      variables: [],
      components: [],
      error: null,
    };
    const codeError = (message: string): CompiledComponent => {
      setErrors.push(message);
      c.error = { message, start: 0, end: 0, kind: 'reference' };
      return c;
    };
    if (!COMPONENT_CODE_PATTERN.test(src.code)) {
      return codeError(`Mã "${src.code}" không hợp lệ: chỉ gồm chữ IN HOA không dấu, chữ số, dấu "_" và bắt đầu bằng chữ cái`);
    }
    if (seen.has(src.code)) return codeError(`Mã thành phần "${src.code}" bị trùng`);
    seen.add(src.code);
    if (variables.has(src.code)) return codeError(`Mã "${src.code}" trùng với tên biến có sẵn`);
    if (RESERVED.has(src.code)) return codeError(`Mã "${src.code}" trùng với tên hàm hoặc từ khóa`);

    try {
      c.ast = parseFormula(src.formula);
      const vars = new Set<string>();
      const comps = new Set<string>();
      for (const id of collectIdentifierNodes(c.ast)) {
        if (activeCodes.has(id.name)) comps.add(id.name);
        else if (variables.has(id.name)) vars.add(id.name);
        else if (allCodes.has(id.name)) {
          throw new FormulaError(`Thành phần "${id.name}" đang ngừng sử dụng nên không thể tham chiếu`, id.start, id.end, 'reference');
        } else {
          throw new FormulaError(`Biến hoặc thành phần "${id.name}" không tồn tại`, id.start, id.end, 'reference');
        }
      }
      c.variables = [...vars];
      c.components = [...comps];
    } catch (err) {
      c.ast = null;
      c.error = toErrorInfo(err);
    }
    return c;
  });

  // Sap xep topo cac thanh phan dang hoat dong (ke ca thanh phan loi, de phat hien chu trinh day du)
  const active = components.filter((c, i) => c.active && components.findIndex((x) => x.code === c.code) === i);
  const deps = new Map(active.map((c) => [c.code, c.components]));
  const topo = topologicalSort(
    active.map((c) => c.code),
    deps,
  );
  if (topo.cycle) {
    const onCycle = new Set(topo.cycle);
    const text = formatCycle(topo.cycle);
    for (const c of active) {
      if (c.error || !topo.blocked.includes(c.code)) continue;
      c.error = onCycle.has(c.code)
        ? { message: `Phụ thuộc vòng: ${text}`, start: 0, end: c.formula.length, kind: 'reference' }
        : { message: `Phụ thuộc vào thành phần đang bị phụ thuộc vòng (${text})`, start: 0, end: c.formula.length, kind: 'reference' };
    }
  }

  // Lan truyen loi theo thu tu topo: thanh phan dung thanh phan loi cung khong tinh duoc
  const byCode = new Map(active.map((c) => [c.code, c]));
  for (const code of topo.order) {
    const c = byCode.get(code)!;
    if (c.error) continue;
    const broken = c.components.find((d) => byCode.get(d)?.error);
    if (broken) {
      c.error = { message: `Phụ thuộc vào thành phần "${broken}" đang bị lỗi`, start: 0, end: c.formula.length, kind: 'reference' };
    }
  }
  const order = topo.order.filter((code) => !byCode.get(code)?.error);
  const ok = setErrors.length === 0 && !topo.cycle && active.every((c) => !c.error);
  return { ok, components, order, cycle: topo.cycle, setErrors };
}

export interface EvaluationStep {
  code: string;
  /** Gia tri tinh duoc (chua lam tron); null neu loi */
  value: number | null;
  /** Gia tri cac bien / thanh phan dung truc tiep trong cong thuc */
  inputs: Record<string, number>;
  error: FormulaErrorInfo | null;
}

export interface EvaluationResult {
  /** Gia tri cua moi thanh phan tinh thanh cong */
  values: Record<string, number>;
  /** Tung buoc theo thu tu tinh */
  steps: EvaluationStep[];
  /** true neu co it nhat 1 thanh phan bi loi khi tinh */
  hasErrors: boolean;
}

/**
 * Tinh bo thanh phan da bien dich voi gia tri bien cho truoc.
 * Thanh phan loi khong lam dung ca bo: cac thanh phan phu thuoc vao no duoc danh dau loi theo.
 */
export function evaluateFormulaSet(compiled: CompileResult, variables: Record<string, number>): EvaluationResult {
  const values: Record<string, number> = {};
  const failed = new Set<string>();
  const steps: EvaluationStep[] = [];
  const byCode = new Map<string, CompiledComponent>();
  for (const c of compiled.components) if (!byCode.has(c.code)) byCode.set(c.code, c);
  const resolve = (name: string): number | undefined =>
    Object.prototype.hasOwnProperty.call(values, name)
      ? values[name]
      : Object.prototype.hasOwnProperty.call(variables, name)
        ? variables[name]
        : undefined;

  for (const code of compiled.order) {
    const c = byCode.get(code)!;
    const inputs: Record<string, number> = {};
    for (const name of [...c.variables, ...c.components]) {
      const v = resolve(name);
      if (v !== undefined) inputs[name] = v;
    }
    const brokenDep = c.components.find((d) => failed.has(d));
    if (brokenDep) {
      failed.add(code);
      steps.push({
        code,
        value: null,
        inputs,
        error: { message: `Không tính được vì thành phần "${brokenDep}" bị lỗi`, start: 0, end: 0, kind: 'runtime' },
      });
      continue;
    }
    try {
      const value = evaluate(c.ast!, resolve);
      values[code] = value;
      steps.push({ code, value, inputs, error: null });
    } catch (err) {
      failed.add(code);
      steps.push({ code, value: null, inputs, error: toErrorInfo(err) });
    }
  }
  return { values, steps, hasErrors: failed.size > 0 };
}

/** Tien ich: tinh nhanh mot cong thuc don le (dung trong test / kiem tra nhanh) */
export function evaluateFormula(formula: string, variables: Record<string, number>): number {
  return evaluate(parseFormula(formula), (n) => (Object.prototype.hasOwnProperty.call(variables, n) ? variables[n] : undefined));
}
