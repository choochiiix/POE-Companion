import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Download } from '@/components/ui/icons';
import { useLab } from '../intelligence/lab';
import { downloadText } from '../ForeignTransfer';
import { useGoals } from '../decisions/goals.ts';
import { shareableGuide, type ShareStage } from './share-model';

export function ShareGuideExport({ title, stages }: { title: string; stages: ShareStage[] }) {
  const lab = useLab();
  const [preview, setPreview] = useState(false);
  const { goals } = useGoals(lab.id);
  const payload = useMemo(() => shareableGuide(title, lab.build, stages, goals),
    [title, lab.build, stages, goals]);
  const json = useMemo(() => JSON.stringify(payload, null, 2), [payload]);
  return <details className="guide-share-export">
    <summary>Share guide</summary>
    <p>Selected stages, goals, patch, assumptions and known gaps. Private notes, raw imports, Vault contents and trading history are excluded.</p>
    <div>
      <Button type="button" size="sm" variant="outline" onClick={() => setPreview(value => !value)} aria-expanded={preview}>
        {preview ? 'Hide contents preview' : 'Preview shared contents'}
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={() => downloadText('PoE2-shareable-guide.json', json)}>
        <Download size={14} aria-hidden="true"/>Download JSON
      </Button>
    </div>
    {preview && <pre aria-label="Shareable guide contents preview">{json}</pre>}
  </details>;
}
