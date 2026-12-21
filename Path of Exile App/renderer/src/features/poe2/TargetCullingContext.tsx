import { SpringSelect } from '@/components/ui/spring-select';
import { parseTargetCullingChoice, targetCullingChoice } from './target-culling-context';

export function TargetCullingContext({ value, onChange, noOtherTargets, onNoOtherTargetsChange }: {
  value: boolean | undefined;
  onChange: (value: boolean | undefined) => void;
  noOtherTargets?: boolean;
  onNoOtherTargetsChange?: (value: boolean | undefined) => void;
}) {
  return <>
    <label>
    Target in Culling range
    <SpringSelect aria-label="Target in Culling range" value={targetCullingChoice(value)}
      onChange={event => onChange(parseTargetCullingChoice(event.target.value))}>
      <option value="unknown">Unknown</option>
      <option value="yes">Yes</option>
      <option value="no">No</option>
    </SpringSelect>
    </label>
    {onNoOtherTargetsChange && <label>
      No other targets available to chain to
      <SpringSelect aria-label="No other targets available to chain to" value={targetCullingChoice(noOtherTargets)}
        onChange={event => onNoOtherTargetsChange(parseTargetCullingChoice(event.target.value))}>
        <option value="unknown">Unknown</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </SpringSelect>
    </label>}
  </>;
}
