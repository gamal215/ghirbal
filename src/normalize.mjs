// غربال — تطبيع النص العربي والبحث فيه
// Normalization and search for Arabic text: hamza forms, tatweel, diacritics,
// Arabic-Indic digits, alef/yeh variants, and the punctuation that breaks naive matching.

const TASHKEEL = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF]/g;
const TATWEEL = /\u0640/g;
const BIDI = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const AR_DIGITS = /[\u0660-\u0669\u06F0-\u06F9]/g;

/** Remove Arabic diacritics (harakat, tanween, shadda, sukun, Quranic marks). */
export function stripTashkeel(input) {
  return String(input ?? '').replace(TASHKEEL, '');
}

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits to ASCII. */
export function normalizeDigits(input) {
  return String(input ?? '').replace(AR_DIGITS, (d) => {
    const c = d.codePointAt(0);
    return String(c >= 0x0660 && c <= 0x0669 ? c - 0x0660 : c - 0x06f0);
  });
}

/** أ إ آ ٱ -> ا */
export function normalizeAlef(input) {
  return String(input ?? '').replace(/[\u0622\u0623\u0625\u0671\u0672\u0673]/g, '\u0627');
}

/** ى -> ي */
export function normalizeYeh(input) {
  return String(input ?? '').replace(/\u0649/g, '\u064A');
}

/** ؤ -> و , ئ -> ي , bare hamza -> nothing */
export function normalizeHamza(input) {
  return String(input ?? '')
    .replace(/\u0624/g, '\u0648')
    .replace(/\u0626/g, '\u064A')
    .replace(/\u0621/g, '');
}

/** ة -> ه (off by default: it changes how some words are read) */
export function normalizeTehMarbuta(input) {
  return String(input ?? '').replace(/\u0629/g, '\u0647');
}

export const DEFAULTS = {
  diacritics: true,
  tatweel: true,
  alef: true,
  yeh: true,
  hamza: true,
  tehMarbuta: false,
  digits: true,
  punctuation: false,
  collapse: true,
};

/**
 * The full pipeline. Every step can be switched off.
 * Defaults are deliberately lossless about meaning: they fold spelling variants
 * (hamza seats, alef forms, yeh) and drop purely decorative marks, and nothing else.
 */
export function normalizeArabic(input, options = {}) {
  const o = { ...DEFAULTS, ...options };
  let s = String(input ?? '');
  s = s.replace(BIDI, '');
  if (o.diacritics) s = s.replace(TASHKEEL, '');
  if (o.tatweel) s = s.replace(TATWEEL, '');
  if (o.alef) s = normalizeAlef(s);
  if (o.yeh) s = normalizeYeh(s);
  if (o.hamza) s = normalizeHamza(s);
  if (o.tehMarbuta) s = normalizeTehMarbuta(s);
  if (o.digits) s = normalizeDigits(s);
  if (o.punctuation) s = s.replace(/[\p{P}\p{S}]/gu, ' ');
  if (o.collapse) s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/** Words of a string, normalized. */
export function tokens(input, options = {}) {
  return tokenize(input, options).map((t) => t.key);
}

const WORD = /[\p{L}\p{N}\p{M}]+/gu;

/**
 * Words with their offsets in the original string, so a match can be
 * highlighted where it actually is. Marks (harakat) stay inside the word.
 */
export function tokenize(input, options = {}) {
  const src = String(input ?? '');
  const out = [];
  WORD.lastIndex = 0;
  let m;
  while ((m = WORD.exec(src))) {
    const raw = m[0];
    const key = normalizeArabic(raw, options);
    if (!key) continue;
    out.push({ raw, key, start: m.index, end: m.index + raw.length });
  }
  return out;
}

/** Levenshtein distance between two strings (code-point safe). */
export function editDistance(a, b) {
  const s = [...String(a ?? '')];
  const t = [...String(b ?? '')];
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let prev = new Array(t.length + 1);
  let cur = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j++) prev[j] = j;
  for (let i = 1; i <= s.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    const swap = prev; prev = cur; cur = swap;
  }
  return prev[t.length];
}

/** 0..1 similarity of two strings after normalization. */
export function similarity(a, b, options = {}) {
  const s = normalizeArabic(a, options);
  const t = normalizeArabic(b, options);
  if (!s.length && !t.length) return 1;
  const max = Math.max([...s].length, [...t].length);
  return 1 - editDistance(s, t) / max;
}
