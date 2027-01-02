import { addReference, tagsOf } from './indexing.ts';
import { validateNotebook } from './storage.ts';
import { validTag } from './picker-model.ts';
import { maxNotes, maxTitle, type LinkChoice, type Note, type Notebook } from './types.ts';

export type CaptureDestination = 'new' | 'journal' | `append:${string}`;
export type CaptureInput = {
  destination: CaptureDestination;
  title: string;
  body: string;
  tags: string;
  task: boolean;
  build?: LinkChoice;
};

export function captureTags(raw: string): string[] {
  const tags = raw.split(/[\s,]+/).filter(Boolean).map(tag=>tag.replace(/^#/,''));
  if(tags.some(tag=>!validTag(tag)))throw Error('Tags use 1–80 letters, numbers, underscores or hyphens.');
  return [...new Set(tags)];
}

export function captureTagChoices(raw: string, popular: [string, number][]) {
  const fields = raw.split(/[\s,]+/).filter(Boolean);
  return popular.slice(0, 5).map(([name, count]) => {
    const remaining = fields.filter(field => field.replace(/^#/, '') !== name);
    const selected = remaining.length !== fields.length;
    const next = selected ? remaining.join(' ') : (raw && !/[\s,]$/.test(raw) ? raw + ' ' : raw) + '#' + name;
    return { name, count, selected, next };
  });
}

const safeTitle = (text: string, limit = maxTitle) => text.replace(/\s+/g,' ').trim().slice(0,limit).replace(/[\ud800-\udbff]$/,'');

function captureBody(input: CaptureInput) {
  const text = input.body.trim();
  if (!text || text.length > 4000) throw Error('Enter a capture between 1 and 4,000 characters.');
  const body = input.task ? text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
    .map(line=>/^[-*+]\s+\[[ xX]\]/.test(line)?line:'- [ ] '+line.replace(/^[-*+]\s+/,'')).join('\n') : text;
  const tags = captureTags(input.tags);
  if(input.destination==='journal'&&!tags.includes('build-journal'))tags.unshift('build-journal');
  const existing=tagsOf({id:'capture-preview',title:'',body,links:[],created:0,updated:0,starred:false});
  const extra=tags.filter(tag=>!existing.includes(tag));
  return body+(extra.length?'\n\n'+extra.map(tag=>'#'+tag).join(' '):'');
}

/** Prepare one append or a new local note against the caller's live notebook.
 * This leaves persistence and the active editor lifecycle to the Notes bridge.
 */
export function prepareQuickCapture(notebook:Notebook,input:CaptureInput,now=Date.now(),newId:()=>string=()=>crypto.randomUUID()) {
  const capture=captureBody(input);
  const isNew=input.destination==='new'||input.destination==='journal';
  if(input.destination==='journal'&&(!input.build||input.build.kind!=='build')) throw Error('Choose the active build for this journal.');
  if(input.build&&input.build.kind!=='build') throw Error('Quick capture accepts an active build reference.');
  let note:Note;
  if(isNew) {
    if(notebook.notes.length>=maxNotes)throw Error('The notebook has reached its note limit.');
    const defaultTitle=input.destination==='journal'?'Build journal · '+input.build!.title:
      input.body.trim().split(/\r?\n/)[0].replace(/^[-*+]\s*(?:\[[ xX]\]\s*)?/,'');
    const title=input.title.trim()||safeTitle(defaultTitle,100)||'Quick capture';
    note={id:newId(),title,body:capture,links:[],created:now,updated:now,starred:false,
      ...(input.build?{buildId:input.build.sourceId}:{})};
  } else {
    const original=notebook.notes.find(note=>note.id===input.destination.slice('append:'.length));
    if(!original)throw Error('The selected destination note is no longer available. Choose another note.');
    const separator=original.body.length?(original.body.endsWith('\n\n')?'':original.body.endsWith('\n')?'\n':'\n\n'):'';
    note={...original,body:original.body+separator+capture,updated:Math.max(now,original.updated+1)};
  }
  if(input.build) {
    const body=note.body+'\n\nBuild: ';
    note=addReference({...note,body},input.build,body.length,body.length).note;
  }
  const notes=isNew?[...notebook.notes,note]:notebook.notes.map(row=>row.id===note.id?note:row);
  const activeId=notebook.activeId||note.id;
  const checked=validateNotebook(notes,activeId);
  return { notebook:checked,note:checked.notes.find(row=>row.id===note.id)! };
}
