-- Direct upstream oracle. XML fixtures specify selections/configuration; no Companion provider code is loaded.
local json = require('dkjson')
local file = assert(io.open(REFERENCE_DIR .. '/../node_modules/pob2-reference-input.json', 'rb'))
local fixtures = assert(json.decode(file:read('*a')))
file:close()
local keys = {'Life','Mana','Str','Dex','Int','Spirit','SpiritUnreserved','EnergyShield','Armour','Evasion','FireResist','ColdResist','LightningResist','ChaosResist','Speed','CritChance','CritMultiplier','HitChance','AverageHit','AverageDamage','TotalDPS','Accuracy','MainHandAccuracy'}
trialResult = {}
for _, fixture in ipairs(fixtures) do
  newBuild()
  loadBuildFromXML(fixture.referenceXml, fixture.id)
  local output = assert(build.calcsTab.mainOutput)
  local metrics = {}
  for _, key in ipairs(keys) do
    local value = output[key]
    metrics[key] = type(value) == 'number' and value == value and math.abs(value) < math.huge and value or json.null
  end
  local function number(value) return type(value) == 'number' and value == value and math.abs(value) < math.huge and value or json.null end
  metrics.MainHandAccuracy = number(output.MainHand and output.MainHand.Accuracy)
  metrics.MainHandAverageHit = number(output.MainHand and output.MainHand.AverageHit)
  local weapon = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.weaponData1
  metrics.Weapon1PhysicalMin = number(weapon and weapon.PhysicalMin)
  metrics.Weapon1PhysicalMax = number(weapon and weapon.PhysicalMax)
  trialResult[fixture.id] = { metrics = metrics, class = build.spec.curClassName, level = build.characterLevel, weaponSet = build.itemsTab.activeItemSet.weaponSet, skill = build.mainSocketGroup }
end
