import Link from 'next/link';
import { Badge } from '@/components/ui/Badge';
import type { DepartmentTreeNode } from '@/types';
import { TreeControls } from './TreeControls';

function ChevronIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-open/node:rotate-90"
    >
      <path
        fillRule="evenodd"
        d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.17 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

/** Noi dung 1 dong trong cay: ten, ma, truong phong, so nhan su */
function NodeRow({ node }: { node: DepartmentTreeNode }) {
  const hasChildren = node.children.length > 0;
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
      <Link href={`/departments/${node.id}`} className="font-medium text-slate-800 hover:text-brand-700">
        {node.name}
      </Link>
      <span className="font-mono text-xs text-slate-400">{node.code}</span>
      {!node.is_active && <Badge tone="gray">Ngừng hoạt động</Badge>}
      <span className="ml-auto flex items-center gap-3 text-xs text-slate-500">
        <span className="hidden sm:inline">{node.manager_name ? `Trưởng phòng: ${node.manager_name}` : 'Chưa có trưởng phòng'}</span>
        <span
          className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 tabular-nums"
          title={hasChildren ? `${node.employee_count} trực tiếp, ${node.total_employee_count} tính cả phòng ban con` : undefined}
        >
          {hasChildren ? `${node.employee_count} / ${node.total_employee_count}` : node.employee_count} người
        </span>
      </span>
    </div>
  );
}

function TreeNode({ node }: { node: DepartmentTreeNode }) {
  if (node.children.length === 0) {
    return (
      <li>
        <div className="flex items-center gap-2 rounded-md px-2 py-2 hover:bg-slate-50">
          <span className="h-1.5 w-1.5 shrink-0 translate-x-[5px] rounded-full bg-slate-300" />
          <span className="w-2.5 shrink-0" />
          <NodeRow node={node} />
        </div>
      </li>
    );
  }
  return (
    <li>
      <details open className="group/node" data-tree-node>
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-2 py-2 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
          <ChevronIcon />
          <NodeRow node={node} />
        </summary>
        <ul className="ml-[17px] border-l border-slate-200 pl-3">
          {node.children.map((child) => (
            <TreeNode key={child.id} node={child} />
          ))}
        </ul>
      </details>
    </li>
  );
}

/** So do to chuc dang cay (Server Component) */
export function DepartmentTree({ roots }: { roots: DepartmentTreeNode[] }) {
  if (roots.length === 0) return <p className="px-5 py-10 text-center text-sm text-slate-400">Chưa có phòng ban</p>;
  const count = (nodes: DepartmentTreeNode[]): number => nodes.reduce((s, n) => s + 1 + count(n.children), 0);
  const total = roots.reduce((s, r) => s + r.total_employee_count, 0);
  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-2 text-xs text-slate-500">
        <span>
          {count(roots)} phòng ban · {total} nhân sự · số dạng <strong>a / b</strong> = trực tiếp / tính cả phòng ban con
        </span>
        <TreeControls />
      </div>
      <ul className="space-y-0.5 text-sm" data-department-tree>
        {roots.map((r) => (
          <TreeNode key={r.id} node={r} />
        ))}
      </ul>
    </div>
  );
}
