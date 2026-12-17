const FR_DATE = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function parseIsoDay(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month || utc.getUTCDate() !== day) {
    return null;
  }
  return utc;
}

function addUtcDays(date, deltaDays) {
  return new Date(date.getTime() + deltaDays * 86_400_000);
}

function toIsoDay(date) {
  return date.toISOString().slice(0, 10);
}

/**
 * Computes mandatory French CGCT council deadlines in clear days (jours francs):
 * neither the dispatch day nor the session day counts.
 */
export function computeCouncilDeadlines({ sessionDate, stratum = 'lt_3500', urgent = false }) {
  const sessionUtc = parseIsoDay(sessionDate);
  if (!sessionUtc) {
    throw new Error('Date de séance invalide (format AAAA-MM-JJ attendu).');
  }

  const isLarge = stratum === 'gte_3500';
  const clearDays = urgent ? 1 : isLarge ? 5 : 3;
  // Clear days require (clearDays + 1) calendar days before sessionDate.
  const convocationUtc = addUtcDays(sessionUtc, -(clearDays + 1));
  const deliberationListUtc = addUtcDays(sessionUtc, 7);

  return {
    sessionIso: toIsoDay(sessionUtc),
    sessionHuman: FR_DATE.format(sessionUtc),
    clearDays,
    urgent: Boolean(urgent),
    stratum: isLarge ? 'gte_3500' : 'lt_3500',
    convocationArticle: isLarge ? 'cgct-l2121-12' : 'cgct-l2121-11',
    convocationIso: toIsoDay(convocationUtc),
    convocationHuman: FR_DATE.format(convocationUtc),
    summaryNoteRequired: isLarge,
    summaryNoteLabel: isLarge
      ? 'Avec la convocation (obligatoire ≥ 3 500 hab.)'
      : 'Recommandée pour l’information des élus (< 3 500 hab.)',
    deliberationListIso: toIsoDay(deliberationListUtc),
    deliberationListHuman: FR_DATE.format(deliberationListUtc),
    pvRule: 'Au commencement de la séance suivante (puis publication électronique sous 1 semaine)',
  };
}
