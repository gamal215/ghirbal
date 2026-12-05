// غربال — public entry point
export {
  stripTashkeel,
  normalizeDigits,
  normalizeAlef,
  normalizeYeh,
  normalizeHamza,
  normalizeTehMarbuta,
  normalizeArabic,
  tokenize,
  tokens,
  editDistance,
  similarity,
  DEFAULTS,
} from './normalize.mjs';

export { buildIndex, search, highlight, searchLines } from './search.mjs';
