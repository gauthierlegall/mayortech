export function readFieldReports<T>(response: {items: T[]; total: number}): {items:T[]; total:number};
export function submitTerrainQueue<T>(
 drafts: readonly T[], write: (draft: T) => Promise<unknown>,
 isCurrent: () => boolean, acknowledge: (draft: T) => void,
): Promise<number>;
