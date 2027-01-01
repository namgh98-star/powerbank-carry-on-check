import test from 'node:test';
import assert from 'node:assert/strict';
import { judge, data } from './judge.mjs';
import { buildShareUrl, page } from './src/view.mjs';

const check = (model, opts={}) => judge({airline:'대한항공',model,...opts}).verdict;
test('등록 제품과 충돌한 용량으로 승인 금지',()=>{
  assert.equal(check('알로 3007PD',{mah:20000}),'no');
  for(const opts of [{mah:30000,wh:1},{mah:0},{wh:-1},{mah:NaN},{wh:96}])
    assert.notEqual(check('삼성 EB-P3400',opts),'pass');
  assert.notEqual(check('EB-P3400 40000mAh',{mah:10000}),'pass');
  assert.notEqual(check('EB-P3400 PB2030M1',{mah:10000}),'pass');
});
test('직접 입력한 모델명과 용량을 공유해도 보존',()=>{
  const product=judge({model:'EB-P3400'}).product;
  const q=new URL(buildShareUrl({product,modelLabel:'삼성 EB-P3400',mah:40000,wh:120})).searchParams;
  assert.deepEqual([q.get('q'),q.get('mah'),q.get('wh')],['삼성 EB-P3400','40000','120']);
});
test('중국 국내선 리콜 제품, 해외 제조번호 판정',()=>{
  assert.equal(check('ICN-MP36-10K',{chinaDomestic:true,ccc:true}),'no');
  for(const m of ['A1647','A1652','A1257','A1681','A1689']){
    assert.equal(check(m),'check');
    assert.equal(check(m,{inBatch:true}),'no');
  }
});
test('737과 Prime 분리, 공식 안내',()=>{
  assert.equal(judge({model:'A1289'}).product.mah,24000);
  assert.equal(judge({model:'A1340'}).product.wh,99.54);
  assert.match(data.sources.rule100Wh,/koreanair/);
  assert.match(page({initialProduct:judge({model:"EB-P3400"}).product}),/기내 사용/);
});

import {parseCount, parseCapacity} from './judge.mjs';
import {measurementHtml} from './src/view.mjs';
test('잘못된 개수를 기본 1개로 바꾸지 않음',()=>{
  assert.equal(parseCount(null),1);
  for(const n of ['0','-1','5','2.1','2abc','']) assert.notEqual(check('EB-P3400',{count:parseCount(n)}),'pass');
});
test('숫자 전체 검증과 천 단위 구분',()=>{
  for(const n of ['1e999','0','-4','20000abc','3,0000','12345678901234567890']) assert.ok(Number.isNaN(parseCapacity(n)));
  assert.equal(parseCapacity('20,000'),20000);
  assert.equal(parseCapacity('99.75',true),99.75);
});
test('갱신된 측정 기간과 누락 질문 안내',()=>{
  const html=measurementHtml({best:{weeks:['2027-01-03'],answers:6}});
  assert.match(html,/2027-01-03/);
  assert.match(html,/측정 자료 없음/);
});

import {resultScene, batchOf} from './src/view.mjs';
test('제조번호 선택 상태에 관계없이 앤커 근거 유지',()=>{
 for(const model of ['A1647','A1652','A1257','A1681','A1689']){
  for(const inBatch of [undefined,false,true]){
    const trip={airline:'대한항공',count:1};
    const r=judge({model,inBatch,...trip});
    assert.equal(r.verdict,inBatch===true?'no':'check');
    assert.equal(r.reasons[0][2],'ankerRecall');
    const html=resultScene(r,{trip,modelLabel:model,recall:batchOf(r)});
    assert.ok(html.includes(data.sources.ankerRecall));
    assert.ok(!html.includes('safetykorea.kr'));
  }
 }
});
test('EB-U2500만 정격과 일반 표기 모두 허용',()=>{
 for(const mah of [4855,5000]) {
  assert.equal(check('EB-U2500',{mah}),'pass');
  assert.equal(check('EB-U2500 '+mah.toLocaleString('en-US')+'mAh'),'pass');
 }
 for(const mah of [4856,4999,5001]) assert.equal(check('EB-U2500',{mah}),'check');
 assert.equal(check('EB-P3400',{mah:5000}),'check');
 assert.equal(check('EB-U2500',{mah:5000,wh:101}),'no');
});
test('리콜 범위가 불확실한 모델은 항공사 확인, 확정된 대상은 금지',()=>{
 for(const model of ['PISnet Bottle','HKD-44','ICN-MP36-10K','A1112011']) assert.equal(check(model),'check',model);
 for(const model of ['CREBATHT','BPB002','BPD005']) assert.equal(check(model),'no',model);
});
test('첫 화면과 제품 페이지에 가운뎃점 및 혼용된 종결 표현 없음',()=>{
 for(const initialProduct of [null,...data.products])
   assert.doesNotMatch(page({initialProduct}).replace(/<[^>]*>/g,''),/·|없었어요|하세요|습니다|합니다/);
});
