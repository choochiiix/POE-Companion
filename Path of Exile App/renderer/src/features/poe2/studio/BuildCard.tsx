import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { Build } from '../platform';
import type { Poe2CalculationData } from '../calculations-adapter';
import { useLab } from '../intelligence/lab';
import { buildCardSnapshot, type Sections } from './build-card-model';
import { renderBuildCard } from './build-card-render';
import './build-card.css';

const labels: Record<keyof Sections, string> = {
  stats: 'Modeled stats', skill: 'Skill & support links', gear: 'Equipped items', notes: 'Notes',
};

export function BuildCard({ build, name, data }: { build: Build; name: string; data: Poe2CalculationData }) {
  const { encounter } = useLab();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [sections, setSections] = useState<Sections>({ stats: true, skill: true, gear: true, notes: true });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const preview = useRef<HTMLCanvasElement>(null);
  const snapshot = useMemo(() => open ? buildCardSnapshot(build, data, encounter) : undefined, [open, build, data, encounter]);
  const renderedTitle = title.trim() || name || 'Build snapshot';

  useEffect(() => {
    if (!open || !snapshot) return;
    let active = true;
    setReady(false);
    setError('');
    renderBuildCard(snapshot, renderedTitle, sections, notes).then(bitmap => {
      if (!active || !preview.current) return;
      preview.current.width = bitmap.width;
      preview.current.height = bitmap.height;
      const ctx = preview.current.getContext('2d');
      if (!ctx) throw Error('Canvas rendering unavailable.');
      ctx.drawImage(bitmap, 0, 0);
      setReady(true);
    }).catch(reason => { if (active) setError(String(reason)); });
    return () => { active = false; };
  }, [open, snapshot, renderedTitle, sections, notes]);

  function download() {
    if (!ready || !preview.current) return;
    preview.current.toBlob(blob => {
      if (!blob) { setError('The PNG could not be created.'); return; }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = (renderedTitle.replace(/[^a-z0-9 _-]/gi, '').trim().slice(0, 80) || 'build-snapshot') + '.png';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button variant="outline" size="sm">Share card</Button></DialogTrigger>
    <DialogContent className="build-card-dialog">
      <DialogHeader>
        <DialogTitle>Build snapshot card</DialogTitle>
        <DialogDescription>Customize a local PNG. Only the visible card content is exported.</DialogDescription>
      </DialogHeader>
      <div className="build-card-layout">
        <div className="build-card-settings">
          <label>Card title<Input maxLength={100} placeholder={name || 'Build snapshot'} value={title} onChange={event => setTitle(event.target.value)}/></label>
          <fieldset><legend>Include sections</legend>
            {(Object.keys(labels) as (keyof Sections)[]).map(key => <label key={key}>
              <input type="checkbox" checked={sections[key]} onChange={event => setSections(previous => ({ ...previous, [key]: event.target.checked }))}/>
              {labels[key]}
            </label>)}
          </fieldset>
          {sections.notes && <label>Notes<textarea rows={4} maxLength={240} placeholder="What makes this build special?" value={notes} onChange={event => setNotes(event.target.value)}/>
            <small>{notes.length}/240</small></label>}
          <Button onClick={download} disabled={!ready}>Download PNG</Button>
          <p role="status" className="build-card-note">{error || (ready ? 'Preview ready. Saves locally when you download.' : 'Rendering local artwork and calculation labels…')}</p>
          <small>Title, notes, enabled sections and encounter assumptions appear on the card. Inspect the preview before sharing the file.</small>
        </div>
        <div className="build-card-preview">
          <canvas ref={preview} role="img" aria-label={'Preview of ' + renderedTitle + ' build card'} />
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
