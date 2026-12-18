import { nativeMetrics, type NativeResponse } from '../../../../calculation-engine/poe2/native-contract.ts';
import { Button } from '@/components/ui/button';
import type { useNativeEvaluation } from './native-evaluation';

export function ProviderStatus({ native }: { native: ReturnType<typeof useNativeEvaluation> }) {
  const evaluation = native.evaluation;
  if (evaluation.status === 'native') return <p role="status">PoB2 v{evaluation.result.provider.version} · {evaluation.result.coverage === 'partial' ? 'Partial mapping' : 'Mapped inputs'} · local native calculator</p>;
  if (evaluation.status === 'fallback') return <div role="status"><p>Companion TypeScript subset v1 · native unavailable. {evaluation.error}</p><Button variant="outline" size="sm" onClick={native.retry}>Retry native calculation</Button></div>;
  return <p role="status">Companion TypeScript subset v1 · {evaluation.status === 'loading' ? 'Calculating with PoB2…' : 'Waiting for calculation data'}</p>;
}

export function NativeResults({ result }: { result: NativeResponse }) {
  return <section className="poe2-native-results" aria-label="Native PoB2 results">
    <div className="poe2-calc-metrics">{Object.entries(nativeMetrics).map(([id, [label, unit]]) => {
      const value = result.metrics[id as keyof typeof nativeMetrics];
      return <div className="poe2-calc-metric" key={id}><span>{label}</span><strong>{value === null ? '—' : value.toLocaleString(undefined, { maximumFractionDigits: 2 })}{value !== null && unit === '%' ? '%' : ''}</strong><small>{unit}</small></div>;
    })}</div>
    {[...result.omissions, ...result.warnings].length > 0 && <details><summary>Mapping and native diagnostics</summary><ul>{[...result.omissions, ...result.warnings].map((message, index) => <li key={index}>{message}</li>)}</ul></details>}
  </section>;
}
