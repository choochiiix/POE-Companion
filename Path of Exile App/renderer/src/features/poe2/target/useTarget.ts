import { useSyncExternalStore } from 'react';
import { useLab } from '../intelligence/lab';
import { getTargetId, setTargetId, subscribeTarget, temporaryTarget } from './model';

export function useTarget() {
  const lab = useLab();
  const preferred = useSyncExternalStore(subscribeTarget, () => getTargetId(lab.id));
  const temporary = useSyncExternalStore(subscribeTarget, temporaryTarget);
  const choices = [...lab.entries.filter(entry => entry.id !== lab.id), ...lab.checkpointEntries];
  return {
    choices, temporary, preferred,
    current: lab.entries.find(entry => entry.id === lab.id)!,
    target: choices.find(entry => entry.id === preferred),
    choose: (id: string) => setTargetId(lab.id, choices.some(item => item.id === id) ? id : undefined),
  };
}
