import { readFileSync } from 'node:fs';

export const data = JSON.parse(readFileSync(new URL('./data/batteries.json', import.meta.url), 'utf8'));

export const norm = (s) => String(s ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
// 인증번호 끝의 A는 자료마다 붙기도 빠지기도 해서 떼고 비교한다.
const normKc = (s) => norm(s).replace(/A$/, '');
const positive = (n) => (Number.isFinite(n) && n > 0 ? n : null);

// 띄어쓰기·괄호·쉼표와 한글/영문 경계로 나눈 연속 조각이 모델명과 완전히 같을 때만 일치로 본다. VA-121이 VA-111에 걸리면 안 된다.
export function phrases(text) {
  const words = String(text ?? '').split(/[\s(),/]+|(?<=[가-힣])(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=[가-힣])/).filter(Boolean);
  const out = new Set();
  for (let i = 0; i < words.length; i++)
    for (let j = i + 1; j <= words.length; j++) out.add(norm(words.slice(i, j).join('')));
  return out;
}

export function findRecalls(model, kc) {
  if (kc) {
    const hits = data.recalls.filter((r) => r.kc.some((k) => normKc(k) === normKc(kc)));
    if (hits.length) return hits;
  }
  const typed = phrases(model);
  const hits = data.recalls.filter((r) => r.models.some((m) => typed.has(norm(m))));
  const sameBrand = hits.filter((r) => typed.has(norm(r.brand)));
  return sameBrand.length ? sameBrand : hits;
}

export function findProduct(model) {
  const typed = phrases(model);
  return data.products.find((p) => [p.name, ...p.models].some((m) => typed.has(norm(m)))) ?? null;
}

function judgeCapacity(wh, mah) {
  const { maxWh } = data.rule;
  if (wh > maxWh) return ['no', `${wh}Wh, ${maxWh}Wh 초과`, 'rule100Wh'];
  if (wh) return mah > 31250 ? ['check', '용량과 정격이 서로 맞지 않음, 라벨 재확인 필요'] : ['pass', `${wh}Wh, ${maxWh}Wh 이하`];
  if (!mah) return ['check', '라벨의 Wh 또는 mAh 확인 필요'];
  if (mah < 1000) return ['check', '용량을 mAh 단위로 입력 필요'];
  // 전지 전압이 3.2~4.0V로 달라서 25,000~31,250mAh 구간은 mAh만으로 판정할 수 없다.
  if (mah <= 25000) return ['pass', `${mah}mAh, ${maxWh}Wh 이하`];
  if (mah > 31250) return ['no', `${mah}mAh, ${maxWh}Wh 초과`, 'rule100Wh'];
  return ['check', `${mah}mAh, 라벨의 Wh 확인 필요`, 'rule100Wh'];
}

// 용량·출력 표기(20,000mAh, 45W)를 뺀 나머지에 숫자가 있어야 모델명으로 본다.
const hasModel = (text) => /\d/.test(String(text ?? '').replace(/(?<![A-Za-z\d-])[\d.,]+\s*(mah|wh|w)(?![A-Za-z\d])/gi, ''));

// 안전인증번호 형식(예: XU123456-23001A). 전파 인증번호(R-C-...)로는 리콜을 찾을 수 없다.
const isKc = (kc) => /^[A-Z]{2}\d{8,13}[A-Z]?$/.test(norm(kc));

function judgeRecall(hits, inBatch, identified, kc) {
  if (!hits.length)
    return identified ? ['pass', '리콜 목록에 없음'] : ['check', '모델명이 없어 리콜 여부 확인 못 함'];
  if (hits.length > 1)
    return ['check', kc ? '모델명은 같지만 인증번호가 리콜 제품과 다름, 항공사 확인 필요' : '같은 모델명의 리콜 제품이 여럿, 인증번호 확인 필요', 'recall'];
  const [r] = hits;
  if (r.batch && inBatch === false) return ['check', '리콜 대상 제조분 아님, 같은 모델이라 항공사 확인 필요', 'recall'];
  if (r.batch && inBatch !== true) return ['check', '일부 제조분만 리콜, 제조분 확인 필요', 'recall'];
  return r.airlineListed
    ? ['no', '리콜 대상, 항공사 운송 금지 목록 포함', 'recall']
    : ['check', '리콜 대상, 사용 중지 후 항공사 확인 필요', 'recall'];
}

/**
 * wh·mah는 사용자가 라벨에서 읽은 값이고, 제품 자료보다 우선한다.
 * reasons의 셋째 값은 근거 링크 이름(data.sources의 열쇠, 근거가 없으면 생략).
 * inBatch: 리콜 제조분이면 true, 아니면 false, 모르면 생략. ccc도 같다.
 */
export function judge({ model, kc, wh, mah, count = 1, inBatch, airline, chinaDomestic = false, ccc } = {}) {
  const product = findProduct(model);
  const labelled = positive(wh) || positive(mah);
  const recalls = findRecalls(model, kc);
  const reasons = [
    judgeRecall(recalls, inBatch, hasModel(model) || isKc(kc), isKc(kc)),
    judgeCapacity(positive(wh) ?? (labelled ? null : product?.wh), positive(mah) ?? product?.mah),
  ];
  if (kc && !isKc(kc)) reasons.push(['check', '안전인증번호 형식 확인 필요, 예: XU123456-23001']);
  if (!Number.isInteger(count) || count < 1) reasons.push(['check', '개수 확인 필요']);
  else if (count > data.rule.maxCount) reasons.push(['no', `1인 ${data.rule.maxCount}개까지 반입 가능`, 'rule100Wh']);
  if (!data.airlines.includes(airline)) reasons.push(['check', '항공사 기준 확인 필요']);
  if (chinaDomestic && ccc !== true)
    reasons.push(ccc === false ? ['no', '중국 국내선, CCC 인증 표시 없음', 'chinaDomestic'] : ['check', '중국 국내선, CCC 인증 표시 확인 필요', 'chinaDomestic']);

  const verdict = ['no', 'check', 'pass'].find((v) => reasons.some(([x]) => x === v));
  return { verdict, reasons, product, recalls };
}
