(function() {
  const safeImageUrl = (value) => {
    try { const u = new URL(value, location.href); return ['http:', 'https:'].includes(u.protocol) ? u.href : ''; }
    catch (e) { return ''; }
  };

  let tokenStyle = null;
  let languageNames = null;   // Intl.DisplayNames, made on first use
  const answers = new Map();  // ask(): question -> { at, answer }
  window.LighthouseUtils = {
    /**
     * The one media card (Wiki summaries, link previews), built as elements: text from pages and
     * services is set as text, never parsed as markup. The image must be an http(s) address.
     */
    mediaCard: ({ image, title, desc, body } = {}) => {
      const make = window.LighthouseUtils.create;
      const card = make('div', { className: 'lh-card' });
      const src = image ? safeImageUrl(image) : '';
      if (src) {
        const img = make('img', { attrs: { src, alt: '', referrerpolicy: 'no-referrer' } });
        img.addEventListener('error', () => img.parentElement && img.parentElement.remove());
        card.appendChild(make('div', { className: 'lh-card-media', children: [img] }));
      }
      if (title) card.appendChild(make('div', { className: 'lh-card-title', text: title }));
      if (desc) card.appendChild(make('div', { className: 'lh-card-desc', text: desc }));
      if (body) card.appendChild(make('div', { className: 'lh-card-body', text: body }));
      return card;
    },
    /** A short message (type 'success' or 'error') at the bottom of `root`, gone after 2 s; one at a time */
    toast(msg, type, root = document.body) {
      root.querySelectorAll('.lighthouse-toast').forEach(e => e.remove());
      const t = window.LighthouseUtils.create('div', { className: `lighthouse-toast ${type || 'success'}`, text: msg });
      root.appendChild(t);
      setTimeout(() => { t.classList.add('fade-out'); setTimeout(() => t.remove(), 300); }, 2000);
    },
    /**
     * DOM Creator Helper
     */
    create: (tag, { className = '', text, html, attrs = {}, events = {}, children = [], style = '' } = {}) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text) el.textContent = text;
      if (html) el.innerHTML = html;
      if (style) el.style.cssText = style;
      
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      Object.entries(events).forEach(([k, v]) => el.addEventListener(k, v));
      
      const kids = Array.isArray(children) ? children : [children];
      kids.forEach(child => {
        if (!child) return;
        if (child instanceof Node) el.appendChild(child);
        else if (typeof child === 'string') el.appendChild(document.createTextNode(child));
      });
      return el;
    },

    /**
     * Create Element from SVG String
     */
    getIconFromSvg: (svgString) => {
        const span = document.createElement('span');
        span.innerHTML = svgString || '';
        return span.firstElementChild || span;
    },

    /**
     * Smart Icon: Accepts Registry Key (e.g. 'copy') or SVG String or URL
     */
    createSmartIcon: (icon, url, name, findIcon = null) => {
        // 1. Registry Lookup (High Priority)
        if (icon && window.LighthouseIcons[icon]) {
            return window.LighthouseUtils.getIconFromSvg(window.LighthouseIcons[icon]);
        }
        
        // 2. Favicon (for external links/search engines), else the link icon
        if (url) {
            try {
                const cleanUrl = url.replace('%s', 'test');
                new URL(cleanUrl);   // an invalid address falls through to the generic icon below

                // The icon element is swapped in place (button styles expect it as a direct child)
                let shown = document.createElement('img');
                shown.alt = name || icon || 'icon';
                const show = (el) => { if (shown.parentNode) shown.replaceWith(el); shown = el; };
                const showIcon = (dataUrl) => { const img = document.createElement('img'); img.alt = shown.alt || 'icon'; img.src = dataUrl; show(img); };
                // Without an icon, every site gets the same link icon: no per-language or per-domain rules
                const showGeneric = () => show(window.LighthouseUtils.createSmartIcon('link'));
                const ask = (iconUrl) => window.LighthouseUtils.ask('FAVICON', { url: cleanUrl, iconUrl });
                // Chrome's own icon cache first (local, instant); when it has none, the link icon shows
                // at once, and the page's declared icon replaces it if one is found (link previews on)
                ask().then(async (res) => {
                    if (res && res.success) return showIcon(res.dataUrl);
                    showGeneric();
                    if (!findIcon || (res && res.none)) return;   // none: this site was already looked up
                    const iconUrl = await findIcon();
                    const found = iconUrl && await ask(iconUrl);
                    if (found && found.success) showIcon(found.dataUrl);
                });
                return shown;
            } catch (e) { /* Invalid URL */ }
        }
        
        return window.LighthouseUtils.getIconFromSvg(window.LighthouseIcons.search);   // no icon: the generic one
    },


    /**
     * Parse Open Graph tags from HTML string
     */
    /**
     * Link preview data from a page's <head>, read with the browser's own HTML parser.
     * The parsed document is inert: nothing in it runs or loads. Entities are decoded, and a
     * relative image address is resolved against the linked page, not the current one.
     */
    parsePreview: (html, baseUrl) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const meta = (...keys) => {
            for (const key of keys) {
                const el = doc.querySelector(`meta[property="${key}"], meta[name="${key}"]`);
                const value = el && el.getAttribute('content');
                if (value && value.trim()) return value.trim();
            }
            return '';
        };
        const title = meta('og:title', 'twitter:title') || (doc.querySelector('title')?.textContent || '').trim();
        let description = meta('og:description', 'twitter:description', 'description');
        if (description.length > 160) description = description.slice(0, 157).trimEnd() + '…';
        let image = meta('og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src')
            || doc.querySelector('link[rel="image_src"]')?.getAttribute('href') || '';
        if (image) { try { image = new URL(image, baseUrl).href; } catch (e) { image = ''; } }
        // The page's icon: the one it declares, else the conventional /favicon.ico
        let icon = '';
        try { icon = new URL(doc.querySelector('link[rel~="icon" i]')?.getAttribute('href') || '/favicon.ico', baseUrl).href; } catch (e) { /* no icon */ }
        return { title, description, image, icon };
    },

    /**
     * Finds the one link in a selection, or null. Full http(s) and www. addresses are found
     * anywhere in the text; a bare domain (example.com) only when it is the whole selection,
     * since words like node.js or readme.md would otherwise look like domains.
     */
    findLink: (text) => {
        if (!text || text.length > 300) return null;
        const trim = (candidate) => {
            let link = candidate.replace(/^[\s"'“”«»‘’<(\[]+/, '');
            // Trailing punctuation belongs to the sentence, except a ")" that closes a "(" in the link
            while (/[.,;:!?"'”»’>\]]$/.test(link) || (link.endsWith(')') && (link.match(/\(/g) || []).length < (link.match(/\)/g) || []).length)) {
                link = link.slice(0, -1);
            }
            return link;
        };
        const full = text.match(/\b(?:https?:\/\/|www\.)[^\s<>"]+/gi);
        if (full) {
            if (full.length !== 1) return null;
            const link = trim(full[0]);
            return /^https?:\/\//i.test(link) ? link : 'https://' + link;
        }
        const token = trim(text.trim());
        if (/\s/.test(token)) return null;
        const m = token.match(/^((?:[a-z0-9-]+\.)+)([a-z]{2,})(\/[^\s]*)?$/i);
        if (!m) return null;
        const tld = m[2].toLowerCase();
        const LONG_TLDS = ['info', 'shop', 'site', 'store', 'online', 'tech', 'blog', 'news', 'cloud', 'media', 'design', 'digital', 'agency', 'travel', 'world'];
        const FILE_TYPES = ['js', 'ts', 'md', 'py', 'rb', 'sh', 'go', 'rs', 'cs', 'php', 'css', 'txt', 'zip', 'rar', 'pdf', 'png', 'jpg', 'gif', 'svg', 'mp3', 'mp4', 'mov', 'exe', 'dll', 'bat', 'ini', 'log', 'csv', 'xls', 'doc', 'ppt', 'tar', 'gz', 'bak', 'tmp', 'dat', 'bin', 'img', 'iso', 'apk', 'jar', 'sql', 'db', 'yml', 'xml', 'json', 'html', 'htm', 'jsx', 'tsx', 'vue', 'java', 'lock', 'toml'];
        if (FILE_TYPES.includes(tld)) return null;
        if (tld.length > 3 && !LONG_TLDS.includes(tld)) return null;
        return 'https://' + token;
    },

    /** A link shown compactly: host without www, plus path, shortened. Full address stays in the title. */
    // A language's name in the bar's language (English). The script only when it isn't the language's
    // usual one ('zh-CN' -> 'Chinese', 'zh-TW' -> 'Traditional Chinese'); the region only when asked,
    // where it matters (spelling: 'en-GB' -> 'British English')
    languageName: (code, { region = false } = {}) => {
        try {
            let shown = code;
            if (!region) {
                const full = new Intl.Locale(code).maximize();
                const usual = new Intl.Locale(full.language).maximize().script;
                shown = full.script && full.script !== usual ? `${full.language}-${full.script}` : full.language;
            }
            return (languageNames ||= new Intl.DisplayNames(['en'], { type: 'language' })).of(shown) || null;
        } catch (e) { return null; }
    },

    // A link without its tracking codes (utm_…, fbclid, gclid, msclkid). Only an address standing alone (no spaces)
    // is touched, and only when it has some: anything else comes back exactly as given
    cleanLink: (link) => {
        if (!link || /\s/.test(link) || !/^(https?:\/\/|www\.)/i.test(link)) return link;
        try {
            const bare = !/^https?:\/\//i.test(link), u = new URL(bare ? 'https://' + link : link);
            const tracking = [...u.searchParams.keys()].filter(k => /^(utm_.*|fbclid|gclid|msclkid)$/i.test(k));
            if (!tracking.length) return link;
            tracking.forEach(k => u.searchParams.delete(k));
            return bare ? u.toString().replace(/^https:\/\//, '') : u.toString();
        } catch (e) { return link; }
    },

    displayLink: (url, max = 32) => {
        try {
            const u = new URL(url);
            let shown = u.hostname.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
            return window.LighthouseUtils.shorten(shown, max);
        } catch (e) { return url; }
    },

    /** One drawing step per frame: draw(key, fn) replaces what's pending for key; cancel(key) drops it, so hiding always wins */
    frame: (() => {
        const pending = new Map();
        const flush = () => { const jobs = [...pending.values()]; pending.clear(); jobs.forEach(fn => fn()); };
        return {
            draw: (key, fn) => { if (!pending.size) requestAnimationFrame(flush); pending.set(key, fn); },
            cancel: (key) => pending.delete(key)
        };
    })(),

    /** A promise's answer, or `fallback` when it takes longer than `ms` */
    within: (promise, ms, fallback) => Promise.race([promise, new Promise(r => setTimeout(() => r(fallback), ms))]),

    /** The text nodes a range touches, in order, from its start (one at a time: stop when enough) */
    textNodes: function* (range) {
        const w = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT), from = range.startContainer;
        w.currentNode = (from.nodeType === 1 && from.childNodes[range.startOffset]) || from;
        for (let n = w.currentNode.nodeType === 3 ? w.currentNode : w.nextNode(); n && range.comparePoint(n, 0) <= 0; n = w.nextNode())
            if (range.intersectsNode(n)) yield n;
    },

    shorten: (text, max) => text.length > max ? text.slice(0, max - 1) + '…' : text,

    // A user's text in one line: spaces and line breaks collapsed, cut at a word boundary (any script)
    // and never inside a character (an emoji, a letter with its accents); '…' only when something was cut
    /** The element a node or a range's start is in (an element: itself) */
    elementOf: (target) => { const node = target && (target.startContainer || target); return node && (node.nodeType === 1 ? node : node.parentElement); },

    // The browser's top layer, above any z-index, holds what the page opened last: dialogs and popovers. There, only what is
    // inside the open dialog can be clicked, and a click outside an open popover closes it. So what Lighthouse shows for
    // a target goes into the one the target is in, and on top (page.css keeps the page's popover styles off it)
    /** The open dialog or popover a target is in (through components' shadow roots), or null */
    layerOf: (target) => {
        const el = window.LighthouseUtils.elementOf(target);
        return el ? el.closest('dialog:modal, :popover-open') || window.LighthouseUtils.layerOf(el.getRootNode().host) : null;
    },
    /** Puts an element into `parent`, unless it is there, and above everything open now */
    raise: (el, parent) => {
        if (el.parentNode !== parent) parent[parent.moveBefore && el.isConnected ? 'moveBefore' : 'insertBefore'](el, null);   // moveBefore (Chrome 133+): its stylesheets stay loaded
        el.popover = 'manual';
        el.hidePopover();
        el.showPopover();
    },

    // Seen on the screen now: an element, or where a range starts; not scrolled out of its panel, nor under something
    // fixed (a chat's box)
    seen: (target) => {
        const el = window.LighthouseUtils.elementOf(target);
        const q = el && target.getBoundingClientRect(), hit = q && q.height && document.elementFromPoint(q.left + Math.min(2, q.width / 2), q.top + q.height / 2);
        return !!hit && (el.contains(hit) || hit.contains(el));
    },
    // Brought into view, to the middle of the screen, smoothly (whichever panel scrolls); already seen, it stays
    reveal: (target) => {
        const el = window.LighthouseUtils.elementOf(target);
        if (el && !window.LighthouseUtils.seen(target)) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },

    excerpt: (text, max) => {
        const $ = window.LighthouseUtils, source = String(text), room = max * 16;
        // Only the start is read (a clipboard can be megabytes): room for max characters even when each is long
        const head = source.slice(0, room).replace(/\s+/g, ' ').trim();
        const chars = [];
        for (const { segment } of $.segmenter('grapheme').segment(head)) if (chars.push(segment) > max) break;
        if (chars.length <= max) { if (source.length <= room) return head; chars.pop(); }   // it fits; or the start ran out (its last may be cut off)
        const cut = chars.slice(0, max - 1).join('');
        const word = $.segmenter('word').segment(head.slice(0, cut.length + 16)).containing(cut.length - 1);   // enough to see a word go on
        const end = word && word.index > 0 && word.index + word.segment.length > cut.length ? word.index : cut.length;   // not inside a word
        return head.slice(0, end).trimEnd() + '…';
    },

    /** The one way to ask the background worker: resolves with its response, or null on failure */
    message: (action, payload = {}) => new Promise((resolve) => {
        try {
            chrome.runtime.sendMessage({ action, ...payload }, (res) => resolve(chrome.runtime.lastError ? null : (res || null)));
        } catch (e) { resolve(null); }
    }),

    /**
     * message(), answered once for every asker (preview, info, execute, page conversion), also while
     * it is still being answered. Failures are not kept; maxAge (ms) for answers that go stale (rates).
     */
    ask: (action, payload = {}, { maxAge = Infinity } = {}) => {
        const key = `${action}\u0000${JSON.stringify(payload)}`, hit = answers.get(key);
        if (hit && Date.now() - hit.at < maxAge) return hit.answer;
        const answer = window.LighthouseUtils.message(action, payload).then(res => {
            if (!(res && res.success)) answers.delete(key);
            return res;
        });
        answers.set(key, { at: Date.now(), answer });
        if (answers.size > 40) answers.delete(answers.keys().next().value);
        return answer;
    },

    /** Shared word / sentence segmenters (one instance each) */
    segmenter: (() => {
        const made = {};
        return (granularity = 'word') => made[granularity] || (made[granularity] = new Intl.Segmenter(undefined, { granularity }));
    })(),

    /** A design token as a number (px or ms), read from the bar's root (tokens never enter the page) */
    token: (name, fallback = 0) => {
        const host = (window.LighthouseUI && window.LighthouseUI.shadowRoot && window.LighthouseUI.shadowRoot.host) || document.documentElement;
        if (!tokenStyle) { tokenStyle = getComputedStyle(host); requestAnimationFrame(() => { tokenStyle = null; }); }   // one style lookup per frame
        const raw = tokenStyle.getPropertyValue(name).trim();
        const n = parseFloat(raw);
        if (!Number.isFinite(n)) return fallback;
        return /\ds$/.test(raw) && !/ms$/.test(raw) ? n * 1000 : n;
    }
  };
})();