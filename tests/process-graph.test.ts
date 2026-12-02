import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  autoLayoutGraph,
  linearStepsToGraph,
  mainPath,
  nextNodeId,
  parseProcessGraph,
  processGraphSummary,
  runOverlay,
  stepNodesInOrder,
  validateProcessGraph,
  type ProcessGraph,
  type ProcessGraphNode,
  type ProcessNodeData,
} from '../src/lib/process-graph';

const step = (name: string, patch: Partial<ProcessNodeData> = {}): ProcessNodeData => ({
  name,
  assignee_type: 'role',
  assignee_role: 'hr',
  duration_days: 1,
  is_required: true,
  ...patch,
});

/** Mua sam: Nhu cau -> TP duyet (tu choi -> lam lai Nhu cau) -> KT duyet (tu choi -> Khong mua) -> Mua -> Hoan thanh */
function purchase(): ProcessGraph {
  return {
    version: 1,
    nodes: [
      { id: 'start', type: 'start', x: 0, y: 0, data: { name: 'Bắt đầu' } },
      { id: 'need', type: 'task', x: 0, y: 0, data: step('Mô tả nhu cầu', { assignee_type: 'requester', assignee_role: null, duration_days: 1 }) },
      { id: 'head', type: 'approval', x: 0, y: 0, data: step('Trưởng phòng duyệt', { assignee_type: 'department_head', assignee_role: null, duration_days: 2 }) },
      { id: 'acct', type: 'approval', x: 0, y: 0, data: step('Kế toán duyệt', { assignee_role: 'accountant', duration_days: 3 }) },
      { id: 'buy', type: 'task', x: 0, y: 0, data: step('Mua hàng', { duration_days: 5 }) },
      { id: 'end', type: 'end', x: 0, y: 0, data: { name: 'Hoàn thành', outcome: 'completed' } },
      { id: 'no', type: 'end', x: 0, y: 0, data: { name: 'Không mua', outcome: 'rejected' } },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'need', branch: 'next' },
      { id: 'e2', source: 'need', target: 'head', branch: 'next' },
      { id: 'e3', source: 'head', target: 'acct', branch: 'approved' },
      { id: 'e4', source: 'head', target: 'need', branch: 'rejected' },
      { id: 'e5', source: 'acct', target: 'buy', branch: 'approved' },
      { id: 'e6', source: 'acct', target: 'no', branch: 'rejected' },
      { id: 'e7', source: 'buy', target: 'end', branch: 'next' },
    ],
  };
}

const messages = (g: ProcessGraph) => validateProcessGraph(g).map((i) => i.message);
const withNodes = (g: ProcessGraph, fn: (n: ProcessGraphNode[]) => ProcessGraphNode[]): ProcessGraph => ({ ...g, nodes: fn(g.nodes) });

describe('validateProcessGraph', () => {
  it('so do mua sam co vong lam lai qua nhanh tu choi la hop le', () => {
    assert.deepEqual(validateProcessGraph(purchase()), []);
  });

  it('so do tuan tu chuyen tu danh sach buoc la hop le', () => {
    const g = linearStepsToGraph([
      { name: 'A', step_type: 'task', assignee_type: 'requester' },
      { name: 'B', step_type: 'approval', assignee_type: 'role', assignee_role: 'hr' },
    ]);
    assert.deepEqual(validateProcessGraph(g), []);
    assert.equal(g.edges.find((e) => e.source === 's2')?.branch, 'approved');
  });

  it('bao loi thieu / thua nut bat dau va thieu nut ket thuc', () => {
    const g = purchase();
    assert.ok(messages(withNodes(g, (n) => n.filter((x) => x.type !== 'start'))).some((m) => m.includes('đúng 1 nút bắt đầu')));
    const two = withNodes(g, (n) => [...n, { id: 'start2', type: 'start', x: 0, y: 0, data: { name: 'B' } }]);
    assert.ok(validateProcessGraph(two).some((i) => i.nodeId === 'start2' && i.message.includes('chỉ được có 1 nút bắt đầu')));
    const noEnd: ProcessGraph = { ...g, nodes: g.nodes.filter((x) => x.type !== 'end'), edges: g.edges.filter((e) => e.target !== 'end' && e.target !== 'no') };
    assert.ok(messages(noEnd).some((m) => m.includes('ít nhất 1 nút kết thúc')));
  });

  it('task phai co dung 1 canh ra', () => {
    const g = purchase();
    const noOut = { ...g, edges: g.edges.filter((e) => e.id !== 'e7') };
    assert.ok(validateProcessGraph(noOut).some((i) => i.nodeId === 'buy' && i.message.includes('chưa nối tới bước tiếp theo')));
    const two = { ...g, edges: [...g.edges, { id: 'e8', source: 'buy', target: 'no', branch: 'next' as const }] };
    assert.ok(validateProcessGraph(two).some((i) => i.nodeId === 'buy' && i.message.includes('chỉ được có 1 bước tiếp theo')));
  });

  it('phe duyet can 1 nhanh duyet va toi da 1 nhanh tu choi', () => {
    const g = purchase();
    const noApproved = { ...g, edges: g.edges.filter((e) => e.id !== 'e3') };
    assert.ok(validateProcessGraph(noApproved).some((i) => i.nodeId === 'head' && i.message.includes('chưa nối nhánh “Duyệt”')));
    const twoRejected = { ...g, edges: [...g.edges, { id: 'e9', source: 'acct', target: 'end', branch: 'rejected' as const }] };
    assert.ok(validateProcessGraph(twoRejected).some((i) => i.nodeId === 'acct' && i.message.includes('chỉ được có 1 nhánh “Từ chối”')));
    const wrongBranch = { ...g, edges: g.edges.map((e) => (e.id === 'e2' ? { ...e, branch: 'approved' as const } : e)) };
    assert.ok(validateProcessGraph(wrongBranch).some((i) => i.nodeId === 'need' && i.message.includes('nhánh liên kết không hợp lệ')));
  });

  it('phe duyet khong co nhanh tu choi van hop le', () => {
    const g = purchase();
    const ok = { ...g, nodes: g.nodes.filter((n) => n.id !== 'no'), edges: g.edges.filter((e) => e.id !== 'e6' && e.id !== 'e4') };
    assert.deepEqual(validateProcessGraph(ok), []);
  });

  it('khong cho phep vong lap khong qua nhanh tu choi', () => {
    const g = purchase();
    // Duyet quay lai buoc nhu cau -> vong lap tien
    const loop = { ...g, edges: g.edges.map((e) => (e.id === 'e3' ? { ...e, target: 'need' } : e)) };
    assert.ok(messages(loop).some((m) => m.startsWith('Vòng lặp không qua nhánh “Từ chối”')));
  });

  it('bao nut khong den duoc tu bat dau va nut khong toi duoc ket thuc', () => {
    const g = purchase();
    const orphan = withNodes(g, (n) => [...n, { id: 'x', type: 'task', x: 0, y: 0, data: step('Lẻ loi') }]);
    const issues = validateProcessGraph({ ...orphan, edges: [...orphan.edges, { id: 'ex', source: 'x', target: 'end', branch: 'next' }] });
    assert.ok(issues.some((i) => i.nodeId === 'x' && i.message.includes('không có đường đi từ nút bắt đầu')));
    // Vong lam lai khong co loi ra: tu choi quay lai, nhung nhanh duyet cung quay lai qua 1 task khac
    const trapped: ProcessGraph = {
      version: 1,
      nodes: [
        { id: 'start', type: 'start', x: 0, y: 0, data: { name: 'S' } },
        { id: 'a', type: 'task', x: 0, y: 0, data: step('A') },
        { id: 'b', type: 'approval', x: 0, y: 0, data: step('B') },
        { id: 'end', type: 'end', x: 0, y: 0, data: { name: 'E' } },
      ],
      edges: [
        { id: '1', source: 'start', target: 'a', branch: 'next' },
        { id: '2', source: 'a', target: 'b', branch: 'next' },
        { id: '3', source: 'b', target: 'a', branch: 'rejected' },
      ],
    };
    const t = validateProcessGraph(trapped);
    assert.ok(t.some((i) => i.nodeId === 'a' && i.message.includes('không có đường đi tới nút kết thúc')));
    assert.ok(t.some((i) => i.nodeId === 'b' && i.message.includes('chưa nối nhánh “Duyệt”')));
  });

  it('kiem tra truong bat buoc cua buoc', () => {
    const g = withNodes(purchase(), (n) =>
      n.map((x) =>
        x.id === 'buy'
          ? { ...x, data: { ...x.data, name: ' ', assignee_type: 'role' as const, assignee_role: null } }
          : x.id === 'acct'
            ? { ...x, data: { ...x.data, assignee_type: 'user' as const, assignee_user_id: null, duration_days: 400 } }
            : x,
      ),
    );
    const issues = validateProcessGraph(g);
    assert.ok(issues.some((i) => i.nodeId === 'buy' && i.message.includes('chưa nhập tên bước')));
    assert.ok(issues.some((i) => i.nodeId === 'buy' && i.message.includes('chưa chọn vai trò')));
    assert.ok(issues.some((i) => i.nodeId === 'acct' && i.message.includes('chưa chọn người phụ trách')));
    assert.ok(issues.some((i) => i.nodeId === 'acct' && i.message.includes('thời hạn')));
  });

  it('khong cho noi vao chinh no / ve nut bat dau', () => {
    const g = purchase();
    const self = { ...g, edges: [...g.edges, { id: 's', source: 'head', target: 'head', branch: 'rejected' as const }].filter((e) => e.id !== 'e4') };
    assert.ok(messages(self).some((m) => m.includes('không được nối vào chính nó')));
    const toStart = { ...g, edges: g.edges.map((e) => (e.id === 'e4' ? { ...e, target: 'start' } : e)) };
    assert.ok(messages(toStart).some((m) => m.includes('nối ngược về nút bắt đầu')));
  });
});

describe('tien ich so do', () => {
  it('duong chinh di theo nhanh tiep theo / duyet', () => {
    const g = purchase();
    assert.deepEqual(mainPath(g).map((n) => n.id), ['need', 'head', 'acct', 'buy']);
    assert.equal(nextNodeId(g, 'acct', 'rejected'), 'no');
    const s = processGraphSummary(g);
    assert.equal(s.step_count, 4);
    assert.equal(s.main_days, 1 + 2 + 3 + 5);
    assert.equal(s.has_branches, true);
  });

  it('thu tu buoc: duong chinh truoc, nhanh phu sau', () => {
    const g = purchase();
    g.nodes.push({ id: 'notify', type: 'task', x: 0, y: 0, data: step('Báo người đề xuất') });
    g.edges = g.edges.map((e) => (e.id === 'e6' ? { ...e, target: 'notify' } : e));
    g.edges.push({ id: 'e10', source: 'notify', target: 'no', branch: 'next' });
    assert.deepEqual(stepNodesInOrder(g).map((n) => n.id), ['need', 'head', 'acct', 'buy', 'notify']);
  });

  it('doc so do tu chuoi JSON', () => {
    const g = purchase();
    assert.deepEqual(parseProcessGraph(JSON.stringify(g))?.nodes.length, g.nodes.length);
    assert.equal(parseProcessGraph('khong phai json'), null);
    assert.equal(parseProcessGraph({ nodes: 1 }), null);
  });

  it('tu sap xep: duong chinh thang cot, nut nhanh sang phai, tang tang dan', () => {
    const g = autoLayoutGraph(purchase());
    const at = (id: string) => g.nodes.find((n) => n.id === id)!;
    const cx = (id: string) => at(id).x + (at(id).type === 'task' || at(id).type === 'approval' ? 124 : 84);
    for (const id of ['start', 'need', 'head', 'acct', 'buy', 'end']) assert.equal(cx(id), 0, id);
    assert.ok(cx('no') > 0);
    assert.ok(at('need').y < at('head').y && at('head').y < at('acct').y && at('acct').y < at('buy').y && at('buy').y < at('end').y);
    assert.equal(at('no').y, at('buy').y);
  });

  it('trang thai chay: vong lam lai va nut ket thuc', () => {
    const g = purchase();
    const run = runOverlay(
      g,
      [
        { node_id: 'need', sort_order: 1, status: 'done' },
        { node_id: 'head', sort_order: 2, status: 'rejected' },
        { node_id: 'need', sort_order: 3, status: 'done' },
        { node_id: 'head', sort_order: 4, status: 'done' },
        { node_id: 'acct', sort_order: 5, status: 'rejected' },
      ],
      'no',
    );
    assert.equal(run.nodes.need, 'done');
    assert.equal(run.nodes.head, 'done');
    assert.equal(run.nodes.acct, 'rejected');
    assert.equal(run.nodes.no, 'reached');
    assert.equal(run.nodes.buy, undefined);
    assert.equal(run.visits.need, 2);
    assert.deepEqual([...run.edges].sort(), ['e1', 'e2', 'e3', 'e4', 'e6']);
  });
});
