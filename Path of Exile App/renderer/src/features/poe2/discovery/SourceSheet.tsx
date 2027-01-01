import { useRef, useState, type ReactNode } from 'react';
import { HoverCard } from 'radix-ui';
import { Button } from '@/components/ui/button';
import {
  ArrowLeftRight,
  BookOpen,
  Compass,
  ExternalLink,
  Flame,
  Gem,
  Pin,
  Shield,
  SkillTreeIcon,
  Sword,
  Waypoints,
  Zap,
} from '@/components/ui/icons';
import type {
  Entity,
  Index,
  Query,
} from '../../../../../calculation-engine/poe2/discovery/types.ts';
import {
  developmentReference,
  itemClauses,
} from '../../../../../calculation-engine/poe2/discovery/catalog.ts';
import type { Poe2ReferenceData } from '../theory-data';
import { Artwork } from '../Artwork';
import { EquipmentCard } from '../EquipmentCard';
import { PassiveArt } from '../canvas/SourceCard';
import { AmuletRecipes } from './AmuletRecipes';
import { AffixCheck } from './AffixCheck';
import { openItem } from '../tools';

export function PieceArt({ entity }: { entity?: Entity }) {
  if (!entity) return <Waypoints aria-hidden size={19} />;
  if (entity.kind === 'passive')
    return (
      <PassiveArt
        key={entity.id}
        node={{
          id: entity.rawId,
          icon: entity.icon,
          isNotable: entity.tags?.includes('notable'),
          isKeystone: entity.tags?.includes('keystone'),
        }}
      />
    );
  const kind = entity.kind === 'skill' || entity.kind === 'support' ? entity.kind : 'item';
  const element = entity.tags?.find((tag) => tag === 'fire' || tag === 'lightning');
  const Icon =
    element === 'fire'
      ? Flame
      : element === 'lightning'
        ? Zap
        : entity.types?.includes('Melee')
          ? Sword
          : kind !== 'item'
            ? Gem
            : entity.kind === 'ascendancy'
              ? Shield
              : BookOpen;
  return entity.icon?.startsWith('/poe2/') ? (
    <Artwork name={entity.name} src={entity.icon} kind={kind} />
  ) : (
    <span className="tc-glyph" data-element={element}>
      <Icon size={20} strokeWidth={1.65} aria-hidden />
    </span>
  );
}

export function kindLabel(entity: Entity) {
  const label = (
    {
      unique: 'Unique',
      skill: 'Skill',
      support: 'Support',
      passive: 'Passive',
      term: 'Mechanic',
      ascendancy: 'Ascendancy',
      class: 'Class',
      augment: 'Socketable',
      affix: 'Modifier',
      base: 'Base',
      grant: 'Grant',
    } as const
  )[entity.kind];
  return [
    label,
    entity.slot ?? (entity.kind === 'passive' ? entity.ascendancy : undefined),
    entity.variant,
  ]
    .filter(Boolean)
    .join(' · ');
}

function itemOf(data: Poe2ReferenceData, entity: Entity) {
  if (entity.kind === 'unique' && entity.selectable !== false) {
    const item = data.catalog?.uniques?.find((row) => row.id === entity.rawId);
    if (!item) return;
    // Presentation only. Leave the pinned item and the instance used for trials intact.
    const explicit = item.explicit ?? [],
      implicit = item.implicit ?? [];
    const combined = itemClauses(explicit, implicit);
    const repeated = combined.length < explicit.length + implicit.length;
    const lines = repeated ? explicit.slice(implicit.length + 1) : explicit;
    const visible = lines.flatMap((line, i) => {
      const joined = entity.clauses.find((c) => !!c.original && c.refs[0] === line.id);
      if (joined && lines[i + 1]?.id === joined.refs[1]) return [{ ...line, text: joined.text }];
      if (
        i > 0 &&
        entity.clauses.some(
          (c) => !!c.original && c.refs[0] === lines[i - 1]?.id && c.refs[1] === line.id,
        )
      )
        return [];
      return [line];
    });
    return { ...item, explicit: visible };
  }
  if (entity.kind === 'base') return data.catalog?.bases?.find((row) => row.id === entity.rawId);
}

export function ItemPeek({
  entity,
  data,
  children,
}: {
  entity: Entity;
  data: Poe2ReferenceData;
  children: ReactNode;
}) {
  const item = itemOf(data, entity);
  const [open, setOpen] = useState(false);
  const returning = useRef(false);
  if (!item) return children;
  return (
    <HoverCard.Root open={open} onOpenChange={setOpen} openDelay={420} closeDelay={130}>
      <HoverCard.Trigger
        asChild
        onClick={() => {
          returning.current = true;
          setOpen(false);
        }}
        onFocus={(event) => {
          // The dialog restores focus here. Only a fresh keyboard visit needs a preview.
          if (returning.current || !event.currentTarget.matches(':focus-visible'))
            event.preventDefault();
          returning.current = false;
        }}
      >
        {children}
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="bottom"
          collisionPadding={14}
          sideOffset={8}
          className="tc-item-peek"
        >
          <EquipmentCard item={item} source="Discovery" />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

export type SourceActions = {
  onPin: (id: string) => void;
  onExclude: (id: string) => void;
  onSwap: (id: string) => void;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onAssume: (fact: string) => void;
  onClause: (entity: Entity, id: string) => void;
  onAffix: (base: Entity, affix: Entity, level: string) => void;
};
export function SourceSheet({
  entity: e,
  index,
  data,
  actions,
  query,
  onSkill,
  onNode,
  onClose,
}: {
  entity: Entity;
  index: Index;
  data: Poe2ReferenceData;
  actions: SourceActions;
  query: Query;
  onSkill: (id: string) => void;
  onNode: (id: string) => void;
  onClose: () => void;
}) {
  const [all, setAll] = useState(false);
  const item = itemOf(data, e);
  const referenceOnly = e.selectable === false && developmentReference(e.name);
  const isPinned = query.seeds.includes(e.id);
  const rules = index.byEntity.get(e.id) ?? [];
  const clauses = e.clauses.filter((c) => c.text && !c.noise);
  const raw = e.clauses.filter((c) => c.noise);
  const byId = new Set(
    rules
      .filter((r) => !r.clauseOwner || r.clauseOwner === e.id)
      .flatMap((r) => r.levels?.map((c) => c.id) ?? [r.clause.id]),
  );
  const ordered = [
    ...clauses.filter((c) => byId.has(c.id)),
    ...clauses.filter((c) => !byId.has(c.id)),
  ];
  const otherVersions = e.variant
    ? index.entities.filter((x) => x.rawId === e.rawId && x.kind === e.kind && x.id !== e.id)
    : [];
  const selected = all ? ordered : ordered.slice(0, 12);
  return (
    <article className="tc-source">
      <header className="tc-source-title">
        <PieceArt entity={e} />
        <div>
          <span>{kindLabel(e)}</span>
          <h3>{e.name}</h3>
        </div>
      </header>
      {!referenceOnly && (
        <div className="tc-actions">
          <Button size="sm" onClick={() => actions.onPin(e.id)}>
            <Pin size={14} />
            {isPinned ? 'Unpin' : 'Pin source'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => actions.onExclude(e.id)}>
            {query.exclude?.includes(e.id) ? 'Allow again' : 'Exclude'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => actions.onSwap(e.id)}>
            <ArrowLeftRight size={14} />
            Swap piece
          </Button>
          {item && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onClose();
                openItem(e.kind === 'base' ? 'Base' : 'Unique', e.rawId);
              }}
            >
              <ExternalLink size={13} />
              Item library
            </Button>
          )}
          {e.kind === 'passive' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onClose();
                onNode(e.rawId);
              }}
            >
              <SkillTreeIcon size={14} />
              See on tree
            </Button>
          )}
          {e.kind === 'skill' && e.selectable !== false && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onClose();
                onSkill(e.rawId);
              }}
            >
              <Waypoints size={14} />
              Interaction map
            </Button>
          )}
        </div>
      )}
      {e.kind === 'affix' && (
        <AffixCheck index={index} query={query} affix={e} connect={actions.onAffix} />
      )}
      {index.instillations &&
        (index.instillations.byPassive.has(e.id) || e.allowedSlots?.includes('amulet')) && (
          <AmuletRecipes
            key={e.id}
            access={index.instillations}
            entity={e}
            onOpen={actions.onOpen}
          />
        )}

      {otherVersions.length > 0 && (
        <div className="tc-actions tc-versions">
          <span>Other versions</span>
          {otherVersions.map((row) => (
            <Button variant="outline" size="sm" key={row.id} onClick={() => actions.onOpen(row.id)}>
              {row.variant ?? row.name}
            </Button>
          ))}
        </div>
      )}
      {e.selectable === false && !referenceOnly && (
        <p className="tc-warning">
          {e.kind === 'unique'
            ? 'Historical version. You can inspect its clauses and compare paths. A trial requires a current item.'
            : 'This record is not selectable as a standalone gem. Confirm its grant before using it.'}
        </p>
      )}
      {e.issues?.map((issue) => (
        <p className="tc-warning" key={issue}>
          {issue}
        </p>
      ))}
      {e.kind === 'unique' &&
        !clauses.some((c) => !c.id.endsWith(':identity')) &&
        !e.grants?.length && (
          <p className="tc-warning">
            The catalog gives a weapon identity only. It has no delivered modifier or skill grant
            for this version.
          </p>
        )}
      <div className={'tc-source-layout' + (item ? ' has-item' : '')}>
        {item && (
          <div className="tc-card">
            <EquipmentCard item={item} source="Discovery" />
          </div>
        )}
        <div>
          <h4>
            {rules.length
              ? byId.size + ' mapped ' + (byId.size === 1 ? 'clause' : 'clauses')
              : 'No mapped effects'}
          </h4>
          {!rules.length && (
            <p className="tc-warning">
              {!clauses.length
                ? 'This record supplies no usable modifier or grant. A name alone cannot establish an interaction.'
                : 'You can research these clauses. The current rules do not establish a connection.'}
            </p>
          )}
          <ol className="tc-clauses">
            {selected.map((c, i) => {
              const match = rules.filter(
                (r) => r.clause.id === c.id || r.levels?.some((row) => row.id === c.id),
              );
              return (
                <li key={c.id + i}>
                  {c.level != null && <small>Level {c.level}</small>}
                  <p>{c.text}</p>
                  {match.length > 0 && !referenceOnly && (
                    <Button variant="link" size="sm" onClick={() => actions.onClause(e, c.id)}>
                      <Compass size={13} />
                      Follow this modifier
                    </Button>
                  )}
                  <details>
                    <summary>
                      {match.length
                        ? match.length + ' mapped ' + (match.length === 1 ? 'effect' : 'effects')
                        : 'Source only'}
                    </summary>
                    {match.map((r) => (
                      <div key={r.id}>
                        <p>{r.summary}</p>
                        <small>
                          {r.mapping} · {r.reason}
                        </small>
                      </div>
                    ))}
                    {c.original && <p>{c.original}</p>}
                    <small>
                      {[c.definition, c.part, ...c.refs, ...c.statIds].filter(Boolean).join(' · ')}
                    </small>
                  </details>
                </li>
              );
            })}
          </ol>
          {ordered.length > 12 && (
            <Button variant="ghost" onClick={() => setAll(!all)}>
              {all ? 'Show less' : 'Show all ' + ordered.length + ' clauses'}
            </Button>
          )}
        </div>
      </div>
      <details className="tc-provenance">
        <summary>Source record and revision</summary>
        <p>
          {e.artifact} · {e.id}
        </p>
        <small>{e.revision}</small>
        {raw.length > 0 && (
          <>
            <h4>Uninterpreted source lines</h4>
            <ul>
              {raw.map((line) => (
                <li key={line.id}>
                  {line.text}
                  <small>
                    {Object.entries(line.stats)
                      .map(([key, n]) => key + ' · ' + n)
                      .join(' / ')}
                  </small>
                </li>
              ))}
            </ul>
          </>
        )}
      </details>
    </article>
  );
}
