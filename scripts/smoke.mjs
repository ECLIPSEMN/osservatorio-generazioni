import puppeteer from 'puppeteer-core';
const url = process.argv[2];
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
const errs = []; p.on('pageerror', (e) => errs.push('PAGEERR ' + p.url() + ' ' + e.message + (e.stack||'').slice(0,300))); p.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
p.on('requestfailed', (r) => errs.push('REQFAIL ' + r.url()));
for (const path of ['', 'esplora/', 'casi/', 'italia/', 'dati/', 'glossario/', 'casi/it-resto-al-sud/', 'paesi/ITA/']) {
  await p.goto(url + path, { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 1200));
  console.log(path || 'home', 'ok', await p.evaluate(() => document.querySelectorAll('canvas').length + ' canvas, ' + document.querySelectorAll('svg path').length + ' paths'));
  if (path === '') {
    await p.mouse.move(400, 700); 
    const box = await p.$eval('.globe-wrap canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    await p.evaluate((y) => window.scrollTo(0, y - 100), box.y);
    await new Promise((r) => setTimeout(r, 500));
    await p.screenshot({ path: 'smoke-home.png' });
    await p.mouse.click(box.x + box.w / 2, 300 + box.h / 2 - 100); await new Promise((r) => setTimeout(r, 1500));
    console.log('panel open:', await p.evaluate(() => document.querySelector('.side-panel')?.classList.contains('open')));
    await p.screenshot({ path: 'smoke-globe-click.png' });
  }
}
console.log(errs.length ? errs.join('\n') : 'nessun errore console');
await b.close();
