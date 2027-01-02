import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Poe2ItemRecord } from '../character-model';
import type { ItemCatalogData } from '../items-types';
import { importedRolls } from '../interop/roll-edit';

export function ImportedRollEditor({ item, catalog, apply }: {
  item: Poe2ItemRecord; catalog: ItemCatalogData; apply: (next: Poe2ItemRecord) => void;
}) {
  const editor = useMemo(() => importedRolls(item, catalog), [item, catalog]);
  const [values, setValues] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  if (!editor || (!editor.rolls.length && !editor.undo)) return null;
  return <details className="gear-imported-rolls">
    <summary>Adjust imported rolls</summary>
    <p>Only individually verified rolls are available. Locked modifiers and sockets stay in place.</p>
    {editor.rolls.map(roll => {
      const key = [roll.property, roll.line, roll.component].join('-');
      const percent = values[key] ?? Math.round(Number(roll.fraction) * 100);
      const preview = editor.preview(roll, percent);
      return <div key={key}>
        <label>{roll.label}{editor.rolls.filter(other => other.line === roll.line).length > 1 && ' · Value ' + (roll.position + 1)}
          <input type="range" min="0" max="100" value={percent} aria-valuetext={preview}
            onChange={e => setValues({ ...values, [key]: e.currentTarget.valueAsNumber })}/>
        </label>
        <output>{preview}</output>
        <Button size="sm" disabled={preview === roll.label} onClick={() => {
          const next = editor.apply(roll, percent);
          if (next) { setError(''); setValues({}); apply(next); }
          else setError('This change could not be verified. Your item is unchanged.');
        }}>Apply roll</Button>
      </div>;
    })}
    {editor.undo && <Button variant="outline" onClick={() => { setError(''); setValues({}); apply(editor.undo!); }}>Undo last roll</Button>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
