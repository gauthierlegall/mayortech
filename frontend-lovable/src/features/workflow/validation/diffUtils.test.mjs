import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as diff from './diffUtils.ts';

test('la comparaison préserve les symboles et signale une différence de ponctuation', () => {
  const before = 'Plafond de 1 000 € : œuvre.';
  const after = 'Plafond de 1 000 € : œuvre !';
  const result = diff.computeWordDiff(before, after);
  assert.equal(result.hasChanges, true);
  assert.equal(result.parts.filter(part => part.type !== 'added').map(part => part.value).join(''), before);
  assert.equal(result.parts.filter(part => part.type !== 'removed').map(part => part.value).join(''), after);
});

test('les paragraphes internes et les articles ajoutés et retirés restent associés à leur numéro', () => {
  const before = 'Préambule\n\nARTICLE 1ER : Premier texte.\n\nPrécision.\n\nARTICLE 2 : Texte retiré.';
  const after = 'Préambule\n\nARTICLE 1ER : Premier texte.\n\nPrécision modifiée.\n\nARTICLE 3 : Texte ajouté.';
  const sections = diff.compareActSections(before, after);
  assert.equal(sections[0].changed, false);
  assert.deepEqual(sections.slice(1).map(item => [item.label, item.before, item.after]), [
    ['Article 1er', 'Premier texte.\n\nPrécision.', 'Premier texte.\n\nPrécision modifiée.'],
    ['Article 3', null, 'Texte ajouté.'],
    ['Article 2', 'Texte retiré.', null],
  ]);
});
