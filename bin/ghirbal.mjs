#!/usr/bin/env node
// غربال — command line
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { normalizeArabic, tokens, similarity, editDistance } from '../src/normalize.mjs';
import { buildIndex, search, highlight } from '../src/search.mjs';

const TEXT_EXT = new Set(['.txt', '.md', '.markdown', '.html', '.htm', '.csv', '.json', '.srt', '.tsv', '.text']);

const HELP = `غربال · ghirbal — Arabic text normalization and search

Usage:
  ghirbal normalize <text>             print the normalized form
  ghirbal tokens <text>                print the normalized words
  ghirbal similar <a> <b>              similarity 0..1 after normalization
  ghirbal search <query> <path...>     search text files or folders, line by line

Options for search:
  --limit <n>    max results (default 10)
  --exact        exact words only, no typo tolerance
  --json         machine readable output

Examples:
  ghirbal normalize "إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ"
  ghirbal search "انما الاعمال" ./content
`;

const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const rest = argv.filter((a) => !a.startsWith('--'));
const cmd = rest[0];

function argAfter(name, fallback) {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}

if (!cmd || cmd === 'help' || cmd === '-h') {
  console.log(HELP);
  process.exit(cmd ? 0 : 2);
}

if (cmd === 'normalize') {
  const text = rest.slice(1).join(' ');
  if (!text) {
    console.error('ghirbal normalize needs text');
    process.exit(2);
  }
  console.log(normalizeArabic(text));
  process.exit(0);
}

if (cmd === 'tokens') {
  const text = rest.slice(1).join(' ');
  if (!text) {
    console.error('ghirbal tokens needs text');
    process.exit(2);
  }
  console.log(tokens(text).join(' '));
  process.exit(0);
}

if (cmd === 'similar') {
  const [, a, b] = rest;
  if (!a || !b) {
    console.error('ghirbal similar needs two strings');
    process.exit(2);
  }
  const score = similarity(a, b);
  if (flags.has('--json')) console.log(JSON.stringify({ a, b, score, distance: editDistance(a, b) }));
  else console.log(`${score.toFixed(3)}  (edit distance ${editDistance(a, b)})`);
  process.exit(0);
}

if (cmd !== 'search') {
  console.log(HELP);
  process.exit(2);
}

const query = rest[1];
const paths = rest.slice(2);
if (!query || !paths.length) {
  console.error('ghirbal search needs a query and at least one file or folder');
  process.exit(2);
}

function walk(p, acc = []) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const name of readdirSync(p)) {
      if (name === 'node_modules' || name.startsWith('.')) continue;
      walk(join(p, name), acc);
    }
  } else if (TEXT_EXT.has(extname(p).toLowerCase())) {
    acc.push(p);
  }
  return acc;
}

const docs = [];
for (const target of paths) {
  for (const file of walk(target)) {
    const base = statSync(target).isDirectory() ? target : undefined;
    const label = base ? relative(base, file) : file;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((text, i) => {
      if (text.trim()) docs.push({ text, meta: { path: label, line: i + 1 } });
    });
  }
}

if (!docs.length) {
  console.error('no text files found');
  process.exit(2);
}

const index = buildIndex(docs);
const results = search(index, query, {
  limit: Number(argAfter('--limit', 10)),
  fuzzy: !flags.has('--exact'),
});

if (flags.has('--json')) {
  console.log(JSON.stringify({ query, scanned: docs.length, results }, null, 2));
} else if (!results.length) {
  console.log(`no match for "${query}" in ${docs.length} lines`);
} else {
  for (const r of results) {
    console.log(`${r.meta.path}:${r.meta.line}  ${highlight(r.snippet, r.ranges)}`);
  }
}

process.exit(results.length ? 0 : 1);
