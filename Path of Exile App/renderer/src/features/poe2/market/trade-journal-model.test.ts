import test from 'node:test';
import assert from 'node:assert/strict';
import { journalReport, putTrade, undoTrade, validateJournal } from './trade-journal-model.ts';
import type { Trade, JournalSession } from './trade-journal-model.ts';

const trade = (id:string, side:'buy'|'sell', quantity:number, unitPrice:number, time:number, quote='exalted-orb'): Trade => ({
  id, side, quantity, unitPrice, time, quote, item:{ id:'exact', type:'UniqueWeapon', name:'Exact item' },
});
test('journal accounts for FIFO, unknown basis, distinct currency and corrections', () => {
  const trades = [
    trade('a','buy',2,10,100), trade('b','buy',3,20,200), trade('c','sell',4,30,300),
    trade('d','sell',1,2,400,'divine-orb'), trade('e','buy',1,1,500,'divine-orb'),
  ];
  const report = journalReport(trades);
  assert.equal(report.groups[0].realized, 60);
  assert.equal(report.groups[0].basis, 20);
  assert.equal(report.groups[0].outstanding, 1);
  assert.equal(report.groups[1].unmatched, 1);
  assert.equal(report.groups[1].unmatchedProceeds, 2);
  assert.equal(report.byTrade.get('d')?.realized, null);
  const session:JournalSession = { id:'session', name:'Trading', trades, undo:null };
  const corrected = putTrade(session, {...trades[2], unitPrice:40})!;
  assert.equal(journalReport(corrected.trades).groups[0].realized,100);
  assert.deepEqual(undoTrade(corrected),session);
  const saved = {version:1, league:'League', selectedId:session.id, sessions:[session]};
  assert.deepEqual(validateJournal(saved,'League'), saved);
  assert.equal(validateJournal(saved,'Other'),null);
  assert.equal(putTrade(session,{...trades[2], quantity:-1}),null);
});
