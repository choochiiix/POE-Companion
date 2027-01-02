import { OriginalComparison } from './interop/OriginalComparison';
import { reimportPlan, sameRecord } from './interop/reimport';
import type { SkillsSnapshot } from './skills-types';
import { targetGearPlan } from './target/gear-model';
import { targetGemPlan } from './target/gems-model';
import { useTarget } from './target/useTarget';
import { InteractionChecks } from './discovery/InteractionChecks';
import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SpringSelect } from '@/components/ui/spring-select';
import { useCalculationData } from './Comparison';
import { useLab } from './intelligence/lab';
import { importBuild, validateBuild, type Build } from './platform';
import { EQUIPMENT_SLOTS, getEquippedItem, type Poe2CharacterData } from './character-model';
import { CaptureItem, ItemLoading, useItemDataDemand, useItems } from './ItemWorkspace';
import { decodeCode, encodeCode, importPob, importPlan, exportPlan } from './interop/guidance';
import { mapPob2Build } from './pob2-mapping';
import { commonEncounter, encounterScenario, encounterReview, hasWindDancer, type ImportedEncounter } from './interop/encounter';
import type { MappingReport } from './interop/report';
import { ImportReview } from './interop/ImportReview';
import { useItemVault } from './item-vault/provider';

export function downloadText(name: string, text: string) {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

export function revealTransferResult(section: HTMLElement | null) {
  if (!section?.getClientRects().length) return;
  section.focus({ preventScroll: true });
  section.scrollIntoView({ block: 'start' });
}

type ImportPurpose = 'guide' | 'character';
export function ForeignTransfer({ initiallyOpen = false, purpose }: { initiallyOpen?: boolean; purpose?: ImportPurpose } = {}) {
  const [opened, setOpened] = useState(initiallyOpen);
  const [visited, setVisited] = useState(initiallyOpen);
  return (
    <details className="experiment poe2-foreign-transfer" open={opened} onToggle={event => {
      const panel = event.currentTarget;
      setOpened(panel.open);
      if (!panel.open) return;
      setVisited(true);
      requestAnimationFrame(() => {
        if (panel.open) panel.scrollIntoView({ block: 'start' });
      });
    }}>
      <summary>Other formats · native build JSON, GGG .build and PoB2</summary>
      {visited && <Transfer purpose={purpose}/>}
    </details>
  );
}

function Transfer({ purpose }: { purpose?: ImportPurpose }) {
  const lab = useLab();
  const windActive = hasWindDancer(lab.build.poe2Skills, lab.build.weaponSet);
  const conditions = encounterScenario(lab.build.importedEncounter as ImportedEncounter | undefined, windActive);
  const [previous, restore] = useState<{ id: string; encounter: typeof lab.encounter; keys: Array<keyof typeof conditions> }>();
  const { target } = useTarget();
  const { data, error, retry } = useCalculationData();
  const buildName = lab.entries.find(entry => entry.id === lab.id)!.name;
  const [text, set] = useState('');
  const [cls, choose] = useState('');
  const [message, say] = useState('');
  type PreparedImport = {
    name: string;
    build: Build;
    omissions: string[];
    report?: MappingReport;
    unequippedItems?: Array<{ sourceId: string; item: Record<string, unknown> }>;
    configurations?: Array<{ id: string; title: string; encounter: ImportedEncounter }>;
    activeConfigId?: string;
    source: 'Native build JSON' | 'PoB2' | 'GGG guidance';
    baseRevision: string;
    merge?: ReturnType<typeof reimportPlan>;
  };
  const [proposal, show] = useState<PreparedImport>();
  const [file, save] = useState<ReturnType<typeof exportPlan>>();
  const [pobExport, setPobExport] = useState<{ xml: string; code: string; omissions: string[] }>();
  const [unequippedSelection, selectUnequipped] = useState<string[]>([]);
  const [selectedConfig, setSelectedConfig] = useState('');
  const [rollback, setRollback] = useState<{ id: string; before: Build; applied: Build }>();
  const [accepted, setAccepted] = useState<string[]>([]);
  const [keepEdits, setKeepEdits] = useState(true);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const vault = useItemVault();
  const { data: itemData } = useItems();
  useItemDataDemand(Boolean(proposal?.unequippedItems?.length));
  const token = useRef(0);
  const exportToken = useRef(0);

  // Studio keeps this panel mounted. Invalidate downloads and pending compression
  // without discarding the import draft or interrupting a local file read.
  useLayoutEffect(() => {
    exportToken.current++;
    save(undefined);
    setPobExport(undefined);
  }, [lab.id, lab.build, buildName, lab.encounter.penalty, lab.encounter.enemy]);

  function reset() {
    token.current++;
    exportToken.current++;
    show(undefined);
    save(undefined);
    setPobExport(undefined);
    selectUnequipped([]);
    setSelectedConfig('');
    setConfirmReplace(false);
    setKeepEdits(true);
    setAccepted([]);
    say('');
  }

  if (error) return <div role="alert">{error} <Button variant="outline" onClick={event => {
    event.currentTarget.closest('details')?.querySelector('summary')?.focus();
    retry();
  }}>Retry catalog</Button></div>;
  if (!data) return <p role="status">Loading local guidance sources…</p>;
  const local = data;
  const importedEquipment = EQUIPMENT_SLOTS.flatMap(slot =>
    (slot.weapon ? [1, 2] as const : [1] as const).flatMap(set => {
      const item = getEquippedItem(lab.build, slot.key, set);
      return item && typeof item.pobItemId === 'string' ? [{ slot, set, item }] : [];
    }),
  );

  function progress(build: Build, guide: Build) {
    const gear = targetGearPlan(build, guide, []).rows.filter(row => row.target && row.targetSlotActive);
    const skills = local.skills as SkillsSnapshot;
    const gems = targetGemPlan(build.poe2Skills, guide.poe2Skills, skills.gems, skills.skillTypes ?? []).rows;
    return gear.filter(row => row.matched).length + '/' + gear.length + ' equipped matches, ' +
      gems.filter(row => row.action === 'ready').length + '/' + gems.length + ' ready gem assignments';
  }

  async function preview(sourceText = text) {
    reset();
    const current = token.current;
    const baseRevision = JSON.stringify([lab.id, lab.build]);
    say('Reading import and checking its saved data…');
    try {
      const raw = sourceText.trim();
      let imported: Omit<PreparedImport, 'source' | 'baseRevision'>;
      let source: 'Native build JSON' | 'PoB2' | 'GGG guidance';
      if (raw.startsWith('{')) {
        try { imported = importPlan(raw, local, cls); source = 'GGG guidance'; }
        catch {
          try { imported = { name: 'Imported native build', build: importBuild(raw, 'poe2'), omissions: [] }; source = 'Native build JSON'; }
          catch (nativeError) {
            throw new Error('This JSON is not recognized as GGG guidance or a native build. ' +
              (nativeError instanceof Error ? nativeError.message : String(nativeError)));
          }
        }
      } else { imported = importPob(raw.startsWith('<') ? raw : await decodeCode(raw), local); source = 'PoB2'; }
      if (current === token.current) {
        const original = (lab.build.pobSource as { xml?: unknown } | undefined)?.xml;
        let merge: PreparedImport['merge'];
        if (source === 'PoB2' && Array.isArray(original) && original.every(chunk => typeof chunk === 'string') &&
            lab.build.className === imported.build.className && lab.build.ascendancy === imported.build.ascendancy) {
          try {
            const baseline = importPob(original.join(''), local).build;
            const plan = reimportPlan(baseline, lab.build, imported.build);
            if (plan.kept.length) merge = { ...plan, build: validateBuild(plan.build) };
          } catch {
            imported.omissions.push('The original source could not be compared. Re-import replaces the selected build after saving a backup.');
          }
        }
        show({ ...imported, source, baseRevision, merge, build: validateBuild(imported.build) });
        say('Import checked. Review the changes and any missing data below.');
        setSelectedConfig(typeof imported.activeConfigId === 'string' ? imported.activeConfigId : '');
      }
    } catch (cause) {
      if (current === token.current) say(String(cause));
    }
  }

  async function previewPobExport() {
    reset();
    const current = exportToken.current;
    try {
      const mapped = mapPob2Build(lab.build, local, {
        weaponSet: lab.build.weaponSet === 2 ? 2 : 1,
        resistancePenalty: lab.encounter.penalty,
        enemyResistance: lab.encounter.enemy,
      });
      const code = await encodeCode(mapped.xml);
      if (current === exportToken.current) setPobExport({ ...mapped, code });
    } catch (cause) {
      if (current === exportToken.current) say(String(cause));
    }
  }

  return (
    <section className="poe2-foreign-content" aria-label="Foreign build formats">
      <div className="poe2-foreign-intro">
        <details>
          <summary>What transfers</summary>
          <p>GGG guidance stays in variant metadata. It does not equip passives or inventory hints. PoB2 maps the active tree, recognized equipment and eligible skill groups for both sets. Review omissions and keep encounter values in the Lab. Imported source XML stays with its variant.</p>
        </details>
      </div>

      <div className="poe2-foreign-inputs">
        {(!text.trim() || text.trimStart().startsWith('{')) && <label>Class for guidance without ascendancy
          <SpringSelect value={cls} onChange={event => { reset(); choose(event.target.value); }}>
            <option value="">Choose a class</option>
            {(data.characters as Poe2CharacterData).classes.map(characterClass => <option key={characterClass.name}>{characterClass.name}</option>)}
          </SpringSelect>
        </label>}
        <label className="poe2-foreign-file">Open local build, guidance or PoB2 file
          <input type="file" aria-label="Local build, guidance or PoB2 file" accept=".json,.build,.xml,.txt" onChange={async event => {
            const selected = event.target.files?.[0];
            if (!selected) return;
            reset();
            set('');
            const sequence = token.current;
            try {
              if (selected.size > 2097152) throw Error('Choose a file up to 2 MiB.');
              const raw = await selected.text();
              if (sequence === token.current) set(raw);
            } catch (cause) {
              if (sequence === token.current) say(String(cause));
            }
            event.target.value = '';
          }}/>
        </label>
        <label className="poe2-foreign-paste">Paste build JSON, guidance JSON, PoB2 XML or code
          <textarea aria-label="Guidance JSON, XML or local code" maxLength={2097152} value={text}
            onChange={event => { reset(); set(event.target.value); }}
            placeholder="Paste native build JSON, a .build file, XML or PoB2 code" />
        </label>
      </div>
      <div className="experiment-actions poe2-foreign-actions">
        <Button disabled={!text.trim()} onClick={() => preview()}>Review import</Button>
        <Button variant="outline" onClick={() => {
          reset();
          try { save(exportPlan(buildName, lab.build, local)); }
          catch (cause) { say(String(cause)); }
        }}>Prepare .build export</Button>
        <Button variant="outline" onClick={previewPobExport}>Prepare PoB2 export</Button>
      </div>

      {proposal && <section className="poe2-foreign-result poe2-foreign-proposal" ref={revealTransferResult} tabIndex={-1}>
        {proposal && <InteractionChecks build={proposal.build} buildId={lab.id}/>}
        <header><div><h4>Import review</h4><p>{proposal.name} · {proposal.source}</p></div>
          <span>{proposal.omissions.length ? `${proposal.omissions.length} source notes` : 'No omissions reported'}</span></header>
        <ImportReview candidate={proposal.build} current={lab.build} name={proposal.name}
          report={proposal.report} omissions={proposal.omissions} data={data}
          source={proposal.source === 'PoB2' ? 'PoB2' : proposal.source === 'Native build JSON' ? 'Native' : 'Guidance'}/>
        {target && purpose !== 'guide' && proposal.source !== 'GGG guidance' &&
          <section aria-label="Guide progress after import">
            <h4>Guide progress · {target.name}</h4>
            <p>Before · Level {String(lab.build.level ?? 'unknown')} · {progress(lab.build, target.build)}</p>
            <p>After · Level {String(proposal.build.level ?? 'unknown')} · {progress(proposal.build, target.build)}</p>
            <small>Matching gear and links still need requirement checks. The current encounter, notes and target stay in place on re-import.</small>
          </section>}
        {proposal.configurations?.length ? <label>Source configuration
          <SpringSelect value={selectedConfig} onChange={event => setSelectedConfig(event.target.value)}>
            {proposal.configurations.map(config => <option key={config.id} value={config.id}>{config.title || 'Configuration ' + config.id}{config.id === proposal.activeConfigId ? ' · active in source' : ''}</option>)}
          </SpringSelect>
          <small>Values remain inactive in the Lab until applied. Unsupported inputs stay as source references.</small>
        </label> : null}
        {proposal.configurations?.filter(config => config.id === selectedConfig).map(config =>
          <details key={config.id}>
            <summary>Configuration preview · {config.title || config.id}</summary>
            <pre>{JSON.stringify(config.encounter, null, 2)}</pre>
          </details>,
        )}
        {proposal.unequippedItems?.length ? <details className="poe2-foreign-items">
          <summary>Unequipped source items · {proposal.unequippedItems.length}</summary>
          <p>Choose up to 100 supported items to save as unmodified Item Vault references.</p>
          {!itemData && <ItemLoading/>}
          <div className="poe2-foreign-item-list">
            {proposal.unequippedItems.map(({ sourceId, item }) => <label key={sourceId}>
              <input type="checkbox" checked={unequippedSelection.includes(sourceId)} onChange={event => selectUnequipped(old =>
                event.target.checked ? (old.length < 100 ? [...old, sourceId] : old) : old.filter(id => id !== sourceId))}/>
              <span>{String(item.name ?? item.baseType ?? sourceId)}<small>{sourceId}</small></span>
            </label>)}
          </div>
          <Button variant="outline" disabled={!unequippedSelection.length || !itemData || vault.status === 'loading' || vault.status === 'conflict'} onClick={() => {
            if (!itemData || vault.status === 'loading' || vault.status === 'conflict') return;
            const chosen = proposal.unequippedItems!.filter(row => unequippedSelection.includes(row.sourceId));
            const result = vault.createMany(chosen.map(({ item }) => ({
              source: 'equipped' as const,
              label: String(item.name ?? item.baseType ?? item.pobItemId ?? 'PoB item').slice(0, 120),
              snapshot: { status: 'reference' as const, item: structuredClone(item),
                warnings: ['Unequipped PoB item retained as an inert source reference. Exact local rolls, quality and socket effects are not inferred.'] },
            })));
            say(result.ok ? `Saved ${result.entries?.length ?? 0} unequipped references atomically.` : result.error);
          }}>Save selected to Item Vault</Button>
        </details> : null}
        <div className="poe2-foreign-result-actions">
          <Button onClick={() => {
            try {
              const config = proposal.configurations?.find(row => row.id === selectedConfig);
              const next = config ? { ...proposal.build, importedEncounter: config.encounter } : proposal.build;
              if (purpose === 'guide') {
                if (JSON.stringify([lab.id, lab.build]) !== proposal.baseRevision) {
                  say('The selected character changed. Review the stage again before pairing.'); return;
                }
                if (!lab.addGuide(proposal.name, next)) { say('Unable to save the guide stage.'); return; }
                reset();
                say('Guide stage saved and paired. Your character is still selected.');
                return;
              }
              if (!lab.create(proposal.name, next)) { say('Unable to save the imported variant.'); return; }
              reset();
              say('Imported variant selected.');
            } catch (cause) { say(String(cause)); }
          }}>{purpose === 'guide' ? 'Save and pair guide stage' : 'Create separate variant'}</Button>
          {purpose !== 'guide' && proposal.source !== 'GGG guidance' && (!confirmReplace ? <Button variant="outline" onClick={() => setConfirmReplace(true)}>
            Re-import into current character…
          </Button> : <div className="poe2-foreign-reimport" role="group" aria-label="Confirm re-import">
            <p>This updates the selected character. A separate copy of its current build will be saved first. Its target pairing and private notes stay with the selected character.</p>
            {proposal.merge && <>
              <label><input type="checkbox" checked={keepEdits} onChange={event => setKeepEdits(event.target.checked)}/>
                Keep local edits to {proposal.merge.kept.join(', ')}</label>
              {!!proposal.merge.conflicts.length && <p role="status">Changed on both sides: {proposal.merge.conflicts.join(', ')}.
                {keepEdits ? ' Local versions are kept unless selected below.' : ' Imported versions will replace them.'}</p>}
              {keepEdits && <details>
                <summary>Choose individual incoming changes</summary>
                {proposal.merge.kept.map(path => <label key={path}>
                  <input type="checkbox" checked={accepted.includes(path)} onChange={event =>
                    setAccepted(event.target.checked ? [...accepted, path] : accepted.filter(p => p !== path))}/>
                  Use imported version for {path}
                </label>)}
              </details>}
            </>}
            <Button variant="ghost" onClick={() => setConfirmReplace(false)}>Keep current plan</Button>
            <Button onClick={() => {
              try {
                const active = lab.entries.find(entry => entry.id === lab.id);
                if (JSON.stringify([lab.id, lab.build]) !== proposal.baseRevision) {
                  say('The selected character changed after this preview. Review the import again before re-importing.'); return;
                }
                const config = proposal.configurations?.find(row => row.id === selectedConfig);
                const next = keepEdits && proposal.merge
                  ? proposal.merge.selectIncoming(accepted) : proposal.build;
                const applyConfig = config && (!keepEdits || accepted.includes('importedEncounter') || !proposal.merge?.kept.includes('importedEncounter') || selectedConfig !== proposal.activeConfigId);
                const applied = validateBuild(applyConfig ? { ...next, importedEncounter: config.encounter } : next);
                if (!active || !lab.reimport(applied)) {
                  say('Could not preserve the earlier build. Review the Lab warning before trying again.'); return;
                }
                reset();
                setRollback({ id: lab.id, before: lab.build, applied });
                say('Re-imported into the same character. The previous build is available as a separate variant.');
              } catch (cause) { say(String(cause)); }
            }}>Confirm re-import</Button>
          </div>)}
        </div>
      </section>}

      {file && <section className="poe2-foreign-result" ref={revealTransferResult} tabIndex={-1}>
        <header><div><h4>GGG guidance export</h4><p>Review the partial export before downloading.</p></div><span>{file.omissions.length} omissions</span></header>
        {file.omissions.length > 0 && <ul>{file.omissions.map((omission, index) => <li key={index}>{omission}</li>)}</ul>}
        <details><summary>Export contents</summary><pre>{file.json}</pre></details>
        <Button onClick={() => downloadText('Guidance.build', file.json)}>Download .build</Button>
      </section>}

      {pobExport && <section className="poe2-foreign-result" ref={revealTransferResult} tabIndex={-1}>
        <header><div><h4>PoB2 export</h4><p>Partial mapping · review all omissions before use.</p></div><span>{pobExport.omissions.length} omissions</span></header>
        {pobExport.omissions.length > 0 && <ul>{pobExport.omissions.map((omission, index) => <li key={index}>{omission}</li>)}</ul>}
        <div className="experiment-actions">
          <Button onClick={() => downloadText('Companion-pob2.xml', pobExport.xml)}>Download XML</Button>
          <Button onClick={() => downloadText('Companion-pob2-code.txt', pobExport.code)}>Download code</Button>
        </div>
      </section>}

      {Boolean(lab.build.pobSource) && Array.isArray((lab.build.pobSource as { xml?: unknown }).xml) &&
        <details className="poe2-foreign-original">
          <summary>Original PoB2 source</summary>
          <p>Check the archived XML against the installed game data. Review changes before saving.</p>
          <Button variant="outline" onClick={() => preview(((lab.build.pobSource as { xml: string[] }).xml).join(''))}>
            Review with current data
          </Button>
          <Button variant="outline" onClick={() => downloadText('Original-imported-source.xml', ((lab.build.pobSource as { xml: string[] }).xml).join(''))}>Download original XML</Button>
        </details>}
      <OriginalComparison build={lab.build} data={local} encounter={lab.encounter}/>
      {Boolean(lab.build.importedEncounter) && <details className="poe2-foreign-original">
        <summary>Imported encounter · source values</summary>
        {encounterReview(lab.build.importedEncounter as ImportedEncounter, windActive).map((row, i) =>
          <p key={i}>{row.label} · {row.display} · {row.status}</p>)}
        {Object.keys(conditions).length > 0 && <>
          <p>Preview changes to the current Lab encounter</p>
          {Object.entries(conditions).map(([key,value]) => <p key={key}>
            {({enemyBleeding:'Enemy bleeding',enemyIgnited:'Enemy ignited',targetChilled:'Enemy chilled',critRecently:'Critical hit recently',usePowerCharges:'Use Power Charges',nearbyEnemies:'Nearby enemies',nearbyRareOrUniqueEnemies:'Nearby rare or unique enemies',windDancerStacks:'Wind Dancer stages'} as Record<string,string>)[key]}
            {' · '}{typeof value === 'number' ? value : value ? 'On' : 'Off'}
          </p>)}
          <Button variant="outline" onClick={() => {
            const keys = Object.keys(conditions) as Array<keyof typeof conditions>;
            restore(previous?.id === lab.id ? { ...previous, keys: [...new Set([...previous.keys, ...keys])] } :
              { id: lab.id, encounter: lab.encounter, keys });
            lab.setEncounter({ ...lab.encounter, supportCombat: { ...lab.encounter.supportCombat, ...conditions } });
            say('Applied the listed scenario inputs. Other source inputs remain inactive.');
          }}>Apply listed conditions</Button>
          {previous?.id === lab.id && <Button variant="outline" onClick={() => {
            const supportCombat = { ...lab.encounter.supportCombat };
            for (const key of previous.keys) {
              const before = previous.encounter.supportCombat?.[key];
              if (before === undefined) delete supportCombat[key];
              else Object.assign(supportCombat, { [key]: before });
            }
            lab.setEncounter({ ...lab.encounter, supportCombat });
            restore(undefined);
          }}>Restore previous encounter</Button>}
        </>}
        <details><summary>All source inputs</summary><pre>{JSON.stringify(lab.build.importedEncounter, null, 2)}</pre></details>
        {commonEncounter(lab.build.importedEncounter as ImportedEncounter) ?
          <Button onClick={() => {
            const value = commonEncounter(lab.build.importedEncounter as ImportedEncounter);
            if (value) { lab.setEncounter({ ...lab.encounter, ...value }); say('Imported encounter applied to this Lab session.'); }
          }}>Apply to Lab session</Button> :
          <p>The imported values are incomplete or use different enemy resistance channels; the current Lab controls cannot apply them as one value.</p>}
      </details>}
      {importedEquipment.length > 0 && <details className="poe2-foreign-original">
        <summary>Save equipped imported items · {importedEquipment.length}</summary>
        <p>Each item is saved as an independent reference copy. Exact crafting rolls are not inferred.</p>
        {importedEquipment.map(({ slot, set: weaponSet, item }) => <div key={`${slot.key}-${weaponSet}`}>
          <strong>{slot.label}{slot.weapon ? ` · set ${weaponSet}` : ''}: {String(item.name ?? item.baseId)}</strong>
          <CaptureItem source="equipped" item={item}/>
        </div>)}
      </details>}
      {!!lab.build.guidance && <details className="poe2-foreign-original">
        <summary>Active variant guidance</summary><pre>{JSON.stringify(lab.build.guidance, null, 2)}</pre>
      </details>}
      {rollback?.id === lab.id && <div className="experiment-actions">
        {sameRecord(rollback.applied, lab.build) ? <Button variant="outline" onClick={() => {
          try {
            if (!sameRecord(rollback.applied, lab.build) || !lab.reimport(rollback.before)) {
              say('Could not restore the previous character. Its backup remains available in the Lab.');
              return;
            }
            setRollback(undefined);
            reset();
            say('Restored the character from before re-import. A separate copy of the imported version was saved.');
          } catch (cause) { say(String(cause)); }
        }}>Undo re-import</Button> : <p>The character has changed since import. Its earlier copy is in the Lab.</p>}
        <Button variant="ghost" onClick={() => setRollback(undefined)}>Dismiss</Button>
      </div>}
      {message && <p className="poe2-foreign-message" role="status" aria-live="polite">{message}</p>}
    </section>
  );
}
