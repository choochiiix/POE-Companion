import { SpringSelect } from '@/components/ui/spring-select';
import { PassiveArt } from '../canvas/SourceCard';
import type { TreeNode } from '../theory-data';
import type { AttributeChoice } from '../tree-types';
import type { PlanPreviewModel } from './plan-model';

const labels: Record<AttributeChoice, string> = {
  strength: 'Strength',
  dexterity: 'Dexterity',
  intelligence: 'Intelligence',
  damage: 'Damage',
  defences: 'Defences',
  costEfficiency: 'Cost efficiency',
};
type Props = {
  preview: PlanPreviewModel;
  nodes: Map<string, TreeNode>;
  shared?: AttributeChoice;
  onShared: (v: AttributeChoice | undefined) => void;
  onOverride: (nodeId: string, v: AttributeChoice | undefined) => void;
};

export function PassivePlan({ preview, nodes, shared, onShared, onOverride }: Props) {
  const { route, travel } = preview;
  if (!route?.nodes.length) return null;
  const chosen = travel.filter((t) => t.selected);
  const details = route.nodes.flatMap((id) => nodes.get(id) ?? []);
  return (
    <section className="tc-passive-plan" aria-label="Connected passive route">
      <header>
        <strong>Connected route</strong>
        <span>
          {route.passive} passive · {route.ascendancy} ascendancy · {route.nodes.length} new nodes
        </span>
      </header>
      {travel.length > 0 && (
        <div className="tc-choice-strip">
          <label>
            Set all travel nodes
            <SpringSelect
              aria-label="Set all travel nodes"
              value={shared ?? ''}
              onChange={(e) => onShared((e.target.value as AttributeChoice) || undefined)}
            >
              <option value="">Choose an attribute</option>
              {travel[0]!.allowed.map((v) => (
                <option key={v} value={v}>
                  {labels[v]}
                </option>
              ))}
            </SpringSelect>
          </label>
          <div>
            <strong>
              {chosen.length} of {travel.length} chosen
            </strong>
            <p>Only new travel nodes change. Adjust individual choices below.</p>
          </div>
        </div>
      )}
      <details>
        <summary>Inspect route{travel.length > 0 ? ' and edit travel nodes' : ''}</summary>
        <ol>
          {details.map((node, i) => {
            const entry = travel.find((t) => t.nodeId === node.id);
            const effect = preview.choices.find((c) => c.nodeId === node.id);
            const description = effect?.options.find((o) => o.id === effect.selected)?.label;
            return (
              <li key={node.id}>
                <span>{i + 1}</span>
                <PassiveArt node={node} />
                <div>
                  <strong>{node.name || 'Passive node'}</strong>
                  <small>
                    {description ? description + ' · ' : ''}Node {node.id}
                    {node.isFree ? ' · Free' : ''}
                  </small>
                </div>
                {entry && (
                  <SpringSelect
                    aria-label={'Travel choice for node ' + node.id}
                    value={entry.selected ?? ''}
                    onChange={(e) =>
                      onOverride(node.id, (e.target.value as AttributeChoice) || undefined)
                    }
                  >
                    <option value="">{shared ? 'Use ' + labels[shared] : 'Choose'}</option>
                    {entry.allowed.map((v) => (
                      <option key={v} value={v}>
                        {labels[v]}
                      </option>
                    ))}
                  </SpringSelect>
                )}
              </li>
            );
          })}
        </ol>
      </details>
    </section>
  );
}
