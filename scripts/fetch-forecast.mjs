// Fetches the Utah Avalanche Center Salt Lake forecast and writes forecast.json
// for the map. Run by .github/workflows/forecast.yml each morning.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import * as cheerio from 'cheerio';
import { PNG } from 'pngjs';
import { readRose, DANGER_PALETTE, PROBLEM_PALETTE } from './rose.mjs';

const BASE = 'https://utahavalanchecenter.org';
const PAGE = BASE + '/forecast/salt-lake';
const OUT = new URL('../forecast.json', import.meta.url);
const UA = 'Mozilla/5.0 (personal avalanche terrain map; daily forecast check) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

const LIKE = ['Unlikely', 'Possible', 'Likely', 'Very likely', 'Certain'];
const SIZE = ['Small', 'Medium', 'Large', 'Very large', 'Historic'];
const TYPES = ['New snow', 'Storm slab', 'Wind drifted snow', 'Persistent weak layer', 'Deep persistent slab', 'Wet snow', 'Loose dry snow', 'Loose wet snow', 'Wet slab', 'Cornice', 'Glide'];
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

async function get(url, as = 'text') {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: as === 'text' ? 'text/html' : 'image/png' } });
  if (!r.ok) throw new Error(`${url} answered ${r.status}`);
  return as === 'text' ? r.text() : Buffer.from(await r.arrayBuffer());
}
const abs = src => new URL(src, BASE).href;
const clean = t => t.replace(/\s+/g, ' ').trim();
const iconNum = src => { const m = /_(\d+)\.(?:jpg|png)/i.exec(src || ''); return m ? +m[1] : null; };
const matchType = t => TYPES.find(x => x.toLowerCase() === t.toLowerCase()) ||
  TYPES.find(x => t.toLowerCase().includes(x.toLowerCase().split(' ')[0])) || t;

const html = await get(PAGE);
const $ = cheerio.load(html);

$('.forecaster-text br').replaceWith(' ');
const issuedText = clean($('.forecaster-text').text());          // "Issued by Greg Gagne on Friday morning, December 4, 2026"
const dm = /([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/.exec(issuedText);
if (!dm) throw new Error('Could not find the issue date on the forecast page');
const month = MONTHS.indexOf(dm[1].toLowerCase()) + 1;
const date = `${dm[3]}-${String(month).padStart(2, '0')}-${String(dm[2]).padStart(2, '0')}`;

const bottom = $('.text_03 p').map((_, p) => clean($(p).text())).get()
  .filter(t => t && !/^\[.*\]$/.test(t)).join(' ');

// danger rose (400 x 440 image, rose centred at 200,180)
const roseSrc = $('img.compass-width').attr('src');
if (!roseSrc) throw new Error('Could not find the danger rose image');
const rosePng = PNG.sync.read(await get(abs(roseSrc), 'bin'));
const sx = rosePng.width / 400, sy = rosePng.height / 440;
const danger = readRose(rosePng, { cx: 200 * sx, cy: 180 * sy, maxR: 160 * sx, palette: DANGER_PALETTE, conservative: -1 });
const maxRating = Math.max(...danger.rows.flat());
danger.rows = danger.rows.map(r => r.map(v => (v === -1 ? maxRating : v)));

// avalanche problems, in page order
const heads = $('h5').filter((_, h) => /Avalanche Problem #\d/i.test(clean($(h).prev().text()))).map((_, h) => clean($(h).text())).get();
const types = $('img.problem-graphic').map((_, i) => $(i).attr('src')).get();
const locs = $('img.location-graphic').map((_, i) => $(i).attr('src')).get();
const likes = $('img.likelihood-graphic').map((_, i) => $(i).attr('src')).get();
const sizes = $('img.size-graphic').map((_, i) => $(i).attr('src')).get();
const notes = $('h6').filter((_, h) => clean($(h).text()) === 'Description').map((_, h) => clean($(h).next().text())).get();

const problems = [];
for (let i = 0; i < heads.length; i++) {
  let rose = null, unsure = 0;
  if (locs[i]) {
    const png = PNG.sync.read(await get(abs(locs[i]), 'bin'));
    const r = readRose(png, { cx: png.width / 2, cy: png.height / 2, maxR: png.width * 0.45, palette: PROBLEM_PALETTE, conservative: 1 });
    rose = r.rows; unsure = r.unsure;
  }
  const l = iconNum(likes[i]), s = iconNum(sizes[i]);
  problems.push({
    type: matchType(heads[i]),
    like: l ? Math.min(4, l - 1) : 1,
    size: s ? Math.min(4, s - 1) : 1,
    note: (notes[i] || '').slice(0, 600),
    rose: rose || [[1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1],[1,1,1,1,1,1,1,1]],
    image: locs[i] ? abs(locs[i]) : null,
    unsure,
  });
}

const forecast = {
  date,
  issued: issuedText,
  overall: maxRating,
  summary: bottom,
  danger: danger.rows,
  dangerUnsure: danger.unsure,
  roseImage: abs(roseSrc),
  problems,
  source: PAGE,
  fetched: new Date().toISOString(),
};

// only rewrite the file when the forecast itself changed
if (existsSync(OUT)) {
  const old = JSON.parse(readFileSync(OUT, 'utf8'));
  const same = JSON.stringify({ ...old, fetched: 0 }) === JSON.stringify({ ...forecast, fetched: 0 });
  if (same) { console.log('Forecast unchanged:', date); process.exit(0); }
}
writeFileSync(OUT, JSON.stringify(forecast, null, 1) + '\n');
console.log('Saved forecast for', date, '| overall', maxRating, '| problems', problems.map(p => p.type).join(', '), '| unsure sectors', danger.unsure, problems.map(p => p.unsure));
