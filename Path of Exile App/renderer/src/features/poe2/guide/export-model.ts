const HTML_TAGS = new Set([
  'article','section','header','footer','aside','main','div','span','p','h1','h2','h3','h4','h5','h6',
  'ul','ol','li','dl','dt','dd','table','thead','tbody','tfoot','tr','th','td','caption','colgroup','col',
  'figure','figcaption','strong','b','em','i','small','abbr','blockquote','code','pre','hr','br',
  'details','summary','kbd','ins','del','s','mark','time','img','a','canvas',
]);
const SVG_TAGS = new Set([
  'svg','g','path','circle','ellipse','rect','line','polyline','polygon','text','tspan','defs',
  'clippath','mask','lineargradient','radialgradient','stop','image','use','title','desc',
]);
const SVG_ATTRS = new Set([
  'viewBox','preserveAspectRatio','width','height','x','y','x1','y1','x2','y2','r','rx','ry','cx','cy',
  'd','points','transform','fill','fill-opacity','fill-rule','stroke','stroke-width','stroke-opacity',
  'stroke-linecap','stroke-linejoin','stroke-dasharray','stroke-dashoffset','opacity','text-anchor',
  'dominant-baseline','alignment-baseline','font-size','font-weight','gradientUnits','gradientTransform',
  'fx','fy','fr','offset','stop-color','stop-opacity','clip-path','clip-rule','mask','maskUnits',
  'maskContentUnits','vector-effect','clipPathUnits','spreadMethod',
]);
const STYLES = [
  'display','box-sizing','position','inset','top','right','bottom','left','z-index',
  'overflow','overflow-x','overflow-y',
  'margin-top','margin-right','margin-bottom','margin-left',
  'padding-top','padding-right','padding-bottom','padding-left',
  'width','min-width','max-width','min-height','max-height','aspect-ratio',
  'flex','flex-direction','flex-wrap','flex-grow','flex-shrink','flex-basis',
  'align-items','align-content','align-self','justify-items','justify-content','justify-self',
  'grid-template-columns','grid-template-rows','grid-template-areas','grid-auto-flow',
  'grid-column-start','grid-column-end','grid-row-start','grid-row-end','column-gap','row-gap','order',
  'object-fit','object-position','border-top-width','border-right-width','border-bottom-width','border-left-width',
  'border-top-style','border-right-style','border-bottom-style','border-left-style',
  'border-top-color','border-right-color','border-bottom-color','border-left-color',
  'border-top-left-radius','border-top-right-radius','border-bottom-right-radius','border-bottom-left-radius',
  'background-color','background-size','background-position','background-repeat','background-origin',
  'background-clip','box-shadow','color','font-family','font-size','font-weight','font-style','font-variant-numeric',
  'line-height','letter-spacing','text-align','text-decoration-line','text-decoration-color','text-transform',
  'white-space','overflow-wrap','word-break','vertical-align','opacity','transform','transform-origin',
  'text-indent','text-overflow','list-style-type','table-layout','border-collapse','border-spacing',
  'stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','fill','fill-rule','fill-opacity',
  'clip-path','mask','vector-effect','stop-color','stop-opacity',
] as const;
const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_ASSET_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 24 * 1024 * 1024;
const MAX_ASSETS = 160;
const MAX_NODES = 20000;
const MAX_OUTPUT = 64 * 1024 * 1024;
const RASTER = new Set(['image/png','image/jpeg','image/webp','image/gif','image/avif']);

export function localGuideAsset(raw: string, base: string): string | null {
  try {
    const url = new URL(raw, base);
    const origin = new URL(base).origin;
    if (url.origin !== origin || url.username || url.password || url.search || url.hash ||
      !/^\/poe2\/[a-z0-9_./-]+\.(?:png|jpe?g|webp|gif|avif)$/i.test(url.pathname) ||
      url.pathname.includes('..')) return null;
    return url.pathname;
  } catch { return null; }
}

export function safeStaticValue(value: string) {
  return !!value && value.length < 140000 &&
    !/[<>;\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) &&
    !/(?:url\s*\(|javascript\s*:|@import|expression\s*\(|https?:|data:|file:)/i.test(value);
}
const markupEntities: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
};
const escapeMarkup = (value: string) => value.replace(/[&<>"']/g, (symbol) => markupEntities[symbol]);

type Asset = { index: number; path: string; data?: string; consumers: Array<(value: string) => void> };
type ExportResult = { html: string; omitted: number };

function safeColor(value: string, fallback: string) {
  return safeStaticValue(value) && CSS.supports('color', value) ? value : fallback;
}

async function imageData(path: string, signal?: AbortSignal): Promise<{ data: string; bytes: number } | null> {
  try {
    const response = await fetch(path, { credentials: 'same-origin', redirect: 'error', cache: 'force-cache', signal });
    const type = response.headers.get('content-type')?.split(';')[0].toLowerCase() || '';
    if (!response.ok || !RASTER.has(type) || Number(response.headers.get('content-length') || 0) > MAX_ASSET_BYTES || !response.body) return null;
    const reader = response.body.getReader();
    const parts: Uint8Array[] = [];
    let bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_ASSET_BYTES) { await reader.cancel(); return null; }
      parts.push(value);
    }
    const buffer = new Uint8Array(bytes);
    let offset = 0;
    for (const part of parts) { buffer.set(part, offset); offset += part.byteLength; }
    const blob = new Blob([buffer.buffer], { type });
    const data = await new Promise<string>((resolve, reject) => {
      const file = new FileReader();
      file.onload = () => typeof file.result === 'string' ? resolve(file.result) : reject(Error('Image encoding failed'));
      file.onerror = reject;
      file.readAsDataURL(blob);
    });
    return bytes && data.startsWith('data:' + type + ';base64,') ? { data, bytes } : null;
  } catch { return null; }
}

function fragmentValue(value: string, fragments: ReadonlyMap<string, string>): string | null {
  if (safeStaticValue(value)) return value;
  const match = value.match(/^url\(\s*['"]?#([^'")]+)['"]?\s*\)$/i);
  const mapped = match && fragments.get(match[1]);
  return mapped ? 'url(#' + mapped + ')' : null;
}

export async function buildGuideHtml(target: HTMLElement, title: string, signal?: AbortSignal): Promise<ExportResult> {
  const owner = target.ownerDocument;
  const view = owner.defaultView;
  const sourceWidth = target.getBoundingClientRect().width;
  if (!view || !target.isConnected || sourceWidth <= 0) throw Error('Open the rendered guide before exporting.');
  const output = owner.implementation.createHTMLDocument('');
  const assets = new Map<string, Asset>();
  const fragments = new Map<string, string>();
  let omitted = 0, count = 0, canvasBytes = 0;
  for (const node of target.querySelectorAll<SVGElement>('svg [id], svg[id]')) {
    if (node.namespaceURI !== SVG_NS || !node.id || fragments.has(node.id)) continue;
    fragments.set(node.id, 'guide-svg-' + fragments.size);
  }
  function register(raw: string): Asset | undefined {
    const path = localGuideAsset(raw, owner.baseURI);
    if (!path) { omitted++; return; }
    const existing = assets.get(path);
    if (existing) return existing;
    if (assets.size >= MAX_ASSETS) { omitted++; return; }
    const asset = { index: assets.size, path, consumers: [] };
    assets.set(path, asset);
    return asset;
  }
  function snapshotStyle(source: Element, dest: HTMLElement | SVGElement, style: CSSStyleDeclaration, root = false) {
    for (const property of STYLES) {
      let value = style.getPropertyValue(property);
      if (property === 'position' && /fixed|sticky/.test(value)) value = 'static';
      if ((property === 'overflow' || property === 'overflow-x' || property === 'overflow-y') && /^(auto|scroll)$/.test(value)) value = 'visible';
      if (root && /^(?:width|min-width|max-width|margin-)/.test(property)) continue;
      const safe = fragmentValue(value, fragments);
      if (safe) dest.style.setProperty(property, safe);
    }
    if (/^(img|svg|canvas|image)$/i.test(source.localName) || style.position === 'absolute' || style.overflow === 'hidden') {
      const height = style.getPropertyValue('height');
      if (safeStaticValue(height)) dest.style.setProperty('height', height);
    }
    const background = style.backgroundImage;
    if (background && background !== 'none') {
      let valid = true;
      const rewritten = background.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi, (_match, a, b, c) => {
        const asset = register((a || b || c || '').trim());
        if (!asset) { valid = false; return 'none'; }
        return 'var(--guide-image-' + asset.index + ')';
      });
      if (valid && safeStaticValue(rewritten)) dest.style.backgroundImage = rewritten;
    }
  }
  function clone(source: Node, root = false, svgDefinition = false): Node | null {
    if (signal?.aborted) throw Error('Export cancelled.');
    if (++count > MAX_NODES) throw Error('Guide contains too many rendered elements for a safe standalone report.');
    if (source.nodeType === Node.TEXT_NODE) return output.createTextNode(source.textContent || '');
    if (source.nodeType !== Node.ELEMENT_NODE) return null;
    const element = source as Element;
    const raw = element.localName.toLowerCase();
    const svg = element.namespaceURI === SVG_NS;
    if (!(svg ? SVG_TAGS : HTML_TAGS).has(raw)) return null;
    const style = view!.getComputedStyle(element);
    const definitions = svgDefinition || raw === 'defs' || raw === 'clippath' || raw === 'mask';
    if (!definitions && (element.hasAttribute('hidden') || style.display === 'none' || style.visibility === 'hidden' || style.contentVisibility === 'hidden')) return null;
    const name = raw === 'a' ? 'span' : raw === 'canvas' ? 'img' : element.localName;
    const destination = (svg ? output.createElementNS(SVG_NS, name) : output.createElement(name)) as HTMLElement | SVGElement;
    const classes = (element.getAttribute('class') || '').split(/\s+/).filter((value) => /^guide-[a-z0-9_-]+$/i.test(value));
    if (classes.length) destination.setAttribute('class', classes.join(' '));
    if (svg) {
      for (const attr of [...element.attributes]) {
        if (!SVG_ATTRS.has(attr.name)) continue;
        const safe = fragmentValue(attr.value, fragments);
        if (safe) destination.setAttribute(attr.name, safe);
      }
      if (element.id && fragments.has(element.id)) destination.id = fragments.get(element.id)!;
      if (raw === 'svg') destination.setAttribute('xmlns', SVG_NS);
      if (raw === 'use') {
        const link = element.getAttribute('href') || element.getAttribute('xlink:href');
        if (link?.startsWith('#') && fragments.has(link.slice(1))) destination.setAttribute('href', '#' + fragments.get(link.slice(1)));
      }
    } else {
      for (const attr of ['alt','colspan','rowspan','scope','start','reversed','type','open','datetime']) {
        if (element.hasAttribute(attr)) destination.setAttribute(attr, element.getAttribute(attr) || '');
      }
    }
    snapshotStyle(element, destination, style, root);
    if (raw === 'img' || raw === 'image') {
      const src = raw === 'img'
        ? (element as HTMLImageElement).currentSrc || element.getAttribute('src')
        : element.getAttribute('href') || element.getAttribute('xlink:href');
      if (src) register(src)?.consumers.push((data) => destination.setAttribute(raw === 'img' ? 'src' : 'href', data));
      return destination;
    }
    if (raw === 'canvas') {
      const canvas = element as HTMLCanvasElement;
      if (canvas.width <= 4096 && canvas.height <= 4096 && canvas.width && canvas.height) {
        try {
          const data = canvas.toDataURL('image/png');
          if (data.length <= MAX_ASSET_BYTES * 1.4 && canvasBytes + data.length < MAX_IMAGE_BYTES) {
            canvasBytes += data.length;
            destination.setAttribute('src', data);
          } else omitted++;
        } catch { omitted++; }
      } else omitted++;
      destination.setAttribute('alt', 'Guide illustration');
      return destination;
    }
    const children = raw === 'details' && !(element as HTMLDetailsElement).open
      ? [...element.children].filter((child) => child.localName === 'summary') : [...element.childNodes];
    for (const child of children) {
      const copied = clone(child, false, definitions);
      if (copied) destination.appendChild(copied);
    }
    return destination;
  }

  const article = clone(target, true);
  if (!article || article.nodeType !== Node.ELEMENT_NODE) throw Error('The rendered guide is unavailable.');
  let bytes = canvasBytes;
  const queue = [...assets.values()];
  async function worker() {
    while (queue.length && !signal?.aborted) {
      const asset = queue.shift()!;
      if (bytes >= MAX_IMAGE_BYTES) { omitted++; continue; }
      const result = await imageData(asset.path, signal);
      if (!result || bytes + result.bytes > MAX_IMAGE_BYTES) { omitted++; continue; }
      bytes += result.bytes;
      asset.data = result.data;
      for (const consume of asset.consumers) consume(result.data);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  if (signal?.aborted) throw Error('Export cancelled.');
  const style = view.getComputedStyle(target);
  const reportWidth = Math.min(920, Math.max(1, Math.ceil(sourceWidth)));
  const bg = safeColor(style.getPropertyValue('--bg').trim(), '#111314');
  const foreground = safeColor(style.getPropertyValue('--text').trim(), '#ededec');
  const panel = safeColor(style.getPropertyValue('--panel').trim(), '#191c1f');
  const line = safeColor(style.getPropertyValue('--line').trim(), '#33373b');
  const variables = [...assets.values()].map((asset) =>
    '--guide-image-' + asset.index + ':' + (asset.data ? 'url("' + asset.data + '")' : 'none') + ';').join('');
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; font-src \'none\'; script-src \'none\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">' +
    '<title>' + escapeMarkup(title) + '</title><style>:root{color-scheme:dark;' + variables + '}' +
    'html,body{margin:0;min-height:100%;background:' + bg + ';color:' + foreground + ';font-family:Segoe UI,Arial,system-ui,sans-serif;font-size:13px;line-height:1.45;}' +
    'body{padding:24px;box-sizing:border-box}.guide-export-report{width:min(100%,' + reportWidth + 'px);max-width:920px;margin:0 auto;box-sizing:border-box;min-width:0;background:' + panel + ';}' +
    '.guide-export-report,.guide-export-report *{box-sizing:border-box}.guide-export-report article{width:100%;max-width:920px!important;margin:0 auto!important;}' +
    '.guide-export-report img,.guide-export-report svg{max-width:100%;vertical-align:middle}.guide-export-report table{border-collapse:collapse;max-width:100%}' +
    '.guide-export-report pre{white-space:pre-wrap;overflow-wrap:anywhere}.guide-export-report hr{border:0;border-top:1px solid ' + line + '}' +
    '@media print{@page{margin:10mm}html,body{padding:0!important;margin:0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.guide-export-report,.guide-export-report article{max-width:100%!important;width:100%!important;margin:0!important}' +
    '.guide-export-report img,.guide-export-report svg{max-width:100%!important}thead{display:table-header-group}tr,figure{break-inside:avoid}h1,h2,h3{break-after:avoid}}' +
    '</style></head><body><main class="guide-export-report">' + (article as Element).outerHTML + '</main></body></html>';
  if (html.length > MAX_OUTPUT) throw Error('The standalone report exceeds the export size limit.');
  return { html, omitted };
}
