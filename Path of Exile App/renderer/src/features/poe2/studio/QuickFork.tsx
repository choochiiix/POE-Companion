import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { GitFork } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { useLab } from '../intelligence/lab';

export function QuickFork({ label }: { label?: string }) {
  const lab = useLab();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const source = lab.entries.find(item => item.id === lab.id)!;
  return <>
    <Button size="sm" variant="outline" className={label ? undefined : 'quick-fork'}
      aria-label={label ?? 'Fork active build'}
      title="Fork active build" onClick={() => {
        setName((lab.id === 'working' ? String(lab.build.ascendancy || lab.build.className || 'Warrior') : source.name)
          .slice(0, 180) + ' · Take ' + lab.entries.length);
        setOpen(true);
        setError('');
      }}><GitFork size={15}/><span>{label ?? 'Fork'}</span></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fork this build</DialogTitle>
          <DialogDescription>Switch to a copy of <strong>{source.name}</strong>. The original stays unchanged.</DialogDescription>
        </DialogHeader>
        <form onSubmit={event => {
          event.preventDefault();
          try { if (lab.create(name, lab.build)) setOpen(false); }
          catch (reason) { setError(String(reason)); }
        }}>
          <label>Variant name<Input maxLength={200} required value={name}
            onFocus={event => event.currentTarget.select()} onChange={event => setName(event.target.value)}/></label>
          {(error || lab.warning) && <p role="alert">{error || lab.warning}</p>}
          <div className="dialog-footer">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim()}><GitFork size={15}/> Create fork</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
