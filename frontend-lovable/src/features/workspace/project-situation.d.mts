import type {CandidateRecord,SummaryRecord} from './ProjectPanels.types';

export function projectSituation(summaries:SummaryRecord[],confirmedFacts:CandidateRecord[]):{summary:SummaryRecord|null;facts:CandidateRecord[]};
