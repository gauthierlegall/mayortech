export function quickSignReceipt(ok, payload, decision, dossierId) {
 if (!ok || !dossierId || payload?.simulation !== true || payload.dossier_id !== dossierId || payload.action !== decision) return null;
 if (decision === 'returned' && payload.status === 'returned') return {decision, timestamp: null};
 if (decision !== 'signed' || payload.status !== 'success' || typeof payload.timestamp !== 'string'
     || !Number.isFinite(Date.parse(payload.timestamp))) return null;
 return {decision, timestamp: payload.timestamp};
}
