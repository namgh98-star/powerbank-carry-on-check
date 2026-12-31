import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { data, judge } from './judge.mjs';
import { batchForm, batchOf, page, result } from './src/view.mjs';

const html = page();

test('첫 HTML에 판정과 제품 전체, 출처가 들어 있음', () => {
  assert.match(html, /class="verdict no">반입 불가/);
  for (const p of data.products) assert.ok(html.includes(p.name), p.name);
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

test('근거가 있는 판정은 링크가 붙음', () => {
  const trip = { airline: '대한항공', chinaDomestic: true, ccc: false, count: 3 };
  const text = result(judge({ model: '3007PD', ...trip }));
  for (const key of ['rule100Wh', 'chinaDomestic']) assert.ok(text.includes(data.sources[key]), key);
  assert.ok(result(judge({ model: 'A1642', airline: '대한항공' })).includes(data.sources.recall));
});

test('제조분 질문은 일부 제조분 리콜 하나로 좁혀졌을 때만 나옴', () => {
  const ask = (model) => batchForm(batchOf(judge({ model })));
  assert.match(ask('PB2030MI'), /제조번호 조회/);
  for (const m of ['A1642', '21700', 'EB-P4520']) assert.equal(ask(m), '', m);
});

test('통과해도 위탁 수하물 금지를 알림', () => {
  const pass = judge({ model: 'EB-P4520', airline: '대한항공' });
  assert.equal(pass.verdict, 'pass');
  assert.match(result(pass), /위탁 수하물로는 부칠 수 없음/);
});
