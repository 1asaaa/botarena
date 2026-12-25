// Regenerate screenshots/ headlessly via Chromium DevTools Protocol.
// Uses deep links so every shot is a deterministic app state.
// Needs a Chromium/Chrome binary: set CHROME_BIN, or have the Playwright
// headless shell in ~/.cache/ms-playwright. Run: node tools/screenshots.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const entry = join(here, '..');

function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const cache = join(process.env.HOME, '.cache', 'ms-playwright');
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).filter(d => d.startsWith('chromium')).sort().reverse()) {
      for (const sub of ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/chrome']) {
        const p = join(cache, dir, sub);
        if (existsSync(p)) return p;
      }
    }
  }
  return 'chromium';
}

const shots = [
  ['1-duel.jpg', '#duel?seed=arena-42&a=taktik-v2&b=marge&step=40'],
  ['2-replay.jpg', '#replay?seed=arena-42&a=sprint&b=taktik-v2&step=23'],
  ['3-leaderboard.jpg', '#leaderboard'],
  ['4-compare.jpg', '#compare'],
];

const proc = spawn(findChrome(), ['--headless', '--disable-gpu', '--no-sandbox',
  '--remote-debugging-port=9341', '--remote-debugging-address=127.0.0.1',
  '--user-data-dir=/tmp/botarena-chrome-profile',
  '--window-size=1280,900', 'about:blank'],
  { stdio: ['ignore', 'pipe', 'pipe'] });
let chromeErr = '';
proc.stderr.on('data', d => { chromeErr = (chromeErr + d).slice(-2000); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets = null;
for (let attempt = 0; attempt < 40 && !targets; attempt++) {
  await sleep(500);
  try { targets = await (await fetch('http://127.0.0.1:9341/json')).json(); } catch { /* not up yet */ }
}
if (!targets) { console.error('Chromium CDP endpoint never came up:\n' + chromeErr); proc.kill(); process.exit(1); }
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => new Promise(res => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

for (const [name, hash] of shots) {
  await send('Page.navigate', { url: 'file://' + join(entry, 'game', 'index.html') + hash });
  await sleep(900);
  const state = await send('Runtime.evaluate', {
    expression: 'document.title + " | " + document.getElementById("seedPill").textContent + " | active=" + document.querySelector("section.screen.active").id',
    returnByValue: true
  });
  console.log(name, '->', state.result?.result?.value);
  const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  const buf = Buffer.from(r.result.data, 'base64');
  writeFileSync(join(entry, 'screenshots', name), buf);
  console.log('  wrote', name, buf.length, 'bytes');
}
ws.close();
proc.kill();
console.log('done');
