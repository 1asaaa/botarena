// BotArena local validation: extracts the engine from game/index.html,
// runs the built-in self-check plus extra cross-checks, and verifies the
// page makes no external references. Run: node tools/test.mjs
import { readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const htmlPath = join(here, '..', 'game', 'index.html');
const html = readFileSync(htmlPath, 'utf8');

let failures = 0;
const check = (name, cond, detail = '') => {
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' — ' + detail : ''));
  if (!cond) failures++;
};

// 1. No external references of any kind.
check('no external URLs', !/https?:\/\//i.test(html) && !/(src|href)\s*=\s*["']\/\//i.test(html));
check('no external assets', !/<(link|img|iframe|script)[^>]+(src|href)\s*=/i.test(html));
check('no network APIs', !/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/.test(html));
check('index.html under 1 MiB', statSync(htmlPath).size < 1024 * 1024, statSync(htmlPath).size + ' bytes');

// 2. Extract and load the engine exactly as shipped in the page.
const m = html.match(/<script id="engine">([\s\S]*?)<\/script>/);
check('engine block present', !!m);
const moduleShim = { exports: {} };
new Function('module', 'exports', m[1])(moduleShim, moduleShim.exports);
const BA = moduleShim.exports;

// 3. Built-in self-check suite.
for (const r of BA.selfCheck()) check('selfCheck: ' + r.name, r.pass, r.detail);

// 4. Extra cross-checks beyond the in-page suite.
const bots = BA.BOTS;
check('at least 4 built-in bots', bots.length >= 4, bots.map(b => b.id).join(', '));

// Every pairing, several seeds: validate each produced log end-to-end.
let duels = 0, draws = 0;
for (const a of bots) for (const b of bots) {
  if (a.id === b.id) continue;
  for (const seed of ['t1', 't2', 'arena-42']) {
    const log = BA.runDuel(a, b, seed);
    const v = BA.validateLog(JSON.parse(JSON.stringify(log)));
    if (!v.ok) check(`log validates ${a.id} vs ${b.id} ${seed}`, false, v.errors.join('; '));
    if (log.winner === 'draw') draws++;
    duels++;
  }
}
check('all pairing logs validate', true, duels + ' duels, ' + draws + ' draws');

// Determinism across the whole roster incl. Zufall-fix.
let detOk = true;
for (const a of bots) for (const b of bots) {
  const h1 = BA.runDuel(a, b, 'det-1').hash;
  const h2 = BA.runDuel(a, b, 'det-1').hash;
  if (h1 !== h2) detOk = false;
}
check('determinism across all pairings', detOk);

// Different seeds produce different order sequences.
check('seed changes orders', JSON.stringify(BA.genOrders('one')) !== JSON.stringify(BA.genOrders('two')));

// Leaderboard + comparison sanity.
const lb = BA.runLeaderboard(bots, 'league-1', 10);
check('leaderboard sorted by points', lb.every((r, i) => i === 0 || lb[i - 1].points >= r.points),
  lb.map(r => `${r.name} ${r.version}:${r.points}`).join(' '));
const cmp = BA.runComparison(BA.botById('taktik-v1'), BA.botById('taktik-v2'),
  ['sprint', 'marge', 'zufall-fix'].map(id => BA.botById(id)), 'compare-1', 10);
check('comparison covers 3 opponents x 10 seeds', cmp.duels === 30 && cmp.perOpponent.length === 3,
  `v1=${cmp.xTotal} v2=${cmp.yTotal} diff=${cmp.diff} changedOrders=${cmp.changed.length}`);

// Screenshot seed used in docs produces a non-trivial duel.
const shot = BA.runDuel(BA.botById('sprint'), BA.botById('taktik-v2'), 'arena-42');
check('screenshot duel is decisive', shot.winner !== 'draw',
  `sprint vs taktik-v2 seed arena-42: ${shot.totals.join(':')} hash ${shot.hash}`);

console.log(failures === 0 ? '\nALL CHECKS PASSED' : '\n' + failures + ' CHECK(S) FAILED');
process.exit(failures === 0 ? 0 : 1);
