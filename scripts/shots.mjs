import puppeteer from 'puppeteer-core';
const base = process.argv[2]; const pages = process.argv.slice(3);
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
for (const [w, h, tag] of [[1366, 900, 'd'], [390, 844, 'm']]) {
  const p = await b.newPage(); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  for (const pg of pages) { await p.goto(base + pg, { waitUntil: 'networkidle0' }); await new Promise((r) => setTimeout(r, 1500)); await p.screenshot({ path: `shot-${tag}-${pg.replace(/\W+/g, '_') || 'home'}.png`, fullPage: tag === 'm' ? false : false }); }
}
await b.close();
