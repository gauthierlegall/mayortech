export function quickSignReceipt(
 ok: boolean,
 payload: unknown,
 decision: 'signed' | 'returned',
 dossierId: string,
): {decision: 'signed' | 'returned'; timestamp: string | null} | null;
