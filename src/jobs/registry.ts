import 'server-only';
import type { JobDefinition } from './types';

declare global {
  // eslint-disable-next-line no-var
  var __hrmJobRegistry: Map<string, JobDefinition> | undefined;
}

function store(): Map<string, JobDefinition> {
  return (globalThis.__hrmJobRegistry ??= new Map());
}

/** Dang ky (hoac ghi de) 1 tac vu */
export function registerJob(def: JobDefinition): void {
  store().set(def.key, def);
}

export function getJob(key: string): JobDefinition | undefined {
  return store().get(key);
}

export function listJobs(): JobDefinition[] {
  return Array.from(store().values());
}
