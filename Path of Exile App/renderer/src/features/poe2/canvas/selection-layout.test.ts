import assert from 'node:assert/strict';
import test from 'node:test';
import type { Board, BoardNode } from './types.ts';
import { cardWidth, cardHeight } from './types.ts';
import { applyPositions, groupMove, layoutSelection, marqueeIds, selectedEdge, selectionIds, selectCards, toggleCard } from './selection-layout.ts';

const card=(id:string,x:number,y:number):BoardNode=>({id,x,y,kind:'note',sourceId:'',title:id});
const a=card('a',3,4), b=card('b',93,64), c=card('c',160,120);
const board:Board={id:'board',title:'Research',nodes:[a,b,c],edges:[{from:'a',to:'b',label:'Source relation'}]};

test('selection is exact, stable, and distinct from an evidence edge',()=>{
 assert.equal(toggleCard(undefined,'a'),'a');
 assert.deepEqual(toggleCard('a','b'),['a','b']);
 assert.equal(toggleCard(['a','b'],'a'),'b');
 assert.deepEqual(selectionIds(selectCards(['b','a','b'])),['b','a']);
 assert.deepEqual(selectionIds(board.edges[0]),[]);
 assert.equal(selectedEdge(board.edges[0]),board.edges[0]);
});

test('marquee selects intersected cards in stable order independent of drag direction',()=>{
 assert.deepEqual(marqueeIds(board.nodes,{x:-5,y:-5},{x:100,y:70}),['a','b']);
 assert.deepEqual(marqueeIds(board.nodes,{x:100,y:70},{x:-5,y:-5}),['a','b']);
 assert.deepEqual(marqueeIds(board.nodes,{x:1000,y:1000},{x:1100,y:1100}),[]);
});
test('group drag snaps only the anchor and clamps a shared delta without shrinking relative spacing',()=>{
 const preview=groupMove([a,b],'a',{x:24,y:20},true);
 assert.equal(preview.get('a')!.x%22,0);
 assert.equal(preview.get('a')!.y%22,0);
 assert.equal(preview.get('b')!.x-preview.get('a')!.x,b.x-a.x);
 const edgeNodes=[card('first',99900,0),card('last',99980,80)];
 const bounded=groupMove(edgeNodes,'first',{x:200,y:0},false);
 assert.equal(bounded.get('last')?.x,100000);
 assert.equal(bounded.get('first')?.x,99920);
});
test('alignment and distribution change selected positions only and preserve directed edge metadata',()=>{
 const aligned=applyPositions(board,layoutSelection(board.nodes,['a','b'],'left'));
 assert.equal(aligned.nodes[0]?.x,aligned.nodes[1]?.x);
 assert.equal(aligned.nodes[2],c);
 assert.equal(aligned.edges,board.edges);
 assert.deepEqual(board.nodes,[a,b,c]);
 const distributed=layoutSelection(board.nodes,['a','b','c'],'distribute-x');
 assert.ok(distributed.get('b')!.x-distributed.get('a')!.x>=cardWidth);
 assert.equal(distributed.get('c')!.x-distributed.get('b')!.x,distributed.get('b')!.x-distributed.get('a')!.x);
 assert.equal(distributed.get('a')!.y,a.y);
 const vertical=layoutSelection(board.nodes,['a','b','c'],'distribute-y');
 assert.ok(vertical.get('b')!.y-vertical.get('a')!.y>=cardHeight);
 assert.equal(applyPositions(board,new Map()),board);
});
