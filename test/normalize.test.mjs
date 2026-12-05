import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stripTashkeel,
  normalizeDigits,
  normalizeArabic,
  tokenize,
  tokens,
  editDistance,
  similarity,
} from '../src/index.mjs';

test('strips harakat and Quranic marks', () => {
  assert.equal(stripTashkeel('إِنَّمَا'), 'إنما');
  assert.equal(stripTashkeel('كِتَابٌ'), 'كتاب');
});

test('Arabic-Indic and Persian digits become ASCII', () => {
  assert.equal(normalizeDigits('١٢٣'), '123');
  assert.equal(normalizeDigits('۴۵۶'), '456');
});

test('folds alef, hamza seats, yeh and tatweel by default', () => {
  assert.equal(normalizeArabic('أَحْمَد'), 'احمد');
  assert.equal(normalizeArabic('إبراهيم'), 'ابراهيم');
  assert.equal(normalizeArabic('آمن'), 'امن');
  assert.equal(normalizeArabic('مؤمن'), 'مومن');
  assert.equal(normalizeArabic('مسؤول'), 'مسوول');
  assert.equal(normalizeArabic('مستشفى'), 'مستشفي');
  assert.equal(normalizeArabic('مـــد'), 'مد');
});

test('keeps teh marbuta unless asked', () => {
  assert.equal(normalizeArabic('مدرسة'), 'مدرسه'.replace('ه', 'ة'));
  assert.equal(normalizeArabic('مدرسة', { tehMarbuta: true }), 'مدرسه');
});

test('each folding step can be switched off', () => {
  assert.equal(normalizeArabic('أحمد', { alef: false }), 'أحمد');
  assert.equal(normalizeArabic('إِنَّمَا', { diacritics: false }), 'اِنَّمَا');
});

test('punctuation becomes space only when asked', () => {
  assert.equal(normalizeArabic('قال: «نعم»', { punctuation: true }), 'قال نعم');
  assert.equal(normalizeArabic('قال: «نعم»'), 'قال: «نعم»');
});

test('tokenize returns offsets into the original string', () => {
  const src = 'قال رسول الله ﷺ: إنما الأعمال';
  const t = tokenize(src);
  assert.deepEqual(t.map((x) => x.raw), ['قال', 'رسول', 'الله', 'ﷺ', 'إنما', 'الأعمال']);
  for (const tok of t) assert.equal(src.slice(tok.start, tok.end), tok.raw);
  assert.deepEqual(t.map((x) => x.key), ['قال', 'رسول', 'الله', 'ﷺ', 'انما', 'الاعمال']);
});

test('tokens drops empty results', () => {
  assert.deepEqual(tokens('ء ء'), []);
});

test('edit distance and similarity', () => {
  assert.equal(editDistance('كتاب', 'كتب'), 1);
  assert.equal(editDistance('', 'abc'), 3);
  assert.equal(similarity('الرحمن', 'الرحمان').toFixed(3), '0.857');
  assert.equal(similarity('مدرسة', 'مدرسه'), 0.8);
});
