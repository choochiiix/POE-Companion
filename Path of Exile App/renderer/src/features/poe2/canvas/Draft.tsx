import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Check, CloseIcon, Copy, Dices, Flame, Gem, LockKeyhole, RotateCcw, SkillTreeIcon, Sparkles, Sword } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { nodeText } from '../TreeNodeDetails';
import { loadPoe2TreeAssets } from '../tree-assets';
import type { Poe2SpriteLookup } from '../tree-assets';
import { treeNodes } from '../theory-data';
import { safeCardArtwork } from '../studio/build-card-model';
import { deal, diagramFromDeal } from './draft';
import type { Deal } from './draft';
import type { CardRef, Diagram, Sources } from './types';
import './draft.css';

type Props = { data: Sources; onDeal: (value: Diagram, title: string) => void; onClose: () => void };
type Slot = keyof Deal;
type Ticket = { seed: string; locks: Partial<Deal> };
const slots = ['skill', 'support', 'unique', 'passive'] as const;
const slotLabels: Record<Slot, string> = { skill: 'Active skill', support: 'Support gem', unique: 'Unique item', passive: 'Passive node' };
const slotIcons = { skill: Flame, support: Gem, unique: Sword, passive: SkillTreeIcon };
const seedPrefix = 'wild1:';

function randomSeed() {
  const values = crypto.getRandomValues(new Uint32Array(2));
  return Array.from(values, (value) => value.toString(36)).join('-');
}

function encodeTicket(ticket: Ticket): string {
  return slots.some((slot) => ticket.locks[slot]) ? seedPrefix + JSON.stringify(ticket) : ticket.seed;
}

function knownCard(card: CardRef, slot: Slot, data: Sources) {
  if (card.kind !== slot || typeof card.sourceId !== 'string' || !card.sourceId || card.sourceId.length > 512 ||
    typeof card.title !== 'string' || !card.title.trim() || card.title.length > 512 ||
    (card.note !== undefined && (typeof card.note !== 'string' || card.note.length > 2000))) return false;
  if (slot === 'skill' || slot === 'support') return data.skills?.gems?.some((gem) =>
    gem.id === card.sourceId && gem.kind === (slot === 'skill' ? 'active' : 'support'));
  if (slot === 'unique') return data.catalog?.uniques?.some((item) => item.id === card.sourceId);
  return treeNodes(data.tree).some((node) => node.id === card.sourceId);
}

function decodeTicket(input: string, data: Sources): Ticket | null {
  const text = input.trim();
  if (!text || text.length > 12000) return null;
  if (!text.startsWith(seedPrefix)) return text.length <= 512 ? { seed: text, locks: {} } : null;
  try {
    const raw = JSON.parse(text.slice(seedPrefix.length)) as Partial<Ticket>;
    if (!raw || typeof raw.seed !== 'string' || !raw.seed.trim() || raw.seed.length > 512 ||
      !raw.locks || typeof raw.locks !== 'object' || Array.isArray(raw.locks) ||
      Object.keys(raw.locks).some((key) => !slots.includes(key as Slot))) return null;
    const locks: Partial<Deal> = {};
    for (const slot of slots) {
      const card = raw.locks[slot];
      if (card === undefined) continue;
      if (!card || !knownCard(card, slot, data)) return null;
      locks[slot] = { kind: card.kind, sourceId: card.sourceId, title: card.title, note: card.note };
    }
    return { seed: raw.seed, locks };
  } catch { return null; }
}

function renderDraw(data: Sources, ticket: Ticket) {
  return { ticket, code: encodeTicket(ticket), value: deal(data, ticket.seed, ticket.locks) };
}

export function Draft({ data, onDeal, onClose }: Props) {
  const [draw, setDraw] = useState(() => renderDraw(data, { seed: randomSeed(), locks: {} }));
  const [input, setInput] = useState(draw.code);
  const [held, setHeld] = useState<Slot[]>([]);
  const [message, setMessage] = useState('');
  const seedInput = useRef<HTMLInputElement>(null);
  const [sprites, setSprites] = useState<Poe2SpriteLookup>();
  const nodes = useMemo(() => treeNodes(data.tree), [data.tree]);
  const available = slots.filter((slot) => !!draw.value?.[slot]);
  const diagram = draw.value ? diagramFromDeal(draw.value) : undefined;

  useEffect(() => {
    let live = true;
    void loadPoe2TreeAssets(['skills']).then((lookup) => { if (live) setSprites(() => lookup); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (draw.value) return;
    const next = renderDraw(data, draw.ticket);
    if (next.value) setDraw(next);
  }, [data, draw.ticket, draw.value]);

  function applyInput() {
    const ticket = decodeTicket(input, data);
    if (!ticket) {
      setMessage('Enter a seed or a complete Wild draft code from this catalog.');
      return;
    }
    const next = renderDraw(data, ticket);
    setDraw(next);
    setInput(next.code);
    setHeld(slots.filter((slot) => !!ticket.locks[slot]));
    setMessage(next.value ? 'Draft code applied.' : 'No selectable active skill is available.');
  }

  function reroll() {
    const locks: Partial<Deal> = {};
    for (const slot of held) {
      const card = draw.value?.[slot];
      if (card) locks[slot] = card;
    }
    const next = renderDraw(data, { seed: randomSeed(), locks });
    setDraw(next);
    setInput(next.code);
    setMessage(next.value ? 'New cards dealt. ' + held.length + ' held.' : 'No selectable active skill is available.');
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(draw.code);
      setMessage('Draft code copied.');
    } catch {
      setInput(draw.code);
      requestAnimationFrame(() => { seedInput.current?.focus(); seedInput.current?.select(); });
      setMessage('Select and copy the displayed draft code.');
    }
  }

  const allHeld = available.length > 0 && available.every((slot) => held.includes(slot));
  return (
    <section className="wild-draft" aria-label="Wild draft"
      onKeyDown={(event) => {
        if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
        if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey &&
          !(event.target instanceof HTMLInputElement) && !allHeld) {
          event.preventDefault();
          reroll();
        }
      }}>
      <header className="wild-draft-heading">
        <div className="wild-draft-mark"><Dices size={26} aria-hidden="true" /></div>
        <div className="wild-draft-title">
          <h2>Wild draft</h2>
          <p>Lock promising cards and reroll the rest to explore a build concept.</p>
        </div>
        <div className="wild-draft-actions">
          <span className="wild-draft-count"><strong>{available.length}/4 dealt</strong> · {held.length} locked</span>
          <Button type="button" size="sm" disabled={allHeld} onClick={reroll}><RotateCcw size={16} /> Reroll unlocked</Button>
          <Button type="button" size="sm" variant="outline" onClick={onClose}><CloseIcon size={16} /> Close</Button>
        </div>
      </header>
      <div className="wild-draft-stage">
        <div className="wild-draft-cards">
          {slots.map((slot) => {
            const card = draw.value?.[slot];
            return <DraftCard key={slot + ':' + (card?.sourceId || 'empty')} slot={slot} card={card} data={data}
              passive={slot === 'passive' ? nodes.find((node) => node.id === card?.sourceId) : undefined}
              sprites={sprites} locked={held.includes(slot)} carried={!!draw.ticket.locks[slot]}
              relationship={diagram?.edges.find((edge) => edge.to === 'deal-' + slot)?.label} onLock={() => setHeld((previous) =>
                previous.includes(slot) ? previous.filter((key) => key !== slot) : [...previous, slot])} />;
          })}
        </div>
      </div>

      <footer className="wild-draft-footer">
        <form className="wild-draft-seed" onSubmit={(event) => { event.preventDefault(); applyInput(); }}>
          <label htmlFor="wild-draft-code">Draft seed or code</label>
          <div>
            <input id="wild-draft-code" ref={seedInput} value={input} maxLength={12000}
              spellCheck={false} onChange={(event) => setInput(event.target.value)} />
            <Button size="sm" variant="outline" type="submit">Apply</Button>
            <Button size="sm" variant="ghost" type="button" onClick={copyCode}><Copy size={15} /> Copy code</Button>
          </div>
        </form>
        <div className="wild-draft-create">
          <Button size="lg" disabled={!draw.value} onClick={() => {
            if (draw.value && diagram) onDeal(diagram, ('Wild Draft · ' + draw.value.skill.title).slice(0, 100));
          }}><Sparkles size={18} /> Create idea board</Button>
        </div>
      </footer>
      <div className="wild-draft-status" role="status">
        {message || (draw.value ? 'Draft code reproduces this deal. Expand card details for source evidence.' : 'No active skill is available in the loaded reference data.')}
        <span>R rerolls unlocked cards · Esc closes</span>
      </div>
    </section>
  );
}

function shortDescription(text: string, limit = 145) {
  const clean = nodeText(text).replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const sentence = clean.match(/^.*?[.!?](?:\s|$)/)?.[0].trim();
  if (sentence && sentence.length <= limit) return sentence;
  const boundary = clean.lastIndexOf(' ', limit);
  return clean.slice(0, boundary > 0 ? boundary : limit).trimEnd() + '…';
}

function DraftCard({ slot, card, data, passive, sprites, locked, carried, relationship, onLock }: {
  slot: Slot; card?: CardRef; data: Sources; passive?: ReturnType<typeof treeNodes>[number];
  sprites?: Poe2SpriteLookup; locked: boolean; carried: boolean; relationship?: string; onLock: () => void;
}) {
  const gem = slot === 'skill' || slot === 'support' ? data.skills?.gems?.find((item) => item.id === card?.sourceId) : undefined;
  const unique = slot === 'unique' ? data.catalog?.uniques?.find((item) => item.id === card?.sourceId) : undefined;
  const tags = gem?.tagLabels || gem?.tags || [];
  const displayTags = [...new Set(tags)].filter((tag) =>
    !/^(?:intelligence|strength|dexterity|support|active|skill|gem|grants? (?:active|support) skill|active skill)$/i.test(tag.trim())).slice(0, 3);
  const element = tags.find((tag) => ['fire', 'cold', 'lightning', 'chaos', 'physical'].includes(tag.toLowerCase()));
  const tone = slot === 'unique' ? 'unique' : slot === 'passive' ? 'passive' :
    element?.toLowerCase() || (gem?.color === 'r' ? 'fire' : gem?.color === 'g' ? 'dexterity' : gem?.color === 'b' ? 'cold' : 'neutral');
  const modifiers = unique ? [...new Set([...(unique.implicit || []), ...(unique.explicit || [])]
    .flatMap((mod) => mod.text || mod.name || [])
    .map((line) => nodeText(line).trim())
    .filter((line) => line && !/^(?:implicits?|explicits?)\s*:\s*\d+$/i.test(line)))] : [];
  const matching = modifiers.filter((line) => card?.note && nodeText(card.note).includes(line));
  const orderedMods = [...matching, ...modifiers.filter((line) => !matching.includes(line))];
  const detail = gem ? [nodeText(gem.description)] : unique ? orderedMods : (passive?.stats || []).map(nodeText);
  const preview = gem ? [shortDescription(gem.description)] :
    detail.slice(0, 3).map((line) => shortDescription(line, 105));
  const subtitle = gem ? [gem.gemType === 'spirit' ? 'Spirit' : undefined, gem.weaponTypes?.join(', ')].filter(Boolean).join(' · ')
    : unique ? [unique.baseType, unique.itemClass].filter(Boolean).join(' · ')
      : passive ? (passive.isKeystone ? 'Keystone' : passive.isNotable ? 'Notable' : 'Passive tree') : '';
  const Icon = slotIcons[slot];
  const iconKey = typeof passive?.icon === 'string' ? passive.icon : '';
  const type = passive?.isKeystone || passive?.type === 'keystone' ? 'keystone' : passive?.isNotable || passive?.type === 'notable' ? 'notable' : 'normal';
  const sprite = iconKey && (sprites?.('skills', type + 'Active:' + iconKey) || sprites?.('skills', 'normalActive:' + iconKey));
  return (
    <article className={'wild-card' + (locked ? ' wild-card-locked' : '') + (!card ? ' wild-card-empty' : '')}
      data-tone={tone} aria-label={slotLabels[slot] + (card ? ': ' + card.title : ': unavailable')}>
      <header className="wild-card-head">
        <span><Icon size={15} />{slotLabels[slot]}</span>
        <button type="button" className="wild-card-lock" disabled={!card} aria-pressed={locked}
          aria-label={(locked ? 'Unlock ' : 'Lock ') + slotLabels[slot]} onClick={onLock}>
          {locked ? <><LockKeyhole size={14} /><small>Locked</small></> : <><LockKeyhole size={14} /><small>Lock</small></>}
        </button>
      </header>
      <div className="wild-card-art" data-slot={slot}>
        {card && (gem || unique) ? <Artwork className="wild-card-artwork" kind={slot === 'unique' ? 'item' : slot === 'support' ? 'support' : 'skill'}
          name={card.title} src={safeCardArtwork(gem?.icon || unique?.icon)} />
          : sprite ? <svg className="wild-card-passive" aria-hidden="true"
            viewBox={[sprite.rect.x, sprite.rect.y, sprite.rect.w, sprite.rect.h].join(' ')}>
            <image href={sprite.image.src} width={sprite.image.naturalWidth} height={sprite.image.naturalHeight} />
          </svg> : <Icon className="wild-card-fallback" size={65} aria-hidden="true" />}
      </div>
      <div className="wild-card-copy">
        <h3>{card?.title || 'Unavailable'}</h3>
        {subtitle && <p className="wild-card-subtitle">{subtitle}</p>}
        {!!displayTags.length && <div className="wild-card-tags">{displayTags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
        {preview.length ? <div className="wild-card-details">{preview.map((line, index) => <p key={index}>{line}</p>)}</div> :
          !card && <p className="wild-card-details">No card available from this source.</p>}
        {card && <>
          <div className="wild-card-evidence-footer">
            {slot !== 'skill' && <p className={relationship ? 'wild-card-evidence' : 'wild-card-evidence unverified'}>
              {relationship && <Check size={13} aria-hidden="true"/>}{relationship || 'Pairing unverified'}
            </p>}
            <details className="wild-card-disclosure">
              <summary>{slot === 'skill' ? 'Skill details' : 'Details & evidence'}</summary>
              <div className="wild-card-full-details">
                {detail.map((line, index) => <p key={index}>{line}</p>)}
                {card.note && <p className="wild-card-note"><strong>{carried ? 'Original card note' : 'Source evidence'}</strong>{card.note}</p>}
                {!relationship && slot !== 'skill' && <p className="wild-card-note">No source-backed pairing was found for this active skill.</p>}
              </div>
            </details>
          </div>
        </>}
      </div>
    </article>
  );
}
