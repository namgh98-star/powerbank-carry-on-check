import { readFileSync } from 'node:fs';

export const data = JSON.parse(readFileSync(new URL('./data/batteries.json', import.meta.url), 'utf8'));

export const measured = JSON.parse(readFileSync(new URL('./data/genrank-weeks.json', import.meta.url), 'utf8')).questions;
export const norm = (s) => String(s ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
// 인증번호 끝의 A는 자료마다 붙기도 빠지기도 해서 떼고 비교한다.
const normKc = (s) => norm(s).replace(/A$/, '');
const positive = (n) => (Number.isFinite(n) && n > 0 ? n : null);

// 띄어쓰기, 괄호, 쉼표와 한글/영문 경계로 나눈 연속 조각이 모델명과 완전히 같을 때만 일치로 본다. VA-121이 VA-111에 걸리면 안 된다.
export function phrases(text) {
  const words = String(text ?? '').split(/[\s(),/]+|(?<=[가-힣])(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=[가-힣])/).filter(Boolean);
  const out = new Set();
  for (let i = 0; i < words.length; i++)
    for (let j = i + 1; j <= words.length; j++) out.add(norm(words.slice(i, j).join('')));
  return out;
}

function editDistance(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const temp = dp[i];
      dp[i] = Math.min(dp[i] + 1, dp[i - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return dp[a.length];
}

// 리콜 모델명과 한 글자만 다른 오타(예: PB2030M1 -> PB2030MI)를 찾는다.
export function findSimilarRecall(model) {
  const candidates = [...phrases(model)].filter((x) => x.length >= 4);
  if (!candidates.length) return null;
  for (const r of data.recalls) {
    for (const m of r.models) {
      const target = norm(m);
      if (target.length < 4 || target === '21700') continue;
      if (candidates.some((c) => c !== target && editDistance(c, target) === 1)) {
        return { model: m, brand: r.brand };
      }
    }
  }
  return null;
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

function capacityFor(product, model, wh, mah) {
  if (product?.wh > data.rule.maxWh) return judgeCapacity(product.wh, product.mah);
  if (wh > data.rule.maxWh || (mah > 31250 && !wh)) return judgeCapacity(wh, mah);
  const conflict = ['check', '등록 정보와 입력값 불일치, 모델명과 정격 Wh 재확인 필요'];
  if ((wh !== undefined && !positive(wh)) || (mah !== undefined && !positive(mah))) return conflict;
  const matchesMah = value => value === product?.mah || value === product?.typicalMah;
  if (product && mah && !matchesMah(mah)) return conflict;
  if (product?.wh && wh && wh !== product.wh) return conflict;
  const cells = mah ?? product?.mah;
  if (wh && cells && (wh * 1000 < cells * 3.2 || wh * 1000 > cells * 4)) return conflict;
  if (product) {
    const typed = phrases(model);
    if (data.products.some(p => p !== product && [p.name,...p.models].some(m=>typed.has(norm(m))))) return conflict;
    const rest = String(model).replace(/([\d,.]+)\s*(mah|wh|w)\b/gi, ' ');
    const allowed = new Set([...product.models,product.name].flatMap(m=>[...phrases(m)]));
    if (rest.split(/[\s(),/]+/).some(w=>/\d/.test(w) && !allowed.has(norm(w)) &&
        !product.models.some(m=>norm(w.replace(/[가-힣]/g,''))===norm(m))) &&
        !allowed.has(norm(model))) return conflict;
    for (const [,value,unit] of String(model).matchAll(/([\d,.]+)\s*(mah|wh)\b/gi)) {
      const input = Number(value.replaceAll(',',''));
      if (unit.toLowerCase() === 'mah' ? !matchesMah(input) : input !== (wh ?? product.wh)) return conflict;
    }
    if (!product.models.length || !(product.source || product.whSource)) return ['check','모델명 또는 사양 출처 미확인. 라벨과 항공사 확인 필요'];
  }
  return judgeCapacity(wh ?? product?.wh, cells);
}

export function parseCapacity(value, decimal = false) {
  const s = String(value ?? '').trim();
  if (!s) return undefined;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(s) || (!decimal && s.includes('.'))) return NaN;
  const number = Number(s.replaceAll(',',''));
  return number > 0 && number <= Number.MAX_SAFE_INTEGER ? number : NaN;
}

export function parseCount(value) {
  if (value == null) return 1;
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(+value) ? +value : 0;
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

// 용량, 출력 표기(20,000mAh, 45W)를 뺀 나머지에 숫자가 있어야 모델명으로 본다.
const hasModel = (text) => /\d/.test(String(text ?? '').replace(/(?<![A-Za-z\d-])[\d.,]+\s*(mah|wh|w)(?![A-Za-z\d])/gi, ''));

// 안전인증번호 형식(예: XU123456-23001A). 전파 인증번호(R-C-...)로는 리콜을 찾을 수 없다.
const isKc = (kc) => /^[A-Z]{2}\d{8,13}[A-Z]?$/.test(norm(kc));

function judgeRecall(hits, inBatch, identified, kc, knownProduct, capStatus, similarRecall, chinaDomestic) {
  if (!hits.length) {
    if (knownProduct) return ['pass', '리콜 목록에 없음'];
    if (!identified) return ['check', '모델명이 없어 리콜 여부 확인 못 함', 'recall'];
    const typo = similarRecall ? `, 혹시 ${similarRecall.model}인가요?` : '';
    if (capStatus === 'pass') return ['check', `용량은 통과, 리콜 여부만 확인${typo}`, 'recall'];
    return ['check', `목록에 없는 모델, 리콜 여부 확인 필요${typo}`, 'recall'];
  }
  if (hits.length > 1)
    return ['check', kc ? '모델명은 같지만 인증번호가 리콜 제품과 다름, 항공사 확인 필요' : '같은 모델명의 리콜 제품이 여럿, 인증번호 확인 필요', 'recall'];
  const [r] = hits;
  const proof = r.proof || 'recall';
  if (r.batch && inBatch === false) return ['check', '리콜 제조분 해당 없음, 같은 모델의 운송 조건은 항공사 확인 필요', proof];
  if (r.batch && inBatch !== true) return ['check', '일부 제조분 리콜, 제조번호 확인 필요', proof];
  const uncertain = r.scopeUnknown || !(r.airlineListed || r.scopeConfirmed || inBatch === true && r.batch);
  if (uncertain && !chinaDomestic)
    return ['check', '리콜 공지와 모델명 일치, 사용 중지 후 제조사와 항공사에 대상 여부 확인 필요', proof];
  return ['no', chinaDomestic && uncertain
    ? '중국 국내선 리콜 공지 모델, 대상 여부 확인 전 반입 금지'
    : '리콜 대상, 사용 중지 및 기내 반입과 위탁 금지', proof];
}

/**
 * 등록 정격과 입력을 함께 검증하며 충돌하는 정보로는 승인하지 않는다.
 * reasons의 셋째 값은 근거 링크 이름(data.sources의 열쇠, 근거가 없으면 생략).
 * inBatch: 리콜 제조분이면 true, 아니면 false, 모르면 생략. ccc도 같다.
 */
export function judge({ model, kc, wh, mah, count = 1, inBatch, airline, chinaDomestic = false, ccc } = {}) {
  if (String(model ?? '').length > 100 || String(kc ?? '').length > 64)
    return { verdict:'check', reasons:[['check','모델명 또는 인증번호 길이 초과'],['check','라벨 재확인 필요']], product:null, recalls:[], similarRecall:null };
  const product = findProduct(model);
  const recalls = findRecalls(model, kc);
  const capReason = capacityFor(product, model, wh, mah);
  const similarRecall = !product && !recalls.length ? findSimilarRecall(model) : null;
  const reasons = [
    judgeRecall(recalls, inBatch, hasModel(model) || isKc(kc), isKc(kc), Boolean(product), capReason[0], similarRecall, chinaDomestic),
    capReason,
  ];
  if (kc && !isKc(kc)) reasons.push(['check', '안전인증번호 형식 확인 필요, 예: XU123456-23001']);
  if (!Number.isInteger(count) || count < 1) reasons.push(['check', '개수 확인 필요']);
  else if (count > data.rule.maxCount) reasons.push(['no', `1인 ${data.rule.maxCount}개까지 반입 가능`, 'rule100Wh']);
  if (!data.airlines.includes(airline)) reasons.push(['check', '항공사 기준 확인 필요']);
  if (chinaDomestic && ccc !== true)
    reasons.push(ccc === false ? ['no', '중국 국내선, CCC 표시가 없거나 불분명함', 'chinaDomestic'] : ['check', '중국 국내선, CCC 인증 표시 확인 필요', 'chinaDomestic']);

  const verdict = ['no', 'check', 'pass'].find((v) => reasons.some(([x]) => x === v));
  return { verdict, reasons, product, recalls, similarRecall };
}
