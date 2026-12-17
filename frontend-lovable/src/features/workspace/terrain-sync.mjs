export function readFieldReports(response) {
 if (!Array.isArray(response?.items) || !Number.isSafeInteger(response.total) || response.total < response.items.length) {
  throw Error('La liste des constats n’a pas pu être chargée.');
 }
 return {items: response.items, total: response.total};
}

export function fieldReportTitle(detail, customTitle = '') {
 if (customTitle.trim()) return customTitle.trim();
 const firstLine = detail.split(/\r?\n/).map(line => line.trim()).find(Boolean);
 return firstLine?.slice(0, 50).trimEnd() || 'Constat terrain';
}

export async function submitTerrainQueue(drafts, write, isCurrent, acknowledge) {
 let count = 0;
 for (const draft of drafts) {
  if (!isCurrent()) return count;
  await write(draft);
  if (!isCurrent()) return count;
  acknowledge(draft);
  count++;
 }
 return count;
}

export function terrainQueueStorageKey(tenantId = '', actorId = '') {
 if (typeof tenantId !== 'string' || !tenantId || typeof actorId !== 'string' || !actorId) return null;
 return `mandat:terrain-queue:${tenantId}:${actorId}`;
}

export function loadTerrainQueue(storage, key) {
 if (!storage || !key) return [];
 try {
  const raw = storage.getItem(key);
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
   item => item && typeof item === 'object' && typeof item.client_id === 'string' && typeof item.project_id === 'string' && typeof item.detail === 'string',
  );
 } catch {
  return [];
 }
}

export function saveTerrainQueue(storage, key, items) {
 if (!storage || !key) return;
 try {
  if (!Array.isArray(items) || items.length === 0) storage.removeItem(key);
  else storage.setItem(key, JSON.stringify(items));
 } catch {}
}
