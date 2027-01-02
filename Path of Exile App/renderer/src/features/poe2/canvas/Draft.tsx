import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Check, CloseIcon, Copy, Dices, Flame, Gem, History, LockKeyhole, RotateCcw, SkillTreeIcon, Sparkles, Sword } from '@/components/ui/icons';
import { Artwork } from '../Artwork';
import { gemCard } from '../gem-card';
import { nodeText } from '../TreeNodeDetails';
import { loadPoe2TreeAssets } from '../tree-assets';
import type { Poe2SpriteLookup } from '../tree-assets';
import { treeNodes } from '../theory-data';
import { safeCardArtwork } from '../studio/build-card-model';
import { deal, diagramFromDeal } from './draft';
import type { Deal } from './draft';
import type { CardRef, Diagram, Sources } from './types';
import './draft.css';

type Props = { data: Sources; retryButton: ReactNode; onDeal: (value: Diagram, title: string) => void; onClose: () => void };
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

function readLock(card: CardRef, slot: Slot, data: Sources): CardRef | undefined {
  if (card.kind !== slot || typeof card.sourceId !== 'string' || !card.sourceId || card.sourceId.length > 512 ||
    typeof card.title !== 'string' || !card.title.trim() || card.title.length > 512 ||
    (card.note !== undefined && (typeof card.note !== 'string' || card.note.length > 2000))) return;
  const source = slot === 'skill' || slot === 'support'
    ? data.skills?.gems?.find(gem => gem.id === card.sourceId && gem.kind === (slot === 'skill' ? 'active' : 'support'))
    : slot === 'unique' ? data.catalog?.uniques?.find(item => item.id === card.sourceId)
    : treeNodes(data.tree).find(node => node.id === card.sourceId);
  if (!source) return;
  // Older tickets may carry stale titles. Keep the draft, copied code and board in sync.
  return { kind: slot, sourceId: source.id, title: source.name || card.title, note: card.note };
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
      const lock = card && readLock(card, slot, data);
      if (!lock) return null;
      locks[slot] = lock;
    }
    return { seed: raw.seed, locks };
  } catch { return null; }
}

function renderDraw(data: Sources, ticket: Ticket) {
  return { ticket, code: encodeTicket(ticket), value: deal(data, ticket.seed, ticket.locks) };
}

type PreviousDeal = { draw: ReturnType<typeof renderDraw>; held: Slot[] };

function refillDraw(data: Sources, draw: PreviousDeal['draw']) {
  // When a missing catalog becomes available, keep the skill and fill the other slots.
  const next = renderDraw(data, draw.ticket);
  if (draw.value && next.value?.skill.sourceId !== draw.value.skill.sourceId) {
    return renderDraw(data, { seed: draw.ticket.seed, locks: { ...draw.ticket.locks, skill: draw.value.skill } });
  }
  return next;
}

export function Draft({ data, retryButton, onDeal, onClose }: Props) {
  const [draw, setDraw] = useState(() => renderDraw(data, { seed: randomSeed(), locks: {} }));
  const previousData = useRef(data);
  const [recent, setRecent] = useState<PreviousDeal[]>([]);
  const [showRecent, setShowRecent] = useState(false);
  const recentButton = useRef<HTMLButtonElement>(null);
  const recentId = useId();
  const [input, setInput] = useState(draw.code);
  const [held, setHeld] = useState<Slot[]>([]);
  const [message, setMessage] = useState('');
  const [invalid, setInvalid] = useState(false);
  const errorId = useId();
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
    const previous = previousData.current;
    previousData.current = data;
    if (previous === data) return;
    const restoredSlot = (!previous.catalog && data.catalog) || (!previous.tree && data.tree);
    if (draw.value && !restoredSlot) return;
    const next = refillDraw(data, draw);
    if (!next.value) return;
    setDraw(next);
    setInput(text => text === draw.code ? next.code : text);
  }, [data, draw]);

  function changeDraw(next: PreviousDeal['draw']) {
    if (draw.value && next.code !== draw.code) {
      setRecent(previous => [{ draw, held }, ...previous.filter(row =>
        row.draw.code !== draw.code && row.draw.code !== next.code)].slice(0, 5));
    }
    setDraw(next);
    setInput(next.code);
    setInvalid(false);
  }

  function closeRecent() {
    setShowRecent(false);
    recentButton.current?.focus();
  }

  function restore(row: PreviousDeal) {
    const next = refillDraw(data, row.draw);
    if (!next.value) return;
    changeDraw(next);
    setHeld(row.held.filter(slot => !!next.value?.[slot]));
    setMessage('Restored ' + next.value.skill.title + ' and its locks.');
    closeRecent();
  }

  function applyInput() {
    const ticket = decodeTicket(input, data);
    setInvalid(!ticket);
    if (!ticket) {
      setMessage('');
      seedInput.current?.focus();
      return;
    }
    const next = renderDraw(data, ticket);
    changeDraw(next);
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
    changeDraw(next);
    setMessage(next.value ? 'New cards dealt. ' + held.length + ' held.' : 'No selectable active skill is available.');
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(draw.code);
      setMessage('Draft code copied.');
    } catch {
      setInvalid(false);
      setInput(draw.code);
      requestAnimationFrame(() => { seedInput.current?.focus(); seedInput.current?.select(); });
      setMessage('Select and copy the displayed draft code.');
    }
  }

  const allHeld = available.length > 0 && available.every((slot) => held.includes(slot));
  return (
    <section className="wild-draft" aria-label="Wild draft"
      onKeyDown={(event) => {
        if (event.key === 'Escape') { event.stopPropagation(); if (showRecent) closeRecent(); else onClose(); }
        if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey &&
          !(event.target instanceof HTMLInputElement) && !allHeld && draw.value) {
          event.preventDefault();
          reroll();
        }
      }}>
      <header className="wild-draft-heading">
        <div className="wild-draft-mark"><Dices size={26} aria-hidden="true" /></div>
        <div className="wild-draft-title">
          <h2>Wild draft</h2>
          {draw.value && <p>Lock the cards you want to keep, then reroll the rest.</p>}
        </div>
        <div className="wild-draft-actions">
          {retryButton}
          {draw.value && <>
            <span className="wild-draft-count">{held.length} of {available.length} locked</span>
            <Button type="button" variant="ghost" ref={recentButton} aria-label="Recent deals"
              aria-expanded={showRecent} aria-controls={showRecent ? recentId : undefined}
              disabled={!recent.length} onClick={() => setShowRecent(open => !open)}>
              <History size={15} aria-hidden/> Recent {recent.length || ''}
            </Button>
            <Button type="button" autoFocus variant="outline" disabled={allHeld} onClick={reroll}><RotateCcw size={16} /> Reroll unlocked</Button>
          </>}
          <Button type="button" autoFocus={!draw.value} size="sm" variant="outline" onClick={onClose}><CloseIcon size={16} /> Close</Button>
        </div>
      </header>
      {!draw.value ? <div className="wild-draft-empty" role="status">
        <h3>No active skill is available in the loaded reference data.</h3>
        {retryButton && <p>Retry the local catalog to deal cards in this draft.</p>}
      </div> : <>
        {showRecent && <section className="wild-recent" id={recentId} aria-label="Recent deals">
          <header><strong>Recent deals</strong><span>Restore a deal and its locks</span></header>
          <div>{recent.map((row, index) => {
            const cards = row.draw.value;
            if (!cards) return null;
            const gem = data.skills?.gems?.find(item => item.id === cards.skill.sourceId);
            const names = slots.map(slot => cards[slot]?.title).filter(Boolean).join(' · ');
            return <button type="button" key={row.draw.code} title={names}
              aria-label={'Restore deal ' + (index + 1) + ', ' + names + ', ' + row.held.length + ' locked'}
              onClick={() => restore(row)}>
              <Artwork kind="skill" name={cards.skill.title} src={safeCardArtwork(gem?.icon)} />
              <span><strong>{cards.skill.title}</strong>
                <small>{cards.support?.title ?? cards.unique?.title ?? cards.passive?.title ?? 'Active skill'}</small>
              </span>
              {row.held.length > 0 && <span className="wild-recent-locks"><LockKeyhole size={12}/>{row.held.length}</span>}
            </button>;
          })}</div>
        </section>}
        <div className="wild-draft-cards">
          {slots.map((slot) => {
            const card = draw.value?.[slot];
            return <DraftCard key={slot} slot={slot} card={card} data={data}
              passive={slot === 'passive' ? nodes.find((node) => node.id === card?.sourceId) : undefined}
              sprites={sprites} locked={held.includes(slot)} carried={!!draw.ticket.locks[slot]}
              relationship={diagram?.edges.find((edge) => edge.to === 'deal-' + slot)?.label} onLock={() => setHeld((previous) =>
                previous.includes(slot) ? previous.filter((key) => key !== slot) : [...previous, slot])} />;
          })}
        </div>

        <footer className="wild-draft-footer">
          <form className="wild-draft-seed" onSubmit={(event) => { event.preventDefault(); applyInput(); }}>
            <label htmlFor="wild-draft-code">Draft seed or code</label>
            <div>
              <input id="wild-draft-code" ref={seedInput} value={input} maxLength={12000}
                aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined}
                spellCheck={false} onChange={(event) => { setInput(event.target.value); setInvalid(false); setMessage(''); }} />
              <Button variant="outline" type="submit">Apply</Button>
              <Button variant="ghost" type="button" onClick={copyCode} title="Copy the current deal"><Copy size={15} /> Copy code</Button>
            </div>
          </form>
          <div className="wild-draft-create">
            {diagram && <span>{diagram.nodes.length} {diagram.nodes.length === 1 ? 'card' : 'cards'} · {diagram.edges.length} {diagram.edges.length === 1 ? 'connection' : 'connections'}</span>}
            <Button size="lg" disabled={!draw.value} onClick={() => {
              if (draw.value && diagram) onDeal(diagram, ('Wild Draft · ' + draw.value.skill.title).slice(0, 100));
            }}><Sparkles size={18} /> Create idea board</Button>
          </div>
        </footer>
        <div className="wild-draft-status">
          {invalid ? <span id={errorId} role="alert">Enter a seed or a complete Wild draft code from this catalog.</span>
            : <span role="status">{message || 'Copy the code to replay this deal.'}</span>}
          {invalid && message && <span role="status">{message}</span>}
          <span>R rerolls unlocked cards · Esc closes</span>
        </div>
      </>}
    </section>
  );
}

function plainText(line: string) {
  return nodeText(line).replace(/\s+/g, ' ').trim();
}

function shortDescription(clean: string, limit: number) {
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
    .map(plainText)
    .filter((line) => line && !/^(?:implicits?|explicits?)\s*:\s*\d+$/i.test(line)))] : [];
  const level = slot === 'skill' ? gem?.craftingLevel || 1 : 1;
  const reference = gem && gemCard(gem, level, 0);
  const effects = reference?.effects.map(plainText) ?? [];
  const facts = reference?.facts.filter(([name]) => ['Cost', 'Reservation', 'Weapon', 'Cast time', 'Attack speed', 'Attack damage'].includes(name)) ?? [];
  const multiplier = reference?.facts.find(([name]) => name === 'Cost multiplier')?.[1];
  const detail = gem ? [plainText(gem.description), ...effects].filter(Boolean)
    : unique ? modifiers : (passive?.stats || []).map(plainText);
  // A locked card's note can refer to a different skill. Only use fresh evidence to select a line.
  const evidence = relationship && !carried && card?.note ? plainText(card.note) : '';
  const match = !gem && detail.find(line => evidence.includes(line));
  const preview = (gem ? (slot === 'support' && effects.length ? effects.slice(0, 2) : detail.slice(0, 1))
    : match ? [match] : detail.slice(0, 2)).map(line => shortDescription(line, slot === 'skill' ? 200 : 145));
  const remaining = detail.filter(line => !preview.includes(line));
  const subtitle = gem ? [...displayTags, multiplier && multiplier + ' cost multiplier'].filter(Boolean).join(' · ')
    : unique ? [unique.baseType, unique.itemClass].filter(Boolean).join(' · ')
      : passive ? (passive.isKeystone ? 'Keystone' : passive.isNotable ? 'Notable' : 'Passive tree') : '';
  const Icon = slotIcons[slot];
  const iconKey = typeof passive?.icon === 'string' ? passive.icon : '';
  const type = passive?.isKeystone || passive?.type === 'keystone' ? 'keystone' : passive?.isNotable || passive?.type === 'notable' ? 'notable' : 'normal';
  const sprite = iconKey && (sprites?.('skills', type + 'Active:' + iconKey) || sprites?.('skills', 'normalActive:' + iconKey));
  const missingSource = !card && (slot === 'unique' ? !data.catalog?.uniques?.length
    : slot === 'passive' ? !data.tree?.nodes : !data.skills?.gems?.some(row => row.kind === 'support'));
  return (
    <article className={'wild-card' + (locked ? ' wild-card-locked' : '') + (!card ? ' wild-card-empty' : '')}
      data-slot={slot} data-tone={tone} aria-label={slotLabels[slot] + (card ? ': ' + card.title : ': unavailable')}>
      <header className="wild-card-head">
        <span><Icon size={15} />{slotLabels[slot]}</span>
        {slot !== 'skill' && card && <span className={relationship ? 'wild-card-evidence' : 'wild-card-evidence unverified'}>
          {relationship && slot === 'support' && <Check size={14} aria-hidden="true"/>}{relationship || 'Pairing unverified'}
        </span>}
        {card && <button type="button" className="wild-card-lock" aria-pressed={locked}
          aria-label={(locked ? 'Unlock ' : 'Lock ') + slotLabels[slot]} onClick={onLock}>
          <LockKeyhole size={14} />{locked ? 'Locked' : 'Lock'}
        </button>}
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
        <div className="wild-card-name">
          <h3>{card?.title || (missingSource ? 'Source unavailable' : 'No pairing found')}</h3>
          {subtitle && <p className="wild-card-subtitle">{subtitle}</p>}
        </div>
        <div className="wild-card-details">
          {preview.map((line, index) => <p key={index}>{line}</p>)}
          {!card && <p>{missingSource ? 'You can still use the other cards.'
            : 'Reroll with the active skill unlocked to try another combination.'}</p>}
          {card && !detail.length && <p>No description in the local catalog.</p>}
        </div>
        {slot === 'skill' && !!facts.length && <dl className="wild-card-facts" aria-label="Skill reference">
          <div><dt>Gem level</dt><dd>{level}</dd></div>
          {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>}
        {card && (!!remaining.length || card.note || (!relationship && slot !== 'skill')) && <details key={card.sourceId} className="wild-card-disclosure">
          <summary>{slot === 'skill' ? 'Skill details' : 'Details & evidence'}</summary>
          <div className="wild-card-full-details">
            {remaining.map((line, index) => <p key={index}>{line}</p>)}
            {card.note && <p className="wild-card-note"><strong>{carried ? 'Original card note' : 'Source evidence'}</strong>{nodeText(card.note)}</p>}
            {!relationship && slot !== 'skill' && <p className="wild-card-note">No source-backed pairing was found for this active skill.</p>}
          </div>
        </details>}
      </div>
    </article>
  );
}
