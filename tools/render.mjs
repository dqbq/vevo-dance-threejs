// Render one shard of the 30s dance to an MP4 segment, frame by frame.
// Usage: node tools/render.mjs <startSec> <endSec> <fps> <out.mp4>
// Deterministic: SEEK(start) re-simulates physics from the loop start,
// then renderFrame(t) is stepped at exactly 1/fps.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const [start, end, fps, out] = [parseFloat(process.argv[2]), parseFloat(process.argv[3]), parseInt(process.argv[4]), process.argv[5]];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = 'file://' + path.join(root, 'index.html') + '?clean&still&pr=1.5';

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader',
         '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage();
await page.setViewport({ width: 720, height: 1280 });
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
await page.goto(url, { waitUntil: 'load', timeout: 120000 });
await page.waitForFunction(() => typeof window.renderFrame === 'function', { timeout: 60000 });

const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'medium', '-r', String(fps), out],
  { stdio: ['pipe', 'inherit', 'inherit'] });

const total = Math.round((end - start) * fps);
for (let i = 0; i < total; i++) {
  const t = start + i / fps;
  const dataUrl = await page.evaluate((tt, first) => {
    if (first) window.SEEK(tt); else window.renderFrame(tt);
    return document.getElementById('stage').toDataURL('image/png');
  }, t, i === 0);
  ff.stdin.write(Buffer.from(dataUrl.split(',')[1], 'base64'));
  if (i % 30 === 0) console.log(`frame ${i}/${total} t=${t.toFixed(2)}`);
}
ff.stdin.end();
await new Promise((res, rej) => ff.on('close', (c) => c === 0 ? res() : rej(new Error('ffmpeg exit ' + c))));
await browser.close();
console.log('done', out, total, 'frames');
