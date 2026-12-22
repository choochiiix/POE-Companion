import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Each workflow owns an isolated server and browser context.
const workflows = [
  'test-poe2-workspace-qa.mjs',
  'test-poe2-build-flow.mjs',
  'test-poe2-item-vault.mjs',
  'test-poe2-item-cards.mjs',
  'test-poe2-pob-workflow.mjs',
  'test-poe2-transfer.mjs',
  'test-poe2-phase2-roundtrip.mjs',
  'test-poe2-import-diagnostics.mjs',
  'test-build-intelligence.mjs',
  'test-poe2-consumer-qa.mjs',
  'test-poe2-phase33-scenarios-qa.mjs',
  'test-poe2-phase33-socketed-spirit-qa.mjs',
];
const cwd = fileURLToPath(new URL('../', import.meta.url));
const results = [];
let doctorApproved = 0;
for (const workflow of workflows) {
  const run = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/' + workflow], {
    cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  const passed = !run.error && run.status === 0;
  results.push({ workflow, passed });
  if (!passed) console.error(workflow, run.error ?? run.stderr ?? run.stdout);
  if (workflow === 'test-poe2-consumer-qa.mjs' && passed) {
    const line = run.stdout.split(/\r?\n/).find(value => value.startsWith('CONSUMER_EVIDENCE '));
    if (line) doctorApproved = JSON.parse(line.slice('CONSUMER_EVIDENCE '.length)).doctorApproved;
  }
}
console.log('CONSUMER_EVIDENCE ' + JSON.stringify({ doctorApproved, workflows: results }));
if (!doctorApproved || results.some(result => !result.passed)) process.exitCode = 1;
