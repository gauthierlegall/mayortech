export function readFieldReports<T>(response: {items: T[]; total: number}): {items:T[]; total:number};
export function fieldReportTitle(detail: string, customTitle?: string): string;
export function submitTerrainQueue<T>(
 drafts: readonly T[], write: (draft: T) => Promise<unknown>,
 isCurrent: () => boolean, acknowledge: (draft: T) => void,
): Promise<number>;
