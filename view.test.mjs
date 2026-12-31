import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data, judge } from './judge.mjs';
import { aiShown, batchForm, batchOf, page, resultScene } from './src/view.mjs';

const html = page();

test('첫 HTML에 AI 추천 제품 전체, 출처, 빈 값 없음이 들어 있음', () => {
  for (const p of data.products) {
    if (p.ai.length > 0) assert.ok(html.includes(p.name), p.name);
    else assert.ok(!aiShown.some((x) => x.name === p.name), `ai 빈 제품은 AI 목록에서 제외: ${p.name}`);
  }
  assert.ok(html.includes('출처: GenRank.com'));
  assert.ok(!/undefined|NaN|null/.test(html));
});

test('화면의 답변 수가 집계 파일과 같음', () => {
  const { survey } = data.sources.genrank;
  const { questions } = JSON.parse(readFileSync(new URL('./data/genrank-weeks.json', import.meta.url), 'utf8'));
  assert.equal(survey.answers, Object.values(questions).reduce((n, q) => n + q.answers, 0));
  for (const q of Object.values(questions)) assert.deepEqual([q.weeks[0], q.weeks.length], [survey.from, survey.weeks]);
  assert.ok(html.includes(`AI 답변 <b>${survey.answers}</b>개 중 <b>${survey.over100Wh}</b>개`));
});

test('EB-P3400 등 새로 추가한 인기 모델은 모델명만으로 바로 판정', () => {
  for (const m of ['EB-P3400', 'EB-U2500', 'A1638', 'A1654', 'BPD022', 'QB310', 'FM11', 'MT-65']) {
    const r = judge({ model: m, airline: '대한항공', count: 1 });
    assert.equal(r.verdict, 'pass', m);
  }
});

test('근거가 있는 판정은 링크가 붙음', () => {
  const trip = { airline: '대한항공', chinaDomestic: true, ccc: false, count: 3 };
  const text = resultScene(judge({ model: '3007PD', ...trip }), { trip });
  for (const key of ['rule100Wh', 'chinaDomestic']) assert.ok(text.includes(data.sources[key]), key);
  assert.ok(resultScene(judge({ model: 'A1642', airline: '대한항공' }), { trip: { airline: '대한항공', count: 1 } }).includes(data.sources.recall));
});

test('제조분 질문은 일부 제조분 리콜 하나로 좁혀졌을 때만 나옴', () => {
  const ask = (model) => batchForm(batchOf(judge({ model })));
  assert.match(ask('PB2030MI'), /제조번호 조회/);
  for (const m of ['A1642', '21700', 'EB-P4520', 'EB-P3400']) assert.equal(ask(m), '', m);
});

test('통과해도 위탁 수하물 금지와 공항 유의사항을 알림', () => {
  const trip = { airline: '대한항공', count: 1 };
  const pass = judge({ model: 'EB-P3400', ...trip });
  assert.equal(pass.verdict, 'pass');
  const out = resultScene(pass, { trip });
  assert.match(out, /위탁 수하물\(캐리어\) 절대 불가/);
  assert.match(out, /절연테이프/);
});

test('src/index.html에 공유 미리보기(OG)와 canonical이 있음', () => {
  const indexHtml = readFileSync(new URL('./src/index.html', import.meta.url), 'utf8');
  for (const tag of ['og:title', 'og:description', 'og:url', 'rel="canonical"']) {
    assert.ok(indexHtml.includes(tag), tag);
  }
});
