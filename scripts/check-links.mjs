import { readdirSync, readFileSync } from 'node:fs';
const urls = new Map();
for (const f of readdirSync('src/data/casi')) for (const s of JSON.parse(readFileSync('src/data/casi/' + f)).fonti) urls.set(s.url, f);
const list = [...urls.entries()]; const bad = []; let i = 0;
async function w() { while (i < list.length) { const [u, f] = list[i++]; try { let r = await fetch(u, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(20000), headers: { 'User-Agent': 'Mozilla/5.0 (osservatorio link check)' } }); if (r.status >= 400) bad.push([r.status, u, f]); } catch (e) { bad.push(['ERR', u, f]); } } }
await Promise.all(Array.from({ length: 12 }, w));
console.log(list.length, 'url;', bad.length, 'non raggiungibili'); bad.forEach((b) => console.log(b.join(' ')));
