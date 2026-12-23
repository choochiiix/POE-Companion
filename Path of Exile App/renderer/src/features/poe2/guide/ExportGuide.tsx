import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { Download, FileText } from '@/components/ui/icons';
import { buildGuideHtml } from './export-model';
import './export.css';

type Props = { target: RefObject<HTMLElement | null>; title: string };
const filename = (title: string) => (title.trim().replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'PoE2-build-guide') + '.html';

function download(title: string, html: string) {
  const data = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = data;
  anchor.download = filename(title);
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(data), 1000);
}

async function printGuide(html: string, signal: AbortSignal) {
  const frame = document.createElement('iframe');
  frame.setAttribute('title', 'Build guide print document');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  Object.assign(frame.style, {
    position: 'fixed', top: '0', left: '-10000px', width: '960px', height: '900px',
    border: '0', opacity: '0', pointerEvents: 'none',
  });
  const remove = () => {
    frame.remove();
    window.removeEventListener('afterprint', remove);
    window.clearTimeout(cleanup);
  };
  const cleanup = window.setTimeout(remove, 300_000);
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(Error('Print document did not load.')), 15_000);
      frame.onload = () => {
        if (!frame.contentDocument?.querySelector('.guide-export-report')) return;
        window.clearTimeout(timeout);
        resolve();
      };
      frame.onerror = () => { window.clearTimeout(timeout); reject(Error('Unable to prepare the print document.')); };
      signal.addEventListener('abort', () => { window.clearTimeout(timeout); reject(Error('Print cancelled.')); }, { once: true });
      frame.srcdoc = html;
      document.body.appendChild(frame);
    });
    if (signal.aborted) throw Error('Print cancelled.');
    const content = frame.contentDocument;
    const printWindow = frame.contentWindow;
    if (!content || !printWindow) throw Error('Print document unavailable.');
    await Promise.allSettled([...content.images].map((image) => image.decode()));
    if (signal.aborted) throw Error('Print cancelled.');
    printWindow.addEventListener('afterprint', remove, { once: true });
    window.addEventListener('afterprint', remove, { once: true });
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    remove();
    throw error;
  }
}

export function ExportGuide({ target, title }: Props) {
  const [busy, setBusy] = useState<'download' | 'print'>();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const request = useRef<AbortController | undefined>(undefined);

  useEffect(() => () => { request.current?.abort(); }, []);

  async function run(mode: 'download' | 'print') {
    if (busy) return;
    if (!target.current) { setError('The rendered guide is not ready.'); return; }
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setBusy(mode);
    setMessage('Preparing standalone guide…');
    setError('');
    try {
      const result = await buildGuideHtml(target.current, title, controller.signal);
      if (controller.signal.aborted) return;
      if (mode === 'download') download(title, result.html);
      else await printGuide(result.html, controller.signal);
      if (!controller.signal.aborted) setMessage((mode === 'download' ? 'Standalone HTML downloaded.' : 'Print document ready.') +
        (result.omitted ? ' ' + result.omitted + ' artwork references could not be embedded.' : ''));
    } catch (failure) {
      if (!controller.signal.aborted) {
        setMessage('');
        setError(failure instanceof Error ? failure.message : 'The guide could not be exported.');
      }
    } finally {
      if (!controller.signal.aborted) setBusy(undefined);
    }
  }

  return (
    <div className="guide-export-controls">
      <Button type="button" size="sm" variant="outline" disabled={!!busy} onClick={() => run('download')}>
        <Download size={15} aria-hidden="true" />{busy === 'download' ? 'Preparing HTML…' : 'Download HTML'}
      </Button>
      <Button type="button" size="sm" variant="ghost" disabled={!!busy} onClick={() => run('print')}>
        <FileText size={15} aria-hidden="true" />{busy === 'print' ? 'Preparing print…' : 'Print guide'}
      </Button>
      {message && <span className="guide-export-status" role="status">{message}</span>}
      {error && <span className="guide-export-error" role="alert">{error}</span>}
    </div>
  );
}
