import {meets} from '../../../../crafting-engine/poe2/objective.ts'
import {CraftSession,createItem,createEngine,SeededRng,type Catalog} from '../../../../crafting-engine/poe2/index.ts'
import type {SavedRecipe, RecipeTarget} from './Crafting'
self.onmessage = async ({data}:{data:{catalog:Catalog,recipe:SavedRecipe}}) => {
 const {catalog,recipe}=data
 const base=catalog.bases.find(row=>row.id===recipe.baseId)!
 const localEngine=createEngine(catalog,base)
 const required=recipe.targets.filter(t=>t.priority==='Required')
 const predicates=required.map(t=>recipe.anyTier?{statId:t.statId,minimum:t.minimum}:t)
 const groups=recipe.anyTarget?[predicates]:predicates.map(t=>[t])
 const progress=(message:string)=>self.postMessage({message})
 try {
    const trials = 500;
    const samples:Record<string,number>[]=[]
    let stopped=0, preferred=0
    const optional=recipe.targets.filter(t=>t.priority==='Preferred')
    let completed = 0, successes = 0;



      for (let trial = 0; trial < trials; trial += 1) {

        const trialSeed = (recipe.seed + Math.imul(trial, 0x9e3779b1)) >>> 0;
        const session = new CraftSession(localEngine, createItem(base, recipe.itemLevel), new SeededRng(trialSeed));
        let valid = true;
        for (const step of recipe.steps) {
          if (step.omen) session.toggleOmen(step.omen);
          if (!session.apply(step.currency).ok) { valid = false; break; }
        }
        const hit=(target:RecipeTarget)=>session.item.modifiers.some(mod=>(recipe.anyTier||mod.id===target.modId)&&(mod.values[target.statId]??-Infinity)>=target.minimum)
        if(!valid)stopped++
        if(valid&&meets(session.item,groups))successes++
        if(valid&&optional.length&&optional.every(hit))preferred++
        samples.push(session.spent as Record<string,number>)
        completed += 1;
        if (trial % 10 === 0) {
          const lastSeed = (recipe.seed + Math.imul(trial, 0x9e3779b1)) >>> 0;
          progress(`Uniform eligible-ID model · ${completed}/${trials} · ${successes} successes · replay seed ${lastSeed}`);
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
      }
      const spend=[...new Set(samples.flatMap(row=>Object.keys(row)))].map(id=>{
        const values=samples.map(s=>s[id]??0).sort((a,b)=>a-b)
        const median=(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2
        return id+' '+median+' ('+values[0]+'–'+values.at(-1)+')'
      }).join(', ')
      progress(`Complete · ${completed} trials · ${successes}/${completed} required-target successes · uniform eligible-ID model, not live-game odds. Seed ${recipe.seed}. ${stopped} stopped on rejected steps. ${optional.length?preferred+' met preferred targets.':''} Median counts (range) · ${spend||'none'}`);

 } catch {progress('Batch stopped on an unavailable action.')}
 self.postMessage({done:true})
}
