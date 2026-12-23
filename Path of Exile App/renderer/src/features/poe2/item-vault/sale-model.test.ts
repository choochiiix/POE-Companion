import test from 'node:test';
import assert from 'node:assert/strict';
import { SaleDraftStore, saleCsv, saleStatus, saleText, saleTotals } from './sale-model.ts';
import type { VaultEntry } from './model.ts';

test('drafts group exact currencies, exclude missing/changed entries, guard CSV cells and persist independently',()=>{
  let stored:string|null=null;
  const disk={getItem:()=>stored,setItem:(_key:string,value:string)=>{stored=value}};
  const rows: VaultEntry[] = [
    ['a', '=formula()', 'Ring'],
    ['b', 'Helmet', 'Helm'],
    ['c', 'Gloves', 'Gloves'],
  ].map(([id, label, name]) => ({
    id, label, createdAt: 1, updatedAt: 1, tags: [], notes: '', favorite: false,
    source: 'manual', snapshot: { item: { name }, status: 'reference', warnings: [] },
  }));
  const store=new SaleDraftStore(disk);
  assert.equal(store.stage(rows,'Tab 3'),3);
  assert.equal(store.stage(rows,'Tab 4'),0);
  store.assign(['a','b'],{tab:'Tab 3',currency:'Exalted Orb',amount:'0.1'});
  store.update('b',{tab:'Tab 3',currency:'exalted orb',amount:'0.2'});
  store.update('c',{tab:'Tab 4',currency:'Divine Orb',amount:'1'});
  assert.deepEqual(saleTotals(store.rows,rows),[{currency:'Exalted Orb',amount:'0.3',count:2},{currency:'Divine Orb',amount:'1',count:1}]);
  assert.match(saleCsv(store.rows,rows),/"'=formula\(\)"/);
  assert.match(saleText(store.rows,rows),/WTS Ring/);
  const changed=[{...rows[0],updatedAt:2},rows[2]];
  assert.equal(saleStatus(store.rows[0],changed),'changed');
  assert.equal(saleStatus(store.rows[1],changed),'removed');
  assert.equal(saleText(store.rows,changed),'WTS Gloves - 1 Divine Orb | stash: Tab 4');
  const other=new SaleDraftStore(disk);
  assert.deepEqual(other.rows,store.rows);
  other.remove('b');
  assert.throws(()=>store.update('a',{tab:'',currency:'',amount:''}),/changed elsewhere/);
  assert.throws(()=>other.update('a',{tab:'',currency:'Divine Orb',amount:'-1'}),/Invalid sale draft/);
});
