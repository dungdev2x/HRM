import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPayrollVariables,
  compileFormulaSet,
  compilePayrollComponents,
  componentAmount,
  evaluateFormula,
  evaluateFormulaSet,
  formatCycle,
  FormulaError,
  fullMonthsBetween,
  parseFormula,
  printNode,
  tokenize,
  topologicalSort,
  toComponentLines,
} from '../src/lib/formula';
import { calculatePayslip } from '../src/lib/payroll-calculator';
import { baseInput, defaultPayrollConfig } from './helpers';

const p = (src: string): string => printNode(parseFormula(src));

/** Bat loi FormulaError va tra ve de kiem tra thong diep + vi tri */
function formulaError(fn: () => unknown): FormulaError {
  try {
    fn();
  } catch (err) {
    if (err instanceof FormulaError) return err;
    throw err;
  }
  assert.fail('Mong đợi FormulaError');
}

describe('tokenizer', () => {
  it('nhan dang so thap phan, ten, toan tu, tu khoa', () => {
    const t = tokenize('luong_cb * 1.5 >= 1_000 AND NOT x <> .5');
    assert.deepEqual(
      t.map((x) => `${x.type}:${x.value}`),
      ['identifier:LUONG_CB', 'operator:*', 'number:1.5', 'operator:>=', 'number:1_000', 'keyword:AND', 'keyword:NOT', 'identifier:X', 'operator:<>', 'number:.5', 'eof:'],
    );
    assert.equal(t[4].number, 1000);
    assert.equal(t[2].start, 11);
  });

  it('chuan hoa != thanh <> va == thanh =, bo qua ghi chu', () => {
    assert.deepEqual(
      tokenize('a != b // ghi chú\n == c').map((x) => x.value),
      ['A', '<>', 'B', '=', 'C', ''],
    );
  });

  it('bao loi ky tu co dau kem vi tri', () => {
    const e = formulaError(() => tokenize('LUONG + lương'));
    assert.equal(e.start, 9);
    assert.match(e.message, /không dấu/);
  });

  it('goi y dung dau phay thay dau cham phay', () => {
    assert.match(formulaError(() => tokenize('MIN(1; 2)')).message, /dấu phẩy/);
  });
});

describe('parser - do uu tien toan tu', () => {
  it('nhan chia truoc cong tru, ket hop trai', () => {
    assert.equal(p('1 + 2 * 3'), '(1 + (2 * 3))');
    assert.equal(p('10 - 4 - 3'), '((10 - 4) - 3)');
    assert.equal(p('A / B * C'), '((A / B) * C)');
  });

  it('luy thua ket hop phai va uu tien hon dau am', () => {
    assert.equal(p('2 ^ 3 ^ 2'), '(2 ^ (3 ^ 2))');
    assert.equal(p('-2 ^ 2'), '(-(2 ^ 2))');
    assert.equal(evaluateFormula('-2 ^ 2', {}), -4);
    assert.equal(evaluateFormula('2 ^ 3 ^ 2', {}), 512);
  });

  it('so sanh thap hon so hoc, AND cao hon OR, NOT boc ca phep so sanh', () => {
    assert.equal(p('A + 1 > B * 2'), '((A + 1) > (B * 2))');
    assert.equal(p('A OR B AND C'), '(A OR (B AND C))');
    assert.equal(p('NOT A = B'), '(NOT (A = B))');
  });

  it('ngoac doi thu tu', () => {
    assert.equal(p('(1 + 2) * 3'), '((1 + 2) * 3)');
    assert.equal(evaluateFormula('(1 + 2) * 3', {}), 9);
  });

  it('khong cho so sanh lien tiep', () => {
    assert.match(formulaError(() => parseFormula('1 < A < 3')).message, /AND/);
  });

  it('loi cu phap co vi tri', () => {
    const e1 = formulaError(() => parseFormula('(1 + 2'));
    assert.match(e1.message, /đóng ngoặc/);
    assert.equal(e1.start, 0);
    const e2 = formulaError(() => parseFormula('1 + * 2'));
    assert.equal(e2.start, 4);
    const e3 = formulaError(() => parseFormula('1 2'));
    assert.match(e3.message, /Thiếu toán tử/);
    assert.equal(e3.start, 2);
    assert.match(formulaError(() => parseFormula('')).message, /trống/);
    assert.match(formulaError(() => parseFormula('1 + 2)')).message, /Thừa/);
  });

  it('kiem tra ten ham va so tham so', () => {
    const e = formulaError(() => parseFormula('1 + FOO(2)'));
    assert.match(e.message, /FOO/);
    assert.equal(e.start, 4);
    assert.match(formulaError(() => parseFormula('ABS(1, 2)')).message, /1 tham số/);
    assert.match(formulaError(() => parseFormula('IF(1)')).message, /từ 2 đến 3/);
  });
});

describe('ham co san', () => {
  it('IF chi tinh nhanh duoc chon', () => {
    assert.equal(evaluateFormula('IF(X > 3, -200000, 0)', { X: 5 }), -200000);
    assert.equal(evaluateFormula('IF(X > 3, -200000, 0)', { X: 2 }), 0);
    assert.equal(evaluateFormula('IF(X > 0, 1)', { X: 0 }), 0);
    // Nhanh sai co phep chia cho 0 nhung khong duoc tinh
    assert.equal(evaluateFormula('IF(C > 0, 100 / C, 0)', { C: 0 }), 0);
  });

  it('IFS bac thang', () => {
    const f = 'IFS(N >= 5, 3, N >= 2, 2, 1)';
    assert.equal(evaluateFormula(f, { N: 7 }), 3);
    assert.equal(evaluateFormula(f, { N: 3 }), 2);
    assert.equal(evaluateFormula(f, { N: 0 }), 1);
    assert.equal(evaluateFormula('IFS(N > 10, 5)', { N: 1 }), 0);
  });

  it('MIN / MAX / SUM / ABS / CLAMP', () => {
    assert.equal(evaluateFormula('MIN(5, 2, 9)', {}), 2);
    assert.equal(evaluateFormula('MAX(0, -3)', {}), 0);
    assert.equal(evaluateFormula('SUM(1, 2, 3.5)', {}), 6.5);
    assert.equal(evaluateFormula('ABS(-7)', {}), 7);
    assert.equal(evaluateFormula('CLAMP(800000, 0, 500000)', {}), 500000);
  });

  it('ROUND nua xa 0, so chu so am, khong bi sai so dau phay dong', () => {
    assert.equal(evaluateFormula('ROUND(2.5)', {}), 3);
    assert.equal(evaluateFormula('ROUND(-2.5)', {}), -3);
    assert.equal(evaluateFormula('ROUND(1.005, 2)', {}), 1.01);
    assert.equal(evaluateFormula('ROUND(1234567, -3)', {}), 1235000);
    assert.equal(evaluateFormula('FLOOR(1299, -2)', {}), 1200);
    assert.equal(evaluateFormula('CEIL(1201, -2)', {}), 1300);
    assert.match(formulaError(() => evaluateFormula('ROUND(1, 0.5)', {})).message, /số nguyên/);
  });

  it('logic va so sanh tra ve 1/0, so sanh bang co dung sai', () => {
    assert.equal(evaluateFormula('1 < 2 AND NOT 0', {}), 1);
    assert.equal(evaluateFormula('0.1 + 0.2 = 0.3', {}), 1);
    assert.equal(evaluateFormula('TRUE OR FALSE', {}), 1);
  });
});

describe('loi khi tinh', () => {
  it('chia cho 0 bao loi tai vi tri toan tu', () => {
    const e = formulaError(() => evaluateFormula('LUONG_CB / CONG_CHUAN', { LUONG_CB: 10, CONG_CHUAN: 0 }));
    assert.equal(e.message, 'Phép chia cho 0');
    assert.equal(e.kind, 'runtime');
    assert.equal(e.start, 9);
    assert.match(formulaError(() => evaluateFormula('5 % 0', {})).message, /chia lấy dư/);
  });

  it('bien khong ton tai bao loi tai vi tri ten bien', () => {
    const e = formulaError(() => evaluateFormula('1 + KHONG_CO', {}));
    assert.match(e.message, /KHONG_CO/);
    assert.equal(e.start, 4);
    assert.equal(e.end, 12);
  });
});

describe('do thi phu thuoc', () => {
  it('Kahn sap xep theo phu thuoc, giu thu tu khai bao khi khong rang buoc', () => {
    const deps = new Map([
      ['A', ['C']],
      ['B', []],
      ['C', ['B']],
      ['D', []],
    ]);
    const r = topologicalSort(['A', 'B', 'C', 'D'], deps);
    assert.deepEqual(r.order, ['B', 'C', 'A', 'D']);
    assert.equal(r.cycle, null);
  });

  it('phat hien chu trinh va tra ve duong di', () => {
    const r = topologicalSort(
      ['A', 'B', 'C', 'X'],
      new Map([
        ['A', ['B']],
        ['B', ['C']],
        ['C', ['A']],
        ['X', []],
      ]),
    );
    assert.deepEqual(r.order, ['X']);
    assert.deepEqual(r.cycle, ['A', 'B', 'C', 'A']);
    assert.equal(formatCycle(r.cycle!), 'A → B → C → A');
  });

  it('tu tham chieu la chu trinh do dai 1', () => {
    const r = compileFormulaSet([{ code: 'AA', formula: 'AA + 1' }], []);
    assert.deepEqual(r.cycle, ['AA', 'AA']);
    assert.equal(r.ok, false);
  });

  it('compileFormulaSet: thu tu tinh, phu thuoc, loi vong va loi tham chieu', () => {
    const ok = compileFormulaSet(
      [
        { code: 'TONG', formula: 'THUONG_A + THUONG_B' },
        { code: 'THUONG_A', formula: 'LUONG * 0.1' },
        { code: 'THUONG_B', formula: 'THUONG_A / 2' },
      ],
      ['LUONG'],
    );
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.order, ['THUONG_A', 'THUONG_B', 'TONG']);
    const ev = evaluateFormulaSet(ok, { LUONG: 1000 });
    assert.deepEqual(ev.values, { THUONG_A: 100, THUONG_B: 50, TONG: 150 });
    assert.deepEqual(ev.steps[1].inputs, { THUONG_A: 100 });

    const cyc = compileFormulaSet(
      [
        { code: 'A1', formula: 'B1 + 1' },
        { code: 'B1', formula: 'A1 * 2' },
        { code: 'C1', formula: 'A1' },
        { code: 'D1', formula: 'LUONG' },
      ],
      ['LUONG'],
    );
    assert.equal(cyc.ok, false);
    assert.deepEqual(cyc.cycle, ['A1', 'B1', 'A1']);
    assert.match(cyc.components[0].error!.message, /A1 → B1 → A1/);
    assert.match(cyc.components[2].error!.message, /phụ thuộc vòng/);
    assert.deepEqual(cyc.order, ['D1']);

    const unknown = compileFormulaSet([{ code: 'X1', formula: 'LUONG + LUONG_KHAC' }], ['LUONG']);
    assert.equal(unknown.components[0].error!.start, 8);
    assert.match(unknown.components[0].error!.message, /LUONG_KHAC/);
  });

  it('ma trung, ma trung bien co san va tham chieu thanh phan dang tat', () => {
    const r = compileFormulaSet(
      [
        { code: 'A1', formula: '1' },
        { code: 'A1', formula: '2' },
        { code: 'LUONG', formula: '3' },
        { code: 'OFF', formula: '4', is_active: false },
        { code: 'USE_OFF', formula: 'OFF + 1' },
      ],
      ['LUONG'],
    );
    assert.equal(r.ok, false);
    assert.equal(r.setErrors.length, 2);
    assert.match(r.components[4].error!.message, /ngừng sử dụng/);
  });

  it('loi khi tinh lan truyen sang thanh phan phu thuoc', () => {
    const c = compileFormulaSet(
      [
        { code: 'TY_LE', formula: 'NGAY / CHUAN' },
        { code: 'TIEN', formula: 'TY_LE * 100' },
      ],
      ['NGAY', 'CHUAN'],
    );
    const ev = evaluateFormulaSet(c, { NGAY: 1, CHUAN: 0 });
    assert.equal(ev.hasErrors, true);
    assert.equal(ev.steps[0].error!.message, 'Phép chia cho 0');
    assert.match(ev.steps[1].error!.message, /TY_LE/);
  });
});

describe('tich hop tinh luong', () => {
  const cfg = defaultPayrollConfig();

  it('khong co thanh phan cong thuc -> ket qua giong het cach tinh cu', () => {
    const input = baseInput({ overtime: [{ hours: 4, multiplier: 1.5 }], bonus: 1_000_000 });
    const before = calculatePayslip(input, cfg);
    const after = calculatePayslip(input, cfg, []);
    assert.deepEqual({ ...after, formula_earnings: undefined, formula_deductions: undefined }, {
      ...before,
      formula_earnings: undefined,
      formula_deductions: undefined,
    });
    assert.equal(after.formula_earnings, 0);
  });

  it('quy tac so tien: thu nhap am = 0, khau tru lay tri tuyet doi, info giu thap phan', () => {
    assert.equal(componentAmount('earning', -5), 0);
    assert.equal(componentAmount('earning', 1234.5), 1235);
    assert.equal(componentAmount('deduction', -200000), 200000);
    assert.equal(componentAmount('info', 0.954545454), 0.9545);
  });

  it('thu nhap chiu thue / khong chiu thue / dong BH va khau tru tac dong dung', () => {
    const input = baseInput();
    const base = calculatePayslip(input, cfg);
    const r = calculatePayslip(input, cfg, [
      { code: 'CC', name: 'Chuyên cần', kind: 'earning', amount: 1_000_000, is_taxable: true, is_insurable: false },
      { code: 'AN', name: 'Ăn trưa', kind: 'earning', amount: 500_000, is_taxable: false, is_insurable: false },
      { code: 'PHAT', name: 'Phạt', kind: 'deduction', amount: 200_000, is_taxable: false, is_insurable: false },
    ]);
    assert.equal(r.gross_income, base.gross_income + 1_500_000);
    assert.equal(r.taxable_income, base.taxable_income + 1_000_000);
    assert.equal(r.social_insurance, base.social_insurance);
    assert.equal(r.formula_deductions, 200_000);
    assert.equal(r.net_salary, base.net_salary + 1_500_000 - 200_000 - (r.personal_income_tax - base.personal_income_tax));
    assert.ok(r.items.some((i) => i.code === 'F_PHAT' && i.item_type === 'deduction'));

    const ins = calculatePayslip(input, cfg, [
      { code: 'TN', name: 'Thâm niên', kind: 'earning', amount: 1_000_000, is_taxable: true, is_insurable: true },
    ]);
    assert.equal(ins.insurance_base, base.insurance_base + 1_000_000);
  });

  it('bien luong va thanh phan mau chay tu dau den cuoi', () => {
    const input = baseInput({ actual_work_days: 20, paid_leave_days: 2 });
    const base = calculatePayslip(input, cfg);
    const vars = buildPayrollVariables(input, base, cfg, {
      late_count: 5,
      late_minutes: 60,
      early_count: 0,
      early_minutes: 0,
      hire_date: '2021-06-15',
      period_end: '2026-11-30',
    });
    assert.equal(vars.THAM_NIEN_THANG, 65);
    assert.equal(vars.THAM_NIEN_NAM, 5);
    const components = [
      { code: 'PC_THAM_NIEN', name: 'PC thâm niên', kind: 'earning' as const, formula: 'ROUND(LUONG_CB * MIN(THAM_NIEN_NAM, 10) / 100 * TY_LE_CONG, -3)', is_taxable: true, is_insurable: true, is_active: true },
      { code: 'PHAT_DI_MUON', name: 'Phạt đi muộn', kind: 'deduction' as const, formula: 'IF(SO_LAN_DI_MUON > 3, -MIN((SO_LAN_DI_MUON - 3) * 50000, 500000), 0)', is_taxable: false, is_insurable: false, is_active: true },
      { code: 'TY_LE_CONG', name: 'Tỷ lệ công', kind: 'info' as const, formula: 'IF(CONG_CHUAN > 0, MIN(1, NGAY_HUONG_LUONG / CONG_CHUAN), 0)', is_taxable: false, is_insurable: false, is_active: true },
    ];
    const compiled = compilePayrollComponents(components);
    assert.equal(compiled.ok, true);
    assert.deepEqual(compiled.order, ['PHAT_DI_MUON', 'TY_LE_CONG', 'PC_THAM_NIEN']);
    const ev = evaluateFormulaSet(compiled, vars);
    assert.equal(ev.values.TY_LE_CONG, 1);
    assert.equal(ev.values.PC_THAM_NIEN, 1_500_000);
    assert.equal(ev.values.PHAT_DI_MUON, -100_000);
    const lines = toComponentLines(components, ev);
    assert.deepEqual(
      lines.map((l) => [l.code, l.amount]),
      [
        ['PHAT_DI_MUON', 100_000],
        ['PC_THAM_NIEN', 1_500_000],
      ],
    );
  });

  it('tham nien tinh theo thang tron', () => {
    assert.equal(fullMonthsBetween('2024-11-30', '2026-11-30'), 24);
    assert.equal(fullMonthsBetween('2024-12-01', '2026-11-30'), 23);
    assert.equal(fullMonthsBetween('2027-01-01', '2026-11-30'), 0);
  });
});
