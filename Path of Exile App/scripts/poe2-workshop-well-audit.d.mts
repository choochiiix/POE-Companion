export interface WellAuditReport {
  readonly source: { readonly rawDesecrated: number; readonly targetBoneIds: number };
  readonly summary: { readonly baseBoneLevelSideCases: number; readonly errors: number;
    readonly negativeControls: Readonly<Record<string, number>> };
  readonly errors: readonly string[];
  readonly byBone: Readonly<Record<string, {
    readonly ordinaryCandidates: number;
    readonly desecratedCandidates: number;
  }>>;
}
export function generateReport(): Promise<WellAuditReport>;
export function sourceMatches(mod: unknown, tags: readonly string[], breach?: boolean): boolean;
