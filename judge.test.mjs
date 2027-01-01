import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, findRecalls, data } from './judge.mjs';

// 알고 있는 정상 제품(EB-P3400)을 기본으로 써서 용량/여행 조건을 따로 검증한다.
const verdict = (input) => judge({ airline: '대한항공', model: 'EB-P3400', ...input }).verdict;
const recalled = (model, kc) => findRecalls(model, kc).map((r) => r.brand);

test('자료: 공식 리콜 21건, 그중 항공사 목록 11건', () => {
  const uids = (list) => new Set(list.map((r) => r.uid)).size;
  assert.equal(uids(data.recalls.filter(r=>/^\d+$/.test(r.uid))), 21);
  assert.equal(uids(data.recalls.filter((r) => r.airlineListed)), 11);
});

test('용량: 정격 초과 우선, 상충하면 확인 필요', () => {
  assert.equal(verdict({ model: 'allo3007PD' }), 'no');
  assert.equal(verdict({ model: '알로코리아 3007PD', wh: 96 }), 'no');
  assert.equal(verdict({ model: 'A110A' }), 'pass');
  assert.equal(verdict({ wh: 100 }), 'check');
  assert.equal(verdict({ wh: 100.1 }), 'no');
  assert.equal(verdict({ mah: 20000 }), 'check');
  assert.equal(verdict({ mah: 30000 }), 'check');
  assert.equal(verdict({ mah: 40000 }), 'no');
});

test('목록 외 모델은 용량이 100Wh 이하여도 확인 필요, 100Wh 초과는 반입 불가', () => {
  const unk = judge({ airline: '대한항공', model: 'MY-UNKNOWN-99', mah: 10000 });
  assert.equal(unk.verdict, 'check');
  assert.equal(unk.reasons[0][1], '용량은 통과, 리콜 여부만 확인');
  assert.equal(unk.reasons[0][2], 'recall');
  assert.equal(judge({ airline: '대한항공', model: 'MY-UNKNOWN-99', wh: 111 }).verdict, 'no');
});

test('리콜 모델 오타: PB2030M1 + 20000mAh는 확인 필요와 PB2030MI 질문', () => {
  const r = judge({ airline: '대한항공', model: 'PB2030M1', mah: 20000 });
  assert.equal(r.verdict, 'check');
  assert.match(r.reasons[0][1], /용량은 통과, 리콜 여부만 확인/);
  assert.match(r.reasons[0][1], /혹시 PB2030MI인가요\?/);
  assert.equal(r.reasons[0][2], 'recall');
  assert.equal(r.similarRecall?.model, 'PB2030MI');
});

test('리콜: 전체 리콜과 일부 제조분 구분', () => {
  assert.equal(verdict({ model: '앤커 A1642', mah: 10000 }), 'no');
  assert.equal(verdict({ model: '샤오미 PB2030MI' }), 'check');
  assert.equal(verdict({ model: 'pb2030mi', inBatch: true }), 'no');
  assert.equal(verdict({ model: 'PB2030MI', inBatch: false }), 'check');
  assert.equal(verdict({ model: '벨킨 BPB002', mah: 20000 }), 'no');
  assert.equal(verdict({ model: '누아트 NAT 10000 BATTERY', mah: 10000, inBatch: true }), 'no');
});

test('리콜: 비슷한 이름은 걸리지 않음', () => {
  for (const m of ['VA-121', 'VA-123', 'VA-110', 'A1664', 'A1695', 'INOTE PB100W', 'BPD006bt', 'BPD008bt'])
    assert.deepEqual(recalled(m), [], m);
  assert.deepEqual(recalled('VA111'), ['보바']);
  assert.deepEqual(recalled('JTS-PB100'), ['두인']);
});

test('리콜: 붙여 쓰거나 색상을 덧붙여도 놓치지 않음', () => {
  for (const m of ['샤오미PB2030MI', 'PB2030MI(화이트)', 'A1642화이트', '앤커/A1642', 'A 1642', 'VA–111', '팬톤 PBP-100, 10000mAh'])
    assert.equal(recalled(m).length, 1, m);
  assert.notEqual(verdict({ model: '샤오미PB2030MI', wh: 74 }), 'pass');
});

test('리콜: 겹치는 모델명은 브랜드나 인증번호로 구분', () => {
  assert.equal(recalled('21700 5000mAh').length, 2);
  assert.equal(verdict({ model: '21700 5000mAh', mah: 5000 }), 'check');
  assert.deepEqual(recalled('머레이 21700 5000mAh'), ['머레이']);
  assert.deepEqual(recalled('21700 5000mAh', 'YU10944-20002'), ['인테코에이티']);
  assert.deepEqual(recalled('', 'XU102541-23004A'), ['이케아']);
});

test('모르는 모델은 용량을 묻고 통과시키지 않음', () => {
  for (const input of [{}, { model: '샤오미' }, { model: '샤오미 20,000mAh' }, { wh: -5 }, { wh: NaN }, { wh: 0 }])
    assert.equal(judge({ airline: '대한항공', ...input }).verdict, 'check');
});

test('모델명이 없으면 용량이 맞아도 통과시키지 않음', () => {
  for (const model of ['', '샤오미', '샤오미 20,000mAh', '앤커 30W 10000mAh'])
    assert.equal(judge({ airline: '대한항공', model, mah: 10000 }).verdict, 'check', model);
  assert.equal(judge({ airline: '대한항공', model: '', wh: 111 }).verdict, 'no');
  assert.equal(verdict({ model: '삼성 EB-P4520' }), 'pass');
});

test('여행 조건: 개수, 항공사, 중국 국내선', () => {
  const ok = { wh: 37 };
  assert.equal(verdict({ ...ok, count: 2 }), 'pass');
  assert.equal(verdict({ ...ok, count: 3 }), 'no');
  assert.equal(verdict({ ...ok, count: 0 }), 'check');
  assert.equal(verdict({ ...ok, airline: '다른 항공사' }), 'check');
  assert.equal(verdict({ ...ok, chinaDomestic: true }), 'check');
  assert.equal(verdict({ ...ok, chinaDomestic: true, ccc: false }), 'no');
  assert.equal(verdict({ ...ok, chinaDomestic: true, ccc: true }), 'pass');
});

test('모델명과 용량을 칸에 나눠 적어도 21700 리콜 제품을 통과시키지 않음', () => {
  assert.equal(verdict({ model: '21700', mah: 5000 }), 'check');
  assert.equal(verdict({ model: '21700', wh: 18.5 }), 'check');
  assert.equal(verdict({ model: '머레이 21700', mah: 5000 }), 'no');
});

test('인증번호: 형식이 맞을 때만 오류를 막고, 목록 외 모델은 확인 필요로 둠', () => {
  assert.equal(judge({ airline: '대한항공', model: '', kc: 'XU123456-23001', mah: 10000 }).verdict, 'check');
  assert.equal(judge({ airline: '대한항공', model: '', kc: 'YU10944-20002', mah: 5000 }).verdict, 'no'); // 인테코에이티 리콜
  for (const kc of ['abc', 'XU12', 'R-C-abc-A1642'])
    assert.equal(judge({ airline: '대한항공', kc, mah: 10000 }).verdict, 'check', kc);
  assert.match(judge({ model: '21700', kc: 'XU123456-23001', mah: 5000 }).reasons[0][1], /리콜 제품과 다름/);
});

test('라벨 숫자를 잘못 적으면 통과시키지 않음', () => {
  assert.equal(verdict({ mah: 30 }), 'check'); // 30.000으로 적은 경우
  assert.equal(verdict({ mah: 40000, wh: 37 }), 'check');
  assert.equal(verdict({ mah: 10000, wh: 37 }), 'pass');
});

test('일부 제조분 리콜은 화면이 물어볼 수 있게 리콜 내용을 돌려줌', () => {
  assert.equal(judge({ model: 'PB2030MI' }).recalls[0].uid, '10021490');
  assert.deepEqual(judge({ model: 'EB-P4520' }).recalls, []);
});
