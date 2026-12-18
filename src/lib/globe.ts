import { geoOrthographic, geoPath, geoGraticule10, geoContains, geoCentroid, geoArea } from 'd3-geo';
import { interpolateRgb } from 'd3-interpolate';
import { feature } from 'topojson-client';

export interface Slim { id: string; t: string; p: string; e: string; l: string; tm: string[]; a: number; k: string }
export interface Ind { id: string; nome: string; unita: string; anno: string; valori: Record<string, number> }
export interface GlobeOpts {
  el: HTMLElement; casi: Slim[]; names: Record<string, string>; num2iso: Record<string, string>;
  indicators: Ind[]; base: string; wheelNeedsCtrl?: boolean; fill?: boolean; initialMode?: string;
  esitoLabel: Record<string, string>; esitoColor: Record<string, string>;
}
type Mode = 'casi' | 'esito' | string; // string = id indicatore

const SEQ: [string, string] = ['#dbe7f3', '#1F3A5F'];
const SEQ_DARK: [string, string] = ['#2c4a70', '#9cc0ef'];
const BAD: [string, string] = ['#f4e3c4', '#c4452f'];

export function createGlobe(o: GlobeOpts) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wrap = o.el;
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Globo interattivo. Trascina per ruotare, più e meno per zoomare, Invio per aprire il Paese in evidenza. In alternativa usa l’elenco dei casi studio.');
  const ctx = canvas.getContext('2d')!;
  const tip = Object.assign(document.createElement('div'), { className: 'globe-tip', hidden: true });
  const legend = Object.assign(document.createElement('div'), { className: 'globe-legend' });
  legend.setAttribute('aria-live', 'polite');
  const panel = Object.assign(document.createElement('aside'), { className: 'side-panel' });
  panel.setAttribute('aria-label', 'Dettaglio Paese');
  const ctrl = document.createElement('div'); ctrl.className = 'globe-ctrl';
  const mk = (txt: string, label: string, fn: () => void) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'icon-btn'; b.textContent = txt; b.setAttribute('aria-label', label); b.title = label; b.onclick = fn; return b;
  };
  wrap.append(canvas, tip, legend, panel, ctrl);

  let W = 600;
  let rot: [number, number, number] = [-12, -35, 0];
  let k = 1;
  let mode: Mode = o.initialMode ?? 'casi';
  let pred: (c: Slim) => boolean = () => true;
  let highlight: Set<string> | null = null;
  let selected: string | null = null;
  let hover: string | null = null;
  let dirty = true;
  let lastInteract = 0;
  let dragging = false;
  let anim = false;
  let visible = true;
  let hi = false; // 50m caricato
  let features110: any[] = [], features50: any[] = [];
  const proj = geoOrthographic().clipAngle(90).precision(0.6);
  const path = geoPath(proj, ctx);
  const grat = geoGraticule10();
  let css = readCss();

  function readCss() {
    const s = getComputedStyle(document.documentElement);
    const g = (n: string) => s.getPropertyValue(n).trim();
    return { sea: g('--globe-sea'), none: g('--globe-none'), line: g('--line'), ink: g('--ink'), dark: document.documentElement.dataset.theme === 'dark' };
  }
  document.addEventListener('themechange', () => { css = readCss(); redrawLegend(); dirty = true; });

  // ---- aggregazioni
  let agg: Record<string, { n: number; esito: string; casi: Slim[] }> = {};
  function recompute() {
    agg = {};
    for (const c of o.casi) {
      if (!pred(c)) continue;
      (agg[c.p] ??= { n: 0, esito: '', casi: [] }).casi.push(c);
    }
    for (const a of Object.values(agg)) {
      a.n = a.casi.length;
      const cnt: Record<string, number> = {};
      a.casi.forEach((c) => (cnt[c.e] = (cnt[c.e] ?? 0) + 1));
      a.esito = Object.entries(cnt).sort((x, y) => y[1] - x[1])[0][0];
    }
    redrawLegend(); dirty = true;
    if (selected) openPanel(selected, false);
  }
  const maxN = () => Math.max(1, ...Object.values(agg).map((a) => a.n));
  const indOf = () => o.indicators.find((i) => i.id === mode);

  function colorFor(iso: string): string {
    const a = agg[iso];
    if (mode === 'casi') {
      if (!a) return css.none;
      const t = Math.sqrt(a.n / maxN());
      const [c0, c1] = css.dark ? SEQ_DARK : SEQ;
      return interpolateRgb(c0, c1)(0.15 + 0.85 * t);
    }
    if (mode === 'esito') return a ? o.esitoColor[a.esito] : css.none;
    const ind = indOf();
    const v = ind?.valori[iso];
    if (v == null) return css.none;
    const vals = Object.values(ind!.valori);
    const lo = Math.min(...vals), hiV = Math.max(...vals);
    return interpolateRgb(BAD[0], BAD[1])((v - lo) / (hiV - lo || 1));
  }

  function redrawLegend() {
    legend.textContent = '';
    const row = (color: string, txt: string) => {
      const d = document.createElement('div'); d.className = 'row';
      const i = document.createElement('i'); i.style.background = color;
      d.append(i, document.createTextNode(txt)); legend.append(d);
    };
    const title = (t: string) => { const b = document.createElement('b'); b.textContent = t; legend.append(b); };
    if (mode === 'casi') {
      title('Numero di casi studio');
      const [c0, c1] = css.dark ? SEQ_DARK : SEQ;
      const m = maxN();
      [1, Math.ceil(m / 2), m].filter((v, i, ar) => ar.indexOf(v) === i).forEach((v) => row(interpolateRgb(c0, c1)(0.15 + 0.85 * Math.sqrt(v / m)), String(v)));
      row(css.none, 'nessun caso');
    } else if (mode === 'esito') {
      title('Esito prevalente');
      Object.keys(o.esitoLabel).forEach((e) => row(o.esitoColor[e], o.esitoLabel[e]));
      row(css.none, 'nessun caso');
    } else {
      const ind = indOf(); if (!ind) return;
      const vals = Object.values(ind.valori);
      title(`${ind.nome} (${ind.unita}, ${ind.anno})`);
      const lo = Math.min(...vals), hiV = Math.max(...vals);
      row(BAD[0], lo.toFixed(1)); row(BAD[1], hiV.toFixed(1)); row(css.none, 'dato non disponibile');
    }
  }

  // ---- disegno
  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let H: number;
    if (o.fill && wrap.clientHeight > 200) { W = wrap.clientWidth || 600; H = wrap.clientHeight; }
    else { W = Math.min(wrap.clientWidth || 600, 900); H = Math.round(Math.min(W, (innerHeight || 800) * 0.9)); }
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dirty = true;
  }
  const H = () => parseInt(canvas.style.height) || W;
  function draw() {
    const h = H();
    const R = Math.min(W, h) * 0.46 * k;
    proj.translate([W / 2, h / 2]).scale(R).rotate(rot);
    ctx.clearRect(0, 0, W, h);
    ctx.beginPath(); path({ type: 'Sphere' } as any); ctx.fillStyle = css.sea; ctx.fill();
    ctx.beginPath(); path(grat as any); ctx.strokeStyle = css.line; ctx.globalAlpha = 0.5; ctx.lineWidth = 0.4; ctx.stroke(); ctx.globalAlpha = 1;
    const feats = hi && k > 2.4 ? features50 : features110;
    ctx.lineWidth = 0.4; ctx.strokeStyle = css.dark ? '#0f1620' : '#ffffff';
    for (const f of feats) {
      const iso = o.num2iso[String(f.id).padStart(3, '0')];
      ctx.beginPath(); path(f);
      ctx.globalAlpha = highlight ? (iso && highlight.has(iso) ? 1 : 0.18) : 1;
      ctx.fillStyle = iso ? colorFor(iso) : css.none; ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const emph = (iso: string | null, w: number, col: string) => {
      if (!iso) return; const f = feats.find((x) => o.num2iso[String(x.id).padStart(3, '0')] === iso); if (!f) return;
      ctx.beginPath(); path(f); ctx.lineWidth = w; ctx.strokeStyle = col; ctx.stroke();
    };
    emph(hover, 1.5, css.ink); emph(selected, 2.5, '#d9830b');
    ctx.beginPath(); path({ type: 'Sphere' } as any); ctx.strokeStyle = css.line; ctx.lineWidth = 1; ctx.stroke();
  }
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(now - last, 60); last = now;
    if (!reduce && visible && !dragging && !anim && !selected && !document.hidden && now - lastInteract > 4000 && k < 1.6) {
      rot[0] += dt * 0.012; dirty = true;
    }
    if (dirty) { dirty = false; draw(); }
    requestAnimationFrame(frame);
  }

  // ---- interazione
  const pts = new Map<number, { x: number; y: number }>();
  let moved = 0, pinch0 = 0, k0 = 1;
  const local = (e: PointerEvent | WheelEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const isoAt = (x: number, y: number): string | null => {
    const c = proj.invert!([x, y]); if (!c) return null;
    const feats = hi && k > 2.4 ? features50 : features110;
    const back = proj([c[0], c[1]]);
    if (!back || Math.hypot(back[0] - x, back[1] - y) > 2) return null;
    for (const f of feats) if (geoContains(f, c)) return o.num2iso[String(f.id).padStart(3, '0')] ?? null;
    return null;
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); moved = 0; dragging = true; lastInteract = performance.now();
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); k0 = k; }
  });
  let rafHover = 0;
  canvas.addEventListener('pointermove', (e) => {
    const p = local(e);
    if (pts.has(e.pointerId)) {
      const prev = pts.get(e.pointerId)!; pts.set(e.pointerId, p);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()]; k = Math.min(10, Math.max(1, k0 * Math.hypot(a.x - b.x, a.y - b.y) / (pinch0 || 1))); dirty = true; ensureHi();
      } else {
        const dx = p.x - prev.x, dy = p.y - prev.y; moved += Math.abs(dx) + Math.abs(dy);
        const R = proj.scale(); const f = (180 / Math.PI) / R;
        rot[0] += dx * f; rot[1] = Math.max(-90, Math.min(90, rot[1] - dy * f)); dirty = true; anim = false;
      }
      lastInteract = performance.now(); tip.hidden = true; return;
    }
    if (rafHover) return;
    rafHover = requestAnimationFrame(() => {
      rafHover = 0;
      const iso = isoAt(p.x, p.y);
      if (iso !== hover) { hover = iso; dirty = true; }
      if (iso) {
        tip.hidden = false; tip.style.left = p.x + 'px'; tip.style.top = p.y + 'px';
        const n = agg[iso]?.n ?? 0;
        tip.textContent = `${o.names[iso] ?? iso} · ${n} ${n === 1 ? 'caso' : 'casi'}`;
        canvas.style.cursor = 'pointer';
      } else { tip.hidden = true; canvas.style.cursor = ''; }
    });
  });
  const up = (e: PointerEvent) => {
    const wasClick = moved < 5 && pts.size === 1;
    pts.delete(e.pointerId); if (!pts.size) dragging = false;
    if (wasClick) { const p = local(e); const iso = isoAt(p.x, p.y); if (iso) select(iso); else closePanel(); }
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { hover = null; tip.hidden = true; dirty = true; });
  canvas.addEventListener('wheel', (e) => {
    if (o.wheelNeedsCtrl && !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault(); k = Math.min(10, Math.max(1, k * Math.exp(-e.deltaY * 0.0018))); lastInteract = performance.now(); dirty = true; ensureHi();
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const step = 8 / k; lastInteract = performance.now();
    if (e.key === 'ArrowLeft') rot[0] += step; else if (e.key === 'ArrowRight') rot[0] -= step;
    else if (e.key === 'ArrowUp') rot[1] = Math.min(90, rot[1] + step); else if (e.key === 'ArrowDown') rot[1] = Math.max(-90, rot[1] - step);
    else if (e.key === '+' || e.key === '=') zoomBy(1.4); else if (e.key === '-') zoomBy(1 / 1.4);
    else if (e.key === 'Escape') closePanel(); else return;
    e.preventDefault(); dirty = true;
  });
  ctrl.append(mk('+', 'Ingrandisci', () => zoomBy(1.5)), mk('−', 'Riduci', () => zoomBy(1 / 1.5)), mk('⟲', 'Ripristina vista', () => { closePanel(); flyTo([-12, -35, 0], 1); }));
  function zoomBy(f: number) { k = Math.min(10, Math.max(1, k * f)); lastInteract = performance.now(); dirty = true; ensureHi(); }

  // ---- animazione verso un Paese
  function flyTo(target: [number, number, number], kt: number) {
    const r0 = [...rot] as [number, number, number]; const k1 = k; const t0 = performance.now(); const dur = reduce ? 1 : 900;
    let dl = target[0] - r0[0]; dl = ((dl + 540) % 360) - 180;
    anim = true;
    const step = (now: number) => {
      if (!anim) return;
      const t = Math.min(1, (now - t0) / dur); const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      rot = [r0[0] + dl * e, r0[1] + (target[1] - r0[1]) * e, 0]; k = k1 + (kt - k1) * e; dirty = true; ensureHi();
      if (t < 1) requestAnimationFrame(step); else anim = false;
    };
    requestAnimationFrame(step); lastInteract = performance.now();
  }
  function select(iso: string) {
    selected = iso;
    const f = features110.find((x) => o.num2iso[String(x.id).padStart(3, '0')] === iso);
    if (f) {
      const c = geoCentroid(f); const th = Math.sqrt(geoArea(f));
      flyTo([-c[0], -c[1], 0], Math.min(8, Math.max(1.4, 0.6 / th)));
    }
    openPanel(iso, true);
  }
  function openPanel(iso: string, focus: boolean) {
    const a = agg[iso];
    panel.textContent = '';
    const close = mk('✕', 'Chiudi pannello', closePanel); close.classList.add('close');
    const h = document.createElement('h3'); h.textContent = o.names[iso] ?? iso;
    const p = document.createElement('p'); p.className = 'muted small';
    p.textContent = a ? `${a.n} ${a.n === 1 ? 'caso studio' : 'casi studio'} (con i filtri attivi)` : 'Nessun caso studio con i filtri attivi.';
    panel.append(close, h, p);
    if (a) {
      const ul = document.createElement('ul');
      a.casi.forEach((c) => {
        const li = document.createElement('li'); const l = document.createElement('a'); l.href = `${o.base}/casi/${c.id}/`; l.textContent = c.t;
        const s = document.createElement('span'); s.className = `badge e-${c.e}`; s.textContent = o.esitoLabel[c.e]; s.style.marginLeft = '.4rem';
        li.append(l, document.createElement('br'), s); ul.append(li);
      }); panel.append(ul);
    }
    if (o.casi.some((c) => c.p === iso)) {
      const pa = document.createElement('a'); pa.className = 'btn'; pa.href = `${o.base}/paesi/${iso}/`; pa.textContent = 'Scheda Paese →'; pa.style.marginTop = '.8rem';
      panel.append(pa);
    }
    panel.classList.add('open'); if (focus) close.focus({ preventScroll: true });
  }
  function closePanel() { selected = null; panel.classList.remove('open'); dirty = true; }

  // ---- dati geografici (110m subito, 50m al bisogno)
  let loading50 = false;
  async function ensureHi() {
    if (k > 2 && !hi && !loading50) {
      loading50 = true;
      try {
        const t = await (await fetch(`${o.base}/geo/countries-50m.json`)).json();
        features50 = (feature(t, t.objects.countries) as any).features; hi = true; dirty = true;
      } catch { loading50 = false; }
    }
  }
  fetch(`${o.base}/geo/countries-110m.json`).then((r) => r.json()).then((t) => {
    features110 = (feature(t, t.objects.countries) as any).features; recompute(); dirty = true;
  });

  new ResizeObserver(size).observe(wrap);
  new IntersectionObserver((en) => (visible = en[0].isIntersecting)).observe(wrap);
  size(); redrawLegend(); requestAnimationFrame(frame);

  return {
    setMode(m: Mode) { mode = m; redrawLegend(); dirty = true; },
    setFilter(f: (c: Slim) => boolean) { pred = f; recompute(); },
    setHighlight(s: Set<string> | null) { highlight = s; dirty = true; if (s && s.size) { const iso = [...s][0]; const f = features110.find((x) => o.num2iso[String(x.id).padStart(3, '0')] === iso); if (f) { const c = geoCentroid(f); flyTo([-c[0], -c[1], 0], 1); } } },
    select, closePanel,
  };
}
export type GlobeApi = ReturnType<typeof createGlobe>;
