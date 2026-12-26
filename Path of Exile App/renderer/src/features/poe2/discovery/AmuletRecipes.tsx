import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpringSelect } from '@/components/ui/spring-select';
import { ArrowRight, RotateCcw } from '@/components/ui/icons';
import { PassiveArt } from '../canvas/SourceCard';
import {
  instillationCurrencies,
  matchInstillations,
} from '../../../../../calculation-engine/poe2/discovery/instillation.ts';
import type {
  Entity,
  InstillationAccess,
  InstillationPath,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';

type Props = { access: InstillationAccess; entity: Entity; onOpen: (id: string) => void };

export function AmuletRecipes({ access, entity, onOpen }: Props) {
  const initial = access.byPassive.get(entity.id);
  const [ids, choose] = useState<string[]>(initial?.currencyIds ?? ['', '', '']);
  const [term, search] = useState('');
  const [size, setSize] = useState(4);
  const matches = useMemo(() => {
    const text = term.trim().toLowerCase();
    return matchInstillations(access, ids).filter(
      (p) =>
        !text ||
        p.passive.name.toLowerCase().includes(text) ||
        p.installed.some((r) => r.clause.text.toLowerCase().includes(text)),
    );
  }, [access, ids, term]);
  const exact = ids.every(Boolean);
  const picked = exact && matches.length === 1 ? matches[0] : undefined;
  const empty = !term && !ids.some(Boolean);
  function select(path?: InstillationPath) {
    choose(path?.currencyIds ?? ['', '', '']);
    search('');
    setSize(4);
  }
  return (
    <details className="tc-instill">
      <summary>{initial ? 'Amulet recipe for ' + entity.name : 'Find a passive to instil'}</summary>
      <p>
        Enter Liquid Emotions in order, or search for a notable or effect. The Workshop checks the
        actual amulet before crafting.
      </p>
      <div className="tc-liquid-toolbar">
        <Input
          aria-label="Search amulet effects and notables"
          type="search"
          value={term}
          placeholder="Notable or modifier text…"
          onChange={(event) => {
            search(event.target.value);
            setSize(4);
          }}
        />
        <Button size="sm" variant="ghost" disabled={empty} onClick={() => select()}>
          <RotateCcw size={14} />
          Clear recipe
        </Button>
      </div>
      <div className="tc-liquid-grid">
        {ids.map((id, i) => (
          <label key={i}>
            <span>Emotion {i + 1}</span>
            <SpringSelect
              aria-label={'Liquid Emotion ' + (i + 1)}
              value={id}
              onChange={(event) => {
                choose(ids.map((v, j) => (i === j ? event.target.value : v)));
                setSize(4);
              }}
            >
              <option value="">Any</option>
              {instillationCurrencies.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SpringSelect>
          </label>
        ))}
      </div>
      <div className="tc-recipe-status" role="status">
        {empty
          ? access.byRecipe.size + ' ordered recipes'
          : picked
            ? 'Recipe found · ' + picked.passive.name
            : matches.length
              ? matches.length + ' matching ' + (matches.length === 1 ? 'recipe' : 'recipes')
              : 'No match. Check the order or clear one field.'}
        {initial && initial !== picked && (
          <Button variant="link" size="sm" onClick={() => select(initial)}>
            Restore {entity.name}
          </Button>
        )}
      </div>
      {!empty && !picked && matches.length > 0 && (
        <>
          <div className="tc-options">
            {matches.slice(0, size).map((path) => (
              <button type="button" key={path.passive.id} onClick={() => select(path)}>
                <PassiveArt
                  node={{ id: path.passive.rawId, icon: path.passive.icon, isNotable: true }}
                />
                <span>
                  <strong>{path.passive.name}</strong>
                  <small>{path.installed[0]?.clause.text}</small>
                </span>
              </button>
            ))}
          </div>
          {matches.length > size && (
            <Button variant="ghost" size="sm" onClick={() => setSize(size + 8)}>
              Show more recipes
            </Button>
          )}
        </>
      )}
      {picked && (
        <div className="tc-recipe-proof">
          <PassiveArt
            node={{ id: picked.passive.rawId, icon: picked.passive.icon, isNotable: true }}
          />
          <div>
            <strong>{picked.passive.name}</strong>
            {picked.installed.map((rule) => (
              <p key={rule.id}>{rule.clause.text}</p>
            ))}
            <small>
              Recipe {picked.passive.instillation?.id} · tree node {picked.passive.rawId}
            </small>
          </div>
          {entity.id !== picked.passive.id && (
            <Button size="sm" variant="outline" onClick={() => onOpen(picked.passive.id)}>
              Inspect passive
              <ArrowRight size={14} />
            </Button>
          )}
        </div>
      )}
      <p>
        These effects require the installed notable. Trials use the tree route and its full point
        cost. They can’t equip an instilled notable.
      </p>
      {picked && (
        <details>
          <summary>Recipe evidence</summary>
          <p>{picked.recipe.reason}</p>
          <small>{picked.recipe.clause.refs.join(' · ')}</small>
        </details>
      )}
    </details>
  );
}
