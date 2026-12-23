/**
 * Browser half of scripts/coverage.mjs, which preloads this into every test
 * process. With BB_COVER naming a folder, every page of every Chrome a test
 * launches records which parts of js/ ran. Without it, nothing happens.
 */
import fs from 'fs';
import path from 'path';

const out = process.env.BB_COVER;
if (out) {
  const found = await import('playwright-core').catch(() => null);
  if (found) wrap(found.chromium);
}

function wrap(chromium) {
  const file = path.join(out, `${path.basename(process.argv[1] || 'node')}-${process.pid}.jsonl`);
  const sessions = new Map();
  // Pages whose test is measuring for itself (page.coverage). Chrome keeps one
  // set of counts and every take empties it, so those are left to the test.
  const theirs = new Set();

  function save(result) {
    const ours = result.filter(s => s.url.includes('/js/')).map(({ url, functions }) => ({ url, functions }));
    if (ours.length) fs.appendFileSync(file, JSON.stringify(ours) + '\n');
  }
  async function take(page) {
    const cdp = await sessions.get(page);
    if (!cdp || theirs.has(page)) return;
    try {
      save((await cdp.send('Profiler.takePreciseCoverage')).result);
    } catch { /* the page has gone */ }
  }
  const takeAll = (pages) => Promise.all(pages.map(take));

  const measure = (cdp) => cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
  async function start(page) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable');
    await measure(cdp);
    return cdp;
  }
  function share(page) {
    if (!page.coverage) return;
    const begin = page.coverage.startJSCoverage.bind(page.coverage);
    page.coverage.startJSCoverage = (...args) => { theirs.add(page); return begin(...args); };
    const end = page.coverage.stopJSCoverage.bind(page.coverage);
    page.coverage.stopJSCoverage = async () => {
      const result = await end();
      save(result);
      // Their stopping stops ours too.
      const cdp = await sessions.get(page);
      if (cdp) await measure(cdp);
      theirs.delete(page);
      return result;
    };
  }
  async function attach(page) {
    if (sessions.has(page)) return sessions.get(page).then(() => page);
    const session = start(page).catch(e => { console.log(`  (no coverage for a page: ${e.message})`); return null; });
    sessions.set(page, session);
    share(page);
    // Old counts outlive a reload in Chrome, but take them first all the same.
    for (const name of ['goto', 'reload', 'close']) {
      const original = page[name].bind(page);
      page[name] = async (...args) => { await take(page); return original(...args); };
    }
    await session;
    return page;
  }

  function watchContext(context) {
    const newPage = context.newPage.bind(context);
    context.newPage = async (...args) => attach(await newPage(...args));
    context.on('page', p => { attach(p).catch(() => {}); });
    const close = context.close.bind(context);
    context.close = async (...args) => { await takeAll(context.pages()); return close(...args); };
    return context;
  }

  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (...args) => {
    const browser = await launch(...args);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (...a) => watchContext(await newContext(...a));
    const newPage = browser.newPage.bind(browser);
    browser.newPage = async (...a) => attach(await newPage(...a));
    // Saved every few seconds too, so a test that is cut off keeps what it ran.
    const timer = setInterval(() => takeAll([...sessions.keys()].filter(p => !p.isClosed())), 4000);
    timer.unref();
    const close = browser.close.bind(browser);
    browser.close = async (...a) => {
      clearInterval(timer);
      await takeAll([...sessions.keys()].filter(p => !p.isClosed()));
      return close(...a);
    };
    return browser;
  };
}
