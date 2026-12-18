// Interazioni globali: menu mobile, tema, tooltip del glossario (hover, focus, tap, tastiera).
export function initUi() {
  const mb = document.getElementById('menu-btn');
  const nav = document.getElementById('nav');
  mb?.addEventListener('click', () => {
    const open = nav!.classList.toggle('open');
    mb.setAttribute('aria-expanded', String(open));
  });
  document.getElementById('theme-btn')?.addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    localStorage.setItem('theme', t);
    document.dispatchEvent(new CustomEvent('themechange'));
  });

  const tip = document.getElementById('glossary-tip')!;
  const data = JSON.parse(document.getElementById('glossary-data')!.textContent || '{}');
  const base = document.querySelector<HTMLAnchorElement>('a.brand')!.getAttribute('href')!.replace(/\/$/, '');
  let active: HTMLElement | null = null;
  let hideT: number | undefined;

  const hide = () => {
    tip.hidden = true;
    if (active) { active.removeAttribute('aria-describedby'); active.setAttribute('aria-expanded', 'false'); }
    active = null;
  };
  const show = (el: HTMLElement) => {
    clearTimeout(hideT);
    const g = data[el.dataset.term!];
    if (!g) return;
    if (active && active !== el) { active.removeAttribute('aria-describedby'); active.setAttribute('aria-expanded', 'false'); }
    active = el;
    tip.innerHTML = '';
    const b = document.createElement('b'); b.textContent = g.t;
    const p = document.createElement('span'); p.textContent = g.d;
    const a = document.createElement('a'); a.href = `${base}/glossario/#${el.dataset.term}`; a.textContent = ' Approfondisci →';
    tip.append(b, p, a);
    tip.hidden = false;
    el.setAttribute('aria-describedby', 'glossary-tip');
    el.setAttribute('aria-expanded', 'true');
    const r = el.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8);
    let top = r.top - th - 8;
    if (top < 8) top = r.bottom + 8;
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  };
  const termOf = (t: EventTarget | null) => (t as HTMLElement | null)?.closest?.<HTMLElement>('[data-term]') ?? null;

  document.addEventListener('mouseover', (e) => { const el = termOf(e.target); if (el) show(el); });
  document.addEventListener('mouseout', (e) => { if (termOf(e.target)) hideT = window.setTimeout(hide, 250); });
  tip.addEventListener('mouseenter', () => clearTimeout(hideT));
  tip.addEventListener('mouseleave', hide);
  document.addEventListener('focusin', (e) => { const el = termOf(e.target); if (el) show(el); });
  document.addEventListener('focusout', (e) => { if (termOf(e.target)) hideT = window.setTimeout(hide, 150); });
  document.addEventListener('click', (e) => {
    const el = termOf(e.target);
    if (el) { active === el && !tip.hidden ? hide() : show(el); }
    else if (!tip.contains(e.target as Node)) hide();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  addEventListener('scroll', hide, { passive: true });
}
