import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  approvalNodesInOrder,
  DEFAULT_APPROVAL_DATA,
  delegatesOf,
  describeCondition,
  evaluateCondition,
  evaluateRule,
  findField,
  isApprovalStepComplete,
  isDelegationEffective,
  linearStepsToGraph,
  parseGraph,
  resolveActingApprover,
  resolvePath,
  validateGraph,
  type ApprovalNodeData,
  type ConditionRule,
  type DelegationLike,
  type WorkflowGraph,
} from '../src/lib/approval-graph';

const leaveField = (k: string) => findField('leave', k);
const expenseField = (k: string) => findField('expense_claim', k);
const rule = (field: string, operator: ConditionRule['operator'], value: ConditionRule['value']): ConditionRule => ({ field, operator, value });
const approval = (name: string, patch: Partial<ApprovalNodeData> = {}): ApprovalNodeData => ({ ...DEFAULT_APPROVAL_DATA, name, ...patch });

/** Luong mau: Quan ly -> <So ngay > 3?> --Co--> Giam doc -> Ket thuc; --Khong--> Ket thuc */
function leaveGraph(): WorkflowGraph {
  return {
    version: 1,
    nodes: [
      { id: 'start', type: 'start', x: 0, y: 0, data: { name: 'Bắt đầu' } },
      { id: 'manager', type: 'approval', x: 0, y: 130, data: approval('Quản lý trực tiếp') },
      { id: 'cond', type: 'condition', x: 0, y: 260, data: { name: 'Nghỉ dài', combinator: 'and', rules: [rule('days', 'gt', 3)] } },
      { id: 'director', type: 'approval', x: -150, y: 390, data: approval('Giám đốc', { approver_type: 'role', role_code: 'admin' }) },
      { id: 'end', type: 'end', x: 0, y: 520, data: { name: 'Kết thúc' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'manager' },
      { id: 'e2', source: 'manager', target: 'cond' },
      { id: 'e3', source: 'cond', target: 'director', branch: 'yes' },
      { id: 'e4', source: 'cond', target: 'end', branch: 'no' },
      { id: 'e5', source: 'director', target: 'end' },
    ],
  };
}

const codes = (g: WorkflowGraph, lookup = leaveField): string[] => validateGraph(g, lookup).map((i) => i.code);

describe('Xet dieu kien - tung toan tu', () => {
  it('so: >, >=, <, <=, =, !=', () => {
    const f = { days: 5 };
    assert.equal(evaluateRule(rule('days', 'gt', 3), f, 'number'), true);
    assert.equal(evaluateRule(rule('days', 'gt', 5), f, 'number'), false);
    assert.equal(evaluateRule(rule('days', 'gte', 5), f, 'number'), true);
    assert.equal(evaluateRule(rule('days', 'lt', 5), f, 'number'), false);
    assert.equal(evaluateRule(rule('days', 'lte', 5), f, 'number'), true);
    assert.equal(evaluateRule(rule('days', 'eq', '5'), f, 'number'), true, 'gia tri chuoi duoc chuan hoa ve so');
    assert.equal(evaluateRule(rule('days', 'neq', 4), f, 'number'), true);
  });
  it('so: thuoc / khong thuoc (mang hoac chuoi "a, b")', () => {
    assert.equal(evaluateRule(rule('days', 'in', [1, 2, 5]), { days: 5 }, 'number'), true);
    assert.equal(evaluateRule(rule('days', 'in', '1, 2'), { days: 5 }, 'number'), false);
    assert.equal(evaluateRule(rule('days', 'not_in', [1, 2]), { days: 5 }, 'number'), true);
  });
  it('tien: so lon va gia tri co dau phan cach', () => {
    assert.equal(evaluateRule(rule('amount', 'gt', 10_000_000), { amount: 12_500_000 }, 'money'), true);
    assert.equal(evaluateRule(rule('amount', 'gt', '10,000,000'), { amount: 10_000_000 }, 'money'), false);
    assert.equal(evaluateRule(rule('amount', 'gte', 10_000_000), { amount: 10_000_000 }, 'money'), true);
  });
  it('danh muc (enum): so sanh theo id dang chuoi, ke ca khi du lieu la so', () => {
    assert.equal(evaluateRule(rule('leave_type_id', 'eq', '2'), { leave_type_id: 2 }, 'enum'), true);
    assert.equal(evaluateRule(rule('leave_type_id', 'neq', '2'), { leave_type_id: 2 }, 'enum'), false);
    assert.equal(evaluateRule(rule('leave_type_id', 'in', ['1', '3']), { leave_type_id: 3 }, 'enum'), true);
    assert.equal(evaluateRule(rule('leave_type_id', 'not_in', ['1', '3']), { leave_type_id: 3 }, 'enum'), false);
    assert.equal(evaluateRule(rule('requester_role', 'eq', 'manager'), { requester_role: 'manager' }, 'enum'), true);
  });
  it('van ban: chua, bang (khong phan biet hoa thuong, bo khoang trang)', () => {
    assert.equal(evaluateRule(rule('destination', 'contains', 'hà nội'), { destination: 'Văn phòng Hà Nội' }, 'text'), true);
    assert.equal(evaluateRule(rule('destination', 'contains', 'Đà Nẵng'), { destination: 'Hà Nội' }, 'text'), false);
    assert.equal(evaluateRule(rule('destination', 'eq', ' HÀ NỘI '), { destination: 'Hà Nội' }, 'text'), true);
    assert.equal(evaluateRule(rule('destination', 'in', ['huế', 'hà nội']), { destination: 'Hà Nội' }, 'text'), true);
  });
  it('dung/sai: chap nhan 1/0 tu MySQL', () => {
    assert.equal(evaluateRule(rule('is_paid', 'eq', true), { is_paid: 1 }, 'boolean'), true);
    assert.equal(evaluateRule(rule('is_paid', 'eq', false), { is_paid: true }, 'boolean'), false);
    assert.equal(evaluateRule(rule('is_paid', 'neq', true), { is_paid: 0 }, 'boolean'), true);
  });
  it('thieu du lieu: chi "khac" va "khong thuoc" la dung', () => {
    const f = { days: null };
    assert.equal(evaluateRule(rule('days', 'gt', 3), f, 'number'), false);
    assert.equal(evaluateRule(rule('days', 'lte', 3), f, 'number'), false);
    assert.equal(evaluateRule(rule('days', 'eq', 3), f, 'number'), false);
    assert.equal(evaluateRule(rule('days', 'neq', 3), f, 'number'), true);
    assert.equal(evaluateRule(rule('days', 'not_in', [3]), {}, 'number'), true);
  });
  it('ket hop VA / HOAC; khong co luat -> sai', () => {
    const data = { name: 'x', combinator: 'and' as const, rules: [rule('days', 'gt', 3), rule('leave_type_id', 'eq', '1')] };
    const type = (k: string) => leaveField(k)?.type;
    assert.equal(evaluateCondition(data, { days: 5, leave_type_id: 2 }, type), false);
    assert.equal(evaluateCondition({ ...data, combinator: 'or' }, { days: 5, leave_type_id: 2 }, type), true);
    assert.equal(evaluateCondition({ ...data, rules: [] }, { days: 5 }, type), false);
  });
  it('dien giai dieu kien bang tieng Viet', () => {
    const text = describeCondition({ name: 'x', combinator: 'and', rules: [rule('amount', 'gt', 10_000_000)] }, expenseField);
    assert.match(text, /^Số tiền đề nghị > 10\.000\.000 ₫$/);
  });
});

describe('Tim duong di theo nhanh', () => {
  it('nghi 5 ngay -> qua Giam doc (Buoc 2/2)', () => {
    const r = resolvePath(leaveGraph(), { days: 5 }, leaveField);
    assert.equal(r.error, null);
    assert.deepEqual(r.steps.map((s) => s.data.name), ['Quản lý trực tiếp', 'Giám đốc']);
    assert.deepEqual(r.route.map((x) => x.node_id), ['start', 'manager', 'cond', 'director', 'end']);
    assert.equal(r.route[2].result, 'yes');
    assert.deepEqual(r.edge_ids, ['e1', 'e2', 'e3', 'e5']);
  });
  it('nghi 2 ngay -> chi Quan ly truc tiep', () => {
    const r = resolvePath(leaveGraph(), { days: 2 }, leaveField);
    assert.deepEqual(r.steps.map((s) => s.id), ['manager']);
    assert.equal(r.route.find((x) => x.type === 'condition')?.result, 'no');
  });
  it('dieu kien long nhau: chi phi > 10 trieu va danh muc', () => {
    const g = leaveGraph();
    const cond2 = { id: 'cond2', type: 'condition' as const, x: 0, y: 0, data: { name: 'Phép không lương', combinator: 'and' as const, rules: [rule('is_paid', 'eq', false)] } };
    const hr = { id: 'hr', type: 'approval' as const, x: 0, y: 0, data: approval('Nhân sự', { approver_type: 'role', role_code: 'hr' }) };
    g.nodes.push(cond2, hr);
    g.edges = g.edges.filter((e) => e.id !== 'e4');
    g.edges.push({ id: 'e6', source: 'cond', target: 'cond2', branch: 'no' }, { id: 'e7', source: 'cond2', target: 'hr', branch: 'yes' }, { id: 'e8', source: 'cond2', target: 'end', branch: 'no' }, { id: 'e9', source: 'hr', target: 'end' });
    assert.deepEqual(validateGraph(g, leaveField), []);
    assert.deepEqual(resolvePath(g, { days: 1, is_paid: 0 }, leaveField).steps.map((s) => s.id), ['manager', 'hr']);
    assert.deepEqual(resolvePath(g, { days: 1, is_paid: 1 }, leaveField).steps.map((s) => s.id), ['manager']);
    assert.deepEqual(resolvePath(g, { days: 9, is_paid: 0 }, leaveField).steps.map((s) => s.id), ['manager', 'director']);
  });
  it('so do hong: bao loi thay vi lap vo han', () => {
    const g = leaveGraph();
    g.edges = g.edges.filter((e) => e.id !== 'e5');
    assert.match(resolvePath(g, { days: 5 }, leaveField).error ?? '', /chưa nối/);
    const cyc = leaveGraph();
    cyc.edges = cyc.edges.map((e) => (e.id === 'e5' ? { ...e, target: 'manager' } : e));
    assert.equal(resolvePath(cyc, { days: 5 }, leaveField).error, 'Sơ đồ có vòng lặp');
  });
});

describe('Kiem tra so do', () => {
  it('so do hop le -> khong co loi', () => {
    assert.deepEqual(validateGraph(leaveGraph(), leaveField), []);
  });
  it('thieu / thua nut Bat dau, thieu Ket thuc', () => {
    const g = leaveGraph();
    assert.ok(codes({ ...g, nodes: g.nodes.filter((n) => n.type !== 'start'), edges: g.edges.filter((e) => e.source !== 'start') }).includes('no_start'));
    assert.ok(codes({ ...g, nodes: [...g.nodes, { id: 's2', type: 'start', x: 0, y: 0, data: { name: 'B2' } }] }).includes('multiple_start'));
    assert.ok(codes({ ...g, nodes: g.nodes.filter((n) => n.type !== 'end'), edges: g.edges.filter((e) => e.target !== 'end') }).includes('no_end'));
  });
  it('dieu kien thieu nhanh Co/Khong', () => {
    const g = leaveGraph();
    const issues = validateGraph({ ...g, edges: g.edges.filter((e) => e.id !== 'e4') }, leaveField);
    const branch = issues.find((i) => i.code === 'branch_no');
    assert.ok(branch);
    assert.equal(branch.node_id, 'cond', 'loi gan voi nut de to sang tren ban ve');
    assert.match(branch.message, /nhánh “Không”/);
  });
  it('vong lap', () => {
    const g = leaveGraph();
    g.edges = g.edges.map((e) => (e.id === 'e5' ? { ...e, target: 'manager' } : e));
    assert.ok(codes(g).includes('cycle'));
  });
  it('nut mo coi va nhanh khong toi Ket thuc', () => {
    const g = leaveGraph();
    g.nodes.push({ id: 'lost', type: 'approval', x: 0, y: 0, data: approval('Bước lạc') });
    g.edges.push({ id: 'lost_e', source: 'lost', target: 'end' });
    const issues = validateGraph(g, leaveField);
    assert.ok(issues.some((i) => i.code === 'orphan' && i.node_id === 'lost'));

    const dead = leaveGraph();
    dead.edges = dead.edges.filter((e) => e.id !== 'e5');
    const deadIssues = validateGraph(dead, leaveField);
    assert.ok(deadIssues.some((i) => i.code === 'missing_next' && i.node_id === 'director'));
    assert.ok(deadIssues.some((i) => i.code === 'dead_end' && i.node_id === 'director'));
  });
  it('nhanh di thang toi Ket thuc ma khong qua buoc duyet nao', () => {
    const g = leaveGraph();
    g.edges = g.edges.map((e) => (e.id === 'e1' ? { ...e, target: 'cond' } : e));
    g.nodes = g.nodes.filter((n) => n.id !== 'manager');
    g.edges = g.edges.filter((e) => e.id !== 'e2');
    assert.ok(codes(g).includes('branch_without_approval'));
  });
  it('luat dieu kien sai truong / toan tu / gia tri', () => {
    const g = leaveGraph();
    const withRules = (rules: ConditionRule[]): WorkflowGraph => ({
      ...g,
      nodes: g.nodes.map((n) => (n.type === 'condition' ? { ...n, data: { ...n.data, rules } } : n)),
    });
    assert.ok(codes(withRules([rule('amount', 'gt', 1)])).includes('rule_field'), 'truong cua loai don khac');
    assert.ok(codes(withRules([rule('leave_type_id', 'gt', '1')])).includes('rule_operator'), '> khong dung cho danh muc');
    assert.ok(codes(withRules([rule('days', 'gt', null)])).includes('rule_value'));
    assert.ok(codes(withRules([rule('days', 'gt', 'abc')])).includes('rule_value'));
    assert.ok(codes(withRules([])).includes('no_rules'));
  });
  it('buoc duyet thieu nguoi duyet / SLA', () => {
    const g = leaveGraph();
    const patch = (d: Partial<ApprovalNodeData>): WorkflowGraph => ({
      ...g,
      nodes: g.nodes.map((n) => (n.id === 'director' && n.type === 'approval' ? { ...n, data: { ...n.data, ...d } } : n)),
    });
    assert.ok(codes(patch({ approver_type: 'role', role_code: null })).includes('approval_role'));
    assert.ok(codes(patch({ approver_type: 'specific_user', user_id: null })).includes('approval_user'));
    assert.ok(codes(patch({ approver_type: 'position', position_id: null })).includes('approval_position'));
    assert.ok(codes(patch({ escalation_action: 'notify', sla_hours: null })).includes('approval_sla'));
  });
});

describe('Chuyen luong tuyen tinh cu thanh so do', () => {
  it('giu nguyen thu tu buoc va hanh vi', () => {
    const g = linearStepsToGraph([
      { name: 'Quản lý trực tiếp', approver_type: 'direct_manager', allow_self_skip: 1 },
      { name: 'Phòng Nhân sự', approver_type: 'role', role_code: 'hr', allow_self_skip: 0 },
    ]);
    assert.deepEqual(validateGraph(g, leaveField), []);
    const r = resolvePath(g, {}, leaveField);
    assert.deepEqual(r.steps.map((s) => s.data.name), ['Quản lý trực tiếp', 'Phòng Nhân sự']);
    assert.equal(r.steps[1].data.allow_self_skip, false);
    assert.deepEqual(approvalNodesInOrder(g).map((n) => n.id), ['s1', 's2']);
  });
  it('doc so do do migration tao (boolean dang 1/0, thieu truong)', () => {
    const g = parseGraph(
      JSON.stringify({
        version: 1,
        nodes: [
          { id: 'start', type: 'start', x: '320', y: 40, data: { name: 'Bắt đầu' } },
          { id: 's1', type: 'approval', x: 320, y: 170, data: { name: 'Kế toán', approver_type: 'role', role_code: 'accountant', allow_self_skip: 0 } },
          { id: 'end', type: 'end', x: 320, y: 300, data: {} },
        ],
        edges: [
          { id: 'a', source: 'start', target: 's1', branch: null },
          { id: 'b', source: 's1', target: 'end' },
        ],
      }),
    );
    assert.ok(g);
    const s1 = g.nodes.find((n) => n.id === 's1');
    assert.equal(s1?.type === 'approval' && s1.data.allow_self_skip, false);
    assert.equal(s1?.type === 'approval' && s1.data.approval_mode, 'any');
    assert.equal(g.nodes[0].x, 320);
    assert.deepEqual(validateGraph(g, expenseField), []);
  });
});

describe('Che do duyet nhieu nguoi', () => {
  it("'any': 1 nguoi dong y la du", () => {
    assert.equal(isApprovalStepComplete('any', [1, 2, 3], []), false);
    assert.equal(isApprovalStepComplete('any', [1, 2, 3], [2]), true);
  });
  it("'all': can moi nguoi duyet goc", () => {
    assert.equal(isApprovalStepComplete('all', [1, 2, 3], [1, 2]), false);
    assert.equal(isApprovalStepComplete('all', [1, 2, 3], [3, 1, 2]), true);
  });
  it("'all': cap tren duoc them do qua han dong y thi hoan tat", () => {
    assert.equal(isApprovalStepComplete('all', [1, 2], [9], [9]), true);
    assert.equal(isApprovalStepComplete('all', [1, 2], [1], [9]), false);
  });
});

describe('Uy quyen duyet', () => {
  const today = '2026-12-02';
  const base: DelegationLike = { from_user_id: 10, to_user_id: 20, start_date: '2026-12-01', end_date: '2026-12-05', request_types: null, is_active: 1 };

  it('hieu luc theo ngay, trang thai va loai don', () => {
    assert.equal(isDelegationEffective(base, 'leave', today), true);
    assert.equal(isDelegationEffective({ ...base, is_active: 0 }, 'leave', today), false);
    assert.equal(isDelegationEffective({ ...base, end_date: '2026-12-01' }, 'leave', today), false);
    assert.equal(isDelegationEffective({ ...base, start_date: '2026-12-03' }, 'leave', today), false);
    assert.equal(isDelegationEffective({ ...base, request_types: ['expense_claim'] }, 'leave', today), false);
    assert.equal(isDelegationEffective({ ...base, request_types: ['leave'] }, 'leave', today), true);
  });
  it('xac dinh nguoi duyet goc khi duyet thay (uu tien chinh minh)', () => {
    assert.equal(resolveActingApprover(20, [10, 11], [base], 'leave', today), 10, 'duyet thay 10');
    assert.equal(resolveActingApprover(11, [10, 11], [base], 'leave', today), 11, 'chinh minh la nguoi duyet');
    assert.equal(resolveActingApprover(30, [10, 11], [base], 'leave', today), null, 'khong lien quan');
    assert.equal(resolveActingApprover(20, [11], [base], 'leave', today), null, 'nguoi uy quyen khong con cho duyet');
  });
  it('khong uy quyen bac cau A -> B -> C', () => {
    const chain: DelegationLike = { ...base, from_user_id: 20, to_user_id: 30 };
    assert.equal(resolveActingApprover(30, [10], [base, chain], 'leave', today), null);
  });
  it('dinh tuyen thong bao toi nguoi duoc uy quyen', () => {
    const map = delegatesOf([10, 11], [base, { ...base, from_user_id: 11, to_user_id: 10 }], 'leave', today);
    assert.deepEqual([...map.entries()], [[10, [20]]], 'nguoi duoc uy quyen da la nguoi duyet thi bo qua');
  });
});
