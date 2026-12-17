export function readFieldReports<T>(response: {items: T[]; total: number}): {items:T[]; total:number};
export function fieldReportTitle(detail: string, customTitle?: string): string;
export function submitTerrainQueue<T>(
 drafts: readonly T[], write: (draft: T) => Promise<unknown>,
 isCurrent: () => boolean, acknowledge: (draft: T) => void,
): Promise<number>;
export function terrainQueueStorageKey(tenantId?: string, actorId?: string): string | null;
export function loadTerrainQueue<T>(storage: Pick<Storage, 'getItem'> | null | undefined, key: string | null): T[];
export function saveTerrainQueue<T>(storage: Pick<Storage, 'setItem' | 'removeItem'> | null | undefined, key: string | null, items: readonly T[]): void;
