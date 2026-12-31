// 자료, 규칙, 화면을 dist/index.html 한 장으로 합친다. 실행: node build.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { page } from './src/view.mjs';

const at = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(at(p), 'utf8');
const app = ['judge.mjs', 'src/view.mjs', 'src/client.mjs'].map(read).join('\n')
  .replace(/^export const data = .*$/m, () => `const data = ${JSON.stringify(JSON.parse(read('data/batteries.json')))};`)
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '')
  .replace(/<\/script/gi, '<\\/script');

mkdirSync(at('dist'), { recursive: true });
writeFileSync(at('dist/index.html'), read('src/index.html')
  .replace('<!--PAGE-->', () => page())
  .replace('/*APP*/', () => app));
