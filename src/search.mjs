// غربال — فهرس وبحث
// A small inverted index over normalized Arabic words. Exact matches first,
// one-edit typos next, and every hit comes back with the offsets that matched.
import { tokenize, editDistance } from './normalize.mjs';

const SNIPPET_BEFORE = 4;
const SNIPPET_AFTER = 8;

/**
 * Build an index from [{ id?, text, meta? }].
 * meta is carried through to results untouched (line number, path, url, anything).
 */
export function buildIndex(docs, options = {}) {
  const normalize = options.normalize || {};
  const items = [];
  const postings = new Map();

  (docs || []).forEach((doc, i) => {
    const text = String(doc?.text ?? '');
    const toks = tokenize(text, normalize);
    const item = { id: doc?.id ?? i, text, toks, meta: doc?.meta ?? null };
    items.push(item);

    const positions = new Map();
    toks.forEach((t, pos) => {
      let arr = positions.get(t.key);
      if (!arr) positions.set(t.key, (arr = []));
      arr.push(pos);
    });
    for (const [key, arr] of positions) {
      let m = postings.get(key);
      if (!m) postings.set(key, (m = new Map()));
      m.set(i, arr);
    }
  });

  const df = new Map();
  for (const [key, m] of postings) df.set(key, m.size);

  return { items, postings, df, size: items.length, options: { normalize } };
}

function idf(index, key) {
  const N = Math.max(index.size, 1);
  return Math.log(1 + N / (1 + (index.df.get(key) || 0)));
}

/** Closest indexed word within one edit (two for long words). */
function nearest(index, key) {
  if (key.length < 3) return null;
  const max = key.length > 5 ? 2 : 1;
  let best = null;
  for (const cand of index.postings.keys()) {
    if (Math.abs(cand.length - key.length) > max) continue;
    if (cand[0] !== key[0]) continue;
    const d = editDistance(cand, key);
    if (d <= max && (!best || d < best.distance)) {
      best = { key: cand, distance: d };
      if (d === 1) break;
    }
  }
  return best;
}

function snippetFor(item, positions) {
  const sorted = [...positions].sort((a, b) => a - b);
  const first = sorted[0];
  const from = Math.max(0, first - SNIPPET_BEFORE);
  const to = Math.min(item.toks.length, first + SNIPPET_AFTER + 1);
  const start = item.toks[from].start;
  const end = item.toks[to - 1].end;
  const ranges = sorted
    .filter((p) => p >= from && p < to)
    .map((p) => ({ start: item.toks[p].start - start, end: item.toks[p].end - start }));
  return { text: item.text.slice(start, end), ranges, offset: start };
}

/**
 * Search the index. Returns [{ id, score, snippet, ranges, meta }], best first.
 * options: limit, fuzzy (default true), minScore
 */
export function search(index, query, options = {}) {
  const limit = options.limit ?? 10;
  const fuzzy = options.fuzzy ?? true;
  const minScore = options.minScore ?? 0;

  const q = tokenize(query, index.options.normalize);
  if (!q.length) return [];

  const scores = new Map();

  for (const qt of q) {
    let key = qt.key;
    let weight = 1;
    let postings = index.postings.get(key);

    if (!postings && fuzzy) {
      const near = nearest(index, key);
      if (near) {
        postings = index.postings.get(near.key);
        weight = near.distance === 1 ? 0.7 : 0.5;
      }
    }
    if (!postings) continue;

    const w = idf(index, key) * weight;
    for (const [idx, positions] of postings) {
      const rec = scores.get(idx) || { score: 0, positions: new Set() };
      rec.score += w * (1 + Math.log(positions.length));
      for (const p of positions) rec.positions.add(p);
      scores.set(idx, rec);
    }
  }

  // Adjacent query words in the document get a phrase bonus.
  if (q.length > 1) {
    for (const [idx, rec] of scores) {
      const item = index.items[idx];
      const a = item.toks.map((t) => t.key);
      let hits = 0;
      for (let i = 0; i + 1 < q.length; i++) {
        for (let p = 0; p + 1 < a.length; p++) {
          if (a[p] === q[i].key && a[p + 1] === q[i + 1].key) { hits++; break; }
        }
      }
      rec.score += hits * 1.5;
    }
  }

  return [...scores.entries()]
    .map(([idx, rec]) => {
      const item = index.items[idx];
      const snip = snippetFor(item, rec.positions);
      return { id: item.id, score: Number(rec.score.toFixed(3)), snippet: snip.text, ranges: snip.ranges, offset: snip.offset, meta: item.meta };
    })
    .filter((r) => r.score >= minScore)
    .sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id)))
    .slice(0, limit);
}

/** Wrap matched ranges with markers (default «»). */
export function highlight(text, ranges, open = '«', close = '»') {
  if (!ranges?.length) return String(text ?? '');
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  let out = '';
  let at = 0;
  for (const r of sorted) {
    if (r.start < at) continue;
    out += text.slice(at, r.start) + open + text.slice(r.start, r.end) + close;
    at = r.end;
  }
  return out + text.slice(at);
}

/** Convenience: search a list of strings and get the matching lines back. */
export function searchLines(lines, query, options = {}) {
  const docs = (lines || []).map((text, i) => ({ id: i + 1, text, meta: { line: i + 1 } }));
  return search(buildIndex(docs, options), query, options);
}
