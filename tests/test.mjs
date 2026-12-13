import {createBakery} from "../src/bakery.js";
import assert from 'node:assert/strict';
import {make,locations,feature,stories} from '../src/cases.js';
import {createTwin} from '../src/twins.js';
import {createOwl} from '../src/owl.js';
import {createSuspect} from '../src/suspects.js';
import {town,grove,station} from '../src/world.js';
import {Box3} from 'three';
const last=[],seen=new Set(),types=new Set();
for(let i=0;i<10000;i++){
  const level=1+i%3,game=make(level);
  assert(!last.slice(-10).some(c=>c.id===game.people[game.answer].id));
  const recent=last.slice(-2).flatMap(c=>c.puzzles).slice(-2);
  assert(!game.clues.some(c=>recent.includes(c.puzzle)));
  assert.equal(new Set(game.clues.map(c=>c.puzzle)).size,level+2);
  assert.equal(game.people.length,level+3);
  assert.notEqual(game.location,last.at(-1)?.location);
  for(let subset=0;subset<1<<game.clues.length;subset++){
    const clues=game.clues.filter((_,idx)=>subset&(1<<idx));
    const survivors=game.people.filter(p=>clues.every(c=>feature(p.look,c.bit).text===c.text));
    assert.equal(survivors.length,game.people.length-clues.length);
    assert.ok(survivors.includes(game.people[game.answer]));
  }
  seen.add(game.id);
  game.clues.forEach(c=>types.add(c.puzzle));
  last.push({id:game.people[game.answer].id,location:game.location,puzzles:game.clues.map(c=>c.puzzle)});
}
assert.equal(seen.size,18);assert.equal(types.size,7);
assert.equal(locations.length,3);assert.equal(Object.values(stories).flat().length,18);
for(const actor of [createTwin(1),createTwin(2),createOwl()]){
  const bounds=new Box3().setFromObject(actor.root);
  assert(bounds.max.y>1.3&&bounds.max.y<1.9);
  for(let j=0;j<90;j++){actor.update(j/30,j<30,j>60);actor.root.updateMatrixWorld();actor.root.traverse(m=>assert(m.matrixWorld.elements.every(Number.isFinite)))}
}
for(let id=0;id<20;id++){
  const model=createSuspect(id,id%2?0:31);assert(new Box3().setFromObject(model).max.y>1.3);
}
for(const level of [town,station,grove,createBakery]){
  const room=level();
  assert(room.children.length<=8);
  if(level!==town)assert.equal(room.userData.spots.length,5);
}
console.log('10,000 cases, all clue subsets, 18 stories, 7 challenges, 20 figurines, twins, owl and town passed.');
