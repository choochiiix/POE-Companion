import { useEffect, useMemo, useState } from 'react';
import { isNativeResponse, type NativeRequest, type NativeResponse } from '../../../../calculation-engine/poe2/native-contract.ts';
import type { Poe2CalculationData } from './calculations-adapter.ts';
import { mapPob2Build } from './pob2-mapping.ts';
import type { Build } from './platform.ts';

type Evaluation = { status: 'loading' | 'idle' } | { status: 'native'; result: NativeResponse } |
  { status: 'fallback'; error: string };
type Input = Omit<NativeRequest, 'requestId' | 'schemaVersion'>;
type Pending = { controller: AbortController; count: number; promise: Promise<NativeResponse> };
const pending = new Map<string, Pending>();

async function calculate(input: Input, signal: AbortSignal): Promise<NativeResponse> {
  const request: NativeRequest = { ...input, schemaVersion: 1, requestId: crypto.randomUUID() };
  const response = await fetch('/api/poe2/calculate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request), signal,
  });
  const body: unknown = await response.json();
  if (!response.ok) throw Error((body as { error?: string })?.error || `Native provider returned ${response.status}`);
  if (!isNativeResponse(body, request.requestId)) throw Error('Invalid or incompatible native response.');
  return body;
}

function subscribe(key: string, input: Input) {
  let entry = pending.get(key);
  if (!entry) {
    const controller = new AbortController();
    const promise = calculate(input, controller.signal).finally(() => {
      if (pending.get(key)?.controller === controller) pending.delete(key);
    });
    entry = { controller, count: 0, promise };
    pending.set(key, entry);
  }
  entry.count++;
  const current = entry;
  return { promise: current.promise, release() {
    if (--current.count === 0 && pending.get(key) === current) {
      pending.delete(key);
      current.controller.abort();
    }
  } };
}

export function useNativeEvaluation(build: Build, data: Poe2CalculationData | undefined, penalty: number, enemy: number, active = true) {
  const [attempt, setAttempt] = useState(0);
  const mapped = useMemo(() => {
    if (!active || !data) return undefined;
    try {
      const weaponSet = build.weaponSet ?? 1;
      if (weaponSet !== 1 && weaponSet !== 2) throw Error('Native provider supports weapon sets 1 and 2.');
      if (!Number.isFinite(penalty) || penalty < -200 || penalty > 0 || !Number.isFinite(enemy) || Math.abs(enemy) > 100) {
        throw Error('Supply valid encounter resistances.');
      }
      const context = { weaponSet: weaponSet as 1 | 2, resistancePenalty: penalty, enemyResistance: enemy };
      const input: Input = { ...mapPob2Build(build, data, context), weaponSet: context.weaponSet,
        encounter: { resistancePenalty: penalty, enemyResistance: enemy } };
      return { key: JSON.stringify(input), input };
    } catch (error) { return { error: String(error) }; }
  }, [build, data, penalty, enemy, active]);
  const key = mapped && 'key' in mapped ? mapped.key : undefined;
  const [stored, setStored] = useState<{ key: string; attempt: number; evaluation: Evaluation }>();
  useEffect(() => {
    if (!key || !mapped?.input) return;
    let live = true;
    let release: (() => void) | undefined;
    const timer = setTimeout(() => {
      const subscription = subscribe(key, mapped.input!);
      release = subscription.release;
      subscription.promise.then(result => {
        if (live) setStored({ key, attempt, evaluation: { status: 'native', result } });
      }).catch(error => {
        if (live) setStored({ key, attempt, evaluation: { status: 'fallback', error: String(error) } });
      });
    }, 180);
    return () => { live = false; clearTimeout(timer); release?.(); };
  }, [key, attempt]);
  const evaluation: Evaluation = mapped?.error ? { status: 'fallback', error: mapped.error } :
    !key ? { status: 'idle' } : stored?.key === key && stored.attempt === attempt ? stored.evaluation : { status: 'loading' };
  return { evaluation, retry: () => setAttempt(value => value + 1) };
}
