'use client';

import { Background, BackgroundVariant, Controls, ReactFlow, ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './process-flow.css';
import { useMemo } from 'react';
import { runOverlay, type ProcessGraph, type RunStepLike } from '@/lib/process-graph';
import { FlowDisplayContext, graphToFlow, processNodeTypes, type FlowDisplay } from './ProcessFlowNodes';

interface Props {
  graph: ProcessGraph;
  /** Cac lan kich hoat buoc cua phieu (node_id, thu tu, trang thai) */
  steps: RunStepLike[];
  endNodeId: string | null;
  /** Dong phu cua tung nut (nguoi phu trach · thoi han) */
  subtitles: Record<string, string>;
  height?: number;
}

const LEGEND: { cls: string; label: string }[] = [
  { cls: 'bg-emerald-500', label: 'Hoàn thành' },
  { cls: 'bg-blue-500', label: 'Đang xử lý' },
  { cls: 'bg-red-500', label: 'Từ chối' },
  { cls: 'bg-slate-300', label: 'Chưa tới' },
];

/** So do quy trinh chi xem, to mau theo trang thai cac buoc cua phieu */
export function ProcessGraphView({ graph, steps, endNodeId, subtitles, height = 620 }: Props) {
  const overlay = useMemo(() => runOverlay(graph, steps, endNodeId), [graph, steps, endNodeId]);
  const flow = useMemo(() => graphToFlow(graph, { readonly: true, traversed: overlay.edges }), [graph, overlay]);
  const display = useMemo<FlowDisplay>(
    () => ({ issues: {}, readonly: true, subtitle: (n) => subtitles[n.id] ?? '', run: { nodes: overlay.nodes, visits: overlay.visits } }),
    [overlay, subtitles],
  );

  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-slate-200" style={{ height }}>
        <ReactFlowProvider>
          <FlowDisplayContext.Provider value={display}>
            <ReactFlow
              className="process-flow pf-readonly"
              nodes={flow.nodes}
              edges={flow.edges}
              nodeTypes={processNodeTypes}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              fitView
              fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
              minZoom={0.3}
              maxZoom={1.5}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </FlowDisplayContext.Provider>
        </ReactFlowProvider>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {LEGEND.map((l) => (
          <span key={l.label} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${l.cls}`} />
            {l.label}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-5 border-t-2 border-dashed border-red-400" />
          Nhánh từ chối
        </span>
      </div>
    </div>
  );
}
