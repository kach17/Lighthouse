// Work that must not grow with the page or the text, counted rather than timed: the background asked for nothing until a
// selection needs it, a line found without comparing every other line, a link preview downloading no more than the <head>
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const { launch, open, wait, drag, textAt, ROOT } = require('./helpers');

let browser;
before(async () => { browser = await launch(); });
after(() => browser.close());

const asked = (p) => p.evaluate(() => (window.asked || []).filter(a => a === 'AMOUNT_WORDS').length);
async function withText(text, options) {
    const p = await open(browser, options);
    await p.evaluate((text) => { const d = document.createElement('p'); d.id = 'words'; d.textContent = text; document.body.prepend(d); }, text);
    return p;
}
const take = async (p, text) => drag(p, await textAt(p, '#words', text), await textAt(p, '#words', text, true));

test('the words for prices: not asked for by a page or by plain text, but by a number', async () => {
    const p = await withText('plain words, then 25 EUR here', { replies: { AMOUNT_WORDS: { result: { currency: {}, unit: {} } } } });
    await wait(500); assert.strictEqual(await asked(p), 0, 'the page loaded');
    await take(p, 'plain words'); assert.strictEqual(await asked(p), 0, 'no number');
    await take(p, '25 EUR'); assert.strictEqual(await asked(p), 1, 'a number');
    await p.close();
});

test('the words for prices: asked again after a failure', async () => {
    const p = await withText('first 25 EUR, then 30 EUR');
    await take(p, '25 EUR'); const once = await asked(p); assert.ok(once > 0);
    await take(p, '30 EUR'); assert.ok(await asked(p) > once);
    await p.close();
});

test('the words for prices: not asked for with Convert and Unit off', async () => {
    const p = await withText('only 25 EUR here', { settings: { enabled: { currency: false, unit: false } } });
    await take(p, '25 EUR'); assert.strictEqual(await asked(p), 0);
    await p.close();
});

test('the line at the caret among 2,000: found, without comparing each', async () => {
    const p = await open(browser);
    const { line, compared } = await p.evaluate(() => {
        const ce = document.getElementById('ce'); ce.innerHTML = 'a line<br>'.repeat(1999) + 'the last'; ce.focus();
        const r = document.createRange(); r.selectNodeContents(ce); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);
        let compared = 0; const compare = Range.prototype.comparePoint;
        Range.prototype.comparePoint = function (...a) { compared++; return compare.apply(this, a); };
        return { line: LighthouseSelection.surface(ce).read({ before: 'line' }).before, compared };
    });
    assert.strictEqual(line, 'the last');
    assert.ok(compared < 60, `${compared} comparisons`);
    await p.close();
});

test('a link preview reads the head, also cut across two pieces, and stops there', async () => {
    const any = new Proxy(function () {}, { get: (t, k) => k === 'get' ? (d, cb) => cb ? cb({}) : Promise.resolve({ onDevice: false }) : any, apply: () => any });
    let given = 0, stopped = false;
    const pieces = ['<head><title>x</title></HE', 'AD><body>', ...Array(50).fill('more')];
    const body = () => new ReadableStream({ pull(c) { if (given === pieces.length) c.close(); else c.enqueue(new TextEncoder().encode(pieces[given++])); }, cancel() { stopped = true; } });
    const ctx = { console, URL, AbortController, TextDecoderStream, setTimeout, clearTimeout, navigator: { language: 'en', languages: ['en'] }, chrome: any,
        fetch: async (url) => ({ ok: true, url, headers: { get: () => 'text/html' }, body: body() }) };
    ctx.self = ctx;
    ctx.importScripts = (...files) => files.forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/background', f), 'utf8'), ctx));
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/background/background.js'), 'utf8'), ctx);
    assert.strictEqual(await ctx.gatewayFetch('https://example.org/', { anyHost: true, cutAt: '</head>' }), '<head><title>x</title>');
    await wait(20); assert.ok(stopped, 'the download is stopped');
    assert.ok(given < 8, `${given} pieces read`);
});
