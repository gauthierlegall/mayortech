/**
 * Utilitaire de comparaison mot-à-mot (Diff) pour les actes juridiques municipaux.
 * Implémentation déterministe basée sur le Plus Long Sous-Ensemble Commun (LCS).
 * Zéro dépendance externe, typographie éditoriale Civic Craft.
 */

export interface DiffPart {
  type: 'added' | 'removed' | 'unchanged';
  value: string;
}

export interface DiffSummary {
  parts: DiffPart[];
  additionsCount: number;
  deletionsCount: number;
  hasChanges: boolean;
}

/**
 * Découpe un texte en jetons (mots, espaces et ponctuation).
 */
function tokenize(text: string): string[] {
  return text.match(/[\p{L}\p{M}\p{N}]+(?:['’\-][\p{L}\p{M}\p{N}]+)*|\s+|[^\s]/gu) ?? [];
}

interface ActSection {
  id: string;
  label: string | null;
  content: string;
}

export function splitActSections(text: string): ActSection[] {
  const headings = Array.from(text.matchAll(/^[ \t]*ARTICLE[ \t]+(\d+(?:ER|RE|[ \t]+(?:BIS|TER|QUATER))?|PREMIER|[IVXLCDM]+)[ \t]*[:–—.][ \t]*/gimu));
  if (!headings.length) return [{id: 'texte', label: null, content: text.trim()}];

  const sections: ActSection[] = [];
  const preamble = text.slice(0, headings[0].index).trim();
  if (preamble) sections.push({id: 'preambule', label: 'Préambule', content: preamble});
  const occurrences = new Map<string, number>();
  headings.forEach((heading, index) => {
    const number = heading[1].replace(/[ \t]+/g, ' ').toLocaleLowerCase('fr');
    const occurrence = (occurrences.get(number) ?? 0) + 1;
    occurrences.set(number, occurrence);
    sections.push({
      id: `article-${number.replace(' ', '-')}-${occurrence}`,
      label: `Article ${number}`,
      content: text.slice(heading.index + heading[0].length, headings[index + 1]?.index).trim(),
    });
  });
  return sections;
}

export function compareActSections(oldText: string, newText: string) {
  const before = new Map(splitActSections(oldText).map(section => [section.id, section]));
  const after = new Map(splitActSections(newText).map(section => [section.id, section]));
  return [...new Set([...after.keys(), ...before.keys()])].map(id => {
    const oldSection = before.get(id);
    const newSection = after.get(id);
    return {
      id,
      label: newSection?.label ?? oldSection?.label ?? 'Texte de l’acte',
      before: oldSection?.content ?? null,
      after: newSection?.content ?? null,
      changed: oldSection?.content !== newSection?.content,
    };
  });
}

/**
 * Calcule le diff mot-à-mot entre deux versions d'un texte d'acte.
 */
export function computeWordDiff(oldText: string, newText: string): DiffSummary {
  if (oldText === newText) {
    return {
      parts: [{ type: 'unchanged', value: newText }],
      additionsCount: 0,
      deletionsCount: 0,
      hasChanges: false,
    };
  }

  const tokensA = tokenize(oldText);
  const tokensB = tokenize(newText);
  const n = tokensA.length;
  const m = tokensB.length;

  // An unusually large section stays readable as whole versions without allocating a quadratic matrix.
  if ((n + 1) * (m + 1) > 1_000_000) {
    const parts: DiffPart[] = [];
    if (oldText) parts.push({type: 'removed', value: oldText});
    if (newText) parts.push({type: 'added', value: newText});
    return {
      parts,
      additionsCount: tokensB.filter(isWord).length,
      deletionsCount: tokensA.filter(isWord).length,
      hasChanges: true,
    };
  }
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      if (tokensA[i] === tokensB[j]) {
        dp[i + 1][j + 1] = dp[i][j] + 1;
      } else {
        dp[i + 1][j + 1] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  // Remontée pour construire la séquence de diff
  const rawParts: DiffPart[] = [];
  let i = n;
  let j = m;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && tokensA[i - 1] === tokensB[j - 1]) {
      rawParts.push({ type: 'unchanged', value: tokensA[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      rawParts.push({ type: 'added', value: tokensB[j - 1] });
      j--;
    } else if (i > 0 && (j === 0 || dp[i][j - 1] < dp[i - 1][j])) {
      rawParts.push({ type: 'removed', value: tokensA[i - 1] });
      i--;
    }
  }

  rawParts.reverse();

  // Fusionner les morceaux contigus de même type
  const merged: DiffPart[] = [];
  let additionsCount = 0;
  let deletionsCount = 0;

  for (const part of rawParts) {
    // Compter les mots réels (ignorer les espaces purs dans le comptage statistique)
    if (part.type === 'added' && isWord(part.value)) additionsCount++;
    if (part.type === 'removed' && isWord(part.value)) deletionsCount++;

    if (merged.length > 0 && merged[merged.length - 1].type === part.type) {
      merged[merged.length - 1].value += part.value;
    } else {
      merged.push({ ...part });
    }
  }

  return {
    parts: merged,
    additionsCount,
    deletionsCount,
    hasChanges: true,
  };
}

function isWord(token: string) {
  return /[\p{L}\p{N}]/u.test(token);
}
