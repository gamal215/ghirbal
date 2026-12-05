import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, search, highlight, searchLines } from '../src/index.mjs';

const lines = [
  'قال رسول الله ﷺ: إنما الأعمال بالنيات.',
  'صلاة المغرب ثلاث ركعات.',
  'سورة الرحمن فيها آيات كثيرة.',
];

test('finds a line when the query has no diacritics or hamza', () => {
  const r = searchLines(lines, 'انما الاعمال');
  assert.equal(r.length, 1);
  assert.equal(r[0].meta.line, 1);
  assert.equal(highlight(r[0].snippet, r[0].ranges), 'قال رسول الله ﷺ: «إنما» «الأعمال» بالنيات');
});

test('matched offsets point at the real words', () => {
  const r = searchLines(lines, 'المغرب');
  assert.equal(r[0].snippet.slice(r[0].ranges[0].start, r[0].ranges[0].end), 'المغرب');
});

test('tolerates one typo', () => {
  const r = searchLines(lines, 'الرحمان');
  assert.equal(r.length, 1);
  assert.equal(r[0].meta.line, 3);
});

test('--exact style search rejects typos', () => {
  const index = buildIndex(lines.map((text, i) => ({ id: i, text })));
  assert.equal(search(index, 'الرحمان', { fuzzy: false }).length, 0);
});

test('phrase order wins', () => {
  const docs = ['الأعمال بالنيات حديث', 'بالنيات الأعمال نفس الكلمتين'];
  const index = buildIndex(docs.map((text, i) => ({ id: i, text })));
  const r = search(index, 'الأعمال بالنيات');
  assert.equal(r[0].id, 0);
});

test('limit is respected and scores are ordered', () => {
  const docs = ['كتاب', 'كتاب كتاب', 'كتاب كتاب كتاب'];
  const index = buildIndex(docs.map((text, i) => ({ id: i, text })));
  const r = search(index, 'كتاب', { limit: 2 });
  assert.equal(r.length, 2);
  assert.ok(r[0].score >= r[1].score);
});

test('empty query returns nothing', () => {
  assert.deepEqual(searchLines(lines, '   '), []);
});

test('meta is carried through', () => {
  const index = buildIndex([{ id: 'a', text: 'نص عربي', meta: { path: 'x.md', line: 7 } }]);
  assert.equal(search(index, 'عربي')[0].meta.line, 7);
});
