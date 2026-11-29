# Lighthouse

**Help that shows up only when you need it.**

Select anything on a page and the right tools appear: a translation, a definition, a converted price. Type anywhere and the small stuff takes care of itself. The rest of the time, you won't notice Lighthouse is there.

[![Available in the Chrome Web Store](https://developer.chrome.com/static/docs/webstore/branding/image/UV4C4ybeBTsZt43U4xis.png)](https://chromewebstore.google.com/detail/fhgapjifcipfjalcfoipbpfdhlioncmk)

![The bar for a selected phrase](docs/images/screenshot-1.png)

---

## When you read

Select a word, a name or a whole sentence and get what you need without leaving the page.

- **Look it up:** definitions, Wikipedia previews and search, with your choice of search engines
- **Translate:** text in another language, translated right over the words
- **Numbers in your terms:** prices in your currency, units in your system, sums worked out, dates turned into calendar reminders
- **Keep and share:** highlight what matters, have it read aloud, or send it to your phone with a QR code

![Quick facts and translations over the words](docs/images/screenshot-2.png)

## When you write

In any text box.

- **Snippets:** save phrases you type often and bring them back as you type
- **Send:** bring text from the page into the box you were writing in
- **Back to your box:** Alt+L jumps to where you were typing, and back again
- **Translate what you write** into the language you need
- **Spelling and grammar** in many languages
- **Collect and paste:** gather bits from anywhere, then paste them all at once

![Your words, two keystrokes away](docs/images/screenshot-3.png)

## The small stuff, handled

Things you'd normally fix by hand, done before you notice. A few of them:

- Selecting part of a word selects the whole word
- Deleting leaves the spacing and punctuation right
- Typing a quote or bracket around a selection wraps it instead of replacing it
- Links you copy with Lighthouse come out without tracking codes
- Drag handles let you adjust a selection precisely

![Everyday conversions and translations](docs/images/screenshot-4.png)

## Make it yours

Everything works out of the box. If you want to adjust it, reorder or hide buttons, add search engines, set your language and currency, or switch Lighthouse off for any site.

![Your buttons, your search engines, your choice of sites](docs/images/screenshot-5.png)

## Light, private and safe

- **Light on your browser.** Nothing runs in the background, and even in use, it's barely noticeable.
- **Your data stays yours.** No account, no tracking, no ads. Most features work on your device, and one switch keeps everything there.
- **Safe by design.** It stays out of password and payment fields, and websites can't see or control it.
- **Open and verifiable.** The code is public, and every release can be checked against it.

---

## Installation

Install Lighthouse from the [Chrome Web Store](https://chromewebstore.google.com/detail/fhgapjifcipfjalcfoipbpfdhlioncmk). Or install it by hand:

1. Download the latest zip from [Releases](https://github.com/kach17/Lighthouse/releases) and unzip it
2. Go to `chrome://extensions/` and turn on **Developer mode**
3. Click **Load unpacked** and select the unzipped folder, the one that contains `manifest.json` (in a copy of this repository, that's the `extension` folder)

Works on Chrome, Edge and Brave. Editors that draw their own text, like Google Docs, aren't supported.

---

## Privacy

Lighthouse runs on every page so it can appear when you select something; that's why Chrome asks to read the pages you visit. It never stores or sends what you browse.

A feature that needs an outside service sends only what it needs, and only when you use it:

- **Translate and Define:** the words you selected, to Google Translate and Wiktionary
- **Wikipedia:** the term you selected
- **Currency:** nothing you selected; Coinbase provides the rates
- **Read aloud:** your device's voices; your browser's online voice only for a language your device lacks
- **Spelling** (off by default): the text you're checking, to [LanguageTool](https://languagetool.org) ([privacy policy](https://languagetool.org/legal/privacy))

Chrome also lists:

- **Read the clipboard:** to show what Paste would insert
- **Site icons:** next to links, from your browser's own memory
- **Access to all sites** (optional): only if you turn on link previews

Things you collect are forgotten when the browser closes. Snippets sync only if you use Chrome sync.

---

## Contributing

Plain JavaScript, no bundler, no framework. See [docs/DEVELOPER.md](./docs/DEVELOPER.md).

---

## License

[MIT](./LICENSE)