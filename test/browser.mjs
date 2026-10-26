// Browser smoke test: serves the site locally, answers api.github.com from the
// fixtures, and walks through the main flows in Chromium.
// Usage: node test/browser.mjs [screenshot-dir]

import fs from 'node:fs';
import path from 'node:path';
import { ROOT, startServer, launch, newPage } from './harness.mjs';

const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'test', 'screens'));
fs.mkdirSync(OUT, { recursive: true });

const { base: BASE, close } = await startServer();
const browser = await launch();
const failures = [];
const check = (ok, msg) => {
  if (!ok) failures.push(msg);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
};

async function noOverflow(page, label) {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check(sw <= iw, `${label}: no horizontal overflow (${sw} <= ${iw})`);
}

async function saveCard(page, selector, file) {
  const data = await page.evaluate(async (sel) => {
    const blob = await (await fetch(document.querySelector(sel).src)).blob();
    return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  }, selector);
  fs.writeFileSync(path.join(OUT, file), Buffer.from(data.split(',')[1], 'base64'));
}

// 1. Home, desktop light
{
  const { page, errors, context } = await newPage(browser);
  await page.goto(BASE);
  await page.waitForSelector('#gallery .type-card');
  check(await page.locator('#gallery .type-card').count() === 16, 'home: 16 type cards');
  await page.screenshot({ path: path.join(OUT, 'home-desktop.png'), fullPage: true });
  await noOverflow(page, 'home desktop');
  await page.click('[data-type="INTP"]');
  await page.waitForSelector('#modal:not([hidden])');
  check((await page.textContent('#modal-content')).includes('The Wheel Reinventor'), 'home: type modal opens');
  await page.screenshot({ path: path.join(OUT, 'modal.png') });
  await page.keyboard.press('Escape');
  check(await page.locator('#modal').isHidden(), 'home: modal closes with Escape');
  check(errors.length === 0, `home: no console errors ${errors.join(' | ')}`);
  await context.close();
}

// 2. Report via the form, desktop light, then a compatibility check
{
  const { page, errors, context } = await newPage(browser);
  await page.goto(BASE);
  await page.fill('#login-input', 'demo-night-owl');
  await page.click('.hero .btn-primary');
  await page.waitForSelector('#view-report:not([hidden]) .persona-name', { timeout: 15000 });
  check((await page.textContent('.persona-name')).includes('The Wheel Reinventor'), 'report: INTP persona shown');
  check(page.url().includes('?u=demo-night-owl'), 'report: URL updated');
  await page.waitForSelector('#card-img:not([hidden])', { timeout: 15000 });
  await saveCard(page, '#card-img', 'card-intp.png');
  await page.screenshot({ path: path.join(OUT, 'report-desktop.png'), fullPage: true });
  await noOverflow(page, 'report desktop');
  await page.fill('#vs-input', 'demo-maintainer');
  await page.click('#vs .btn-primary');
  await page.waitForSelector('#pair-img:not([hidden])', { timeout: 15000 });
  check(page.url().includes('vs=demo-maintainer'), 'pair: URL has vs');
  await saveCard(page, '#pair-img', 'card-pair.png');
  await page.locator('#vs').screenshot({ path: path.join(OUT, 'pair.png') });
  await page.click('[data-action="home"]');
  await page.waitForSelector('#view-home:not([hidden])');
  await page.goBack();
  await page.waitForSelector('#view-report:not([hidden])');
  check(true, 'report: back button returns to the report');
  check(errors.length === 0, `report: no console errors ${errors.join(' | ')}`);
  await context.close();
}

// 3. Mobile dark, deep links
for (const login of ['demo-vibe-coder', 'demo-maintainer', 'demo-ghost']) {
  const { page, errors, context } = await newPage(browser, { width: 390, height: 844, dark: true, mobile: true });
  await page.goto(`${BASE}?u=${login}`);
  await page.waitForSelector('#view-report:not([hidden]) .persona-name', { timeout: 15000 });
  await page.waitForSelector('#card-img:not([hidden])', { timeout: 15000 });
  await page.screenshot({ path: path.join(OUT, `report-mobile-${login}.png`), fullPage: true });
  await saveCard(page, '#card-img', `card-${login}.png`);
  await noOverflow(page, `report mobile ${login}`);
  check(errors.length === 0, `mobile ${login}: no console errors ${errors.join(' | ')}`);
  await context.close();
}

// 4. Home on mobile
{
  const { page, errors, context } = await newPage(browser, { width: 390, height: 844, mobile: true });
  await page.goto(BASE);
  await page.waitForSelector('#gallery .type-card');
  await page.screenshot({ path: path.join(OUT, 'home-mobile.png'), fullPage: true });
  await noOverflow(page, 'home mobile');
  check(errors.length === 0, `home mobile: no console errors ${errors.join(' | ')}`);
  await context.close();
}

// 5. Errors
{
  const { page, context } = await newPage(browser);
  await page.goto(`${BASE}?u=nobody-at-all`);
  await page.waitForSelector('#view-error:not([hidden]) h1');
  check((await page.textContent('#view-error h1')).includes('find'), 'error: 404 message');
  await page.screenshot({ path: path.join(OUT, 'error-404.png') });
  await page.goto(`${BASE}?u=demo-org`);
  await page.waitForSelector('#view-error:not([hidden]) h1');
  check((await page.textContent('#view-error h1')).includes('organization'), 'error: organization message');
  await page.goto(BASE);
  await page.fill('#login-input', 'bad--name');
  await page.click('.hero .btn-primary');
  check(await page.locator('.hero .form-error').isVisible(), 'error: invalid username shows inline');
  await context.close();
}
{
  const { page, context } = await newPage(browser, { rateLimited: true });
  await page.goto(`${BASE}?u=demo-hype`);
  await page.waitForSelector('#view-error:not([hidden]) h1');
  check((await page.textContent('#view-error h1')).includes('rate limit'), 'error: rate limit message');
  await page.screenshot({ path: path.join(OUT, 'error-ratelimit.png') });
  await context.close();
}

// 6. Time zone switch
{
  const { page, errors, context } = await newPage(browser);
  await page.goto(`${BASE}?u=demo-agent`);
  await page.waitForSelector('#view-report:not([hidden]) .persona-name', { timeout: 15000 });
  check((await page.textContent('.tz-note')).includes('AI'), 'tz: agent-heavy account explains the time zone guess');
  await page.selectOption('#tz-select', '-240');
  await page.waitForFunction(() => location.search.includes('tz=-4'));
  check((await page.textContent('.tz-note')).includes('picked by hand'), 'tz: manual zone applied');
  await page.waitForSelector('#card-img:not([hidden])', { timeout: 15000 });
  await page.locator('#tz-select').scrollIntoViewIfNeeded();
  await page.locator('.tz-row').screenshot({ path: path.join(OUT, 'tz-row.png') });
  await page.goto(`${BASE}?u=demo-agent&tz=-4`);
  await page.waitForSelector('#view-report:not([hidden]) .persona-name', { timeout: 15000 });
  check(await page.inputValue('#tz-select') === '-240', 'tz: ?tz= deep link selects the zone');
  check(errors.length === 0, `tz: no console errors ${errors.join(' | ')}`);
  await context.close();
}

await browser.close();
close();
console.log(`\nscreenshots in ${OUT}`);
if (failures.length) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
