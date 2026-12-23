import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ChevronUp, ChevronDown, ListTree } from '@/components/ui/icons';
import { labels, moveSection, outlineLimits, type useOutline } from './outline';
import './outline-style.css';

export function Outline({ editor }: { editor: ReturnType<typeof useOutline> }) {
  const { order, hidden, title, intro, comments, warning, change } = editor;
  return <aside className="guide-outline" aria-label="Guide outline editor">
    <header>
      <ListTree size={18} aria-hidden="true" />
      <div><h3>Guide outline</h3><p>{order.length - hidden.length} sections included</p></div>
    </header>
    <div className="guide-outline-fields">
      <label>Guide title<Input value={title} maxLength={outlineLimits.title} placeholder="Build name"
        onChange={event => change({ title: event.target.value })} /></label>
      <label>Introduction<textarea value={intro} maxLength={outlineLimits.intro} rows={4}
        placeholder="Describe the build, audience or goals."
        onChange={event => change({ intro: event.target.value })} /></label>
    </div>
    <div className="guide-outline-section-heading"><h4>Sections</h4><small>Show, reorder or annotate</small></div>
    <ol className="guide-outline-list">
      {order.map((section, index) => {
        const visible = !hidden.includes(section);
        return <li key={section} data-hidden={!visible}>
          <div className="guide-outline-row">
            <label className="guide-outline-visibility">
              <input type="checkbox" checked={visible} aria-label={'Include ' + labels[section]}
                onChange={event => change({ hidden: event.target.checked ? hidden.filter(row => row !== section) : [...hidden, section] })} />
              <span>{labels[section]}</span>
            </label>
            <div className="guide-outline-order">
              <Button variant="ghost" size="icon-sm" aria-label={'Move ' + labels[section] + ' up'} title="Move up" disabled={index === 0}
                onClick={() => change({ order: moveSection(order, section, -1) })}><ChevronUp size={15} aria-hidden="true" /></Button>
              <Button variant="ghost" size="icon-sm" aria-label={'Move ' + labels[section] + ' down'} title="Move down" disabled={index === order.length - 1}
                onClick={() => change({ order: moveSection(order, section, 1) })}><ChevronDown size={15} aria-hidden="true" /></Button>
            </div>
          </div>
          <details className="guide-outline-annotation">
            <summary>{comments[section] ? 'Edit annotation' : 'Add annotation'}{comments[section] && <span aria-hidden="true"> · </span>}{comments[section] && <small>{comments[section]!.length}/{outlineLimits.comment}</small>}</summary>
            <label><span className="sr-only">Annotation for {labels[section]}</span><textarea rows={3} value={comments[section] ?? ''} maxLength={outlineLimits.comment}
              placeholder="Short section note" onChange={event => change({ comments: { ...comments, [section]: event.target.value } })} /></label>
          </details>
        </li>;
      })}
    </ol>
    {warning && <p className="guide-outline-warning" role="status">{warning}</p>}
    <p className="guide-outline-caption">Guide text and preferences are saved for this build.</p>
  </aside>;
}
