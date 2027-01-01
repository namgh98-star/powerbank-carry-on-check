import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { data, judge } from './judge.mjs';
import pb from './backend.mjs';
import { aiShown, batchForm, batchOf, buildShareUrl, getChecklist, mentionText, page, productNameMentioned, resultScene, slugOf } from './src/view.mjs';

const html = page();

test('첫 HTML에 AI 답변 제품(stats.json 11개 및 제품명 확인 항목), 출처, 빈 값 없음이 들어 있음', () => {
  const eleven = ['EB-P3400', 'EB-U2500', 'A1638', 'A1654', 'BPD022', 'BPD014', 'BPD015', 'BPD010', 'QB310', 'FM11', 'MT-65'];
  for (const id of eleven) {
    assert.ok(aiShown.some((x) => x.id === id), `stats.json 기준 포함 필요: ${id}`);
  }
  for (const p of data.products) {
    const id = p.models[0] ?? p.name;
    const m = pb.getProduct(id)?.stats?.mentions;
    const shouldShow = (typeof m === 'number' && m > 0) || productNameMentioned(p);
    if (shouldShow) assert.ok(html.includes(p.name), p.name);
    else assert.ok(!aiShown.some((x) => x.name === p.name), `실제 답변 미확인 제품은 제외: ${p.name}`);
  }
  assert.ok(html.includes('출처: GenRank.com'));
  assert.ok(html.includes('AI 답변 <b>216</b>개 중 <b>27</b>개가 100Wh 초과 추정 제품 언급, 그중 <b class="danger">13</b>개는 비행기 주의 없음'));
  assert.ok(!html.includes('AI 추천 216개 중'));
  assert.ok(html.includes('집계 기준과 질문별 출처'));
  assert.ok(html.includes('마그네틱 무선'));
  assert.ok(!html.includes('무선(Qi2)'));
  assert.ok(!html.includes('AI가 언급하지 않음'));
  assert.ok(!html.includes('AI가 틀렸다'));
  assert.ok(!/undefined|NaN|null/.test(html));
});

test('등장 횟수는 모델명이 적힌 답변 N개, 0개나 집계 불가는 제품명으로만 언급으로 표시', () => {
  assert.equal(mentionText(pb.getProduct('EB-P3400')), '모델명이 적힌 답변 41개');
  assert.equal(mentionText(pb.getProduct('A1118')), '제품명으로만 언급');
  assert.equal(mentionText({ stats: { mentions: null } }), '제품명으로만 언급');
});

test('대한항공 3개 이상 가방 판정은 1인 2개 초과, 타 항공사는 1인 수량 기준 확인 필요', () => {
  const units = [{ model: 'EB-P3400' }, { model: 'EB-P4520' }, { model: 'A1664' }];
  const ke = pb.checkTrip(units, { airline: '대한항공', route: 'general' });
  assert.equal(ke.verdict, 'no');
  assert.equal(ke.reasons[0][1], '1인 2개 초과');
  const other = pb.checkTrip(units, { airline: '제주항공', route: 'general' });
  assert.equal(other.verdict, 'check');
  assert.equal(other.reasons[0][1], '1인 수량 기준 확인 필요');
});

test('첫 화면과 제품 페이지의 내부 링크는 존재하는 페이지로만 연결됨', () => {
  const validSlugs = new Set(data.products.map(slugOf));
  assert.ok(html.includes('href="?q=A1647"'));
  assert.ok(!html.includes('m/A1647/'));
  const pages = [
    { name: 'home', out: html },
    ...data.products.map((p) => ({ name: slugOf(p), out: page({ initialProduct: p, basePath: '../../' }) })),
  ];
  for (const { name, out } of pages) {
    for (const [, href] of out.matchAll(/href="([^"]+)"/g)) {
      const m = /(?:^|\/)m\/([^/?#]+)\//.exec(href);
      if (m) assert.ok(validSlugs.has(m[1]), `${name}에 없는 페이지 링크: ${href}`);
    }
  }
});

test('내 가방 공유 링크 직렬화 및 복원', () => {
  const q = pb.serializeShare({
    trip: { airline: '대한항공', count: 1, route: 'chinaDomestic' },
    unit: null,
    bag: [{ model: 'EB-P3400', ccc: true }, { model: 'A1664' }],
  });
  const restored = pb.restoreShare(q);
  assert.equal(restored.trip.route, 'chinaDomestic');
  assert.equal(restored.bag.length, 2);
  assert.equal(restored.bag[0].ccc, true);
  assert.equal(restored.bag[1].ccc, undefined);
});

test('검토 표본과 최신 API 측정 구분', () => {
  const { survey } = data.sources.genrank;
  const { questions } = JSON.parse(readFileSync(new URL('./data/genrank-weeks.json', import.meta.url), 'utf8'));
  assert.equal(Object.values(survey.byQuestion).reduce((a,b)=>a+b,0), survey.over100Wh);
  assert.ok(survey.withoutWarning <= survey.over100Wh && survey.over100Wh <= survey.answers);
  for (const q of Object.values(questions)) if (q.weeks.length && q.answers) assert.ok(html.includes(q.weeks.at(-1)));
  assert.ok(html.includes(`AI 답변 <b>${survey.answers}</b>개 중 <b>${survey.over100Wh}</b>개`));
});

test('EB-P3400 등 새로 추가한 인기 모델은 모델명만으로 바로 판정되고 출처가 있음', () => {
  for (const m of ['EB-P3400', 'EB-U2500', 'A1638', 'A1383', 'A1654', 'BPD022', 'BPD014', 'BPD015', 'BPD010', 'BPB011', 'QB310', 'FM11', 'MT-65']) {
    const r = judge({ model: m, airline: '대한항공', count: 1 });
    assert.equal(r.verdict, 'pass', m);
    assert.match(r.product.source, /^https:\/\//, m);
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

test('통과해도 위탁 수하물 금지와 공항 유의사항, 공유 버튼이 있음', () => {
  const trip = { airline: '대한항공', count: 1 };
  const pass = judge({ model: 'EB-P3400', ...trip });
  assert.equal(pass.verdict, 'pass');
  const out = resultScene(pass, { trip });
  assert.match(out, /위탁 수하물\(캐리어\) 절대 불가/);
  assert.match(out, /절연테이프/);
  assert.match(out, /동행자에게 결과 공유/);
  assert.match(out, /\/m\/EB-P3400\//);
});

test('src/index.html에 OG(og:image 포함), canonical 자리와 src/og.png 파일이 있음', () => {
  const indexHtml = readFileSync(new URL('./src/index.html', import.meta.url), 'utf8');
  for (const tag of ['og:title', 'og:description', 'og:url', 'og:image', 'rel="canonical"']) {
    assert.ok(indexHtml.includes(tag), tag);
  }
  assert.ok(existsSync(new URL('./src/og.png', import.meta.url)));
});

test('README에 실제 GenRank API 경로가 적혀 있음', () => {
  const readme = readFileSync(new URL('./README.md', import.meta.url), 'utf8');
  assert.ok(readme.includes('https://www.genrank.com/api/v2/questions/{slug}/results'));
});

test('제품별 slug가 중복 없이 만들어짐', () => {
  const slugs = data.products.map(slugOf);
  assert.equal(new Set(slugs).size, data.products.length);
  for (const s of slugs) assert.match(s, /^[A-Za-z0-9_-]+$/, s);
});

test('공유 주소에 여행 조건과 제조분, 인증번호가 포함됨', () => {
  const p = judge({ model: 'EB-P3400' }).product;
  assert.equal(buildShareUrl({ product: p, trip: { airline: '대한항공', count: 1 } }), 'https://namgh98-star.github.io/powerbank-carry-on-check/m/EB-P3400/');
  const url = buildShareUrl({ product: p, trip: { airline: '제주항공', count: 3, chinaDomestic: true, ccc: false } });
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get('a'), '제주항공');
  assert.equal(parsed.searchParams.get('n'), '3');
  assert.equal(parsed.searchParams.get('cn'), '1');
  assert.equal(parsed.searchParams.get('ccc'), '0');
});

test('3007PD 화면에 판매 페이지 오표기 문구가 분명히 나옴', () => {
  const trip = { airline: '대한항공', count: 1 };
  const out = resultScene(judge({ model: '3007PD', ...trip }), { trip });
  assert.ok(out.includes('판매 페이지에는 아직 &quot;기내반입가능&quot;으로 적혀 있음') || out.includes('판매 페이지에는 아직 "기내반입가능"으로 적혀 있음'));
});

test('EB-U2500은 출처 페이지 정격 용량(4,855mAh)과 일반 표기 참고를 가짐', () => {
  const r = judge({ model: 'EB-U2500', airline: '대한항공', count: 1 });
  assert.equal(r.product.mah, 4855);
  assert.equal(r.verdict, 'pass');
  assert.match(r.product.note, /5,000mAh/);
});

test('제조분이 아니라고 확인하면 조회 대신 항공사 문의를 안내', () => {
  const r = pb.check({ model: 'PB2030MI', inBatch: false }, { airline: '대한항공', count: 1, route: 'general' });
  assert.equal(r.verdict, 'check');
  const keys = (inBatch) => getChecklist(r, { route: 'general', count: 1 }, inBatch).map(([k]) => k);
  assert.ok(keys('no').includes('ask') && !keys('no').includes('batch'));
  assert.ok(keys('').includes('batch'));
});
