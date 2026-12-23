// The living star map. People and places appear as the reader reaches the chapter that introduces them;
// lines join those who share a paragraph in the author's own text. Written as one self-contained
// function because the exported world page carries a copy of it.
export function starMap(host, data, options = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs = {}, parent) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (parent) parent.append(node);
    return node;
  };
  host.textContent = '';
  const svg = make('svg', { class: 'starmap', role: 'group', 'aria-label': 'Map of people and places' }, host);
  const defs = make('defs', {}, svg);
  const uid = 'g' + Math.floor(performance.now() * 1000 % 1e9).toString(36);
  for (const kind of ['person', 'place']) {
    const glow = make('radialGradient', { id: uid + kind }, defs);
    for (const [offset, opacity] of [[0, 0.75], [0.18, 0.34], [0.5, 0.09], [1, 0]]) make('stop', { offset, 'stop-color': `var(--${kind})`, 'stop-opacity': opacity }, glow);
  }
  const dust = make('g', { class: 'dust', 'aria-hidden': 'true' }, svg);
  const lines = make('g', { class: 'lines', 'aria-hidden': 'true' }, svg);
  const stars = make('g', { class: 'stars' }, svg);
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const specks = Array.from({ length: 260 }, () => ({ x: random(), y: random(), r: random() ** 3 * 1.5 + 0.35, o: random() * 0.55 + 0.12 }));
  specks.forEach(s => { s.node = make('circle', { r: s.r, opacity: s.o }, dust); });
  const links = data.links.map(l => ({ ...l, node: make('line', { pathLength: 1 }, lines) }));
  const shape = r => { const k = r * 0.2; return `M0 ${-r}Q${k} ${-k} ${r} 0Q${k} ${k} 0 ${r}Q${-k} ${k} ${-r} 0Q${-k} ${-k} 0 ${-r}Z`; };
  let picked = -1, upTo = options.upTo ?? Infinity;
  const nodes = data.nodes.map((n, i) => {
    const g = make('g', { class: `star ${n.kind}`, tabindex: -1, role: 'button', 'aria-label': `${n.name}, ${n.kind}` }, stars);
    const r = 9 + 15 * Math.sqrt(n.size);
    make('circle', { class: 'halo', r: r * 4, fill: `url(#${uid}${n.kind === 'place' ? 'place' : 'person'})` }, g);
    make('circle', { class: 'touch', r: 24 }, g);
    if (n.kind === 'place') { make('circle', { class: 'ring', r: r * 0.72 }, g); make('circle', { class: 'core', r: r * 0.26 }, g); } else make('path', { class: 'core', d: shape(r) }, g);
    const label = make('text', { y: r + 20, 'text-anchor': 'middle' }, g);
    label.textContent = n.name;
    const choose = () => { picked = picked === i ? -1 : i; paint(); options.onPick?.(picked === -1 ? null : i); };
    g.addEventListener('click', choose);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
    return { ...n, g };
  });
  function size() {
    const w = host.clientWidth || 600, h = host.clientHeight || 500, tall = h > w * 1.05;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const side = Math.min(92, w * 0.16), top = options.top ?? 58, low = options.low ?? 66;
    const at = n => tall ? [side + n.y * (w - side * 2), top + n.x * (h - top - low)] : [side + n.x * (w - side * 2), top + n.y * (h - top - low)];
    specks.forEach(s => { s.node.setAttribute('cx', s.x * w); s.node.setAttribute('cy', s.y * h); });
    nodes.forEach(n => { [n.px, n.py] = at(n); n.g.setAttribute('transform', `translate(${n.px} ${n.py})`); });
    links.forEach(l => { const a = nodes[l.a], b = nodes[l.b]; for (const [k, v] of [['x1', a.px], ['y1', a.py], ['x2', b.px], ['y2', b.py]]) l.node.setAttribute(k, v); });
  }
  function paint() {
    nodes.forEach((n, i) => {
      const lit = n.first <= upTo;
      const joined = picked === -1 || i === picked || links.some(l => l.first <= upTo && (l.a === picked && l.b === i || l.b === picked && l.a === i));
      n.g.classList.toggle('lit', lit);
      n.g.classList.toggle('dim', lit && !joined);
      n.g.classList.toggle('picked', i === picked);
      n.g.setAttribute('tabindex', lit ? 0 : -1);
      n.g.setAttribute('aria-hidden', !lit);
      n.g.setAttribute('aria-pressed', i === picked);
    });
    links.forEach(l => {
      const lit = l.first <= upTo && nodes[l.a].first <= upTo && nodes[l.b].first <= upTo;
      l.node.classList.toggle('lit', lit);
      l.node.classList.toggle('dim', picked !== -1 && l.a !== picked && l.b !== picked);
      l.node.style.setProperty('--w', Math.min(2.6, 0.6 + l.weight * 0.28));
    });
  }
  size(); paint();
  const observer = new ResizeObserver(size);
  observer.observe(host);
  return {
    show(chapter) { upTo = chapter; if (picked !== -1 && nodes[picked].first > upTo) { picked = -1; options.onPick?.(null); } paint(); },
    pick(i) { picked = i ?? -1; paint(); },
    stop() { observer.disconnect(); }
  };
}

// Settle positions once, the same way every time, so a published map does not move between versions.
export function arrange({ nodes, links }, { max = 26 } = {}) {
  const keep = nodes.map((n, i) => ({ ...n, i })).filter(n => n.first).sort((a, b) => b.count - a.count).slice(0, max);
  const index = new Map(keep.map((n, i) => [n.i, i]));
  const joined = links.filter(l => index.has(l.a) && index.has(l.b)).map(l => ({ a: index.get(l.a), b: index.get(l.b), first: l.first, weight: l.weight }));
  const most = Math.max(...keep.map(n => n.count), 1);
  const points = keep.map((n, i) => { const turn = i * 2.39996, r = 0.42 * Math.sqrt((i + 0.6) / keep.length); return { x: 0.5 + Math.cos(turn) * r, y: 0.5 + Math.sin(turn) * r }; });
  const gap = Math.min(0.3, 0.92 / Math.sqrt(keep.length || 1));
  for (let round = 0; round < 420; round++) {
    const heat = 0.028 * (1 - round / 420) + 0.001;
    const push = points.map(() => ({ x: 0, y: 0 }));
    for (let a = 0; a < points.length; a++) for (let b = a + 1; b < points.length; b++) {
      const dx = points[a].x - points[b].x || 0.001, dy = (points[a].y - points[b].y) || 0.001;
      const d = Math.hypot(dx, dy * 1.25), force = d < gap ? (gap - d) / gap * 1.5 : 0.012 / d;
      push[a].x += dx / d * force; push[a].y += dy / d * force; push[b].x -= dx / d * force; push[b].y -= dy / d * force;
    }
    for (const l of joined) {
      const a = points[l.a], b = points[l.b], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
      const pull = (d - gap * 1.05) * Math.min(1.1, 0.35 + l.weight * 0.09);
      push[l.a].x += dx / d * pull; push[l.a].y += dy / d * pull; push[l.b].x -= dx / d * pull; push[l.b].y -= dy / d * pull;
    }
    points.forEach((p, i) => { p.x += Math.max(-1, Math.min(1, push[i].x + (0.5 - p.x) * 0.1)) * heat; p.y += Math.max(-1, Math.min(1, push[i].y + (0.5 - p.y) * 0.1)) * heat; });
  }
  const fit = axis => { const v = points.map(p => p[axis]), lo = Math.min(...v), hi = Math.max(...v); points.forEach(p => { p[axis] = hi - lo < 0.01 ? 0.5 : (p[axis] - lo) / (hi - lo); }); };
  if (points.length) { fit('x'); fit('y'); }
  return { nodes: keep.map((n, i) => ({ name: n.name, kind: n.kind, first: n.first, size: n.count / most, x: +points[i].x.toFixed(3), y: +points[i].y.toFixed(3) })), links: joined };
}
