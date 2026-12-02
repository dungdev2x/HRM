'use client';

import { SelectField } from '@/components/ui/SelectField';
import {
  BRANCH_LABELS,
  optionsOf,
  type ApprovalFacts,
  type ConditionFieldDef,
  type OptionCatalog,
  type ResolvedPath,
  type WorkflowGraph,
} from '@/lib/approval-graph';

export interface SimulationPanelProps {
  graph: WorkflowGraph;
  fields: ConditionFieldDef[];
  catalog: OptionCatalog;
  facts: ApprovalFacts;
  onChangeFacts: (facts: ApprovalFacts) => void;
  result: ResolvedPath | null;
}

/** Truong duoc dung trong cac nut dieu kien (hien truoc), cac truong con lai an trong "Truong khac" */
function usedFieldKeys(graph: WorkflowGraph): Set<string> {
  const keys = new Set<string>();
  for (const n of graph.nodes) if (n.type === 'condition') n.data.rules.forEach((r) => keys.add(r.field));
  return keys;
}

function FactInput({ field, value, catalog, onChange }: { field: ConditionFieldDef; value: ApprovalFacts[string]; catalog: OptionCatalog; onChange: (v: ApprovalFacts[string]) => void }) {
  const id = `sim-${field.key}`;
  let control;
  if (field.type === 'enum') {
    control = <SelectField id={id} size="sm" options={optionsOf(field, catalog)} value={value === null || value === undefined ? '' : String(value)} onChange={(v) => onChange(v || null)} placeholder="Không có" />;
  } else if (field.type === 'boolean') {
    control = (
      <SelectField
        id={id}
        size="sm"
        options={[
          { value: 'true', label: 'Có' },
          { value: 'false', label: 'Không' },
        ]}
        value={value === null || value === undefined ? '' : String(value)}
        onChange={(v) => onChange(v === '' ? null : v === 'true')}
        placeholder="Không có"
        searchable={false}
      />
    );
  } else if (field.type === 'text') {
    control = <input id={id} className="input py-1.5 text-xs" value={String(value ?? '')} onChange={(e) => onChange(e.target.value || null)} />;
  } else {
    control = (
      <div className="relative">
        <input
          id={id}
          className="input py-1.5 pr-12 text-xs"
          type="number"
          step="any"
          value={value === null || value === undefined ? '' : String(value)}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        />
        {field.unit && <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-slate-400">{field.unit}</span>}
      </div>
    );
  }
  return (
    <div>
      <label htmlFor={id} className="label text-xs">
        {field.label}
      </label>
      {control}
    </div>
  );
}

/** Mo phong: nhap du lieu mau -> to sang duong di tren so do */
export function SimulationPanel({ graph, fields, catalog, facts, onChangeFacts, result }: SimulationPanelProps) {
  const used = usedFieldKeys(graph);
  const primary = fields.filter((f) => used.has(f.key));
  const others = fields.filter((f) => !used.has(f.key));
  const set = (key: string, v: ApprovalFacts[string]): void => onChangeFacts({ ...facts, [key]: v });
  const approvalCount = result?.steps.length ?? 0;

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-800">Mô phỏng luồng duyệt</h3>
        <p className="mt-1 text-xs text-slate-500">Nhập dữ liệu của một đơn mẫu, đường đi tương ứng được tô sáng trên sơ đồ.</p>
      </div>

      {primary.length === 0 ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">Sơ đồ chưa có điều kiện nào: mọi đơn đi cùng một đường.</p>
      ) : (
        <div className="space-y-3">
          {primary.map((f) => (
            <FactInput key={f.key} field={f} value={facts[f.key] ?? null} catalog={catalog} onChange={(v) => set(f.key, v)} />
          ))}
        </div>
      )}
      {others.length > 0 && (
        <details className="rounded-lg border border-slate-200 px-3 py-2">
          <summary className="cursor-pointer text-xs font-medium text-slate-600">Trường khác ({others.length})</summary>
          <div className="mt-3 space-y-3">
            {others.map((f) => (
              <FactInput key={f.key} field={f} value={facts[f.key] ?? null} catalog={catalog} onChange={(v) => set(f.key, v)} />
            ))}
          </div>
        </details>
      )}

      <div className="rounded-lg border border-brand-200 bg-brand-50 p-3" aria-live="polite">
        <p className="text-xs font-semibold text-brand-700">Kết quả</p>
        {!result ? null : result.error ? (
          <p className="mt-1 text-xs text-red-700">{result.error}</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-800">
              Đơn cần <span className="font-semibold">{approvalCount} bước duyệt</span>
            </p>
            <ol className="mt-2 space-y-1.5 text-xs">
              {result.route.map((r, i) => (
                <li key={`${r.node_id}-${i}`} className="flex gap-2">
                  <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                  <span className="text-slate-700">
                    {r.type === 'condition' ? (
                      <>
                        {r.detail ?? r.name}?{' '}
                        <span className={`font-semibold ${r.result === 'yes' ? 'text-emerald-700' : 'text-red-700'}`}>{BRANCH_LABELS[r.result ?? 'no']}</span>
                      </>
                    ) : r.type === 'approval' ? (
                      <span className="font-medium">{r.name}</span>
                    ) : (
                      r.name
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
    </div>
  );
}
