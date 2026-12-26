// Films the landing page's animation (src/components/flow) to an MP4, by
// stepping its clock one frame at a time. Needs the same as landing:shots
// (`npm start` running, Playwright), and ffmpeg.
//
//   npm run landing:video
//
// Options (environment variables): SKINROI_URL, SHOTS_THEME=light,
// VIDEO_OUT (default skinroi-flow.mp4), VIDEO_FPS (default 60).
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const BASE = process.env.SKINROI_URL || 'http://localhost:3000';
const THEME = process.env.SHOTS_THEME === 'light' ? 'light' : 'dark';
const OUT = process.env.VIDEO_OUT || 'skinroi-flow.mp4';
const FPS = Number(process.env.VIDEO_FPS) || 60;
const WORKERS = Math.min(4, os.cpus().length);
const SIZE = { width: 1920, height: 1080 };

async function openStage(browser) {
  const page = await browser.newPage({ viewport: SIZE });
  await page.addInitScript((theme) => localStorage.setItem('cs2-theme', theme), THEME);
  await page.goto(BASE);
  const stage = page.locator('[data-flow-stage]');
  await stage.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 20000 });
  await page.waitForTimeout(1000);
  // Pause it, then let it fill the window.
  await page.getByRole('button', { name: 'Pause the animation' }).click();
  const total = await page.evaluate(({ width, height }) => {
    const el = document.querySelector('[data-flow-stage]');
    const screen = document.createElement('div');
    screen.className = el.parentElement.parentElement.className;
    screen.style.cssText = 'position:fixed;inset:0;z-index:9999;border-radius:0;overflow:hidden';
    // Moving the element would restart its animations, so its ancestors make room instead.
    const scale = Math.min(width / el.offsetWidth, height / el.offsetHeight);
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      p.style.cssText += ';transform:none;filter:none;overflow:visible;contain:none;animation:none';
    }
    document.body.append(screen);
    el.style.cssText += `;position:fixed;z-index:10000;left:${(width - el.offsetWidth * scale) / 2}px;top:${(height - el.offsetHeight * scale) / 2}px;transform:scale(${scale})`;
    window.flow = document.getAnimations().filter((a) => a.effect?.target && el.contains(a.effect.target) && a.effect.getTiming().iterations === Infinity);
    return window.flow[0].effect.getTiming().duration;
  }, SIZE);
  return { page, total };
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-'));
  const browser = await chromium.launch();
  await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const { page, total } = await openStage(browser);
    const frames = Math.round((total / 1000) * FPS);
    for (let i = w; i < frames; i += WORKERS) {
      await page.evaluate((t) => window.flow.forEach((a) => { a.currentTime = t; }), (i * 1000) / FPS);
      await page.screenshot({ path: path.join(dir, `${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 95 });
    }
  }));
  await browser.close();
  const { status } = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, '%05d.jpg'),
    '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], { stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true });
  if (status !== 0) throw new Error('ffmpeg failed');
  console.log(`saved ${OUT}`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
