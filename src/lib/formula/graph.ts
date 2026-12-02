/**
 * Phan tich phu thuoc giua cac thanh phan luong va sap xep thu tu tinh.
 *
 * Moi thanh phan la mot dinh cua do thi co huong; canh A -> B nghia la "B dung A trong cong thuc",
 * tuc A phai duoc tinh truoc B. Thu tu tinh hop le chinh la mot thu tu topo cua do thi.
 *
 * Thuat toan Kahn (O(V + E)):
 *   1. Dem ban bac vao (in-degree) cua moi dinh = so thanh phan ma no phu thuoc.
 *   2. Dua cac dinh co ban bac vao = 0 vao hang doi (khong phu thuoc ai -> tinh duoc ngay).
 *   3. Lay dinh ra khoi hang doi, ghi vao ket qua; giam ban bac vao cua cac dinh dung no.
 *      Dinh nao ve 0 thi dua vao hang doi.
 *   4. Neu ket qua thieu dinh -> cac dinh con lai nam tren (hoac phu thuoc vao) mot chu trinh.
 * Hang doi luon uu tien dinh co thu tu khai bao nho hon de ket qua on dinh, de doc.
 *
 * Khi co chu trinh, dung DFS to mau (trang/xam/den) tren cac dinh con lai de lay duong di cu the,
 * vd ["A", "B", "A"] -> hien thi "A → B → A".
 */
import type { FormulaNode, IdentifierNode } from './ast';

/** Lay cac nut ten (bien / thanh phan) trong AST theo thu tu xuat hien (khong gom ten ham) */
export function collectIdentifierNodes(node: FormulaNode, out: IdentifierNode[] = []): IdentifierNode[] {
  switch (node.type) {
    case 'identifier':
      out.push(node);
      break;
    case 'unary':
      collectIdentifierNodes(node.operand, out);
      break;
    case 'binary':
      collectIdentifierNodes(node.left, out);
      collectIdentifierNodes(node.right, out);
      break;
    case 'call':
      for (const a of node.args) collectIdentifierNodes(a, out);
      break;
    case 'number':
      break;
  }
  return out;
}

/** Tap ten duy nhat duoc tham chieu trong AST */
export function collectIdentifiers(node: FormulaNode): Set<string> {
  return new Set(collectIdentifierNodes(node).map((n) => n.name));
}

export interface TopoResult {
  /** Thu tu tinh (chi gom cac dinh khong vuong chu trinh) */
  order: string[];
  /** Duong chu trinh dau tien tim thay, vd ["A", "B", "A"]; null neu khong co */
  cycle: string[] | null;
  /** Cac dinh khong sap xep duoc (nam tren chu trinh hoac phu thuoc vao chu trinh) */
  blocked: string[];
}

/**
 * Sap xep topo theo Kahn.
 * @param nodes danh sach dinh theo thu tu khai bao (sort_order)
 * @param deps  deps.get(X) = cac dinh ma X phu thuoc (chi tinh cac dinh trong `nodes`)
 */
export function topologicalSort(nodes: string[], deps: Map<string, string[]>): TopoResult {
  const index = new Map(nodes.map((n, i) => [n, i]));
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>(nodes.map((n) => [n, []]));

  for (const n of nodes) {
    const list = [...new Set(deps.get(n) ?? [])].filter((d) => index.has(d));
    inDegree.set(n, list.length);
    for (const d of list) dependents.get(d)!.push(n);
  }

  // Hang doi uu tien theo thu tu khai bao (so dinh nho nen dung mang + sap xep la du)
  const queue = nodes.filter((n) => inDegree.get(n) === 0);
  const order: string[] = [];
  while (queue.length > 0) {
    queue.sort((a, b) => index.get(a)! - index.get(b)!);
    const n = queue.shift()!;
    order.push(n);
    for (const m of dependents.get(n)!) {
      const d = inDegree.get(m)! - 1;
      inDegree.set(m, d);
      if (d === 0) queue.push(m);
    }
  }

  if (order.length === nodes.length) return { order, cycle: null, blocked: [] };
  const done = new Set(order);
  const blocked = nodes.filter((n) => !done.has(n));
  return { order, cycle: findCycle(blocked, deps), blocked };
}

/** DFS to mau tim mot chu trinh trong tap dinh con lai */
function findCycle(candidates: string[], deps: Map<string, string[]>): string[] | null {
  const allowed = new Set(candidates);
  const WHITE = 0;
  const GRAY = 1; // dang nam tren ngan xep DFS
  const BLACK = 2; // da xet xong
  const color = new Map<string, number>(candidates.map((n) => [n, WHITE]));
  const stack: string[] = [];

  const visit = (n: string): string[] | null => {
    color.set(n, GRAY);
    stack.push(n);
    for (const d of deps.get(n) ?? []) {
      if (!allowed.has(d)) continue;
      if (color.get(d) === GRAY) {
        // Gap lai dinh dang tren ngan xep -> chu trinh. Doc theo chieu "dung":
        // [A, B, A] nghia la A dung B, B lai dung A.
        const cyc = stack.slice(stack.indexOf(d));
        return [...cyc, d];
      }
      if (color.get(d) === WHITE) {
        const found = visit(d);
        if (found) return found;
      }
    }
    stack.pop();
    color.set(n, BLACK);
    return null;
  };

  for (const n of candidates) {
    if (color.get(n) === WHITE) {
      const found = visit(n);
      if (found) return found;
    }
  }
  return null;
}

/** Hien thi chu trinh: ["A", "B", "A"] -> "A → B → A" */
export function formatCycle(cycle: string[]): string {
  return cycle.join(' → ');
}
