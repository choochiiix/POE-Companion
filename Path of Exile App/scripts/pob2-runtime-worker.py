"""Persistent line-oriented worker for the pinned PoB2 headless runtime."""
import ctypes, hashlib, json, math, os, re, sys, tempfile, zipfile
from xml.etree import ElementTree
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ARCHIVE = Path(os.environ.get('POB2_ARCHIVE', ROOT / 'node_modules/pob2.zip'))
PIN = '7c4a867ffb747ef972efe83c98f7daa610c6eda8b85836d92d1b54623a02e1d8'
PREFIX = 'PathOfBuilding-PoE2-3d6df1a6600976d50131baa5698e606f31e51db5/'

def main():
    if not ARCHIVE.is_file():
        raise RuntimeError('Pinned PoB2 archive unavailable')
    with ARCHIVE.open('rb') as source:
        digest = hashlib.file_digest(source, 'sha256').hexdigest()
    if digest != PIN:
        raise RuntimeError('Pinned PoB2 archive unavailable or hash mismatch')
    with tempfile.TemporaryDirectory(prefix='pob2-worker-', dir=os.environ.get('POB2_WORKER_DIR')) as temp:
        work = Path(temp)
        with zipfile.ZipFile(ARCHIVE) as z:
            for entry in z.infolist():
                rel = entry.filename.removeprefix(PREFIX)
                if entry.is_dir() or not (rel.startswith(('src/', 'runtime/')) or rel == 'manifest.xml') or Path(rel).suffix.lower() not in ('.lua','.json','.jsonc','.xml','.txt','.dll'): continue
                target=(work/rel).resolve()
                if not target.is_relative_to(work.resolve()): raise RuntimeError('Unsafe archive path')
                target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(z.read(entry))
        with os.add_dll_directory(str(work/'runtime')):
            lua=ctypes.CDLL(str(work/'runtime/lua51.dll'))
            lua.luaL_newstate.restype=ctypes.c_void_p; lua.luaL_openlibs.argtypes=[ctypes.c_void_p]
            lua.luaL_loadstring.argtypes=[ctypes.c_void_p,ctypes.c_char_p]; lua.lua_pcall.argtypes=[ctypes.c_void_p,ctypes.c_int,ctypes.c_int,ctypes.c_int]
            lua.lua_tolstring.argtypes=[ctypes.c_void_p,ctypes.c_int,ctypes.c_void_p]; lua.lua_tolstring.restype=ctypes.c_char_p; lua.lua_close.argtypes=[ctypes.c_void_p]
            lua.lua_settop.argtypes=[ctypes.c_void_p,ctypes.c_int]
            state=lua.luaL_newstate()
            original_cwd=Path.cwd()
            try:
                os.chdir(work/'src'); lua.luaL_openlibs(state)
                boot='''arg={}; print=function() end; package.path='./?.lua;../runtime/lua/?.lua;../runtime/lua/?/init.lua;'..package.path; package.cpath='../runtime/?.dll;'..package.cpath; jit=require('jit'); bit=require('bit')
local old=loadfile; function loadfile(p) local f=io.open(p,'rb'); if not f then return nil,'missing '..p end; local s=f:read('*a'); f:close(); s=s:gsub('^#@[^\\n]*',''); return loadstring(s,'@'..p) end
function dofile(p) local f,e=loadfile(p); assert(f,e); return f() end
io.read=function() error('interactive input disabled') end; dofile('_SimpleGraphic.def.lua'); local od=dofile
function dofile(p) local r=od(p); if p=='_SimpleGraphic.def.lua' then LaunchSubScript=function() error('disabled') end; SpawnProcess=function() error('disabled') end; OpenURL=function() error('disabled') end end; return r end
dofile('HeadlessWrapper.lua'); assert(build); local json=require('dkjson')
function evaluate(xml,skillIndex,weaponSet,penalty,resist)
 newBuild(); loadBuildFromXML(xml,'Companion request'); build.itemsTab.activeItemSet.weaponSet=weaponSet
 if skillIndex then build.mainSocketGroup=skillIndex end
 build.configTab.input.resistancePenalty=penalty
 for _,element in ipairs({'Fire','Cold','Lightning','Chaos'}) do build.configTab.input['enemy'..element..'Resist']=resist end
 build.configTab:BuildModList(); build.buildFlag=true; runCallback('OnFrame')
 local o=assert(build.calcsTab.mainOutput); local r={}; for _,k in ipairs({'Life','Mana','Str','Dex','Int','Spirit','SpiritUnreserved','EnergyShield','Armour','Evasion','FireResist','ColdResist','LightningResist','ChaosResist','Speed','CritChance','CritMultiplier','HitChance','AverageHit','AverageDamage','TotalDPS','Accuracy','MainHandAccuracy'}) do local v=o[k]; if type(v)=='number' and v==v and math.abs(v)<math.huge then r[k]=v else r[k]=json.null end end
 local function finite(v) return type(v)=='number' and v==v and math.abs(v)<math.huge and v or json.null end
 r.MainHandAccuracy=finite(o.MainHand and o.MainHand.Accuracy)
 r.MainHandAverageHit=finite(o.MainHand and o.MainHand.AverageHit)
 local weapon=build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.weaponData1
 r.Weapon1PhysicalMin=finite(weapon and weapon.PhysicalMin)
 r.Weapon1PhysicalMax=finite(weapon and weapon.PhysicalMax)
 local warnings={}
 for _,item in pairs(build.itemsTab.items) do
   for _,name in ipairs({'implicitModLines','explicitModLines','runeModLines','enchantModLines'}) do
     for _,line in ipairs(item[name] or {}) do
       if line.extra and #warnings<100 then table.insert(warnings,'PoB2 unresolved item modifier: '..tostring(line.line or line.extra)) end
     end
   end
 end
 for _,group in ipairs(build.skillsTab.socketGroupList or {}) do
   for _,gem in ipairs(group.gemList or {}) do
     if not gem.gemData and not gem.skillId and #warnings<100 then table.insert(warnings,'PoB2 unresolved gem in skill group') end
   end
 end
 return {metrics=r,warnings=warnings}
end
'''
                status=lua.luaL_loadstring(state,boot.encode()); status=status or lua.lua_pcall(state,0,0,0)
                if status: raise_lua(lua,state)
                print(json.dumps({'type':'ready','version':'PoB2 v0.26.0','archiveSha256':PIN}),flush=True)
                while True:
                    line=sys.stdin.buffer.readline(4_500_001)
                    if not line: break
                    if len(line)>4_500_000: raise ValueError('Oversized worker request')
                    req={}
                    try:
                        req=json.loads(line); result=call_eval(lua,state,req)
                        print(json.dumps({'type':'result','requestId':req['requestId'],'result':{'requestId':req['requestId'],'metrics':result['metrics'],'warnings':result['warnings']}},separators=(',',':')),flush=True)
                    except Exception as e: print(json.dumps({'type':'error','requestId':req.get('requestId') if isinstance(req,dict) else None,'error':str(e)[:1000]}),flush=True)
                    finally: lua.lua_settop(state,0)
            finally:
                lua.lua_close(state); import _ctypes; _ctypes.FreeLibrary(lua._handle); os.chdir(original_cwd)

def raise_lua(lua,state):
    v=lua.lua_tolstring(state,-1,None); raise RuntimeError(v.decode(errors='replace') if v else 'Lua startup failed')
def call_eval(lua,state,req):
    if not isinstance(req.get('xml'),str) or len(req['xml'])>4_000_000 or re.search(r'<!\s*(DOCTYPE|ENTITY)',req['xml'],re.I): raise ValueError('Invalid XML')
    root=ElementTree.fromstring(req['xml'])
    if root.tag!='PathOfBuilding2' or len(root.findall('Build'))!=1: raise ValueError('Expected PoB2 build XML')
    pending=[(root,1)]
    elements=0
    while pending:
        element,depth=pending.pop()
        elements+=1
        if depth>40 or elements>30000: raise ValueError('PoB2 XML exceeds structural limits')
        pending.extend((child,depth+1) for child in element)
    if not re.fullmatch(r'[\w-]{1,100}',req.get('requestId','')): raise ValueError('Invalid request ID')
    skill=req.get('skillIndex'); weapon=req.get('weaponSet'); encounter=req.get('encounter',{})
    if skill is not None and (type(skill) is not int or not 1<=skill<=1000): raise ValueError('Invalid skill selection')
    if type(weapon) is not int or weapon not in (1,2): raise ValueError('Invalid weapon set')
    penalty=encounter.get('resistancePenalty'); resist=encounter.get('enemyResistance')
    if any(type(n) not in (int,float) or not math.isfinite(n) for n in (penalty,resist)) or not -200<=penalty<=0 or not -100<=resist<=100: raise ValueError('Invalid encounter')
    # Encode every UTF-8 byte as a Lua decimal escape to keep XML inert.
    xml='"'+''.join('\\%03d'%byte for byte in req['xml'].encode('utf-8'))+'"'
    code='return require("dkjson").encode(evaluate('+xml+','+str(skill or 'nil')+','+str(weapon)+','+str(penalty)+','+str(resist)+'))'
    status=lua.luaL_loadstring(state,code.encode()); status=status or lua.lua_pcall(state,0,1,0)
    if status: raise_lua(lua,state)
    value=lua.lua_tolstring(state,-1,None); return json.loads(value.decode())
if __name__=='__main__': main()
