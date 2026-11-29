export function projectSituation(summaries, confirmedFacts) {
 return {
  summary: summaries.find(summary => summary.status === 'approved' && !summary.stale && !summary.coverage_stale) ?? null,
  facts: confirmedFacts.filter(fact => !fact.field.startsWith('action.')),
 };
}
