'use client';

import { useMemo } from 'react';
import {
  ACTION_DESCRIPTIONS,
  ACTION_LABELS,
  ACTIONS,
  MODULE_DEFINITIONS,
  MODULES,
  permissionKey,
  type Action,
  type Module,
} from '@/lib/permissions';

interface ModuleGroup {
  group: string;
  modules: Module[];
}

function groupModules(): ModuleGroup[] {
  const groups: ModuleGroup[] = [];
  for (const m of MODULES) {
    const g = MODULE_DEFINITIONS[m].group;
    const existing = groups.find((x) => x.group === g);
    if (existing) existing.modules.push(m);
    else groups.push({ group: g, modules: [m] });
  }
  return groups;
}

/** Toan bo khoa quyen hop le */
export const ALL_PERMISSION_KEYS: string[] = MODULES.flatMap((m) => MODULE_DEFINITIONS[m].actions.map((a) => permissionKey(m, a)));

/** Bat/tat 1 quyen, giu rang buoc: co bat ky quyen nao thi phai co 'view'; bo 'view' thi bo het */
function apply(next: Set<string>, module: Module, action: Action, on: boolean): void {
  const key = permissionKey(module, action);
  if (on) {
    next.add(key);
    if (action !== 'view') next.add(permissionKey(module, 'view'));
  } else {
    next.delete(key);
    if (action === 'view') {
      for (const a of MODULE_DEFINITIONS[module].actions) next.delete(permissionKey(module, a));
    }
  }
}

export interface PermissionGridProps {
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  disabled?: boolean;
}

/** Luoi tick quyen module x hanh dong (component dieu khien - controlled) */
export function PermissionGrid({ selected, onChange, disabled = false }: PermissionGridProps) {
  const groups = useMemo(groupModules, []);

  function toggle(module: Module, action: Action): void {
    const next = new Set(selected);
    apply(next, module, action, !selected.has(permissionKey(module, action)));
    onChange(next);
  }

  function toggleRow(module: Module): void {
    const actions = MODULE_DEFINITIONS[module].actions;
    const allOn = actions.every((a) => selected.has(permissionKey(module, a)));
    const next = new Set(selected);
    for (const a of actions) {
      if (allOn) next.delete(permissionKey(module, a));
      else next.add(permissionKey(module, a));
    }
    onChange(next);
  }

  function toggleColumn(action: Action): void {
    const modules = MODULES.filter((m) => MODULE_DEFINITIONS[m].actions.includes(action));
    const allOn = modules.every((m) => selected.has(permissionKey(m, action)));
    const next = new Set(selected);
    for (const m of modules) apply(next, m, action, !allOn);
    onChange(next);
  }

  const checkboxCls = 'h-4 w-4 cursor-pointer rounded border-slate-300 accent-brand-600 disabled:cursor-not-allowed';

  return (
    <div className="overflow-x-auto">
      <table className="table-base">
        <thead>
          <tr>
            <th className="w-64">Chức năng</th>
            {ACTIONS.map((a) => (
              <th key={a} className="text-center" title={ACTION_DESCRIPTIONS[a]}>
                {disabled ? (
                  ACTION_LABELS[a]
                ) : (
                  <button type="button" onClick={() => toggleColumn(a)} className="uppercase hover:text-brand-700">
                    {ACTION_LABELS[a]}
                  </button>
                )}
              </th>
            ))}
            <th className="w-24 text-center">Cả dòng</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {groups.map((g) => (
            <GroupRows key={g.group} group={g} selected={selected} disabled={disabled} onToggle={toggle} onToggleRow={toggleRow} checkboxCls={checkboxCls} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GroupRows({
  group,
  selected,
  disabled,
  onToggle,
  onToggleRow,
  checkboxCls,
}: {
  group: ModuleGroup;
  selected: Set<string>;
  disabled: boolean;
  onToggle: (m: Module, a: Action) => void;
  onToggleRow: (m: Module) => void;
  checkboxCls: string;
}) {
  return (
    <>
      <tr className="bg-slate-50/80">
        <td colSpan={ACTIONS.length + 2} className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {group.group}
        </td>
      </tr>
      {group.modules.map((m) => {
        const def = MODULE_DEFINITIONS[m];
        const rowAll = def.actions.every((a) => selected.has(permissionKey(m, a)));
        return (
          <tr key={m} className="hover:bg-slate-50/70">
            <td className="font-medium text-slate-700">{def.label}</td>
            {ACTIONS.map((a) => (
              <td key={a} className="text-center">
                {def.actions.includes(a) ? (
                  <input
                    type="checkbox"
                    aria-label={`${def.label} - ${ACTION_LABELS[a]}`}
                    checked={selected.has(permissionKey(m, a))}
                    disabled={disabled}
                    onChange={() => onToggle(m, a)}
                    className={checkboxCls}
                  />
                ) : (
                  <span className="text-slate-300">—</span>
                )}
              </td>
            ))}
            <td className="text-center">
              <input
                type="checkbox"
                aria-label={`${def.label} - tất cả`}
                checked={rowAll}
                disabled={disabled}
                onChange={() => onToggleRow(m)}
                className={checkboxCls}
              />
            </td>
          </tr>
        );
      })}
    </>
  );
}
