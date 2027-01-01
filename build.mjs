// 자료, 규칙, 화면을 dist/index.html, 제품별 /m/<모델명>/index.html, og.png, sitemap.xml로 만든다.
// 실행: node build.mjs
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { data, judge, measured } from './judge.mjs';
import { SITE_URL, VERDICT_LABEL, page, slugOf } from './src/view.mjs';

const at = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(at(p), 'utf8');
const stats = JSON.parse(read('data/stats.json'));
const escAttr = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const template = read('src/index.html');
const app = ['judge.mjs', 'share.mjs', 'backend.mjs', 'src/view.mjs', 'src/client.mjs'].map(read).join('\n')
  .replace(/^export const data = .*$/m, () => `const data = ${JSON.stringify(data)};`)
  .replace(/^export const measured = .*$/m, () => `const measured = ${JSON.stringify(measured)};`)
  .replace(/^import stats from '\.\/data\/stats\.json'.*$/m, () => `const stats = ${JSON.stringify(stats)};`)
  .replace(/^export default createBackend\(\[\]\);$/m, () => 'const pb = createBackend([]);')
  .replace(/^export\s*\{[^}]*\};?\s*$/gm, '')
  .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
  .replace(/^export /gm, '')
  .replace(/<\/script/gi, '<\\/script');

function renderHtml({ title, desc, canonical, initialProduct = null, basePath = '' }) {
  const initialSlug = initialProduct ? slugOf(initialProduct) : '';
  return template
    .replace('<!--TITLE-->', () => escAttr(title))
    .replace('<!--DESC-->', () => escAttr(desc))
    .replace('<!--CANONICAL-->', () => escAttr(canonical))
    .replace('<!--OG_TITLE-->', () => escAttr(title))
    .replace('<!--OG_DESC-->', () => escAttr(desc))
    .replace('<!--OG_URL-->', () => escAttr(canonical))
    .replace('<!--INITIAL_SLUG-->', () => escAttr(initialSlug))
    .replace('<!--PAGE-->', () => page({ initialProduct, basePath }))
    .replace('/*APP*/', () => app);
}

rmSync(at('dist/m'), { recursive: true, force: true });
mkdirSync(at('dist'), { recursive: true });
copyFileSync(at('src/og.png'), at('dist/og.png'));

// 첫 화면
writeFileSync(at('dist/index.html'), renderHtml({
  title: '보조배터리 기내 반입 확인',
  desc: '보조배터리 모델명과 비행 조건으로 확인하는 2027년 1월 1일 이후 기내 반입 기준. 100Wh, 리콜, 개수, 항공사, 중국 국내선 조건 포함.',
  canonical: SITE_URL,
}));

// 제품별 페이지 (/m/<slug>/index.html)
const urls = [SITE_URL];
const defaultTrip = { airline: data.airlines[0], count: 1 };
for (const p of data.products) {
  const slug = slugOf(p);
  const modelKey = p.models[0] ?? p.name;
  const r = judge({ model: modelKey, ...defaultTrip });
  const label = p.models[0] && !p.name.includes(p.models[0]) ? `${p.name} (${p.models[0]})` : p.name;
  const canonical = `${SITE_URL}m/${slug}/`;
  const title = `${label} 기내 반입 확인 - ${VERDICT_LABEL[r.verdict]}`;
  const desc = `${label}(${p.mah.toLocaleString('ko-KR')}mAh${p.wh ? `, ${p.wh}Wh` : ''}) 2027년 1월 1일 기준 기내 반입 판정: ${VERDICT_LABEL[r.verdict]}. ${r.reasons.map((x) => x[1]).join(', ')}.`;

  mkdirSync(at(`dist/m/${slug}`), { recursive: true });
  writeFileSync(at(`dist/m/${slug}/index.html`), renderHtml({
    title,
    desc,
    canonical,
    initialProduct: p,
    basePath: '../../',
  }));
  urls.push(canonical);
}

// sitemap.xml
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${escAttr(u)}</loc><lastmod>${data.asOf}</lastmod></url>`).join('\n')}
</urlset>
`;
writeFileSync(at('dist/sitemap.xml'), sitemap);
