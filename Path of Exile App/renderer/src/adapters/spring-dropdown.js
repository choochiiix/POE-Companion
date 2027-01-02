import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { Check, ChevronDown } from '../components/ui/icons';
// Shared Lucide icons are mounted into the imperative list to keep every UI icon on one library.
let serial = 0,
  dismissActive = null;
export function mountSpringDropdown(select) {
  const removers = [],
    observers = [];
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    removers.push(() => target.removeEventListener(type, handler, options));
  };
  const observe = (handler, target, options) => {
    const observer = new MutationObserver(handler);
    observer.observe(target, options);
    observers.push(observer);
  };
  const label =
    select.getAttribute('aria-label') ||
    [...(select.labels?.[0]?.childNodes ?? [])]
      .filter((n) => n.nodeType === 3)
      .map((n) => n.textContent)
      .join('')
      .trim() ||
    'Choose option';
  select.setAttribute('aria-label', label);
  const wrap = document.createElement('span');
  wrap.className = 'spring-dropdown';
  select.before(wrap);
  wrap.append(select);
  const value = document.createElement('span');
  value.className = 'spring-dropdown-value';
  value.setAttribute('aria-hidden', 'true');
  const oldValue = document.createElement('span'),
    newValue = document.createElement('span');
  value.append(oldValue, newValue);
  wrap.append(value);
  const chevron = document.createElement('span');
  chevron.className = 'spring-dropdown-chevron';
  chevron.setAttribute('aria-hidden', 'true');
  wrap.append(chevron);
  const chevronRoot = createRoot(chevron);
  chevronRoot.render(
    createElement(ChevronDown, { size: 16, strokeWidth: 1.8, 'aria-hidden': true }),
  );
  const checkHost = document.createElement('span');
  checkHost.className = 'spring-dropdown-check';
  checkHost.setAttribute('aria-hidden', 'true');
  const checkRoot = createRoot(checkHost);
  checkRoot.render(createElement(Check, { size: 16, strokeWidth: 2, 'aria-hidden': true }));
  const menu = document.createElement('div');
  menu.className = 'spring-dropdown-menu';
  menu.setAttribute('popover', 'manual');
  menu.id = `spring-dropdown-${++serial}`;
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Find an option…';
  search.setAttribute('role', 'combobox');
  search.setAttribute('aria-autocomplete', 'list');
  search.setAttribute('aria-expanded', 'true');
  search.setAttribute('aria-label', `Filter ${label}`);
  const count = document.createElement('span');
  count.className = 'spring-dropdown-count';
  count.setAttribute('role', 'status');
  menu.append(search, count);
  const list = document.createElement('div');
  list.className = 'spring-dropdown-options';
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', label + ' options');
  list.id = menu.id + '-options';
  menu.append(list);
  search.setAttribute('aria-controls', list.id);
  const highlight = document.createElement('span');
  highlight.className = 'spring-dropdown-highlight';
  highlight.setAttribute('aria-hidden', 'true');
  list.append(highlight);
  wrap.append(menu);
  select.setAttribute('aria-controls', list.id);
  select.setAttribute('aria-expanded', 'false');
  const media = matchMedia('(prefers-reduced-motion: reduce)'),
    reduced = () => media.matches || document.documentElement.dataset.motion === 'reduced';
  const S = (x, k, c) => ({ x, t: x, v: 0, k, c });
  // Keep the shared control's spring motion restrained: lower stiffness,
  // slightly higher damping, and shorter travel across every app dropdown.
  const Y = S(0, 220, 34),
    H = S(0, 250, 38),
    O = S(0, 340, 40),
    C = S(0, 250, 36),
    TS = S(1, 420, 44),
    R = S(1, 290, 40),
    HT = S(4, 1000, 66),
    HB = S(36, 1000, 66);
  const springs = [Y, H, O, C, TS, R, HT, HB];
  let rows = [],
    opened = false,
    frame = 0,
    last = 0,
    clock = 0,
    hover = -1,
    fullHeight = 0,
    closing = false,
    typeText = '',
    typeAt = 0,
    selectedText = null,
    selectionTimer = 0;
  function slot(parent, text) {
    parent.replaceChildren();
    const caption = document.createElement('span');
    caption.textContent = text;
    parent.append(caption);
  }
  function sync() {
    const activeLabel = select.getAttribute('aria-label') || label;
    search.setAttribute('aria-label', 'Filter ' + activeLabel);
    list.setAttribute('aria-label', activeLabel + ' options');
    if (select.disabled && opened) forceClose();
    const option = select.selectedOptions[0],
      text = option?.textContent ?? 'Choose an option';
    if (text !== selectedText) {
      slot(oldValue, selectedText ?? '');
      slot(newValue, text);
      R.x = selectedText ? 0 : 1;
      R.t = 1;
      selectedText = text;
      start();
    }
    if (opened && !selectionTimer) renderRows();
  }
  function position() {
    const b = wrap.getBoundingClientRect();
    const width = Math.min(Math.max(b.width, Number(select.dataset.menuWidth) || 220), innerWidth - 24);
    menu.style.width = width + 'px';
    const left = select.dataset.menuAlign === 'end' ? b.right - width : b.left;
    menu.style.left = Math.max(12, Math.min(left, innerWidth - 12 - width)) + 'px';
    const below = innerHeight - b.bottom - 12,
      above = b.top - 12;
    const available = Math.max(80, Math.min(320, Math.max(below, above)));
    const contentHeight = (search.hidden ? 0 : 44) + list.scrollHeight + 12;
    fullHeight = Math.min(available, contentHeight);
    menu.style.top =
      (below >= fullHeight || below >= above ? b.bottom + 6 : Math.max(8, b.top - fullHeight - 6)) +
      'px';
    if (opened) {
      H.t = fullHeight;
      Y.t = -Math.min(12, (fullHeight + 8) / 12, Math.max(0, b.top - 12));
    }
  }
  function draw() {
    menu.style.height = Math.max(0, H.x) + 'px';
    menu.style.opacity = Math.max(0, Math.min(1, O.x));
    menu.style.transform = `translateY(${Y.x}px) scaleX(${0.985 + 0.015 * Math.min(1.02, Math.max(0, H.x / (fullHeight || 1)))})`;
    chevron.style.transform = `rotate(${C.x * 180}deg)`;
    select.style.transform = '';
    value.style.transform = '';
    newValue.style.transform = `translateY(${(1 - R.x) * 6}px)`;
    newValue.style.opacity = Math.max(0, Math.min(1, R.x));
    oldValue.style.transform = `translateY(${-R.x * 6}px)`;
    oldValue.style.opacity = Math.max(0, Math.min(1, 1 - R.x));
    highlight.style.top = HT.x + 'px';
    highlight.style.height = Math.max(0, HB.x - HT.x) + 'px';
    highlight.hidden = hover < 0;
    rows.forEach((row) => {
      if (row.checkIcon) {
        row.checkIcon.style.opacity = Math.max(0, Math.min(1, row.check.x));
        row.checkIcon.style.transform = `scale(${0.8 + 0.2 * Math.max(0, Math.min(1, row.check.x))})`;
      }
      row.el.style.opacity = Math.min(1, Math.max(0, row.s.x));
      row.el.style.transform = `translateY(${(row.s.x - 1) * 3}px)`;
    });
  }
  function animate(now) {
    frame = 0;
    const dt = Math.min((now - last) / 1000, 1 / 30) / 4;
    last = now;
    clock += dt * 4;
    const motionReduced = reduced();
    rows.forEach((r, i) => {
      if (opened && (motionReduced || clock >= 0.015 + Math.min(i, 5) * 0.012)) r.s.t = 1;
    });
    const all = [...springs, ...rows.flatMap((r) => [r.s, r.check])];
    if (motionReduced) {
      all.forEach((s) => {
        s.x = s.t;
        s.v = 0;
      });
    } else
      for (let i = 0; i < 4; i++)
        for (const s of all) {
          s.v += (-s.k * (s.x - s.t) - s.c * s.v) * dt;
          s.x += s.v * dt;
        }
    draw();
    if (
      !reduced() &&
      (all.some((s) => Math.abs(s.x - s.t) > 0.01 || Math.abs(s.v) > 0.01) ||
        (opened && clock < 0.5))
    )
      frame = requestAnimationFrame(animate);
    else {
      for (const s of all) {
        s.x = s.t;
        s.v = 0;
      }
      draw();
      if (closing) {
        menu.hidePopover();
        wrap.style.zIndex = '';
        closing = false;
      }
    }
  }
  function start() {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }
  function hoverRow(i, snap = false, scroll = true) {
    if (!rows.length) return;
    i = Math.max(0, Math.min(rows.length - 1, i));
    const row = rows[i];
    if (row.option.matches(':disabled')) return;
    HT.t = row.el.offsetTop;
    HB.t = HT.t + row.el.offsetHeight;
    if (snap) {
      HT.x = HT.t;
      HB.x = HB.t;
    }
    hover = i;
    select.setAttribute('aria-activedescendant', row.el.id);
    search.setAttribute('aria-activedescendant', row.el.id);
    if (scroll && list.clientHeight) {
      const top = row.el.offsetTop;
      const bottom = top + row.el.offsetHeight;
      const heading = row.groupHeading?.offsetHeight ?? 0;
      if (top < list.scrollTop + heading) list.scrollTop = top - heading;
      else if (bottom > list.scrollTop + list.clientHeight)
        list.scrollTop = bottom - list.clientHeight;
    }
    start();
  }
  function choose(row) {
    if (row.option.matches(':disabled')) return;
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(close, reduced() ? 0 : 240);
    select.selectedIndex = row.option.index;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
    const selectedRow = rows.find((r) => r.option.selected);
    for (const r of rows) {
      const selected = r === selectedRow;
      r.el.setAttribute('aria-selected', String(selected));
      if (!selected && r.checkIcon) {
        r.checkIcon.remove();
        r.checkIcon = null;
      }
      r.check.x = 0;
      r.check.t = 0;
    }
    if (selectedRow) {
      selectedRow.checkIcon = checkHost;
      selectedRow.el.append(checkHost);
      selectedRow.check.t = 1;
    }
    R.x = 0;
    R.t = 1;
    TS.x = 0.992;
    select.focus();
    start();
  }
  function optionText(host, text, query) {
    const index = query ? text.toLowerCase().indexOf(query) : -1;
    if (index < 0) {
      host.textContent = text;
      return;
    }
    const match = document.createElement('mark');
    match.textContent = text.slice(index, index + query.length);
    host.append(text.slice(0, index), match, text.slice(index + query.length));
  }
  function renderRows() {
    list.querySelector('.spring-dropdown-empty')?.remove();
    list.querySelectorAll('.spring-dropdown-group').forEach((el) => el.remove());
    rows.forEach((r) => r.el.remove());
    rows = [];
    const query = search.value.trim().toLowerCase();
    const options = [...select.options].filter(
      (o) => !o.hidden && !o.parentElement?.hidden && (o.textContent.toLowerCase().includes(query) ||
        o.dataset.meta?.toLowerCase().includes(query) || o.dataset.description?.toLowerCase().includes(query)),
    );
    search.hidden = select.options.length < 12;
    const visible = options.slice(0, 200);
    count.hidden = search.hidden || !options.length;
    const limited = visible.length < options.length;
    count.textContent = limited ? visible.length + ' of ' + options.length : String(options.length);
    count.setAttribute('aria-label', (limited ? 'Showing ' + visible.length + ' of ' : '') +
      options.length + (options.length === 1 ? ' option' : ' options'));
    search.style.paddingRight = count.hidden ? '' : 'calc(' + count.textContent.length + 'ch + 30px)';
    const selected = options.find((option) => option.selected);
    if (selected && !visible.includes(selected)) visible[visible.length - 1] = selected;
    let lastGroup = '',
      groupHeading = null;
    for (const option of visible) {
      const group = option.parentElement?.tagName === 'OPTGROUP' ? option.parentElement.label : '';
      if (!group) groupHeading = null;
      if (group && group !== lastGroup) {
        groupHeading = document.createElement('div');
        groupHeading.className = 'spring-dropdown-group';
        groupHeading.textContent = group;
        groupHeading.setAttribute('role', 'presentation');
        list.append(groupHeading);
      }
      lastGroup = group;
      const el = document.createElement('div');
      el.className = 'spring-dropdown-option';
      el.title = option.textContent;
      el.id = `${menu.id}-${rows.length}`;
      el.setAttribute('role', 'option');
      el.setAttribute('aria-selected', String(option.selected));
      el.setAttribute('aria-disabled', String(option.matches(':disabled')));
      const { image, imagePosition, imageSize, description, meta: detail } = option.dataset;
      if (image) {
        // Only load visible option portraits when the menu opens. A missing
        // sprite must leave the option's text and selection intact.
        const art = document.createElement('span');
        art.className = 'spring-dropdown-image';
        art.setAttribute('aria-hidden', 'true');
        const tile = document.createElement('span');
        const probe = new Image();
        probe.onload = () => { tile.style.backgroundImage = 'url("' + probe.src + '")'; };
        probe.onerror = () => art.remove();
        probe.src = image;
        tile.style.backgroundPosition = imagePosition || 'center';
        tile.style.backgroundSize = imageSize || 'cover';
        art.append(tile);
        el.append(art);
      }
      const text = document.createElement('span');
      if (detail) {
        text.className = 'spring-dropdown-option-text';
        const effect = document.createElement('span');
        effect.className = 'spring-dropdown-option-effect';
        optionText(effect, description || option.textContent, query);
        const meta = document.createElement('span');
        meta.className = 'spring-dropdown-option-meta';
        optionText(meta, detail, query);
        if (!description) {
          el.setAttribute('aria-label', option.textContent);
          el.setAttribute('aria-description', detail);
        }
        text.append(effect, meta);
      } else optionText(text, option.textContent, query);
      el.append(text);
      const row = {
        el,
        option,
        groupHeading,
        checkIcon: option.selected ? checkHost : null,
        s: S(1, 260, 38),
        check: S(option.selected ? 1 : 0, 220, 32),
      };
      if (option.selected) el.append(checkHost);
      el.addEventListener('pointermove', () => hoverRow(rows.indexOf(row), false, false));
      el.addEventListener('click', () => choose(row));
      list.append(el);
      rows.push(row);
    }
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'spring-dropdown-empty';
      empty.setAttribute('role', 'status');
      empty.textContent = search.value ? 'No matching options' : 'No options available';
      list.append(empty);
    }
    search.placeholder = limited ? 'Filter to narrow…' : 'Find an option…';
    hover = -1;
    position();
    if (rows.length) {
      const selectedIndex = rows.findIndex(
        (r) => r.option.selected && !r.option.matches(':disabled'),
      );
      const firstEnabled =
        selectedIndex >= 0 ? selectedIndex : rows.findIndex((r) => !r.option.matches(':disabled'));
      if (firstEnabled >= 0) hoverRow(firstEnabled, true, false);
    }
    if (hover < 0) {
      select.removeAttribute('aria-activedescendant');
      search.removeAttribute('aria-activedescendant');
    }
    start();
  }
  function revealSelected() {
    const index = rows.findIndex((row) => row.option.selected);
    if (index < 0 || rows[index].option.matches(':disabled')) return;
    const row = rows[index],
      viewport = list.clientHeight || Math.max(1, fullHeight - (search.hidden ? 12 : 54)),
      bottom = row.el.offsetTop + row.el.offsetHeight;
    let target = Math.max(0, bottom - viewport + 8);
    if (row.groupHeading) {
      const groupTop = row.groupHeading.offsetTop,
        first = rows.find((candidate) => candidate.groupHeading === row.groupHeading),
        rowHeight = first?.el.offsetHeight || row.el.offsetHeight,
        firstTop = first?.el.offsetTop ?? groupTop,
        headingHeight = row.groupHeading.offsetHeight,
        aligned =
          firstTop +
          Math.ceil((target + headingHeight - firstTop) / rowHeight) * rowHeight -
          headingHeight;
      target = Math.max(groupTop, aligned);
    }
    list.scrollTop = target;
    hoverRow(index, true, false);
  }
  function forceClose() {
    clearTimeout(selectionTimer);
    selectionTimer = 0;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    opened = closing = false;
    for (const s of springs) {
      s.x = s.t;
      s.v = 0;
    }
    for (const s of [Y, H, O, C]) {
      s.x = s.t = s.v = 0;
    }
    menu.hidePopover();
    menu.inert = true;
    wrap.style.zIndex = '';
    select.setAttribute('aria-expanded', 'false');
    select.removeAttribute('aria-activedescendant');
    search.removeAttribute('aria-activedescendant');
    draw();
    if (dismissActive === forceClose) dismissActive = null;
  }
  function open() {
    if (select.disabled || opened) return;
    dismissActive?.();
    dismissActive = forceClose;
    opened = true;
    closing = false;
    wrap.style.zIndex = '2';
    menu.inert = false;
    clock = 0;
    search.value = '';
    typeText = '';
    list.scrollTop = 0;
    menu.showPopover();
    renderRows();
    revealSelected();
    rows.forEach((r) => {
      r.s.x = 0;
      r.s.t = reduced() ? 1 : 0;
    });
    H.t = fullHeight;
    O.t = C.t = 1;
    TS.x = 0.995;
    select.setAttribute('aria-expanded', 'true');
    start();
  }
  function close() {
    clearTimeout(selectionTimer);
    selectionTimer = 0;
    if (!opened) return;
    opened = false;
    closing = true;
    menu.inert = true;
    Y.t = H.t = O.t = C.t = 0;
    select.setAttribute('aria-expanded', 'false');
    select.removeAttribute('aria-activedescendant');
    search.removeAttribute('aria-activedescendant');
    start();
  }
  listen(select, 'pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    select.focus();
  });
  // Cancel native activation too: clicks inside a wrapping label (including
  // custom option rows) otherwise forward a click to the underlying select.
  listen(select, 'click', (e) => {
    e.preventDefault();
    if (selectionTimer) forceClose();
    opened ? close() : open();
  });
  const keys = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && opened) {
      e.preventDefault();
      e.stopPropagation();
      close();
      select.focus();
    } else if (e.key === 'Tab') {
      close();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      if (e.target === search && (e.key === 'Home' || e.key === 'End')) return;
      e.preventDefault();
      if (!opened) {
        open();
        if (e.key.startsWith('Arrow')) return;
      }
      const step = e.key === 'ArrowDown' || e.key === 'Home' ? 1 : -1;
      let index = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : hover + step;
      while (rows[index]?.option.matches(':disabled')) index += step;
      if (rows[index]) hoverRow(index);
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target !== search) {
      e.preventDefault();
      if (!opened) open();
      else if (rows[hover]) choose(rows[hover]);
    } else if (e.key === 'Enter' && opened) {
      e.preventDefault();
      if (rows[hover]) choose(rows[hover]);
    } else if (e.target === select && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault();
      if (!opened) open();
      if (!search.hidden) {
        search.value = e.key;
        search.focus({ preventScroll: true });
        filterOptions();
        return;
      }
      const now = performance.now();
      typeText = now - typeAt > 700 ? e.key : typeText + e.key;
      typeAt = now;
      const index = rows.findIndex(
        (r) =>
          !r.option.matches(':disabled') &&
          r.option.textContent.toLowerCase().startsWith(typeText.toLowerCase()),
      );
      if (index >= 0) hoverRow(index);
    }
  };
  listen(select, 'keydown', keys);
  listen(search, 'keydown', keys);
  function filterOptions() {
    list.scrollTop = 0;
    renderRows();
    if (hover >= 0) hoverRow(hover, true);
  }
  listen(search, 'input', filterOptions);
  listen(search, 'pointerdown', (e) => e.stopPropagation());
  listen(menu, 'pointerdown', (e) => e.preventDefault());
  listen(menu, 'click', (e) => e.preventDefault());
  listen(search, 'click', () => search.focus());
  listen(document, 'pointerdown', (e) => {
    if (opened && !wrap.contains(e.target)) close();
  });
  if (select.closest('dialog'))
    listen(select.closest('dialog'), 'close', () => {
      close();
      menu.hidePopover();
    });
  listen(select, 'spring-select:sync', sync);
  listen(select, 'change', sync);
  observe(sync, select, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['disabled', 'selected', 'label'],
  });
  listen(window, 'resize', () => {
    if (opened) {
      position();
      start();
    }
  });
  listen(
    document,
    'scroll',
    (event) => {
      if (opened && !menu.contains(event.target)) {
        if (!select.getClientRects().length) forceClose();
        else {
          position();
          start();
        }
      }
    },
    true,
  );
  listen(document, 'workspace:change', forceClose);
  listen(media, 'change', start);
  observe(
    () => {
      if (opened) start();
    },
    document.documentElement,
    { attributes: true, attributeFilter: ['data-motion'] },
  );
  sync();

  return () => {
    forceClose();
    chevronRoot.unmount();
    checkRoot.unmount();
    observers.forEach((observer) => observer.disconnect());
    removers.forEach((remove) => remove());
  };
}
