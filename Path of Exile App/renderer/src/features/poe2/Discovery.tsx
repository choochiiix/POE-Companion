import {lazy,Suspense,useState,useEffect} from 'react'
import {SearchIcon} from '@/components/ui/icons'
import {Button} from '@/components/ui/button'
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog'
const Palette=lazy(()=>import('./discovery/Palette'))
export function Discovery(){
 const [open,set]=useState(false)
 useEffect(()=>{
 function key(e:KeyboardEvent){
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('[role=dialog]')){e.preventDefault();set(true)}
 }
 window.addEventListener('keydown',key)
 return ()=>window.removeEventListener('keydown',key)
 },[])
 return <><Button className="utility-search" variant="ghost" aria-label="Search PoE2" onClick={()=>set(true)}><SearchIcon size={15} aria-hidden/><span>Search</span><kbd>Ctrl K</kbd></Button>
 <Dialog open={open} onOpenChange={set}><DialogContent className="experiment-dialog"><DialogTitle>Search PoE2</DialogTitle><DialogDescription>Search local names, IDs and effects. Use arrows to inspect, Enter to open.</DialogDescription>
 <Suspense fallback={<p>Opening catalog…</p>}><Palette close={()=>set(false)}/></Suspense></DialogContent></Dialog></>
}
