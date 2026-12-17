export type CouncilStratum = 'lt_3500' | 'gte_3500';

export interface CouncilDeadlinesResult {
  sessionIso: string;
  sessionHuman: string;
  clearDays: number;
  urgent: boolean;
  stratum: CouncilStratum;
  convocationArticle: 'cgct-l2121-11' | 'cgct-l2121-12';
  convocationIso: string;
  convocationHuman: string;
  summaryNoteRequired: boolean;
  summaryNoteLabel: string;
  deliberationListIso: string;
  deliberationListHuman: string;
  pvRule: string;
}

export function computeCouncilDeadlines(input: {
  sessionDate: string;
  stratum?: CouncilStratum;
  urgent?: boolean;
}): CouncilDeadlinesResult;
