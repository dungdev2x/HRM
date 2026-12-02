'use client';

import { useMemo, useState } from 'react';
import { FUNCTIONS, PAYROLL_VARIABLES, VARIABLE_GROUP_LABELS, type VariableGroup } from '@/lib/formula';

export interface FormulaReferenceProps {
  /** Bam vao muc -> chen vao cong thuc (trong trinh soan thao); bo trong = chi tra cuu */
  onInsert?: (text: string) => void;
  /** Thanh phan khac trong phien ban (dung duoc nhu bien) */
  components?: { code: string; name: string }[];
  /** Gioi han chieu cao vung cuon */
  compact?: boolean;
}

type Tab = 'variables' | 'functions' | 'components' | 'syntax';

const OPERATORS: [string, string][] = [
  ['+  -  *  /', 'Cộng, trừ, nhân, chia'],
  ['%', 'Chia lấy dư'],
  ['^', 'Lũy thừa (kết hợp phải: 2^3^2 = 2^9)'],
  ['=  <>  <  <=  >  >=', 'So sánh, trả về 1 (đúng) hoặc 0 (sai)'],
  ['AND  OR  NOT', 'Phép logic; mọi số khác 0 được coi là đúng'],
  ['( )', 'Đổi thứ tự ưu tiên'],
  ['// ghi chú', 'Phần sau // đến hết dòng bị bỏ qua'],
];

/** Bang tra cuu bien, ham, cu phap cong thuc */
export function FormulaReference({ onInsert, components = [], compact = false }: FormulaReferenceProps) {
  const [tab, setTab] = useState<Tab>('variables');
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();

  const groups = useMemo(() => {
    const out = new Map<VariableGroup, typeof PAYROLL_VARIABLES>();
    for (const v of PAYROLL_VARIABLES) {
      if (term && !`${v.code} ${v.label}`.toLowerCase().includes(term)) continue;
      out.set(v.group, [...(out.get(v.group) ?? []), v]);
    }
    return [...out.entries()];
  }, [term]);
  const functions = Object.values(FUNCTIONS).filter((f) => !term || `${f.name} ${f.description}`.toLowerCase().includes(term));

  const tabs: [Tab, string][] = [
    ['variables', 'Biến'],
    ['functions', 'Hàm'],
    ...(components.length ? ([['components', 'Thành phần']] as [Tab, string][]) : []),
    ['syntax', 'Cú pháp'],
  ];
  const itemClass = onInsert
    ? 'w-full rounded-md px-2 py-1.5 text-left hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none'
    : 'w-full px-2 py-1.5 text-left';

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="tablist">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1 text-xs font-medium ${tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {(tab === 'variables' || tab === 'functions') && (
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm..."
            className="input h-8 max-w-40 py-1 text-xs"
            aria-label="Tìm biến hoặc hàm"
          />
        )}
      </div>
      {onInsert && tab !== 'syntax' && <p className="mb-2 text-xs text-slate-500">Bấm vào một mục để chèn vào vị trí con trỏ.</p>}

      <div className={`overflow-y-auto pr-1 ${compact ? 'max-h-72' : 'max-h-96'}`}>
        {tab === 'variables' &&
          groups.map(([group, vars]) => (
            <div key={group} className="mb-3">
              <p className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{VARIABLE_GROUP_LABELS[group]}</p>
              {vars.map((v) => (
                <button key={v.code} type="button" disabled={!onInsert} onClick={() => onInsert?.(v.code)} className={itemClass} title={v.description}>
                  <span className="font-mono text-xs font-semibold text-brand-700">{v.code}</span>
                  <span className="ml-2 text-xs text-slate-600">
                    {v.label} <span className="text-slate-400">({v.unit})</span>
                  </span>
                  {!compact && <span className="block text-xs text-slate-400">{v.description}</span>}
                </button>
              ))}
            </div>
          ))}

        {tab === 'functions' &&
          functions.map((f) => (
            <button key={f.name} type="button" disabled={!onInsert} onClick={() => onInsert?.(`${f.name}(`)} className={`${itemClass} mb-1`}>
              <span className="font-mono text-xs font-semibold text-brand-700">{f.signature}</span>
              <span className="block text-xs text-slate-600">{f.description}</span>
              <span className="block font-mono text-xs text-slate-400">VD: {f.example}</span>
            </button>
          ))}

        {tab === 'components' &&
          components.map((c) => (
            <button key={c.code} type="button" disabled={!onInsert} onClick={() => onInsert?.(c.code)} className={itemClass}>
              <span className="font-mono text-xs font-semibold text-violet-700">{c.code}</span>
              <span className="ml-2 text-xs text-slate-600">{c.name}</span>
            </button>
          ))}

        {tab === 'syntax' && (
          <div className="space-y-3 text-xs text-slate-600">
            <table className="w-full">
              <tbody className="divide-y divide-slate-100">
                {OPERATORS.map(([op, desc]) => (
                  <tr key={op}>
                    <td className="py-1.5 pr-3 font-mono font-semibold whitespace-nowrap text-slate-800">{op}</td>
                    <td className="py-1.5">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="list-disc space-y-1 pl-4">
              <li>Số thập phân dùng dấu chấm (1.5); có thể viết 1_000_000 cho dễ đọc.</li>
              <li>Tên biến, hàm không phân biệt hoa thường và không dùng dấu tiếng Việt.</li>
              <li>Tham số của hàm ngăn cách bằng dấu phẩy.</li>
              <li>Thành phần có thể dùng giá trị của thành phần khác qua mã của nó; hệ thống tự sắp thứ tự tính và báo lỗi nếu có phụ thuộc vòng.</li>
              <li>Chia cho 0 sẽ báo lỗi — dùng IF(CONG_CHUAN &gt; 0, ..., 0) để phòng tránh.</li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
