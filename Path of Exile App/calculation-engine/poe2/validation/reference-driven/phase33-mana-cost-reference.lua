local json = require('dkjson')
local file = assert(io.open(REFERENCE_INPUT, 'rb'))
local corpus = assert(json.decode(file:read('*a')))
file:close()

local metricKeys = {
  'ManaCost', 'Life', 'Mana', 'Str', 'Dex', 'Int', 'Spirit', 'SpiritUnreserved',
  'EnergyShield', 'Armour', 'Evasion', 'FireResist', 'ColdResist',
  'LightningResist', 'ChaosResist', 'Speed', 'CritChance', 'CritMultiplier',
  'HitChance', 'AverageHit', 'AverageDamage', 'TotalDPS', 'Accuracy',
  'MainHandAccuracy', 'MainHandAverageHit', 'MainHandPhysicalMin',
  'MainHandPhysicalMax', 'MainHandFireMin', 'MainHandFireMax',
  'MainHandColdMin', 'MainHandColdMax', 'MainHandLightningMin',
  'MainHandLightningMax', 'MainHandChaosMin', 'MainHandChaosMax',
}

local function number(value)
  return type(value) == 'number' and value == value and math.abs(value) < math.huge and value or json.null
end

local function safeSum(modDB, method, category, stat)
  if not modDB or type(modDB[method]) ~= 'function' then return json.null end
  local ok, value = pcall(function() return modDB[method](modDB, category, nil, stat) end)
  return ok and number(value) or json.null
end

local function safeMore(modDB, stat)
  if not modDB or type(modDB.More) ~= 'function' then return json.null end
  local ok, value = pcall(function() return modDB:More(nil, stat) end)
  return ok and number(value) or json.null
end

local function traceBreakdown(env, key)
  local breakdown = env and env.player and env.player.breakdown
  local rows = breakdown and breakdown[key]
  if type(rows) ~= 'table' then return json.null end
  local result = {}
  for _, row in ipairs(rows) do
    if type(row) == 'string' then result[#result + 1] = row end
  end
  return result
end

local function modifierSources(modDB, statNames)
  if not modDB or type(modDB.mods) ~= 'table' then return json.null end
  local result = {}
  for _, stat in ipairs(statNames) do
    local rows = {}
    for _, mod in ipairs(modDB.mods[stat] or {}) do
      rows[#rows + 1] = {
        type = mod.type or json.null,
        value = number(mod.value),
        source = mod.source or json.null,
      }
    end
    result[stat] = rows
  end
  return result
end

local function scalarFields(source, selectedKeys)
  local result = {}
  if type(source) ~= 'table' then return result end
  for _, key in ipairs(selectedKeys or {}) do
    local value = source[key]
    if type(value) == 'number' or type(value) == 'string' or type(value) == 'boolean' then
      result[key] = number(value) or value
    end
  end
  return result
end

local function tableKeys(source)
  local result = {}
  if type(source) ~= 'table' then return result end
  for key in pairs(source) do
    if type(key) == 'string' or type(key) == 'number' then result[#result + 1] = tostring(key) end
  end
  table.sort(result)
  return result
end

local function selectedGemIds(source)
  local result = {}
  for _, gem in ipairs(source and source.gemList or {}) do
    result[#result + 1] = gem.gemId or gem.id or json.null
  end
  return result
end

local function selectedGemDetails(source)
  local result = {}
  for _, gem in ipairs(source and source.gemList or {}) do
    result[#result + 1] = {
      keys = tableKeys(gem),
      values = scalarFields(gem, { 'gemId', 'name', 'level', 'quality', 'enabled', 'enable', 'variantId' }),
    }
  end
  return result
end

local function safeIncomingHit(calcs, player, hit)
  if not calcs or type(calcs.takenHitFromDamage) ~= 'function' or not player then return json.null end
  local ok, total, parts = pcall(calcs.takenHitFromDamage, hit.amount, hit.damageType, player)
  if not ok then return json.null end
  local byType = {}
  for kind, amount in pairs(parts or {}) do byType[kind] = number(amount) end
  return { total = number(total), byType = byType }
end

trialResult = {}
for _, fixture in ipairs(corpus.fixtures) do
  newBuild()
  loadBuildFromXML(fixture.referenceXml, fixture.id)

  local output = assert(build.calcsTab.mainOutput, 'PoB2 mainOutput missing')
  local env = build.calcsTab.mainEnv
  local player = env and env.player
  local playerOutput = player and player.output
  local weapon = env and env.player and env.player.weaponData1
  local modDB = env and env.modDB
  local enemyDB = env and env.enemy and env.enemy.modDB
  local calcs = require('Modules.CalcBase')
  local selectedGroup = build.mainSocketGroup and build.skillsTab and build.skillsTab.socketGroupList[build.mainSocketGroup]
  local selectedSkillData = player and player.mainSkill and player.mainSkill.skillData
  local metrics = {}
  for _, key in ipairs(metricKeys) do metrics[key] = number(output[key]) end
  if player and player.weaponData1 then weapon = player.weaponData1 end
  if weapon then
    for _, key in ipairs({ 'PhysicalMin', 'PhysicalMax', 'FireMin', 'FireMax', 'ColdMin', 'ColdMax',
      'LightningMin', 'LightningMax', 'ChaosMin', 'ChaosMax' }) do
      metrics['MainHand' .. key] = number(weapon[key])
    end
  end

  local main = {
    class = build.spec and build.spec.curClassName or json.null,
    level = number(build.characterLevel),
    weaponSet = build.itemsTab and build.itemsTab.activeItemSet and number(build.itemsTab.activeItemSet.weaponSet) or json.null,
    skillGroup = number(build.mainSocketGroup),
    skillName = build.mainSocketGroup and build.skillsTab and build.skillsTab.socketGroupList[build.mainSocketGroup]
      and (build.skillsTab.socketGroupList[build.mainSocketGroup].label or build.skillsTab.socketGroupList[build.mainSocketGroup].name) or json.null,
  }
  main.questRewards = {}
  for name in pairs(fixture.pobQuestInputs or {}) do
    local value = build.configTab and build.configTab.input and build.configTab.input[name]
    main.questRewards[name] = value == nil and json.null or value
  end
  local trace = {
    baseLife = safeSum(modDB, 'Sum', 'BASE', 'Life'),
    extraLife = safeSum(modDB, 'Sum', 'BASE', 'ExtraLife'),
    totalLife = safeSum(modDB, 'Sum', 'BASE', 'LifeTotal'),
    increasedLife = safeSum(modDB, 'Sum', 'INC', 'Life'),
    moreLife = safeMore(modDB, 'Life'),
    baseMana = safeSum(modDB, 'Sum', 'BASE', 'Mana'),
    extraMana = safeSum(modDB, 'Sum', 'BASE', 'ExtraMana'),
    totalMana = safeSum(modDB, 'Sum', 'BASE', 'ManaTotal'),
    increasedMana = safeSum(modDB, 'Sum', 'INC', 'Mana'),
    moreMana = safeMore(modDB, 'Mana'),
    strength = number(output.Str),
    dexterity = number(output.Dex),
    intelligence = number(output.Int),
    accuracyBase = safeSum(modDB, 'Sum', 'BASE', 'Accuracy'),
    spiritBase = safeSum(modDB, 'Sum', 'BASE', 'Spirit'),
    fireResistBase = safeSum(modDB, 'Sum', 'BASE', 'FireResist'),
    coldResistBase = safeSum(modDB, 'Sum', 'BASE', 'ColdResist'),
    lightningResistBase = safeSum(modDB, 'Sum', 'BASE', 'LightningResist'),
    lifeBreakdown = traceBreakdown(env, 'Life'),
    manaBreakdown = traceBreakdown(env, 'Mana'),
    modifierSources = modifierSources(modDB, {
      'Life', 'Mana', 'Spirit', 'Accuracy', 'CritChance', 'AttackSpeed', 'Damage',
      'FireResist', 'ColdResist', 'LightningResist',
    }),
    playerOutput = {
      AverageHit = number(playerOutput and playerOutput.AverageHit),
      AverageDamage = number(playerOutput and playerOutput.AverageDamage),
      TotalDPS = number(playerOutput and playerOutput.TotalDPS),
      Speed = number(playerOutput and playerOutput.Speed),
      CritChance = number(playerOutput and playerOutput.CritChance),
      CritMultiplier = number(playerOutput and playerOutput.CritMultiplier),
      HitChance = number(playerOutput and playerOutput.HitChance),
      AccuracyHitChance = number(playerOutput and playerOutput.AccuracyHitChance),
      Accuracy = number(playerOutput and playerOutput.Accuracy),
      Armour = number(playerOutput and playerOutput.Armour),
      Evasion = number(playerOutput and playerOutput.Evasion),
      EnergyShield = number(playerOutput and playerOutput.EnergyShield),
    },
    outputScalars = scalarFields(output, {
      'AverageHit', 'AverageDamage', 'TotalDPS', 'Speed', 'HitChance', 'AccuracyHitChance',
      'CritChance', 'CritMultiplier', 'Accuracy', 'Armour', 'Evasion', 'EnergyShield',
      'PhysicalDamageReduction', 'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist',
      'TotalMin', 'TotalMax', 'PhysicalMinBase', 'PhysicalMaxBase', 'PhysicalMin', 'PhysicalMax',
      'PhysicalHitAverage', 'PhysicalCritAverage', 'FireMinBase', 'FireMaxBase', 'FireMin', 'FireMax',
      'FireHitAverage', 'FireCritAverage', 'ColdMinBase', 'ColdMaxBase', 'ColdMin', 'ColdMax',
      'ColdHitAverage', 'ColdCritAverage', 'LightningMinBase', 'LightningMaxBase', 'LightningMin',
      'LightningMax', 'LightningHitAverage', 'LightningCritAverage', 'ChaosMinBase', 'ChaosMaxBase',
      'ChaosMin', 'ChaosMax', 'ChaosHitAverage', 'ChaosCritAverage', 'DpsMultiplier',
    }),
    mainHandOutputScalars = scalarFields(output.MainHand, {
      'AverageHit', 'AverageDamage', 'TotalDPS', 'Speed', 'HitChance', 'CritChance',
      'CritEffect', 'CritMultiplier', 'PhysicalMin', 'PhysicalMax', 'PhysicalMinBase',
      'PhysicalMaxBase', 'PhysicalHitAverage', 'PhysicalCritAverage', 'Accuracy',
      'FireMin', 'FireMax', 'FireHitAverage', 'FireCritAverage',
      'ColdMin', 'ColdMax', 'ColdHitAverage', 'ColdCritAverage',
      'LightningMin', 'LightningMax', 'LightningHitAverage', 'LightningCritAverage',
      'ChaosMin', 'ChaosMax', 'ChaosHitAverage', 'ChaosCritAverage',
      'PhysicalDamageReduction', 'PhysicalResistTakenHitMulti',
    }),
    weaponData1Keys = tableKeys(weapon),
    weaponData1Scalars = scalarFields(weapon, {
      'AttackRate', 'AttackRateBase', 'AttackSpeedInc', 'Time', 'AttackTime',
      'PhysicalMin', 'PhysicalMax', 'FireMin', 'FireMax', 'CritChance', 'Accuracy',
    }),
    selectedGroupKeys = tableKeys(selectedGroup),
    selectedGroupScalars = scalarFields(selectedGroup, { 'enabled', 'mainActiveSkill', 'mainActiveSkillCalcs', 'usingSkillSet', 'displayLabel' }),
    selectedGroupGemIds = selectedGemIds(selectedGroup),
    selectedGroupGemDetails = selectedGemDetails(selectedGroup),
    selectedSkillDataKeys = tableKeys(selectedSkillData),
    selectedSkillDataScalars = scalarFields(selectedSkillData, { 'attackSpeedMultiplier', 'showAverage' }),
    activeSkillKeys = tableKeys(player and player.mainSkill),
    activeSkillTypeKeys = tableKeys(player and player.mainSkill and player.mainSkill.skillTypes),
    activeSkillFlags = scalarFields(player and player.mainSkill and player.mainSkill.activeEffect and
      player.mainSkill.activeEffect.statSetCalcs and player.mainSkill.activeEffect.statSetCalcs.skillFlags, {
      'attack', 'hit', 'melee', 'travel', 'spell', 'projectile',
    }),
    activeEffectLevelKeys = tableKeys(player and player.mainSkill and player.mainSkill.activeEffect and player.mainSkill.activeEffect.grantedEffectLevel),
    activeEffectLevelScalars = scalarFields(player and player.mainSkill and player.mainSkill.activeEffect and player.mainSkill.activeEffect.grantedEffectLevel, {
      'level', 'levelRequirement', 'critChance', 'baseMultiplier', 'damageMultiplier', 'damageEffectiveness',
      'incrementalEffectiveness', 'actorLevel',
    }),
    skillModSources = modifierSources(player and player.mainSkill and player.mainSkill.skillModList, {
      'Damage', 'Speed', 'PhysicalDamage', 'CritChance', 'CritMultiplier',
    }),
    configInputs = scalarFields(build.configTab and build.configTab.input, {
      'enemyLevel', 'enemyArmour', 'enemyEvasion', 'enemyDistance', 'enemyFireResist',
      'enemyColdResist', 'enemyLightningResist', 'enemyChaosResist', 'enemyFirePen',
      'enemyColdPen', 'enemyLightningPen', 'enemyChaosPen', 'fireResistance',
      'coldResistance', 'lightningResistance', 'chaosResistance', 'resistancePenalty',
    }),
    enemyBaseEvasion = safeSum(enemyDB, 'Sum', 'BASE', 'Evasion'),
    enemyBaseArmour = safeSum(enemyDB, 'Sum', 'BASE', 'Armour'),
    enemyBaseAccuracy = safeSum(enemyDB, 'Sum', 'BASE', 'Accuracy'),
    enemyDistanceMod = safeSum(modDB, 'Sum', 'BASE', 'Multiplier:enemyDistance'),
    incomingHitProbes = {},
  }
  for _, hit in ipairs(fixture.incomingHits or {}) do
    local expected = safeIncomingHit(calcs, player, hit)
    local armourReduction = hit.damageType == 'Physical' and output.Armour ~= nil and
      calcs.armourReductionF(output.Armour, hit.amount) or json.null
    trace.incomingHitProbes[#trace.incomingHitProbes + 1] = {
      id = hit.id,
      amount = hit.amount,
      damageType = hit.damageType,
      playerEvasion = number(output.Evasion),
      enemyAccuracy = number(hit.enemyAccuracy),
      incomingChanceToHit = number(hit.enemyAccuracy and calcs.monsterHitChance(output.Evasion, hit.enemyAccuracy)),
      armourReductionFraction = number(armourReduction),
      taken = expected,
    }
  end
  local skillMods = player and player.mainSkill and player.mainSkill.skillModList
  trace.manaCostProbe = {
    cost = number(output.ManaCost),
    supportMultiplier = safeMore(skillMods, 'SupportManaMultiplier'),
    genericMore = safeMore(skillMods, 'Cost'),
    manaMore = safeMore(skillMods, 'ManaCost'),
    genericInc = safeSum(skillMods, 'Sum', 'INC', 'Cost'),
    manaInc = safeSum(skillMods, 'Sum', 'INC', 'ManaCost'),
    genericEfficiency = safeSum(skillMods, 'Sum', 'INC', 'CostEfficiency'),
    manaEfficiency = safeSum(skillMods, 'Sum', 'INC', 'ManaCostEfficiency'),
    base = number(player and player.mainSkill and player.mainSkill.activeEffect and
      player.mainSkill.activeEffect.grantedEffectLevel and player.mainSkill.activeEffect.grantedEffectLevel.cost and
      player.mainSkill.activeEffect.grantedEffectLevel.cost.Mana),
    breakdown = traceBreakdown(env, 'ManaCost'),
  }
  trialResult[fixture.id] = { metrics = metrics, context = main, trace = trace }
end


