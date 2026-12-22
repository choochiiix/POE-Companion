import { lazy, Suspense, useState } from 'react';
import type { ComponentSelection } from '../../../../calculation-engine/poe2/components/source.ts';
import type { SkillGem, SkillsSnapshot } from './skills-types.ts';
import './component-details.css';

// The positional tables and formula modules are needed only when a breakdown opens.
const ComponentScenarios = lazy(() => import('./ComponentScenarios.tsx'));

interface DetailProps {
  gem: SkillGem;
  selection: ComponentSelection;
  preview?: boolean;
}

export function ComponentDetails({ gem, selection, preview }: DetailProps) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className="poe2-component"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>
        {preview ? 'Explore component formulas' : gem.name + ' · component formulas'}
      </summary>
      {opened && (
        <Suspense fallback={<p role="status">Loading local formulas…</p>}>
          <ComponentScenarios
            key={JSON.stringify(selection)}
            gem={gem}
            selection={selection}
            preview={preview}
          />
        </Suspense>
      )}
    </details>
  );
}

export function SelectedComponents({
  catalog,
  selections,
  weaponSet,
}: {
  catalog: unknown;
  selections: readonly ComponentSelection[];
  weaponSet: number | undefined;
}) {
  const snapshot = catalog as Partial<SkillsSnapshot> | undefined;
  if (snapshot?.snapshotVersion !== 'poe2-1.0.0-hotfix9' || !Array.isArray(snapshot.gems))
    return null;
  const parent = JSON.stringify([weaponSet, selections]);
  return (
    <>
      {selections.map((selection) => {
        const gems = snapshot.gems!.filter((g) => g.id === selection.gemId);
        return (
          gems.length === 1 && (
            <ComponentDetails key={parent + selection.gemId} selection={selection} gem={gems[0]} />
          )
        );
      })}
    </>
  );
}
