// Owner-approved on 2026-12-22. Only the absent images of these identities are
// outside this milestone. Never regenerate this list from the latest gaps.
// Every supplied file, including any later addition here, must pass the audit.
const exceptions = new Map([
  ["Metadata/Items/Currency/ConquerorsReforgeArmour","Incurable Hide"],
  ["Metadata/Items/Currency/ConquerorsReforgeArmourHigh","Undying Hide"],
  ["Metadata/Items/Currency/ConquerorsReforgeArmourLow","Scarlet Hide"],
  ["Metadata/Items/Currency/ConquerorsReforgeArmourModTier","Crimson Leather"],
  ["Metadata/Items/Currency/ConquerorsReforgeEzomyte","Bloodvial of Eldra"],
  ["Metadata/Items/Currency/ConquerorsReforgeJewel","Raw Bloodstone"],
  ["Metadata/Items/Currency/ConquerorsReforgeJewellery","Auric Gold"],
  ["Metadata/Items/Currency/ConquerorsReforgeJewelleryHigh","Eternal Gold"],
  ["Metadata/Items/Currency/ConquerorsReforgeJewelleryLow","Vermilion Gold"],
  ["Metadata/Items/Currency/ConquerorsReforgeJewelleryModTier","Crimson Silver"],
  ["Metadata/Items/Currency/ConquerorsReforgeKarui","Bloodvial of Komaki"],
  ["Metadata/Items/Currency/ConquerorsReforgeMaraketh","Bloodvial of Rithva"],
  ["Metadata/Items/Currency/ConquerorsReforgeVampireJewellery","Bloodvial of Sevira"],
  ["Metadata/Items/Currency/ConquerorsReforgeWeapon","Sanguine Iron"],
  ["Metadata/Items/Currency/ConquerorsReforgeWeaponHigh","Sovereign Iron"],
  ["Metadata/Items/Currency/ConquerorsReforgeWeaponLow","Crimson Iron"],
  ["Metadata/Items/Currency/ConquerorsReforgeWeaponModTier","Crimson Copper"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial16","Jiquani's Soul Core of Automation"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial17","Jiquani's Soul Core of Malediction"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial18","Jiquani's Soul Core of Targeting"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial19","Jiquani's Soul Core of Rallying"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial20","Jiquani's Soul Core of Radiance"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial21","Jiquani's Soul Core of Severing"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial22","Jiquani's Soul Core of Rippling"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial23","Jiquani's Soul Core of Quaking"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial24","Jiquani's Soul Core of Munitions"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial25","Jiquani's Soul Core of Snares"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial26","Jiquani's Soul Core of Abundance"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial27","Jiquani's Soul Core of Squalls"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial28","Jiquani's Soul Core of Thundering"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial29","Atziri's Soul Core of Devotion"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial30","Atziri's Soul Core of Vitality"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial31","Atziri's Soul Core of Alacrity"],
  ["Metadata/Items/SoulCores/SoulCoreSpecial32","Atziri's Soul Core of Inoculation"],
  ["Metadata/Items/SoulCores/SoulCoreVision","Soul Core of Vizoma"],
]);

export function artOutsideMilestone(row) {
  return row.icon === null && row.status === 'missing' && exceptions.has(row.id) &&
    exceptions.get(row.id) === row.name;
}

export function milestoneArt(entries) {
  const required = entries.filter(row => !artOutsideMilestone(row));
  return {
    required: required.length,
    verified: required.filter(row => row.status === 'verified').length,
    missing: required.filter(row => row.status === 'missing').map(row => row.id),
    invalid: required.filter(row => row.status !== 'missing' && row.status !== 'verified').map(row => row.id),
  };
}
