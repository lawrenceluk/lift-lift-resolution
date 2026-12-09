// Exercise art: every queued exercise in a real program.json shows its
// swipeable frames, an unknown exercise shows no image, and a swipe advances
// the slide. Phone viewport, real app server, throwaway repo copy.
// Run: node tests/exercise-art.e2e.mjs <path/to/program.json> [screenshot-dir]
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [programPath, shots] = process.argv.slice(2);
if (!programPath) { console.error('usage: node tests/exercise-art.e2e.mjs <program.json> [screenshot-dir]'); process.exit(2); }
const PORT = 5078;
const BASE = `http://localhost:${PORT}`;
const UNKNOWN = 'Zercher Good Morning (art fallback probe)';

const program = JSON.parse(readFileSync(programPath, 'utf8'));
// Probe the graceful fallback: one exercise the registry cannot know.
const first = program.queue[0];
first.exercises.push({ ...first.exercises[0], id: `${first.id}-e99`, name: UNKNOWN, groupLabel: 'Z1', sets: [] });

const repo = mkdtempSync(path.join(tmpdir(), 'llr-art-'));
const workout = path.join(repo, 'point-one', 'workout');
mkdirSync(path.join(workout, 'log'), { recursive: true });
execFileSync('git', ['init', '-q'], { cwd: repo });
writeFileSync(path.join(workout, 'program.json'), JSON.stringify(program));

const server = spawn('npm', ['run', 'dev'], {
  env: { ...process.env, PORT: String(PORT), NODE_ENV: 'development', POINT_ONE_REPO: repo, POINT_ONE_STORE: '', APP_SECRET: '' },
  stdio: 'ignore', detached: true,
});
const stop = () => { try { process.kill(-server.pid); } catch {} rmSync(repo, { recursive: true, force: true }); };
for (let i = 0; ; i++) {
  try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch {}
  if (i > 120) { stop(); throw new Error('server did not start'); }
  await new Promise((r) => setTimeout(r, 500));
}

const results = [];
const check = (cond, msg) => { if (!cond) throw new Error(msg); };
const browser = await chromium.launch();
try {
  for (const s of program.queue) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    await context.addInitScript(() => localStorage.setItem('app_secret', 'local-test'));
    const page = await context.newPage();
    try {
      await page.goto(`${BASE}/${s.id}`);
      await page.getByText(s.exercises[0].name).first().waitFor();
      const shows = page.locator('[data-testid="exercise-slideshow"]');
      const expected = s.exercises.filter((e) => e.name !== UNKNOWN).length;
      // Scroll through so lazy images load, then require each to decode.
      for (let i = 0; i < await shows.count(); i++) await shows.nth(i).scrollIntoViewIfNeeded();
      check(await shows.count() === expected, `${s.id}: ${await shows.count()} slideshows for ${expected} known exercises`);
      const broken = await page.$$eval('[data-testid="exercise-slideshow"] img', async (imgs) => {
        await Promise.all(imgs.map((i) => (i.loading = 'eager', i.decode().catch(() => {}))));
        return imgs.filter((i) => !i.naturalWidth).map((i) => i.src);
      });
      check(broken.length === 0, `${s.id}: frames failed to load: ${broken.join(', ')}`);
      if (s === first) {
        const card = page.locator('h3', { hasText: UNKNOWN }).locator('xpath=ancestor::div[contains(@class,"rounded")][1]');
        check(await card.locator('[data-testid="exercise-slideshow"]').count() === 0, 'unknown exercise rendered art');
      }
      // Swipe the first slideshow left with a real touch (CDP touch events, as
      // a thumb on a phone would) and expect "Middle" without leaving the page.
      const show = shows.first();
      await show.scrollIntoViewIfNeeded();
      if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${s.id}-start.png`) }); }
      const cdp = await context.newCDPSession(page);
      const touchDrag = async (x0, y0, x1, y1) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
        for (let i = 1; i <= 12; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / 12, y: y0 + (y1 - y0) * i / 12 }] });
          await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(700);
      };
      const url = page.url();
      let box = await show.locator('[aria-roledescription="carousel"]').boundingBox();
      await touchDrag(box.x + box.width * 0.85, box.y + box.height / 2, box.x + box.width * 0.15, box.y + box.height / 2);
      const caption = await show.locator('span').last().textContent();
      check(caption === 'Middle', `${s.id}: after touch swipe caption is "${caption}"`);
      check(page.url() === url, `${s.id}: swipe navigated away (${page.url()})`);
      if (shots) await page.screenshot({ path: path.join(shots, `${s.id}-swiped.png`) });
      // A vertical drag starting on the panel must still scroll the page.
      box = await show.locator('[aria-roledescription="carousel"]').boundingBox();
      const before = await page.evaluate(() => window.scrollY);
      await touchDrag(box.x + box.width / 2, box.y + box.height * 0.8, box.x + box.width / 2, box.y + box.height * 0.1);
      const after = await page.evaluate(() => window.scrollY);
      check(after > before + 20, `${s.id}: vertical drag on the panel did not scroll (${before} → ${after})`);
      check(await show.locator('span').last().textContent() === 'Middle', `${s.id}: vertical drag changed the slide`);
      results.push(['PASS', `${s.id}: ${expected} slideshows, touch swipe → Middle, vertical drag scrolls`]);
    } catch (err) {
      results.push(['FAIL', s.id, err.message.split('\n')[0]]);
    }
    await context.close();
  }
} finally {
  await browser.close();
  stop();
}
for (const r of results) console.log(r.join('  '));
process.exit(results.every((r) => r[0] === 'PASS') ? 0 : 1);
