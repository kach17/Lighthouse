// The bar for text inside what a page opens above itself: a modal <dialog>, a popover, a modal by z-index, a dialog inside a
// component. On top is not enough (outside an open dialog nothing can be clicked): each test clicks
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { launch, open, wait, type, drag, clickBar, barBox, inBar, ROOT } = require('./helpers');

let browser;
before(async () => { browser = await launch(); });
after(() => browser.close());

// The page opens `kind` with a textarea in it, and closes it on a press outside, as dialog libraries do
async function modal(kind, options = {}) {
    const p = await open(browser, { openShadow: true, ...options });
    await p.addStyleTag({ content: fs.readFileSync(path.join(ROOT, 'src/content/page.css'), 'utf8') });
    await p.addStyleTag({ content: '::backdrop { background: rgb(0 0 0 / 0.5); } [popover] { opacity: 0; transform: scale(0.5); transition: all 1s; } [popover]:popover-open { opacity: 1; }' });   // a page's own
    await p.evaluate((kind) => {
        const m = document.createElement(kind === 'dialog' || kind === 'component' ? 'dialog' : 'div'); m.id = 'modal';
        m.innerHTML = '<textarea id="field">some words to select here</textarea>';
        m.style.cssText = 'position: fixed; inset: 40px; margin: 0; width: 700px; height: 400px; background: #fff; opacity: 1; transform: none; transition: none; z-index: 2147483647';
        const field = m.firstChild; field.style.cssText = 'margin: 150px 100px; width: 400px; height: 60px';
        if (kind === 'component') { const c = document.body.appendChild(document.createElement('div')); c.attachShadow({ mode: 'open' }).appendChild(m); }
        else document.documentElement.appendChild(m);
        if (kind === 'popover') { m.popover = 'auto'; m.showPopover(); } else if (m.showModal) m.showModal();
        window.modal = m; window.field = field;
        window.closed = false;
        document.addEventListener('pointerdown', (e) => { if (!m.contains(e.composedPath()[0])) window.closed = true; });
        for (const t of ['close', 'toggle']) m.addEventListener(t, (e) => { if (e.newState !== 'open') window.closed = true; });
    }, kind);
    await wait(100);
    return p;
}
// Selects "words" (or what is between two offsets) with the mouse
async function selectWord(p) {
    const at = await p.evaluate(() => { const q = field.getBoundingClientRect(), c = getComputedStyle(field), w = document.createElement('canvas').getContext('2d'); w.font = c.font; const x = q.left + 1 + parseFloat(c.paddingLeft), one = w.measureText('m').width; return { from: [x + 5 * one + 1, q.top + 12], to: [x + 10 * one - 1, q.top + 12] }; });
    await drag(p, at.from, at.to);
    assert.strictEqual(await p.evaluate(() => field.value.slice(field.selectionStart, field.selectionEnd)), 'words');
}
const isOpen = (p) => p.evaluate(() => !window.closed && (modal.open || !modal.showModal || modal.open !== false));

for (const kind of ['dialog', 'popover', 'z-index', 'component']) {
    test(`${kind}: the bar can be clicked, and the modal stays open`, async () => {
        const p = await modal(kind);
        await selectWord(p);
        const b = await barBox(p); assert.ok(b, 'the bar shows');
        assert.strictEqual(await p.evaluate(() => { const s = getComputedStyle([...document.querySelectorAll('*'), ...modal.querySelectorAll('*')].find(e => e.id === 'lighthouse-host')); return s.opacity + s.transform; }), '1none', "the page's popover styles stay off it");
        await clickBar(p, 'Delete');
        assert.strictEqual(await p.evaluate(() => field.value), 'some to select here');
        assert.ok(await isOpen(p), 'the modal is still open');
        assert.deepStrictEqual(p.errors, []);
        await p.close();
    });
}

for (const kind of ['dialog', 'popover', 'z-index']) {
    test(`${kind}: a handle drags the selection`, async () => {
        const p = await modal(kind);
        await selectWord(p);
        const h = await inBar(p, (root) => { const q = root.querySelector('.is-end .lighthouse-tooltip-draghandle-circle').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
        await drag(p, h, [h[0] + 80, h[1]]);
        const [from, to] = await p.evaluate(() => [field.selectionStart, field.selectionEnd]);
        assert.strictEqual(from, 5); assert.ok(to > 14 && to < 25, `to ${to}`);
        assert.ok(await isOpen(p), 'the modal is still open');
        await p.close();
    });
}

test('component: a snippet in its box', async () => {
    const p = await modal('component', { settings: { shortcuts: [{ trigger: 'sig', expansion: 'Best regards' }] } });
    await p.evaluate(() => { field.value = ''; field.focus(); });
    await type(p, '//sig'); await wait(300); await p.keyboard.press('Tab'); await wait(300);
    assert.strictEqual(await p.evaluate(() => field.value), 'Best regards');
    assert.deepStrictEqual(p.errors, []);
    await p.close();
});

test('dialog: closed, the bar goes with it, and shows on the page again', async () => {
    const p = await modal('dialog');
    await selectWord(p);
    await p.evaluate(() => modal.close()); await wait(500);
    assert.deepStrictEqual(await p.evaluate(() => [LighthouseState.mode, document.getElementById('lighthouse-host').parentNode.nodeName]), ['HIDDEN', 'HTML']);
    await p.evaluate(() => { ta.value = 'on the page'; ta.focus(); ta.select(); LighthouseContent.refresh(); }); await wait(600);
    await clickBar(p, 'Delete'); assert.strictEqual(await p.evaluate(() => ta.value), '');
    await p.close();
});

test('dialog: removed by the page without closing, the bar still shows on the page', async () => {
    const p = await modal('dialog');
    await selectWord(p);
    await p.evaluate(() => modal.remove()); await wait(300);
    await p.evaluate(() => { ta.value = 'on the page'; ta.focus(); ta.select(); LighthouseContent.refresh(); }); await wait(600);
    await clickBar(p, 'Delete'); assert.strictEqual(await p.evaluate(() => ta.value), '');
    await p.close();
});

test('a dialog opened after a bar was shown on the page: the bar in it is on top', async () => {
    const p = await modal('dialog');
    await p.evaluate(() => { modal.close(); ta.value = 'first'; ta.focus(); ta.select(); LighthouseContent.refresh(); }); await wait(600);
    await p.evaluate(() => { modal.showModal(); window.closed = false; }); await wait(100);
    await selectWord(p); await clickBar(p, 'Delete');
    assert.strictEqual(await p.evaluate(() => field.value), 'some to select here');
    await p.close();
});

test('dialog: a bar for a link in it, and Chrome without moveBefore', async () => {
    const p = await modal('dialog', { before: (p) => p.evaluate(() => { delete Element.prototype.moveBefore; delete Document.prototype.moveBefore; delete DocumentFragment.prototype.moveBefore; }) });
    await selectWord(p);
    await clickBar(p, 'Delete'); assert.strictEqual(await p.evaluate(() => field.value), 'some to select here');
    await p.evaluate(() => { const a = document.createElement('a'); a.href = 'https://example.org/x'; a.textContent = 'a link'; a.id = 'link'; a.style.cssText = 'position:absolute;left:300px;top:300px'; modal.append(a); });
    const at = await p.evaluate(() => { const q = document.getElementById('link').getBoundingClientRect(); return [q.left + 5, q.top + 5]; });
    await p.mouse.move(...at); await wait(1000);
    const b = await barBox(p);
    assert.ok(await p.evaluate(({ left, top }) => document.elementFromPoint(left + 20, top + 25)?.id === 'lighthouse-host', b), 'on top');
    await p.close();
});
