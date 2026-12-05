import {useId, useMemo, useState} from 'react';
import {ArrowDown, ArrowUp} from 'lucide-react';
import {compareActSections, computeWordDiff} from './diffUtils';

interface ActComparisonProps {
  before?: string;
  after: string;
  version?: string;
}

type ComparisonLayout = 'inline' | 'split';
const layoutPreferenceKey = 'mandat.act-comparison-layout';

function readLayoutPreference(): ComparisonLayout {
  try {
    return sessionStorage.getItem(layoutPreferenceKey) === 'split' ? 'split' : 'inline';
  } catch {
    return 'inline';
  }
}

export function ActComparison({before, after, version}: ActComparisonProps) {
  const instanceId = useId();
  const [layout, setLayout] = useState(readLayoutPreference);
  const [selected, setSelected] = useState<string>();
  const sections = useMemo(() => before ? compareActSections(before, after) : [], [before, after]);
  const changes = sections.filter(section => section.changed);
  const activeIndex = Math.max(0, changes.findIndex(section => section.id === selected));

  function changeLayout(next: ComparisonLayout) {
    setLayout(next);
    try {
      sessionStorage.setItem(layoutPreferenceKey, next);
    } catch {
      // The current view remains usable when browser storage is disabled.
    }
  }

  function goToChange(index: number, focusHeading = false) {
    const section = changes[index];
    if (!section) return;
    setSelected(section.id);
    const heading = document.getElementById(`${instanceId}-${section.id}`);
    heading?.scrollIntoView({block: 'start'});
    if (focusHeading) heading?.focus({preventScroll: true});
  }

  return (
    <section className="act-comparison" aria-labelledby={`${instanceId}-title`}>
      <header className="act-comparison-heading">
        <h2 id={`${instanceId}-title`}>Comparer les versions</h2>
        {before ? <dl className="act-comparison-versions">
          <div><dt>Avant</dt><dd>Version précédente</dd></div>
          <div><dt>Après</dt><dd>{version ? `Version ${version}` : 'Version actuelle'}</dd></div>
        </dl> : <p>La version précédente est indisponible pour cet acte.</p>}
      </header>

      {before && changes.length > 0 && <>
        <div className="act-comparison-controls">
          <div role="group" aria-label="Disposition du comparatif" className="validation-segmented">
            <button type="button" aria-pressed={layout === 'inline'} onClick={() => changeLayout('inline')}>Intercalé</button>
            <button type="button" aria-pressed={layout === 'split'} onClick={() => changeLayout('split')}>Avant et après</button>
          </div>
          <div className="act-comparison-navigation">
            <button type="button" className="validation-secondary-button" aria-label="Modification précédente" title="Modification précédente" disabled={activeIndex === 0} onClick={() => goToChange(activeIndex - 1)}>
              <ArrowUp size={15} aria-hidden="true" />
            </button>
            <span role="status">{activeIndex + 1} sur {changes.length}</span>
            <button type="button" className="validation-secondary-button" aria-label="Modification suivante" title="Modification suivante" disabled={activeIndex >= changes.length - 1} onClick={() => goToChange(activeIndex + 1)}>
              <ArrowDown size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="act-comparison-summary">
          <span>{changes.length === 1 ? '1 section modifiée' : `${changes.length} sections modifiées`}</span>
          <ul aria-label="Aller à une section modifiée">
            {changes.map((section, index) => <li key={section.id}>
              <button type="button" aria-current={changes[activeIndex]?.id === section.id ? 'true' : undefined} onClick={() => goToChange(index, true)}>{section.label}</button>
            </li>)}
          </ul>
        </div>
        {layout === 'inline' && <p className="act-comparison-legend"><span className="act-added">Texte ajouté</span> <span className="act-removed">Texte retiré</span></p>}
      </>}

      {before && (changes.length ? sections.map(section => (
        <section className="act-comparison-section" key={section.id}>
          <h3 tabIndex={-1} id={`${instanceId}-${section.id}`}>{section.label}</h3>
          {section.changed && layout === 'split' ? <div className="act-comparison-split">
            <div><h4>Avant</h4><p>{section.before ?? 'Section absente'}</p></div>
            <div><h4>Après</h4><p>{section.after ?? 'Section absente'}</p></div>
          </div> : <p className="act-paragraph">{section.changed ? computeWordDiff(section.before ?? '', section.after ?? '').parts.map((part, index) => {
            if (part.type === 'added') return <ins key={index} className="act-added"><span className="sr-only">Ajout : </span>{part.value}</ins>;
            if (part.type === 'removed') return <del key={index} className="act-removed"><span className="sr-only">Retrait : </span>{part.value}</del>;
            return part.value;
          }) : section.after}</p>}
        </section>
      )) : <p>Les deux versions contiennent le même texte.</p>)}
    </section>
  );
}
