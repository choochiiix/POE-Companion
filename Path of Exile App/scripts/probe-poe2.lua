local started = os.clock()
newBuild()
build.characterLevel = 80
build.buildFlag = true
runCallback('OnFrame')
local xml = assert(build:SaveDB('probe'))
trialResult = {}
for i, level in ipairs({80, 81, 80}) do
  local start = os.clock()
  loadBuildFromXML(xml, 'Synthetic probe')
  build.characterLevel = level
  build.buildFlag = true
  runCallback('OnFrame')
  local o = build.calcsTab.mainOutput
  trialResult[i] = {level=level, life=assert(o.Life), mana=o.Mana, str=o.Str, es=o.EnergyShield, seconds=os.clock()-start}
end
assert(trialResult[1].life == trialResult[3].life)
assert(trialResult[2].life ~= trialResult[1].life)
