# Ghirbal · غربال

> Part of a set of small, dependency-free Arabic tools: **[أدوات عربية](https://gamal215.github.io/arabic-tools/)**.

> **In the browser, or citing this?** [tajreed](https://github.com/gamal215/tajreed) is the browser package: a `dist/` bundle, a demo page, and a citable DOI. Ghirbal is the npm/Node one. Use tajreed in a `<script>` tag, ghirbal in Node.
>
> **للمتصفّح أم للاستشهاد؟** [تجريد](https://github.com/gamal215/tajreed) هو نسخة المتصفّح: ملف `dist/` وعرض تجريبي وDOI للاستشهاد. غربال هو نسخة npm/Node. استخدم تجريد داخل `<script>`، وغربال في Node.

**Arabic text normalization and search, in one small package.** Fold hamza forms, alef variants and yeh, drop diacritics and tatweel, turn Arabic-Indic digits into ASCII, and search Arabic text the way readers expect: `إنما`, `انما` and `إِنَّمَا` are the same word, and a one-letter typo still finds the line.

Zero dependencies. Node 18 or newer. 17 tests.

[![tests](https://github.com/gamal215/ghirbal/actions/workflows/test.yml/badge.svg)](https://github.com/gamal215/ghirbal/actions/workflows/test.yml)

```js
import { normalizeArabic, searchLines, highlight } from 'ghirbal';

normalizeArabic('إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ ــ ١٢٣');
// 'انما الاعمال بالنيات 123'

const hits = searchLines(lines, 'انما الاعمال');
highlight(hits[0].snippet, hits[0].ranges);
// 'قال رسول الله ﷺ: «إنما» «الأعمال» بالنيات'
```

---

## Why this exists

Arabic text on the web is written four or five different ways for the same word, and every Arabic developer writes the same cleaning code again:

- `إِنَّمَا` with harakat, `إنما` without, `انما` with a plain alef, `إنمـا` with tatweel.
- `مدرسة` and `مدرسه`, `مستشفى` and `مستشفي`, `مسؤول` and `مسوول`.
- `١٢٣` from one source and `123` from another.
- Hamza seats that change with the writer: `أحمد` / `احمد`, `مؤمن` / `مومن`.

Most search code does `text.replace(/[\u064B-\u0652]/g, '')` and calls it done, then misses half the matches, or breaks the offsets so highlighting lands on the wrong word. Ghirbal does the folding, keeps the offsets, and gives you back the exact character ranges that matched.

## Install

```bash
npm install ghirbal
```

Or copy `src/` into your project. There is nothing to build.

## Normalize

```js
import { normalizeArabic, tokens, stripTashkeel, normalizeDigits, similarity } from 'ghirbal';

normalizeArabic('مُسْتَشْفَى');                 // 'مستشفي'
normalizeArabic('مدرسة');                       // 'مدرسة'  (teh marbuta kept by default)
normalizeArabic('مدرسة', { tehMarbuta: true }); // 'مدرسه'
normalizeArabic('قال: «نعم»', { punctuation: true }); // 'قال نعم'
normalizeArabic('أحمد', { alef: false });       // 'أحمد'  (step switched off)

tokens('صلاة المغرب ثلاث ركعات');                 // ['صلاة', 'المغرب', 'ثلاث', 'ركعات']
stripTashkeel('كِتَابٌ');                        // 'كتاب'
normalizeDigits('١٢٣');                          // '123'
similarity('الرحمن', 'الرحمان');                  // 0.857
```

### Defaults and why

| Step | Default | Reason |
|---|---|---|
| `diacritics` | on | Harakat are optional in writing and almost never typed in search boxes |
| `tatweel` | on | `مـــد` is decoration, not a different word |
| `alef` | on | `أ إ آ ٱ` all become `ا`; readers treat them as one letter |
| `yeh` | on | `ى` and `ي` are the same letter in practice |
| `hamza` | on | `ؤ`→`و`, `ئ`→`ي`, bare `ء` dropped |
| `tehMarbuta` | **off** | `ة`→`ه` changes how some words are read; turn it on for loose matching |
| `digits` | on | `١٢٣` and `123` should match |
| `punctuation` | off | Off keeps the text readable; on is better before tokenizing a query |

Every step can be switched off per call, and the same options are accepted by `tokenize`, `buildIndex` and `search`.

## Search

```js
import { buildIndex, search, highlight } from 'ghirbal';

const index = buildIndex([
  { id: 'hadith-1', text: 'قال رسول الله ﷺ: إنما الأعمال بالنيات', meta: { source: 'bukhari' } },
  { id: 'lesson-4', text: 'صلاة المغرب ثلاث ركعات', meta: { source: 'lesson' } },
]);

const hits = search(index, 'انما الاعمال', { limit: 5 });
// [{ id: 'hadith-1', score: 4.8, snippet: '...', ranges: [...], meta: {...} }]
```

`search` returns each hit with:

- `score`: higher is better. Rare words count more (IDF), repeated words count more (TF), adjacent query words get a phrase bonus.
- `snippet`: the window of text around the first match, cut on word boundaries.
- `ranges`: `{start, end}` offsets into `snippet`, so highlighting lands on the right characters even though the text was normalized first.
- `meta`: whatever you attached to the document.

Fuzzy matching is on by default: a query word with no exact match is compared against indexed words within one edit (two for words longer than five letters), and matched at reduced weight. `{ fuzzy: false }` turns it off.

`searchLines(lines, query)` is a shortcut that indexes an array of strings, one line per document, with `meta.line` set.

`highlight(text, ranges)` wraps matches in `«»` by default; pass your own markers, or build the HTML yourself from the ranges.

## CLI

```bash
ghirbal normalize "إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ"
# انما الاعمال بالنيات

ghirbal tokens "صلاة المغرب ثلاث ركعات"
# صلاة المغرب ثلاث ركعات

ghirbal similar "الرحمن" "الرحمان"
# 0.857  (edit distance 1)

ghirbal search "انما الاعمال" ./content
# lesson-3.md:12  قال رسول الله ﷺ: «إنما» «الأعمال» بالنيات
```

`ghirbal search` walks folders (text, Markdown, HTML, CSV, JSON, SRT), indexes them line by line, and prints `path:line` with the match marked. Flags: `--limit <n>`, `--exact`, `--json`.

## What it does not do

- **No stemming or root extraction.** `كتاب` and `كتب` are different words here. Root-based matching is a different problem, and a wrong stem is worse than a missed match.
- **No tashkeel restoration.** It removes diacritics; it does not add them.
- **No morphology, no grammar, no spelling correction dictionary.** The typo tolerance is plain edit distance on normalized words.
- **No bidi or shaping.** That is a rendering concern; this library works on logical text.

## Tests

```bash
npm test
```

17 tests over normalization, offsets, typo tolerance, phrase ranking and highlighting.

## العربية

**غربال** مكتبة صغيرة (من غير أي اعتماديات) لتطبيع النص العربي والبحث فيه: توحيد الهمزات والألف والياء، وحذف التشكيل والتطويل، وتحويل الأرقام العربية، وبحث يتحمّل خطأ حرف واحد، ويرجّع مواضع الكلمات في النص الأصلي عشان التظليل يقع على الكلمة الصح.

```bash
node bin/ghirbal.mjs search "انما الاعمال" ./content
```

المشكلة اللي بتحلّها: نفس الكلمة بتتكتب بأربع طرق (`إنما` / `انما` / `إِنَّمَا` / `إنمـا`)، وكل مطوّر عربي بيكتب كود التنظيف ده من الصفر كل مرة، وأغلب الكود بيكسر المواضع فيخلي التظليل يقع على كلمة غلط.

الشرح الكامل: [README.md](README.md)

## From a CDN, without npm

jsDelivr serves this repo directly, so you can use it without cloning:

```js
import { normalizeArabic } from 'https://cdn.jsdelivr.net/gh/gamal215/ghirbal@main/src/index.mjs';
```

## License

MIT. © جمال أيمن · Gamal Ayman
