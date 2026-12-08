// Saves UI screenshots to docs/. Needs the app running (npm start).
import { chromium } from 'playwright-core';
const base = process.argv[2] ?? 'http://localhost:3210';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
async function shot(name, prompt, viewport, part) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
  page.on('pageerror', (e) => console.error('pageerror', e.message));
  await page.goto(prompt ? `${base}/?q=${encodeURIComponent(prompt)}` : base);
  if (prompt) {
    await page.waitForSelector('.tab');
    if (part) await page.getByRole('tab', { name: part }).click();
    await page.waitForTimeout(2500);
  }
  await page.screenshot({ path: `docs/${name}.png`, fullPage: false });
  console.log('saved docs/' + name + '.png');
  await page.close();
}
await shot('01-home', null, { width: 1280, height: 800 });
await shot('02-raspberry-pi-box', 'A box for my Raspberry Pi 4 with a lid, screw posts and two cable holes on the back', { width: 1280, height: 1000 });
await shot('03-speaker-baffle', 'Bookshelf speaker cabinet for a 4 inch driver, ported, make a pair', { width: 1280, height: 1000 }, 'Front baffle');
await shot('04-shelf-bracket-mobile', 'Shelf bracket 150mm by 120mm, 30mm wide, strong with a gusset', { width: 390, height: 844 });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(`${base}/?q=${encodeURIComponent('a vase for flowers')}`);
await page.waitForSelector('.notice');
await page.screenshot({ path: 'docs/05-coming-soon.png' });
console.log('saved docs/05-coming-soon.png');
await browser.close();
