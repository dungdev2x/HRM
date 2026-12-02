/**
 * Cay cu phap truu tuong (AST) cua cong thuc.
 * Moi nut luu vi tri [start, end) trong chuoi goc de bao loi chinh xac.
 *
 * Vi du: LUONG_CB * NGAY_CONG / CONG_CHUAN
 *
 *              (/)
 *             /   \
 *          (*)    CONG_CHUAN
 *         /   \
 *   LUONG_CB  NGAY_CONG
 */

export type BinaryOperator = '+' | '-' | '*' | '/' | '%' | '^' | '=' | '<>' | '<' | '<=' | '>' | '>=' | 'AND' | 'OR';
export type UnaryOperator = '-' | '+' | 'NOT';

interface NodeBase {
  start: number;
  end: number;
}

export interface NumberNode extends NodeBase {
  type: 'number';
  value: number;
}

export interface IdentifierNode extends NodeBase {
  type: 'identifier';
  name: string;
}

export interface UnaryNode extends NodeBase {
  type: 'unary';
  operator: UnaryOperator;
  operand: FormulaNode;
}

export interface BinaryNode extends NodeBase {
  type: 'binary';
  operator: BinaryOperator;
  left: FormulaNode;
  right: FormulaNode;
  /** Vi tri cua chinh toan tu (de bao loi "chia cho 0" dung cho) */
  opStart: number;
  opEnd: number;
}

export interface CallNode extends NodeBase {
  type: 'call';
  name: string;
  /** Vi tri ten ham */
  nameEnd: number;
  args: FormulaNode[];
}

export type FormulaNode = NumberNode | IdentifierNode | UnaryNode | BinaryNode | CallNode;

/** In AST ve dang chuoi co ngoac day du - dung de kiem thu thu tu uu tien va hien thi */
export function printNode(node: FormulaNode): string {
  switch (node.type) {
    case 'number':
      return String(node.value);
    case 'identifier':
      return node.name;
    case 'unary':
      return node.operator === 'NOT' ? `(NOT ${printNode(node.operand)})` : `(${node.operator}${printNode(node.operand)})`;
    case 'binary':
      return `(${printNode(node.left)} ${node.operator} ${printNode(node.right)})`;
    case 'call':
      return `${node.name}(${node.args.map(printNode).join(', ')})`;
  }
}
