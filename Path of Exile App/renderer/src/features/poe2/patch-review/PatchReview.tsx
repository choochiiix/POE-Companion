import type { Build } from '../platform';
import { poe2VersionManifest } from './manifest.generated';
import { intersectPatchChanges, patchCopyPreview } from './model';
import { InteractionChecks } from '../discovery/InteractionChecks';

export function PatchReview({ build, buildId }: { build: Build; buildId: string }) {
  const targetPatch = poe2VersionManifest.changes[0].toPatch;
  const preview = patchCopyPreview(build, targetPatch);
  const impacts = intersectPatchChanges(build);
  return (
    <section className="settings-card" aria-labelledby="poe2-patch-review-title">
      <h3 id="poe2-patch-review-title">Patch review</h3>
      <p>
        Active data · <strong>{poe2VersionManifest.active.patch}</strong> · snapshot{' '}
        <code>{poe2VersionManifest.active.snapshotVersion}</code>
      </p>
      <p>
        The reviewed {targetPatch} notes cover {poe2VersionManifest.changes.length} tree and rule changes.
        {impacts.length ? ` ${impacts.length} intersect this build.` : ' No listed changed ID was found in this build.'}
      </p>
      <ul>
        {poe2VersionManifest.changes.map((change) => {
          const affected = impacts.some((impact) => impact.change.id === change.id);
          return (
            <li key={change.id}>
              <strong>{affected ? 'Review · ' : ''}{change.title}.</strong> {change.summary}
              {change.unresolvedIds.length > 0 && (
                <small> Mapping unresolved for IDs {change.unresolvedIds.join(', ')}.</small>
              )}
            </li>
          );
        })}
      </ul>
      <p role="status">{preview.note}</p>
      {preview.disposition === 'copy-ready' && preview.copy && (
        <details>
          <summary>Preview separate copy on {preview.targetPatch}</summary>
          <pre>{JSON.stringify(preview.copy, null, 2)}</pre>
        </details>
      )}
      <p>
        Affected allocations and routes need manual review. Companion does not move passive points
        or update this build’s snapshot from patch notes alone.
      </p>
      <InteractionChecks build={build} buildId={buildId} />
    </section>
  );
}
