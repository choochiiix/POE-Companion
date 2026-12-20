import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';

const protectedReportNames = new Set([
  'whole-build-typescript-report.json',
  'whole-build-typescript-report-phase3.json',
  'whole-build-typescript-report-phase3.1-baseline.json',
  'whole-build-typescript-report-phase3.1.json',
  'whole-build-typescript-report-phase3.2-baseline.json',
  'whole-build-typescript-report-phase3.2-reference-driven.json',
  'whole-build-reference.json',
  'whole-build-report.json',
]);

/** Resolves a comparison output without allowing writes over preserved evidence. */
export function resolvePoe2ReportDestination(args: readonly string[], validationDirectory: string): string {
  const options = args[0] === '--' ? args.slice(1) : args;
  const outputIndex = options.indexOf('--output');
  const inlineOutput = options.find(value => value.startsWith('--output='));
  if (outputIndex !== -1 && inlineOutput) {
    throw new Error('Use either --output <path> or --output=<path>, not both.');
  }
  if ((inlineOutput && (options.length !== 1 || options[0] !== inlineOutput)) ||
      (outputIndex === -1 && !inlineOutput && options.length > 0) ||
      (outputIndex !== -1 && (options.length !== 2 || outputIndex !== 0 || !options[1] || options[1].startsWith('--')))) {
    throw new Error('Usage: poe2:compare-reference [--output <path>]');
  }

  const requested = outputIndex !== -1 ? options[1]
    : inlineOutput ? inlineOutput.slice('--output='.length)
      : 'whole-build-typescript-report-phase3.2.json';
  if (!requested) throw new Error('Report output path must not be empty.');

  const directory = realpathSync(validationDirectory);
  const target = path.resolve(directory, requested);
  const relative = path.relative(directory, target);
  if (!relative || relative.startsWith(`..${path.sep}`) || relative === '..' || path.isAbsolute(relative)) {
    throw new Error('Report output must be within calculation-engine/poe2/validation/.');
  }
  if (relative.split(path.sep)[0]?.toLowerCase() === 'reference-driven') {
    throw new Error('Refusing to overwrite protected historical evidence in reference-driven/.');
  }
  if (protectedReportNames.has(path.basename(target).toLowerCase())) {
    throw new Error(`Refusing to overwrite protected historical evidence: ${path.basename(target)}`);
  }

  const canonicalParent = realpathSync(path.dirname(target));
  const canonicalParentRelative = path.relative(directory, canonicalParent);
  if (canonicalParentRelative.startsWith(`..${path.sep}`) ||
      canonicalParentRelative === '..' || path.isAbsolute(canonicalParentRelative)) {
    throw new Error('Report output must be within calculation-engine/poe2/validation/.');
  }
  const canonicalTarget = existsSync(target)
    ? realpathSync(target)
    : path.join(canonicalParent, path.basename(target));
  const canonicalRelative = path.relative(directory, canonicalTarget);
  if (!canonicalRelative || canonicalRelative.startsWith(`..${path.sep}`) ||
      canonicalRelative === '..' || path.isAbsolute(canonicalRelative)) {
    throw new Error('Report output must be within calculation-engine/poe2/validation/.');
  }
  if (canonicalRelative.split(path.sep)[0]?.toLowerCase() === 'reference-driven') {
    throw new Error('Refusing to overwrite protected historical evidence in reference-driven/.');
  }
  const protectedTargets = [...protectedReportNames].map(name => path.join(directory, name).toLowerCase());
  if (protectedTargets.includes(canonicalTarget.toLowerCase())) {
    throw new Error('Refusing to overwrite protected historical evidence.');
  }
  return target;
}
