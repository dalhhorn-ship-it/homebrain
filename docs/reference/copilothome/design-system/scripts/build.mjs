// Builds tokens.css from tokens.json and standalone preview pages under previews/.
// Run from the repo root or anywhere: node design-system/scripts/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(fs.readFileSync(path.join(ROOT, 'tokens.json'), 'utf8'));
const themes = tokens.color.themes.map((t) => t.id);
const first = themes[0];

// ---- tokens.css ----
const esc = (n) => n.replace(/\./g, '\\.');
const pick = (v, th) => (typeof v === 'string' ? v : v[th] ?? v[first]);
const resolve = (v) => {
  const m = /^\{(.+)\}$/.exec(v);
  return m ? `var(--${esc(m[1])})` : v;
};
function themeVars(th) {
  const out = [];
  for (const t of tokens.color.tokens) out.push(`  --${esc(t.name)}: ${resolve(pick(t.value, th))};`);
  for (const t of tokens.shadow?.tokens ?? []) out.push(`  --${esc(t.name)}: ${pick(t.value, th)};`);
  return out.join('\n');
}
let css = `/* ${tokens.name} — generated from tokens.json by scripts/build.mjs. Do not edit by hand. */\n\n`;
css += `:root, [data-theme="${first}"] {\n${themeVars(first)}\n  color-scheme: dark;\n}\n\n`;
for (const th of themes.slice(1)) css += `[data-theme="${th}"] {\n${themeVars(th)}\n  color-scheme: light;\n}\n\n`;
css += `:root {\n`;
for (const fam of ['spacing', 'radius', 'size', 'breakpoint']) {
  for (const t of tokens[fam]?.tokens ?? []) css += `  --${esc(t.name)}: ${t.value};\n`;
}
for (const [k, v] of Object.entries(tokens.type.families)) css += `  --font-${k}: ${v};\n`;
css += `}\n\n`;
for (const g of tokens.type.groups) {
  for (const s of g.styles) {
    const fam = s.family ?? g.family;
    css += `.${esc(s.name)} { font-family: var(--font-${fam}); font-size: ${s.fontSize}; line-height: ${s.lineHeight}; font-weight: ${s.fontWeight}${s.letterSpacing ? `; letter-spacing: ${s.letterSpacing}` : ''}; }\n`;
  }
}
fs.writeFileSync(path.join(ROOT, 'tokens.css'), css);

// ---- standalone previews ----
const compDir = path.join(ROOT, 'components');
const outDir = path.join(ROOT, 'previews');
fs.mkdirSync(outDir, { recursive: true });
const head = [
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<link rel="stylesheet" href="../tokens.css">',
  '<link rel="stylesheet" href="../components/bundle.css">',
  '<script src="../components/lib/react.production.min.js"></script>',
  '<script src="../components/lib/react-dom.production.min.js"></script>',
  '<script src="../components/bundle.js"></script>',
  '<script>try{var t=new URLSearchParams(location.search).get("theme");if(t)document.documentElement.dataset.theme=t;}catch(e){}</script>',
].join('\n');

const cards = [];
for (const name of fs.readdirSync(compDir).sort()) {
  const file = path.join(compDir, name, 'preview.html');
  if (!fs.existsSync(file)) continue;
  const src = fs.readFileSync(file, 'utf8');
  const marker = src.split('\n')[0];
  const attr = (k) => (new RegExp(`${k}=(?:"([^"]*)"|(\\d+))`).exec(marker) || [])
    .slice(1).find((x) => x != null);
  cards.push({ name, group: attr('group') ?? (name === 'Cover' ? 'Overview' : 'Other'), height: +(attr('height') ?? 200), width: +(attr('width') ?? 960) });
  const html = src
    .replace(/^<!--[^\n]*-->\n/, '')
    .replace(/<html( lang="en")?>/, `<html lang="en" data-theme="${first}">`)
    .replace('<head>', `<head>\n${head}`);
  fs.writeFileSync(path.join(outDir, `${name}.html`), html);
}

const order = ['Overview', 'Layouts', 'Foundations', 'Actions', 'Status', 'Family', 'Navigation', 'Lists', 'Schedule', 'Forms', 'Copilot', 'Other'];
cards.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.name.localeCompare(b.name));
const sections = [];
for (const g of order) {
  const list = cards.filter((c) => c.group === g);
  if (!list.length) continue;
  sections.push(`<h2>${g}</h2>\n` + list.map((c) => `<figure style="--w:${c.width}px;--h:${c.height}px">
  <figcaption><a href="${c.name}.html">${c.name}</a><span>${c.width} × ${c.height}</span></figcaption>
  <div class="frame"><iframe title="${c.name}" data-src="${c.name}.html" src="${c.name}.html" width="${c.width}" height="${c.height}" loading="lazy"></iframe></div>
</figure>`).join('\n'));
}
const index = `<!doctype html>
<html lang="en" data-theme="${first}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${tokens.name} Design System</title>
<link rel="stylesheet" href="../tokens.css">
<link rel="stylesheet" href="../components/bundle.css">
<style>
  body { padding: var(--space-8) max(16px, 4vw); }
  header { display: flex; align-items: center; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-6); }
  h1 { margin: 0; font-size: 28px; line-height: 34px; font-weight: 600; letter-spacing: -0.02em; flex: 1; }
  h2 { font-size: 11px; line-height: 16px; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-muted); font-weight: 500; margin: var(--space-8) 0 var(--space-3); }
  figure { margin: 0 0 var(--space-6); }
  figcaption { display: flex; gap: var(--space-3); align-items: baseline; margin-bottom: var(--space-2); font-size: 13px; }
  figcaption a { color: var(--ink); font-weight: 600; text-decoration: none; }
  figcaption a:hover { color: var(--beacon); }
  figcaption span { font-family: var(--font-mono); font-size: 12px; color: var(--ink-muted); }
  .frame { max-width: 100%; overflow-x: auto; border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--bg); }
  iframe { display: block; border: 0; max-width: none; }
</style>
</head>
<body>
<header>
  <h1>${tokens.name}</h1>
  <div class="cp-seg" role="group" aria-label="Theme">
    ${themes.map((t, i) => `<button type="button" class="cp-seg__opt" data-theme-btn="${t}" aria-pressed="${i === 0}">${tokens.color.themes[i].name}</button>`).join('\n    ')}
  </div>
</header>
${sections.join('\n')}
<script>
  document.querySelectorAll('[data-theme-btn]').forEach(function (b) {
    b.addEventListener('click', function () {
      var t = b.dataset.themeBtn;
      document.documentElement.dataset.theme = t;
      document.querySelectorAll('[data-theme-btn]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      document.querySelectorAll('iframe').forEach(function (f) { f.src = f.dataset.src + '?theme=' + t; });
    });
  });
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(outDir, 'index.html'), index);
console.log(`tokens.css + ${cards.length} previews + index.html`);
