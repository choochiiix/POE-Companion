import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { vaultKey, type ItemData } from './model';
import { VaultStore, type Outcome } from './store';

type Api = Pick<VaultStore,'entries'|'warning'|'status'|'create'|'update'|'duplicate'|'remove'|'export'|'previewImport'|'import'>;
const Context = createContext<Api|null>(null);
export function ItemVaultProvider({data,children}:{data?:ItemData;children:ReactNode}) {
  const store = useMemo(()=>new VaultStore(data),[data]);
  const [version,refresh] = useReducer(n=>n+1,0);
  useEffect(()=>{
    function changed(event:StorageEvent) {
      if(event.key===vaultKey||event.key===null){store.check();refresh();}
    }
    store.check();refresh();
    window.addEventListener('storage',changed);
    return ()=>window.removeEventListener('storage',changed);
  },[store]);
  const api = useMemo<Api>(()=>{
    function done(result:Outcome){refresh();return result;}
    return {entries:store.entries,warning:store.warning,status:store.status,
      create:(...a)=>done(store.create(...a)),update:(...a)=>done(store.update(...a)),
      duplicate:id=>done(store.duplicate(id)),remove:id=>done(store.remove(id)),
      export:()=>store.export(),previewImport:s=>store.previewImport(s),import:s=>done(store.import(s))};
  },[store,version]);
  return <Context.Provider value={api}>{children}</Context.Provider>;
}
export function useItemVault(){return useContext(Context)!;}
