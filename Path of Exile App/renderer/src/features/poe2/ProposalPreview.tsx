import {useState, type ReactNode} from 'react'
import {Dialog,DialogContent,DialogDescription,DialogTitle} from '@/components/ui/dialog'
import {Button} from '@/components/ui/button'
import {useLab} from './intelligence/lab'
import {mergePoe2Build,validateBuild,type Build} from './platform'
import { InteractionChecks } from './discovery/InteractionChecks'
import {Comparison} from './Comparison'
export function ProposalPreview({build,changes,label,compareSet,triggerLabel,comparisonFallback}:{build:Build,changes:Build,label:string,compareSet?:number,triggerLabel?:string,comparisonFallback?:ReactNode}){
 const lab=useLab()
 const [preview,set]=useState<{snapshot:string,next:Build}>()
 const [error,warn]=useState('')
 const revision=()=>JSON.stringify([lab.id,lab.build,lab.encounter,label,changes])
 const stale=preview?.snapshot!==revision()
 function apply(copy:boolean){
 if(!preview||stale)return
 try{if(copy)lab.create(label.slice(0,120),preview.next)
 else lab.replace(preview.next)
 set(undefined)}catch(e){warn(String(e))}
 }
 return <><Button variant="outline" aria-label={triggerLabel ? "Preview · " + label : undefined} onClick={()=>{
 try{warn('');if(JSON.stringify(build)!==JSON.stringify(lab.build))throw Error('Build changed. Refresh this candidate.')
 set({snapshot:revision(),next:validateBuild(mergePoe2Build(build,changes))})}catch(e){warn(String(e))}
 }}>{triggerLabel ?? "Preview · " + label}</Button>
 {!preview&&error&&<p role="alert">{error}</p>}
 <Dialog open={!!preview} onOpenChange={open=>{if(!open)set(undefined)}}>
 <DialogContent className="experiment-dialog"><DialogTitle>{label}</DialogTitle>
 <DialogDescription>From {lab.entries.find(e=>e.id===lab.id)?.name}. Review the changed inputs below.</DialogDescription>
 {preview&&!stale&&<InteractionChecks build={preview.next} buildId={lab.id}/>}
 {preview&&(comparisonFallback ?? <Comparison before={compareSet?{...build,weaponSet:compareSet}:build} after={compareSet?{...preview.next,weaponSet:compareSet}:preview.next}/>)}
 {stale&&<p role="alert">Inputs changed. Close and preview again.</p>}
 {error&&<p role="alert">{error}</p>}
 <div className="experiment-actions"><Button disabled={stale} onClick={()=>apply(true)}>Test in new variant</Button>
 <Button variant="outline" disabled={stale} onClick={()=>apply(false)}>{lab.id==='working'?'Apply to current character':'Apply to active variant'}</Button></div>
 </DialogContent></Dialog></>
}
