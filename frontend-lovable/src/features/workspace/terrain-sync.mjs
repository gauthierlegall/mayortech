export function readFieldReports(response) {
 if (!Array.isArray(response?.items) || !Number.isSafeInteger(response.total) || response.total < response.items.length) {
  throw Error('La liste des constats n’a pas pu être chargée.');
 }
 return {items: response.items, total: response.total};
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
