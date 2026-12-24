import test from 'node:test';
import assert from 'node:assert/strict';
import {captureRun,compareJournalRuns,emptyJournal,goldSegments,journalTrend,parseJournal} from './run-journal-model.ts';
import type {ClockRun} from './run-clock-model.ts';
const run=(labels:string[],splits:number[],complete=true,finishedAt=1000):ClockRun=>({labels,splits,status:complete?'finished':'paused',elapsed:splits.at(-1)??0,startedAt:null,finishedAt:complete?finishedAt:null});

test('manual snapshot deduplication and validation do not affect timing model or PB',()=>{
 const a=run(['A','B'],[100,250]);const copy=structuredClone(a);
 const save=captureRun(emptyJournal(),a,250,1000,'one');
 assert.deepEqual(a,copy);
 assert.throws(()=>captureRun(save,a,250,1200,'two'));
 const second=captureRun(save,run(['A','B'],[120,240],true,2000),240,2000,'two');
 assert.deepEqual(parseJournal(JSON.stringify(second)),second);
 assert.throws(()=>parseJournal(JSON.stringify({...second,runs:[...second.runs,second.runs[0]]})));
});

test('identical routes compare cumulative and segment times, gold segments include measured partials',()=>{
 let save=emptyJournal();
 save=captureRun(save,run(['A','B'],[100,250]),250,1000,'a');
 save=captureRun(save,run(['A','B'],[120,240],true,2000),240,2000,'b');
 save=captureRun(save,run(['A','B'],[90],false),100,3000,'c');
 assert.deepEqual(goldSegments(save.runs,['A','B']),[90,120]);
 const result=compareJournalRuns(save.runs[0],save.runs[1],save.runs);
 assert.equal(result.totalDelta,-10);
 assert.deepEqual(result.rows.map(row=>row.segmentDelta),[20,-30]);
 assert.deepEqual(result.rows.map(row=>row.rightGold),[30,0]);
 const trend=journalTrend(save.runs,['A','B']);assert.equal(trend.complete.length,2);assert.equal(trend.fastest,240);assert.equal(trend.change,-10);
});

test('different ordered route lists show independent times and suppress paired differences',()=>{
 let save=captureRun(emptyJournal(),run(['A','B'],[100,250]),250,1000,'a');
 save=captureRun(save,run(['B','A'],[120,240],true,2000),240,2000,'b');
 const result=compareJournalRuns(save.runs[0],save.runs[1],save.runs);
 assert.equal(result.identical,false);assert.equal(result.totalDelta,null);
 assert.ok(result.rows.every(row=>row.segmentDelta===null&&row.cumulativeDelta===null));
 assert.deepEqual(goldSegments(save.runs,['B','A']),[120,120]);
});
