import type { RecipeSimulation } from '../../../../crafting-engine/poe2/recipe-simulation.ts';
import type { SavedRecipe } from '../../../../crafting-engine/poe2/recipe.ts';
import { actionIdentity, orbName } from '../../../../crafting-engine/poe2/workshop.ts';
import { Button } from '@/components/ui/button';
import { CraftArt } from './CurrencyPicker';
import { downloadText } from './ForeignTransfer';
import type { Library } from './workshop-model';

export function WorkshopResults({ result, recipe, library }: {
  result: RecipeSimulation; recipe: SavedRecipe; library: Library;
}) {
  const { trials, successes, preferred, completed, rejected, failed, unavailable, spend } = result;
  const first = trials.find(t => t.stop);
  const required = recipe.targets.some(t => t.priority === 'Required');
  const counts = [
    [completed, 'completed'], [rejected, 'rejected'], [failed, 'failed outcomes'], [unavailable, 'need a choice'],
  ] as const;
  return <section className="ws-results" aria-label="Simulation results">
    <h3>{successes} of {trials.length} {required ? 'met required targets' : 'finished the recipe'}</h3>
    {!required && <small>No required targets were set. Success means the recipe finished.</small>}
    <div className="ws-tallies">{counts.map(([count, label]) =>
      <div key={label}><b>{count}</b> {label}</div>)}</div>
    {recipe.targets.some(t => t.priority === 'Preferred') && <p>{preferred} met preferred targets.</p>}
    <small>Starting seed {recipe.seed} · last seed {trials.at(-1)?.seed}</small>
    {first?.stop && <p className="ws-warning">
      First stop {first.stop.step === -1 ? 'while creating the item' :
        first.stop.step === recipe.steps.length ? 'after the last step' : 'at step ' + (first.stop.step + 1)}
      {' '}on seed {first.seed}. {first.stop.reason}
    </p>}
    {result.sampling.map(note => <small key={note}>{note}</small>)}
    <h4>Median spend across all trials</h4>
    {spend.length ? <div className="ws-spend-table"><table>
      <thead><tr>
        <th scope="col">Input</th><th scope="col">Median</th><th scope="col">Range</th>
        <th scope="col">Mean</th><th scope="col">Total</th>
      </tr></thead>
      <tbody>{spend.map(row => {
        const entry = library.get(actionIdentity(row.id) ?? row.id);
        return <tr key={row.id}>
          <th scope="row"><CraftArt entry={entry} size={24}/>{entry?.name ?? orbName(row.id)}</th>
          <td>{row.median}</td><td>{row.minimum}–{row.maximum}</td>
          <td>{Number(row.mean.toFixed(3))}</td><td>{row.total}</td>
        </tr>;
      })}</tbody>
    </table></div> : <p>No currency or augments spent.</p>}
    <Button size="sm" variant="outline" onClick={() => downloadText('PoE2-experiment.json',
      JSON.stringify({ recipe, result }, null, 2))}>Export trials and seeds</Button>
  </section>;
}
