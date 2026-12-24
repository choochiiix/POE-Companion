import { useState } from 'react';
import { type Poe2ItemRecord } from '../character-model';
import type { ItemCatalogData } from '../items-types';
import type { GuideContext } from './types';
import { equippedGuideRows, itemGuideDetails, itemGuideSource } from './loadout-model';
import '../item-card.css';
import './loadout-style.css';

/** Guide artwork is eager-loaded, including cards initially below the fold. */
function GuideArt({ src, name, compact=false }:{src?:string;name:string;compact?:boolean}) {
  const [failed,fail]=useState<string>();
  return <span className={compact?'guide-gear-art compact':'guide-gear-art'}>
    {src&&failed!==src?<img src={src} alt={name} loading="eager" decoding="async" onError={()=>fail(src)}/>:
      <span role="img" aria-label={name+' artwork unavailable'}>{compact?'—':name.split(/\s+/).slice(0,2).map(word=>word[0]).join('').toUpperCase()}</span>}
  </span>;
}

function GearCard({item,slot,catalog}:{item:Poe2ItemRecord;slot:string;catalog:ItemCatalogData}) {
  const name=String(item.name??item.baseType??'Equipment');
  const rarity=String(item.rarity??'Unknown rarity');
  const source=itemGuideSource(item,catalog);
  const details=itemGuideDetails(item);
  const base=String(item.baseType??source.source??item.itemClass??'Equipment');
  return <article className="guide-gear-card" data-item-rarity={rarity} aria-label={slot+' · '+name}>
    <header className="guide-gear-heading">
      <span>{slot}</span><small>{rarity}</small>
    </header>
    <div className="guide-gear-overview">
      <GuideArt src={source.icon} name={name}/>
      <div className="guide-gear-identity">
        <h4>{name}</h4>
        {base!==name&&<p>{base}</p>}
        <small>{[typeof item.itemClass==='string'?item.itemClass:'',details.itemLevel!==undefined?'Item level '+details.itemLevel:'',
          details.quality!==undefined?details.quality+'% quality'+(details.qualityType?' · '+details.qualityType:''):''].filter(Boolean).join(' · ')}</small>
        {source.variant&&<small>{source.variant}</small>}
        <div className="guide-gear-requirements"><strong>Requires</strong><span>{details.requirements}{!details.requirementsKnown&&details.requirements!=='Unrecorded'?' · partial record':''}</span></div>
      </div>
    </div>
    {details.properties.length>0&&<div className="guide-gear-properties">
      <small>Recorded base properties</small><dl>{details.properties.map(property=><div key={property.label}>
        <dt>{property.label}</dt><dd>{property.value}</dd></div>)}</dl>
    </div>}
    {details.groups.map(group=><section key={group.label} className="guide-gear-lines">
      <h5>{group.label}</h5>
      <ul>{group.lines.map((line,index)=><li key={index}>
        {line.fractured&&<strong>Fractured · </strong>}{line.crafted&&<strong>Crafted · </strong>}{line.text}
      </li>)}</ul>
    </section>)}
    <section className="guide-gear-sockets">
      <h5>Sockets <small>{details.sockets?details.sockets.length:'unrecorded'}</small></h5>
      {!!details.sockets?.length&&<div className="guide-gear-socket-list">
        {details.sockets.map((socket,index)=><div key={index}>
          {socket.icon&&<GuideArt src={socket.icon} name={socket.name} compact/>}
          <span><strong>{socket.name}</strong>{socket.effects.map((line,i)=><small key={i}>{line}</small>)}</span>
        </div>)}
      </div>}
    </section>
    {details.unresolved>0&&<small className="guide-gear-evidence">{details.unresolved} unresolved source lines in the saved item.</small>}
  </article>;
}

export function Loadout({build,data}:GuideContext) {
  const equipment=equippedGuideRows(build);
  return <section className="guide-loadout" aria-label="Equipped items">
    {equipment.count===0?<p>No equipped gear recorded for this build.</p>:<>
      <p className="guide-gear-summary">{equipment.count} equipped item positions</p>
      {equipment.general.length>0&&<section className="guide-gear-group">
        <h3>Armour &amp; jewellery</h3>
        <div className="guide-gear-grid">{equipment.general.map(row=><GearCard key={row.key} item={row.item} slot={row.label} catalog={data.items}/>)}</div>
      </section>}
      {equipment.weapons.map(group=><section className="guide-gear-group" key={group.set}>
        <header><h3>Weapon set {group.set}</h3>{group.active&&<small>Active set</small>}</header>
        {group.rows.length?<div className="guide-gear-grid">{group.rows.map(row=><GearCard key={row.key} item={row.item} slot={row.label} catalog={data.items}/>)}</div>:
          <p>No weapon equipped in the active set.</p>}
      </section>)}
    </>}
  </section>;
}
