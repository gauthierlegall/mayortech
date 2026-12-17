import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCouncilDeadlines } from './council-deadlines.mjs';

test('calculates 5 clear days and 1-week deliberation publication for >= 3500 hab', () => {
  const res = computeCouncilDeadlines({
    sessionDate: '2026-12-22',
    stratum: 'gte_3500',
    urgent: false,
  });
  assert.equal(res.clearDays, 5);
  assert.equal(res.convocationIso, '2026-12-16');
  assert.equal(res.summaryNoteRequired, true);
  assert.equal(res.deliberationListIso, '2026-12-29');
  assert.equal(res.convocationArticle, 'cgct-l2121-12');
});

test('calculates 3 clear days for < 3500 hab and 1 clear day on urgent convocation', () => {
  const normalSmall = computeCouncilDeadlines({
    sessionDate: '2026-12-22',
    stratum: 'lt_3500',
    urgent: false,
  });
  assert.equal(normalSmall.clearDays, 3);
  assert.equal(normalSmall.convocationIso, '2026-12-18');
  assert.equal(normalSmall.summaryNoteRequired, false);

  const urgentSmall = computeCouncilDeadlines({
    sessionDate: '2026-12-22',
    stratum: 'lt_3500',
    urgent: true,
  });
  assert.equal(urgentSmall.clearDays, 1);
  assert.equal(urgentSmall.convocationArticle, 'cgct-l2121-11');

  const urgentLarge = computeCouncilDeadlines({
    sessionDate: '2026-12-22',
    stratum: 'gte_3500',
    urgent: true,
  });
  assert.equal(urgentLarge.clearDays, 1);
  assert.equal(urgentLarge.convocationIso, '2026-12-20');
  assert.equal(urgentLarge.convocationArticle, 'cgct-l2121-12');
});

test('rejects invalid dates such as impossible calendar days', () => {
  assert.throws(
    () => computeCouncilDeadlines({ sessionDate: '2026-02-30', stratum: 'lt_3500' }),
    /Date de séance invalide/,
  );
});
