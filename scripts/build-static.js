#!/usr/bin/env node

/**
 * Builds a static, server-less copy of the site for Cloudflare.
 *
 *   node scripts/build-static.js [basePath]     (default basePath: /estudio/)
 *
 * Output: dist/<basePath>/ with the frontend, images and pre-generated JSON
 * matching the read-only API (api/subjects.json, api/subjects/<id>.json).
 * Source of truth: data/subjects/*.json (the SQLite database is not used).
 */

const fs = require('fs');
const path = require('path');
const { subjectFromJSON } = require('../subjects');

const ROOT = path.join(__dirname, '..');
const SUBJECTS_DIR = path.join(ROOT, 'data', 'subjects');
const DIST = path.join(ROOT, 'dist');

let base = process.argv[2] || '/estudio/';
if (!base.startsWith('/')) base = '/' + base;
if (!base.endsWith('/')) base += '/';
if (!/^\/[a-z0-9_\-/]*$/i.test(base)) {
  console.error(`Ruta base inválida: "${base}"`);
  process.exit(1);
}

const OUT = path.join(DIST, ...base.split('/').filter(Boolean));
const SAFE_ID = /^[a-z0-9_-]+$/;

function writeJSON(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

function normalizeTags(tags) {
  if (Array.isArray(tags)) return tags.map(String);
  if (typeof tags === 'string') return tags.split(',').map(t => t.trim()).filter(Boolean);
  return [];
}

// Same card shape as GET /api/subjects/:id. Card ids come from the JSON "id"
// (stable, so stars saved in the browser survive content updates).
function buildCards(subjectId, rawCards) {
  const seen = new Set();
  return rawCards.map((card, i) => {
    const id = card.id != null && card.id !== '' ? String(card.id) : `n${i + 1}`;
    if (seen.has(id)) throw new Error(`Tarjeta con id duplicado "${id}" en "${subjectId}"`);
    seen.add(id);
    return {
      id,
      subjectId,
      concept: card.concept || card.front || card.question || 'Concepto sin título',
      definition: card.definition || card.back || card.answer || '',
      tags: normalizeTags(card.tags),
      image: card.image || card.backImage || card.frontImage || null,
      imagePosition: card.imagePosition || card.image_position || 'back',
      hint: card.hint || null,
      isStarred: Boolean(card.isStarred || card.is_starred),
      timesReviewed: 0,
      timesCorrect: 0
    };
  });
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  // Frontend (public/data/ is legacy and not shipped)
  fs.cpSync(path.join(ROOT, 'public'), OUT, {
    recursive: true,
    filter: src => path.relative(path.join(ROOT, 'public'), src) !== 'data'
  });

  // Set base path and mark as static build
  const indexPath = path.join(OUT, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');
  if (!html.includes('<base href="/">')) throw new Error('index.html no contiene <base href="/">');
  html = html.replace('<base href="/">', `<base href="${base}">\n  <meta name="static-build" content="1">`);
  fs.writeFileSync(indexPath, html);

  // Images
  const imagesDir = path.join(ROOT, 'data', 'images');
  if (fs.existsSync(imagesDir)) {
    fs.cpSync(imagesDir, path.join(OUT, 'data', 'images'), { recursive: true });
  }

  // Subject data
  const summaries = [];
  const files = fs.readdirSync(SUBJECTS_DIR).filter(f => f.endsWith('.json')).sort();
  const ids = new Set();

  for (const file of files) {
    const fullPath = path.join(SUBJECTS_DIR, file);
    const { subject, cards: rawCards } = subjectFromJSON(JSON.parse(fs.readFileSync(fullPath, 'utf8')), fullPath);
    if (!SAFE_ID.test(subject.id)) throw new Error(`Id de materia inválido "${subject.id}" en ${file} (use a-z, 0-9, - y _)`);
    if (ids.has(subject.id)) throw new Error(`Id de materia duplicado "${subject.id}" en ${file}`);
    ids.add(subject.id);

    const cards = buildCards(subject.id, rawCards);
    const tags = Array.from(new Set(cards.flatMap(c => c.tags)));

    writeJSON(path.join(OUT, 'api', 'subjects', `${subject.id}.json`), {
      success: true,
      subject: { ...subject, cardCount: cards.length, tags, cards }
    });

    summaries.push({
      ...subject,
      cardCount: cards.length,
      hasImages: cards.some(c => c.image),
      lastAccuracy: null,
      tags
    });
    console.log(`  ${subject.id}: ${cards.length} tarjetas`);
  }

  summaries.sort((a, b) => a.title.localeCompare(b.title));
  writeJSON(path.join(OUT, 'api', 'subjects.json'), { success: true, count: summaries.length, subjects: summaries });

  console.log(`✅ Sitio estático generado en ${path.relative(ROOT, OUT)}/ (base ${base})`);
}

try {
  main();
} catch (err) {
  console.error('Error al generar el sitio estático:', err.message);
  process.exit(1);
}
