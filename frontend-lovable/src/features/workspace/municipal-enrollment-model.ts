export type EnrollmentGroup = 'structure' | 'modules' | 'workflows' | 'access';
export type EnrollmentDecision = 'confirmed' | 'excluded' | 'deferred' | 'pending';

export interface EnrollmentItem {
  id: string;
  group: EnrollmentGroup;
  label: string;
  detail: string;
  parent_id?: string | null;
  dependencies?: string[];
  source_ids: string[];
  decision: EnrollmentDecision;
  new_evidence?: boolean;
}

export interface EnrollmentItemCorrection {
  label: string;
  detail: string;
  parent_id?: string | null;
}

export interface EnrollmentSource {
  id: string;
  title: string;
  kind: 'web' | 'document' | 'answer';
  excerpt?: string;
  url?: string;
  locator?: string;
}

export interface EnrollmentState {
  revision: number;
  stage: 'interview' | 'review' | 'published';
  messages: Array<{role:'assistant' | 'user'; text:string}>;
  commune: {name:string; code?:string | null; fictional?:boolean} | null;
  commune_choices: Array<{name:string; code:string; department?:string | null}>;
  sources: EnrollmentSource[];
  items: EnrollmentItem[];
  research: 'idle' | 'pending' | 'ready' | 'unavailable';
  published_at?: string | null;
  published_items?: EnrollmentItem[];
}

export function latestEnrollment<T extends {revision:number}>(current:T | null, incoming:T):T {
  return current && current.revision > incoming.revision ? current : incoming;
}

export function prepareCorrection(original:EnrollmentItemCorrection, edit:EnrollmentItemCorrection, current:EnrollmentItemCorrection):Partial<EnrollmentItemCorrection> | null {
  const changes:Partial<EnrollmentItemCorrection> = {};
  for (const field of ['label', 'detail', 'parent_id'] as const) {
    const value = edit[field]?.trim();
    if (value === undefined || value === original[field] || value === current[field]) continue;
    if (original[field] !== current[field]) return null;
    changes[field] = value;
  }
  return changes;
}

export function enrollmentReadiness(items:EnrollmentItem[]) {
  const confirmed = items.filter(item => item.decision === 'confirmed');
  const pending = items.filter(item => item.decision === 'pending').length;
  const confirmedIds = new Set(confirmed.map(item => item.id));
  const missingDependency = confirmed.some(item =>
    (item.parent_id && !confirmedIds.has(item.parent_id)) ||
    item.dependencies?.some(id => !confirmedIds.has(id)),
  );
  return {
    pending,
    confirmed:confirmed.length,
    canPublish:pending === 0 && !missingDependency && confirmed.some(item => item.group === 'structure'),
  };
}

export function orderStructure(items:EnrollmentItem[]):Array<{item:EnrollmentItem; depth:number}> {
  const ids = new Set(items.map(item => item.id));
  const branches = new Map<string, EnrollmentItem[]>();
  for (const item of items) {
    if (!item.parent_id || !ids.has(item.parent_id)) continue;
    const siblings = branches.get(item.parent_id) ?? [];
    siblings.push(item);
    branches.set(item.parent_id, siblings);
  }
  const visited = new Set<string>();
  const rows:Array<{item:EnrollmentItem; depth:number}> = [];
  function visit(item:EnrollmentItem, depth:number) {
    if (visited.has(item.id)) return;
    visited.add(item.id);
    rows.push({item, depth});
    for (const child of branches.get(item.id) ?? []) visit(child, depth + 1);
  }
  for (const item of items) if (!item.parent_id || !ids.has(item.parent_id)) visit(item, 0);
  for (const item of items) visit(item, 0);
  return rows;
}

export function publicSourceHref(value?:string):string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}
