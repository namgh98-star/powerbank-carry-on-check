import { data, judge, norm } from '../judge.mjs';

const YN = { pass: '예', no: '아니오', check: '확인 필요' };
const VERDICT_TITLE = { pass: '반입 가능', no: '반입 불가', check: '확인 필요' };
const VERDICT_SAY = { pass: '기내에 들고 탈 수 있음', no: '기내에 들고 탈 수 없음', check: '추가 확인 후 판단 가능' };
const ASKED = { best: '가장 좋은 제품 질문', value: '가성비 질문', magnetic: '무선 제품 질문' };
const PROOF = { rule100Wh: '100Wh 기준 보도', recall: '정부 리콜 공표', chinaDomestic: '중국 민항국 공지' };
const RANK = { no: 0, check: 1, pass: 2 };
const survey = data.sources.genrank.survey;
const SCALE = 150, SHORT = 6;
const CHEV_R = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const units = (s) => esc(s).replace(/(\d[\d.]*)(mAh|Wh)/g, (_, n, u) => `<b>${(+n).toLocaleString('ko-KR')}</b>${u}`);
const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
const whOf = (wh, mah) => wh ?? (mah ? mah * 3.7 / 1000 : 0);
const day = (iso) => iso.split('-').map((n, i) => +n + '년월일'[i]).join(' ');

export const items = [
  ...data.products.map((p) => ({ name: p.name, key: p.models[0] ?? p.name, models: p.models, mah: p.mah, wh: p.wh, ai: p.ai })),
  ...data.recalls
    .filter((r) => !data.products.some((p) => p.models.some((m) => r.models.includes(m))))
    .map((r) => ({ name: `${r.brand} ${r.models[0]}`, key: r.models[0], models: r.models, recall: true, ai: [] })),
];

// AI가 추천한 보조배터리 목록은 GenRank 집계(ai)가 있는 제품만 포함한다.
export const aiShown = items
  .filter((x) => !x.recall && x.ai.length > 0)
  .sort((a, b) => whOf(b.wh, b.mah) - whOf(a.wh, a.mah));

export function hitRow(x, trip, hidden = false) {
  const v = judge({ model: x.key, ...trip }).verdict;
  const approxWh = x.recall ? '' : (x.wh ? `${x.wh}Wh` : `약 ${Math.round(whOf(x.wh, x.mah))}Wh`);
  const meta = x.recall
    ? '리콜 대상'
    : esc([x.models[0], `${x.mah.toLocaleString('ko-KR')}mAh`, approxWh].filter(Boolean).join(', '));
  return `<li${hidden ? ' hidden' : ''}><button class="hit" type="button" data-pick="${esc(x.key)}">
    <span class="hit-main"><span class="hit-name">${esc(x.name)}</span><span class="hit-meta">${meta}</span></span>
    <span class="hit-state ${v}">${YN[v]}</span>
  </button></li>`;
}

export function aiListHtml(trip, all = false) {
  return `
    <p class="ai-kicker">AI 답변 <b>${survey.answers}</b>개 중 <b>${survey.over100Wh}</b>개가 100Wh 넘는 제품 언급</p>
    <h2 class="ai-title">AI가 추천한 보조배터리</h2>
    <p class="ai-sub">100Wh 초과 추천 <b>${survey.over100Wh}</b>개, 주의 없음 13개, 누르면 바로 조건 확인</p>
    <ul class="ai-list">${aiShown.map((x, idx) => hitRow(x, trip, !all && idx >= SHORT)).join('')}</ul>
    <button class="more-btn" type="button" data-all>${all ? '접기' : `나머지 ${aiShown.length - SHORT}개 보기`}</button>`;
}

export function footerHtml() {
  return `${esc(data.sources.genrank.credit)}, ${day(data.sources.genrank.week)} 주까지 4주간 AI 6곳의 답변<br>
    답변 ${survey.answers}개는 ${day(survey.from)} 주부터 ${survey.weeks}주간 직접 집계, 30,000mAh 이상을 100Wh 초과로 추정
    <div class="src-links">
      ${link(data.sources.recall, '제품안전정보센터 리콜')}
      ${link(data.sources.airlineList, '항공사 리콜 목록 보도')}
      ${link(data.sources.rule100Wh, '100Wh 기준 보도')}
      <span>자료 확인일 ${day(data.asOf)}</span>
    </div>
    <div class="src-final">최종 결정은 항공사와 보안검색에서 합니다.</div>`;
}

export const batchOf = (r) => (r.recalls.length === 1 && r.recalls[0].batch ? r.recalls[0] : null);

export function batchForm(recall, batch = '') {
  if (!recall) return '';
  return `<div class="cond-card">
    <b>리콜 제조분 해당 여부</b>
    <p>${esc(recall.batch)}</p>
    ${recall.checkUrl ? `<a class="cond-link" href="${esc(recall.checkUrl)}" target="_blank" rel="noopener">${esc(recall.brand)} 제조번호 조회 ↗</a>` : ''}
    <div class="seg seg-3" role="group" aria-label="리콜 제조분 해당 여부">
      ${[['', '모름'], ['yes', '해당'], ['no', '해당 없음']].map(([v, label]) => `<button class="seg-btn" type="button" data-batch="${v}" aria-pressed="${batch === v}">${label}</button>`).join('')}
    </div>
    ${batch === 'no' ? '<div class="cond-note">같은 모델명이라 항공사 기준 확인 전까지 확인 필요로 표시</div>' : ''}
  </div>`;
}

export const facts = (p) => (!p ? '' : `
    ${p.ai.map(([q, n]) => `<div><dt>${link(data.sources.genrank[q], ASKED[q])}의 AI 답변</dt><dd><b>24</b>개 중 <b>${n}</b>개에 나옴</dd></div>`).join('')}
    ${p.shopSays ? `<div><dt>${link(p.whSource, '다나와 상품 정보')}</dt><dd>${esc(p.shopSays)}</dd></div>` : ''}`);

export function tipsOf(r, count = 1) {
  if (r.verdict === 'pass') {
    return {
      heading: '공항 가기 전 유의사항',
      rows: [
        ['단자는 절연테이프로 미리 밀봉', '개별 지퍼백 또는 보호 파우치 보관도 가능'],
        ['직접 소지, 선반 보관 및 충전 금지', '머리 위 선반 불가, 앞좌석 주머니에 보관'],
        ['라벨 용량 선명, 외관 파손 없음 확인', '글씨가 지워지면 현장에서 반입 거절 가능'],
        ['위탁 수하물(캐리어) 절대 불가', '부치는 짐에 넣으면 보안검색에서 짐 재개봉 필요'],
      ],
    };
  }
  if (r.verdict === 'no') {
    const rows = [];
    if (r.recalls.length) rows.push(['출발 전 제조사 리콜 환불 먼저 확인', '공항에서 폐기되면 환불이나 교환이 어려움']);
    if (count > data.rule.maxCount) rows.push(['동행자가 있으면 각자 가방에 나누어 소지', `1인당 ${data.rule.maxCount}개 기준, 한 가방에 몰아넣기 불가`]);
    if (!r.recalls.length && count <= data.rule.maxCount) rows.push(['출발 전이라면 집에 두고 가기', '100Wh 이하(보통 20,000mAh 이하) 제품 준비']);
    rows.push(['이미 공항이라면 보관소 또는 택배 문의', '시간 여유가 없으면 현장에서 폐기될 수 있음']);
    rows.push(['위탁 수하물로도 부칠 수 없음', '캐리어에 넣으면 보안검색에서 짐 재개봉 필요']);
    return { heading: '어떻게 해야 하나요?', rows };
  }
  return {
    heading: '출발 전 확인할 것',
    rows: [
      ['본체 라벨의 정격 Wh와 모델명 재확인', '글씨가 흐리거나 지워지면 현장에서 거절 가능'],
      ['항공사 공식 공지 또는 고객센터 문의', '일부 제조분 리콜과 미등록 항공사는 현장 확인 필요'],
      ['위탁 수하물(캐리어) 절대 불가', '확인 후 들고 타더라도 반드시 직접 소지'],
    ],
  };
}

export function resultScene(r, { modelLabel = '', mah, wh, trip, recall, batch = '', showKc = false, kc = '' } = {}) {
  const open = r.reasons.filter(([v]) => (r.verdict === 'no' ? v === 'no' : v !== 'pass')).sort((a, b) => RANK[a[0]] - RANK[b[0]]);
  const reasonItems = open.length ? open : r.reasons.slice().reverse();
  const reasonHtml = reasonItems
    .map(([, msg, proofKey]) => `<div>${units(msg)}${proofKey ? ` ${link(data.sources[proofKey], `${PROOF[proofKey]} ↗`)}` : ''}</div>`)
    .join('');

  const exactWh = wh ?? (r.product?.wh && !mah ? r.product.wh : undefined);
  const size = whOf(exactWh, mah ?? r.product?.mah);
  const sizeText = size ? `${exactWh ? '' : '약 '}${exactWh ?? Math.round(size)}Wh` : '';
  const widthPct = Math.min(100, (size / SCALE) * 100);
  const capStatus = r.reasons[1][0];

  const modelTitle = r.product
    ? `${r.product.name}${r.product.models[0] && !norm(r.product.name).includes(norm(r.product.models[0])) ? ` (${r.product.models[0]})` : ''}`
    : (modelLabel || '목록 외 모델');
  const tripSummary = `${trip?.airline || '그 외 항공사'}, ${trip?.count ?? 1}개${trip?.chinaDomestic ? ', 중국 국내선' : ''}`;

  const kcHtml = showKc ? `<div class="cond-card">
    <b>안전인증번호(KC) 입력</b>
    <p>같은 모델명의 리콜 제품이 여럿이라 라벨의 인증번호로 구분</p>
    <div class="field"><input id="kc" value="${esc(kc)}" placeholder="예: YU10944-20002" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
  </div>` : '';

  const tips = tipsOf(r, trip?.count ?? 1);
  const factsHtml = facts(r.product);

  return `
    <div class="s3-top-wrap ${r.verdict}">
      <header class="step-top">
        <div class="bar-row">
          <button class="back-btn" type="button" data-go="2"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 18-6-6 6-6"/></svg>조건 수정</button>
          <span class="step-num muted">3 / 3</span>
        </div>
        <div class="prog"><i class="${r.verdict}" style="width:100%"></i></div>
      </header>
      <div class="s3-hero">
        <p class="s3-model">${esc(modelTitle)}</p>
        <h2 class="s3-verdict ${r.verdict}">${VERDICT_TITLE[r.verdict]}</h2>
        <p class="s3-say">${VERDICT_SAY[r.verdict]}</p>
        <div class="s3-reasons">
          <div>${esc(tripSummary)}</div>
          ${reasonHtml}
        </div>
        ${size ? `<div class="gauge">
          <div class="g-head"><span>기내 반입 한도 대비</span><strong class="${capStatus === 'no' ? 'no' : ''}">${sizeText}</strong></div>
          <div class="bar"><i class="${capStatus}" style="width:${widthPct}%"></i></div>
          <div class="scale"><span>0Wh</span><span class="lim">100Wh</span><span>150Wh</span></div>
        </div>` : ''}
      </div>
    </div>
    <div class="s3-body">
      ${kcHtml}
      ${batchForm(recall, batch)}
      <h2>${tips.heading}</h2>
      <ul class="tips">
        ${tips.rows.map(([b, s], idx) => `<li class="tip"><span class="tip-n ${r.verdict}">0${idx + 1}</span><div><b>${b}</b><span>${s}</span></div></li>`).join('')}
      </ul>
      ${factsHtml ? `<dl class="facts">${factsHtml}</dl>` : ''}
      <p class="helper" style="margin-top:14px">최종 결정은 항공사와 보안검색에서 합니다.</p>
    </div>
    <div class="s-foot">
      <button class="cta secondary" type="button" id="restart">다른 보조배터리 확인</button>
    </div>`;
}

export function page() {
  const defaultTrip = { airline: data.airlines[0], count: 1 };
  return `
  <section class="scene" id="scene1" aria-label="1단계 모델명 입력">
    <header class="step-top">
      <div class="bar-row"><span class="brand-txt">보조배터리 기내 반입 확인</span><span class="step-num">1 / 3</span></div>
      <div class="prog"><i style="width:33.3%"></i></div>
    </header>
    <div class="s1-main">
      <h1 class="s-title">가져갈 보조배터리<br>모델명 입력</h1>
      <p class="s-desc">본체 뒷면 라벨의 영문과 숫자 기준 (${day(data.rule.from)})</p>
      <div class="field">
        <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="q" placeholder="예: EB-P3400, 3007PD" aria-label="모델명" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="next">
        <button class="clear-btn" type="button" id="clearQ" aria-label="입력 지우기" hidden>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div id="s1Dynamic">
        <div class="examples">
          <span>예시</span>
          <button class="ex-link" type="button" data-pick="EB-P3400">EB-P3400</button>
          <button class="ex-link" type="button" data-pick="3007PD">3007PD</button>
          <button class="ex-link" type="button" data-pick="PB2030MI">PB2030MI</button>
        </div>
        <button class="alt-btn" type="button" data-cap-on>모델명을 모르면 용량(mAh)으로 확인 ${CHEV_R}</button>
      </div>
    </div>
    <div class="s-foot">
      <button class="cta" type="button" id="toS2" disabled>다음</button>
      <a class="scroll-hint" href="#aiList"><span>AI 추천 ${survey.answers}개 중 <b>${survey.over100Wh}개</b> 100Wh 초과</span><span>목록 보기 ↓</span></a>
    </div>
  </section>

  <section class="scene" id="scene2" aria-label="2단계 비행 조건" hidden>
    <header class="step-top">
      <div class="bar-row">
        <button class="back-btn" type="button" data-go="1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m15 18-6-6 6-6"/></svg>이전</button>
        <span class="step-num">2 / 3</span>
      </div>
      <div class="prog"><i style="width:66.6%"></i></div>
    </header>
    <div class="s2-main">
      <span class="picked-tag" id="pickedTag"></span>
      <h2 class="s-title">비행 조건 확인</h2>
      <p class="s-desc">기본값 그대로면 바로 결과 확인</p>

      <div class="group">
        <label class="lbl" for="airline">항공사</label>
        <div class="select-wrap">
          <select id="airline">${data.airlines.map((a) => `<option>${esc(a)}</option>`).join('')}<option value="">그 외 항공사</option></select>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </div>
        <p class="helper">목록에 없으면 '그 외 항공사' 선택</p>
      </div>

      <div class="group">
        <span class="lbl">가져갈 개수 (1인 기준)</span>
        <div class="seg" id="countSeg" role="group" aria-label="가져갈 개수"></div>
        <p class="helper warn" id="countWarn" hidden>1인 ${data.rule.maxCount}개까지 반입 가능, 동행자가 있으면 각자 가방에 나누어 소지</p>
      </div>

      <div class="toggle-card">
        <label class="toggle-row">
          <span class="toggle-text">
            <b>중국 국내선도 탑승</b>
            <span>CCC 표시 없으면 불가, 국제선 환승도 현장 검사 주의</span>
          </span>
          <span class="sw">
            <input type="checkbox" id="china">
            <span class="sw-track" aria-hidden="true"></span>
          </span>
        </label>
        <div class="ccc-sub" id="cccSub" hidden>
          <span class="lbl">제품에 CCC 인증 표시가 있나요?</span>
          <div class="seg seg-3" id="cccSeg" role="group" aria-label="CCC 인증 표시 여부"></div>
        </div>
      </div>
    </div>
    <div class="s-foot">
      <button class="cta" type="button" id="toS3">결과 확인</button>
    </div>
  </section>

  <section class="scene" id="scene3" aria-label="3단계 판정 결과" hidden></section>

  <div id="belowFold">
    <div class="band"></div>
    <section class="ai-sec" id="aiList" aria-label="AI가 추천한 보조배터리">${aiListHtml(defaultTrip, false)}</section>
    <footer class="src" id="footer">${footerHtml()}</footer>
  </div>`;
}
