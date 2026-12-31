import test from 'node:test';
import assert from 'node:assert/strict';
import { tally } from './collect.mjs';

const answer = (response_text, status = 'ok', entities = []) => ({ model_id: 'ai', status, response_text, entities });

test('답변마다 한 번만 세고, 답이 없는 칸은 뺌', () => {
  const { summary } = tally([
    { week_start: '2026-12-20', responses: [answer('allo3007PD 추천\n3007PD는 대용량'), answer('', 'empty')] },
    { week_start: '2026-12-27', responses: [answer('목록', 'ok', [{ name: '알로코리아 allo3007PD' }]), answer('앤커 A1642, VA-121')] },
  ]);
  assert.deepEqual(summary.weeks, ['2026-12-20', '2026-12-27']);
  assert.equal(summary.answers, 3);
  assert.equal(summary.products['알로코리아 3007PD'], 2);
  assert.deepEqual(summary.recalls, { '앤커 A1642': 1 });
});

test('100Wh를 넘을 수 있는 용량은 사람이 확인할 목록으로 뽑음', () => {
  const lines = ['엑티몬 30,000mAh', '대용량 3만mAh', '26,250mAh 99.75Wh', '정격 111Wh', '20,000mAh 74Wh'];
  const { review } = tally([{ week_start: '2026-12-27', responses: lines.map((l) => answer(l)) }]);
  assert.deepEqual(review.map((r) => r.line), lines.slice(0, 4));
});

test('전지 규격 21700은 리콜 제품으로 세지 않음', () => {
  const { summary } = tally([{ week_start: '2026-12-27', responses: [answer('21700 셀 사용')] }]);
  assert.deepEqual(summary.recalls, {});
});

test('굵은 글씨 표시나 가운뎃점이 붙은 모델명도 세고, 링크 주소 속 모델명은 세지 않음', () => {
  const lines = ['샤오미 **PB2030MI**는 리콜 확인', 'PB2030MI·33W', '[출처](https://example.com/PB2030MI)'];
  const { summary } = tally([{ week_start: '2026-12-27', responses: lines.map((l) => answer(l)) }]);
  assert.deepEqual(summary.recalls, { '샤오미 PB2030MI': 2 });
});
