import { data, judge, measured, norm } from '../judge.mjs';
import pb from '../backend.mjs';

export const SITE_URL = 'https://namgh98-star.github.io/powerbank-carry-on-check/';

const NAMED_SLUGS = {
  '엑티몬 65W PD 30000mAh': 'actimon-30000',
  'INIU 25600mAh': 'iniu-25600',
};

export const slugOf = (p) => (
  p.models?.[0] ? p.models[0].replace(/[^A-Za-z0-9_-]/g, '-') : (NAMED_SLUGS[p.name] ?? norm(p.name))
);

export const YN = { pass: '예', no: '아니오', check: '확인 필요' };
export const VERDICT_LABEL = { pass: '반입 가능', no: '반입 불가', check: '확인 필요' };
export const ROUTE_LABEL = {
  general: '일반 노선',
  japan: '일본',
  chinaDomestic: '중국 국내선',
  transit: '국제선 환승',
};
export const ROUTE_DESC = {
  general: '대한항공 2027년 기준(100Wh 이하, 최대 2개) 적용',
  japan: '위탁과 선반 보관 금지, 기내 충전 금지 및 라벨 식별 확인',
  chinaDomestic: '중국 내 도시 간 이동과 국내선 환승 시 선명한 CCC 각인 필수',
  transit: '국제선 환승만 해당 시 선택, 출발지와 환승 공항 추가 확인 필요',
};
export const Q_LABEL = { best: '가장 좋은 제품', value: '가성비', magnetic: '마그네틱 무선' };
export const QUICK_CHIPS = [
  { q: 'EB-P3400', label: '삼성 1만 (EB-P3400)' },
  { q: '3007PD', label: '알로 3만 (3007PD)' },
  { q: 'PB2030MI', label: '샤오미 2만 (리콜)' },
  { q: '20000', label: '20,000mAh' },
  { q: '21700', label: '21700' },
];
export const QUICK_IDS = ['EB-P3400', '3007PD', 'PB2030MI', 'A1647'];

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const fmt = (n) => Number(n).toLocaleString('ko-KR');
export const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;

export const safeHost = (url) => {
  try {
    const u = new URL(url);
    if (u.hostname.includes('koreanair.com')) return '대한항공 공식 공지';
    if (u.hostname.includes('ana.co.jp')) return '전일본공수 공식 공지';
    if (u.hostname.includes('jal.co.jp')) return '일본항공 공식 공지';
    if (u.hostname.includes('jejuair.net')) return '제주항공 공식 공지';
    if (u.hostname.includes('airpremia.com')) return '에어프레미아 공식 공지';
    if (u.hostname.includes('caac.gov.cn')) return '중국 민항국 공지';
    if (u.hostname.includes('anker.com')) return '앤커 공식 리콜 조회';
    if (u.hostname.includes('mi.com')) return '샤오미 공식 리콜 조회';
    if (u.hostname.includes('belkin.com')) return '벨킨 공식 리콜 공지';
    if (u.hostname.includes('safetykorea.kr')) return '제품안전정보센터 리콜 조회';
    if (u.hostname.includes('wikitree.co.kr')) return '항공사 리콜 목록 보도';
    return u.hostname;
  } catch {
    return url;
  }
};

const iconPath = {
  plane: 'M21 3 3 10l7 3 3 8 8-18ZM10 13 21 3',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6',
  back: 'M15 5l-7 7 7 7',
  help: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3h.01',
};
export const icon = (n, z = 16) =>
  `<svg aria-hidden="true" width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"><path d="${iconPath[n]}"/></svg>`;

export const mentionText = (card) => {
  const m = card?.stats?.mentions;
  if (typeof m === 'number' && m > 0) return `모델명이 적힌 답변 ${fmt(m)}개`;
  return '제품명으로만 언급';
};

export const productNameMentioned = (p) =>
  Object.values(measured).some((q) => (q?.products?.[p.name] || 0) > 0);

// stats.json(모델명 매칭 답변 > 0) 또는 실제 답변에서 제품명이 확인된 항목만 목록에 남긴다.
export const aiShown = data.products
  .map((p) => {
    const id = p.models[0] ?? p.name;
    const card = pb.getProduct(id);
    const mentions = card?.stats?.mentions;
    const hasModelHit = typeof mentions === 'number' && mentions > 0;
    const hasNameHit = productNameMentioned(p);
    return (hasModelHit || hasNameHit)
      ? { id, name: p.name, slug: slugOf(p), models: p.models, mah: p.mah, wh: p.wh, ai: p.ai || [], mentions }
      : null;
  })
  .filter(Boolean);

export const batchOf = (r) => (r.recalls?.length === 1 && r.recalls[0].batch ? r.recalls[0] : null);

export const batchForm = (recall, inBatch = '') => {
  if (!recall) return '';
  const cur = inBatch === true ? 'yes' : inBatch === false ? 'no' : String(inBatch || '');
  return `<div class="box"><h2>리콜 제조분 확인</h2>`
    + `<p>${esc(recall.batch)}</p>`
    + `<p>배터리 뒷면 또는 바닥면 S/N(시리얼 번호)으로 조회</p>`
    + (recall.checkUrl ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(recall.checkUrl)}">${esc(recall.brand)} 제조번호 조회 ↗</a>` : '')
    + `<div class="seg" role="group" aria-label="제조분 조회 결과">`
    + [['', '모름'], ['yes', '해당됨'], ['no', '해당 없음']]
      .map(([v, lbl]) => `<button data-act="unitBatch" data-val="${v}" aria-pressed="${cur === v}">${lbl}</button>`)
      .join('')
    + `</div></div>`;
};

export function measurementHtml(m = measured) {
  const keys = ['best', 'value', 'magnetic'];
  return keys.map((k) => {
    const q = m?.[k];
    const url = data.sources.genrank[k];
    if (!q || !q.weeks?.length || !q.answers) {
      return `<div>${link(url, `${Q_LABEL[k]} 질문 ↗`)} (측정 자료 없음)</div>`;
    }
    const range = q.weeks.length > 1 ? `${q.weeks[0]} ~ ${q.weeks.at(-1)}` : q.weeks[0];
    return `<div>${link(url, `${Q_LABEL[k]} 질문 ↗`)} (${esc(range)}, 답변 ${fmt(q.answers)}개)</div>`;
  }).join('');
}

export function buildShareUrl({ product = null, trip = {}, inBatch, kc = '', modelLabel = '', mah, wh } = {}) {
  const airline = trip.airline ?? data.airlines[0];
  const count = trip.count ?? 1;
  const route = trip.route ?? (trip.chinaDomestic ? 'chinaDomestic' : 'general');
  const chinaDomestic = route === 'chinaDomestic' || trip.chinaDomestic === true;
  const base = product ? `${SITE_URL}m/${slugOf(product)}/` : SITE_URL;
  const u = new URL(base);
  const p = u.searchParams;
  if (airline !== data.airlines[0]) p.set('a', airline);
  if (count !== 1) p.set('n', String(count));
  if (chinaDomestic) p.set('cn', '1');
  else if (route && route !== 'general') p.set('r', route);
  if (chinaDomestic && trip.ccc !== undefined) p.set('ccc', trip.ccc ? '1' : '0');
  if (inBatch !== undefined && inBatch !== '') p.set('b', inBatch === true || inBatch === 'yes' ? '1' : '0');
  if (kc) p.set('kc', kc);
  if (modelLabel && (!product || !product.models.some((m) => norm(m) === norm(modelLabel)))) p.set('q', modelLabel);
  if (mah !== undefined && mah !== '') p.set('mah', String(mah));
  if (wh !== undefined && wh !== '') p.set('wh', String(wh));
  return u.toString();
}

export function getChecklist(r, trip) {
  const route = trip.route || (trip.chinaDomestic ? 'chinaDomestic' : 'general');
  const items = [];
  if (r.verdict === 'pass') {
    items.push(['insulate', '단자 절연테이프 또는 개별 지퍼백, 파우치 포장']);
    items.push(['carry', '직접 소지 또는 앞좌석 주머니 보관 (머리 위 선반 금지)']);
    items.push(['nocharge', '기내 사용, 휴대폰 충전, 보조배터리 충전 금지']);
    items.push(['label', '용량과 모델명 글자 선명 여부 확인']);
    if (route === 'chinaDomestic') items.push(['ccc', 'CCC(3C) 각인 선명 여부 최종 확인']);
  } else {
    items.push(['nocheck', '위탁 수하물(캐리어) 절대 불가']);
    if ((trip.count ?? 1) > data.rule.maxCount) items.push(['count', '1인당 2개 이하로 수량 조정']);
    if (route === 'chinaDomestic') items.push(['cccfix', 'CCC 선명한 제품 준비 또는 현지 공유 보조배터리 고려']);
    if (r.recalls?.some((x) => x.batch)) items.push(['batch', '배터리 뒷면이나 바닥면 S/N으로 제조분 리콜 조회']);
    if (r.reasons?.some(([v, m]) => v === 'no' && m.includes('100Wh'))) items.push(['swap', '100Wh 이하 제품으로 교체 준비']);
    items.push(['airline', '탑승 항공사 공식 공지 최종 확인']);
  }
  return items;
}

export function renderConditionBar({ trip, bagLen = 0, inBagTab = false }) {
  const air = trip.airline || '그 외 항공사';
  const route = trip.route || (trip.chinaDomestic ? 'chinaDomestic' : 'general');
  const routeTxt = ROUTE_LABEL[route] || '일반 노선';
  const airCls = air === '대한항공' ? '' : 'warn';
  const routeCls = route === 'chinaDomestic' ? 'info' : route === 'transit' ? 'warn' : '';
  const usingBag = inBagTab && bagLen > 0;
  const cnt = usingBag ? bagLen : (trip.count ?? 1);
  const cntCls = cnt > data.rule.maxCount ? 'alert' : '';
  const cntTxt = usingBag ? `가방 ${cnt}개` : `${cnt}개${cnt === 4 ? '+' : ''}`;
  return `<button class="condbar" data-act="openCond" aria-label="탑승 조건 수정">`
    + `<div class="condtext"><span class="condlabel">기준</span>`
    + `<span class="condpill ${airCls}">${esc(air)}</span>`
    + `<span class="condpill ${cntCls}">${cntTxt}</span>`
    + `<span class="condpill ${routeCls}">${esc(routeTxt)}</span>`
    + `</div><span class="condedit">조건 수정</span></button>`;
}

export function renderHeader({ view = 'home', prevTab = 'check', trip, bagLen = 0, tab = 'check', basePath = '' }) {
  const backLbl = prevTab === 'ai' ? 'AI 목록' : prevTab === 'bag' ? '내 가방' : '검색으로';
  const left = view === 'detail'
    ? (basePath
      ? `<a class="backbtn" href="${esc(basePath)}" data-act="back">${icon('back', 18)}처음으로</a>`
      : `<button class="backbtn" data-act="back">${icon('back', 18)}${backLbl}</button>`)
    : `<span class="brand"><span class="logo">${icon('plane', 16)}</span>보조배터리 기내 반입 확인</span>`;
  return `<div class="topbar">`
    + `<div class="brandrow">${left}<span class="asof">${esc(data.asOf)} 기준</span></div>`
    + renderConditionBar({ trip, bagLen, inBagTab: view === 'home' && tab === 'bag' })
    + `</div>`;
}

export function renderCard(card, { bagCount = 0, showMentions = false, basePath = '' } = {}) {
  const r = card.rating;
  const capTxt = [card.mah ? `${fmt(card.mah)}mAh` : '', card.wh ? `${card.wh}Wh` : ''].filter(Boolean).join(' / ') || '용량 미확인';
  const sub = [card.id !== card.name ? card.id : '', capTxt].filter(Boolean).join(' ');
  const firstReason = r.reasons.find(([v]) => v === 'no') || r.reasons.find(([v]) => v === 'check') || r.reasons[0];
  const mTxt = showMentions ? `<span class="mention-pill">${esc(mentionText(card))}</span>` : '<span></span>';
  const prod = data.products.find((p) => (p.models[0] ?? p.name) === card.id);
  const href = prod
    ? `${basePath}m/${slugOf(prod)}/`
    : `${basePath}?q=${encodeURIComponent(card.id)}`;
  const detailBtn = basePath !== null
    ? `<a class="actpill soft" href="${esc(href)}" data-act="openId" data-id="${esc(card.id)}">${r.verdict === 'pass' ? '체크리스트' : '해결 방법'}</a>`
    : `<button class="actpill soft" data-act="openId" data-id="${esc(card.id)}">${r.verdict === 'pass' ? '체크리스트' : '해결 방법'}</button>`;

  return `<div class="pcard">`
    + `<button class="pcard-main" data-act="openId" data-id="${esc(card.id)}">`
    + `<div class="pcard-top"><div style="min-width:0;flex:1">`
    + `<span class="pcard-name">${esc(card.name)}</span>`
    + `<span class="pcard-sub">${esc(sub)}</span>`
    + `</div><span class="badge ${r.verdict}">${VERDICT_LABEL[r.verdict]}</span></div>`
    + (firstReason ? `<span class="pcard-reason">${esc(firstReason[1])}</span>` : '')
    + `</button>`
    + `<div class="pcard-foot">${mTxt}<div class="pcard-actions">`
    + `<button class="actpill ${bagCount ? 'inbag' : ''}" data-act="quickBag" data-id="${esc(card.id)}">${bagCount ? `담김 ${bagCount}` : '가방+'}</button>`
    + detailBtn
    + `</div></div></div>`;
}

export function renderSurveyBox() {
  const s = pb.survey || data.sources.genrank.survey;
  const over = s.over100WhEstimated ?? s.over100Wh;
  return `<section class="fact-box" aria-label="AI 답변 조사 요약">`
    + `<p class="fact-lead">AI 답변 <b>${fmt(s.answers)}</b>개 중 <b>${fmt(over)}</b>개가 100Wh 초과 추정 제품 언급, 그중 <b class="danger">${fmt(s.withoutWarning)}</b>개는 비행기 주의 없음</p>`
    + `<div class="fact-meta">`
    + `<span>${esc(pb.period.credit)} (${esc(s.from)} ~ ${esc(s.through)})</span>`
    + `<button type="button" class="textlink" style="min-height:auto;font-size:11.5px" data-act="setTab" data-val="ai">AI 답변에 나온 제품 보기 →</button>`
    + `</div>`
    + `<details><summary>집계 기준과 질문별 출처</summary><div class="links">`
    + `<span class="sub">지난해 10~12월 답변을 올해 기준으로 다시 확인. 30,000mAh 이상 언급을 100Wh 초과로 추정한 수작업 집계</span>`
    + measurementHtml(measured)
    + `</div></details></section>`;
}

export function renderSearchResults({ q = '', trip, searchLimit = 12, bagCountOf = () => 0, basePath = '' }) {
  const qTrim = String(q).trim();
  if (!qTrim) {
    const quickCards = QUICK_IDS.map((id) => pb.getProduct(id, trip)).filter(Boolean);
    return `<div class="quick-chips">`
      + QUICK_CHIPS.map((c) => `<button type="button" class="qchip" data-act="fillQ" data-q="${esc(c.q)}">${esc(c.label)}</button>`).join('')
      + `</div>`
      + `<div class="sechead"><h2>자주 확인하는 제품</h2><small>눌러서 바로 결과 확인</small></div>`
      + `<div class="plist">${quickCards.map((c) => renderCard(c, { bagCount: bagCountOf(c.lookupModel ?? c.id), basePath })).join('')}</div>`;
  }

  const sRes = pb.search(qTrim, trip);
  const res = sRes.result;
  const numMatch = /^([+-]?[\d.,]+)\s*(mah|wh)?$/i.exec(qTrim);
  const showItems = sRes.items.slice(0, searchLimit);
  const remain = sRes.total - showItems.length;

  let instantSummary = '';
  if (res) {
    const rec = res.reasons[0];
    const cap = res.reasons[1];
    if (numMatch && cap?.[0] === 'pass' && rec?.[0] === 'check') {
      instantSummary = `용량 기준(${cap[1]}) 통과, 모델명 없음으로 리콜 여부 별도 확인 필요`;
    } else {
      instantSummary = (res.reasons.find(([v]) => v === res.verdict) || res.reasons[0] || ['', ''])[1];
    }
  }

  const instantCard = res
    ? `<div class="instant-box tone-${res.verdict}">`
      + `<div class="instant-top"><b id="instantQueryLabel">${esc(qTrim)}</b><span class="badge ${res.verdict}">${VERDICT_LABEL[res.verdict]}</span></div>`
      + `<p class="instant-msg">${esc(instantSummary)}</p>`
      + (res.similarRecall?.model ? `<button class="btn sm" data-act="openId" data-id="${esc(res.similarRecall.model)}">혹시 ${esc(res.similarRecall.model)}인지 확인</button>` : '')
      + `<div style="display:flex;gap:6px;margin-top:8px">`
      + `<button class="btn light sm" style="margin-top:0" data-act="openSearchResult">상세 판정과 체크리스트</button>`
      + (numMatch ? `<button class="btn light sm" style="margin-top:0" data-act="openCapFromQuery">Wh 직접 추가</button>` : '')
      + `</div></div>`
    : '';

  return instantCard
    + `<div class="sechead"><h2>일치하는 제품 ${sRes.total}개</h2><small>${sRes.total ? '실물 선택 시 상세 판정' : '용량 직접 입력 권장'}</small></div>`
    + (showItems.length
      ? `<div class="plist">${showItems.map((c) => renderCard(c, { bagCount: bagCountOf(c.lookupModel ?? c.id), basePath })).join('')}</div>`
        + (remain > 0
          ? `<div style="display:flex;gap:6px;margin-top:10px">`
            + `<button class="btn light sm" style="margin-top:0" data-act="showMore">더 보기 (${remain}개 남음)</button>`
            + `<button class="btn light sm" style="margin-top:0" data-act="showAll">전체 ${sRes.total}개 보기</button>`
            + `</div>`
          : '')
      : `<div class="empty">등록된 목록에 일치하는 모델 없음<button class="btn sm" data-act="openCapFromEmpty" style="margin-top:10px">용량(mAh 또는 Wh) 직접 입력</button></div>`);
}

export function renderCheckTab({ q = '', capOpen = false, capErr = '', trip, searchLimit = 12, bagCountOf = () => 0, basePath = '' }) {
  return `<div class="mode-intro">`
    + `<h1>내 보조배터리 바로 확인</h1>`
    + `<p>모델명이나 용량(예: 20000, 21700) 입력 즉시 위 기준으로 판정</p>`
    + `</div>`
    + `<form id="searchForm" class="searchbox" autocomplete="off">`
    + icon('search', 19)
    + `<input id="q" maxlength="100" enterkeyhint="search" placeholder="모델명, 브랜드 또는 용량(mAh/Wh)" aria-label="모델명 또는 용량 검색" value="${esc(q)}">`
    + `<button id="clearQBtn" type="button" class="iconbtn" data-act="clearQ" aria-label="검색어 지우기" ${q ? '' : 'hidden'}>✕</button>`
    + `</form>`
    + `<div class="helper-row">`
    + `<button type="button" class="textlink" data-act="toggleCap">${capOpen ? '실물 용량 입력 닫기' : '용량(mAh/Wh) 직접 입력'}</button>`
    + `<button type="button" class="textlink" data-act="openLabel">${icon('help', 14)} 라벨 위치 보기</button>`
    + `</div>`
    + (capOpen
      ? `<div class="cappanel"><b style="font-size:13px">실물 라벨 기준 확인</b>`
        + `<p class="sub">mAh와 Wh 중 하나만 입력 가능, 둘 다 있으면 Wh 우선</p>`
        + `<div class="capgrid">`
        + `<label class="field"><input id="capMah" inputmode="numeric" maxlength="15" placeholder="예: 20,000"><span>mAh</span></label>`
        + `<label class="field"><input id="capWh" inputmode="decimal" maxlength="15" placeholder="예: 74"><span>Wh</span></label>`
        + `</div>`
        + `<label class="field full"><input id="capModel" maxlength="100" placeholder="모델명 (리콜 확인용, 선택)"></label>`
        + (capErr ? `<p class="error" role="status">${esc(capErr)}</p>` : '')
        + `<button class="btn sm" data-act="runCap">이 실물 정보로 판정</button></div>`
      : '')
    + `<div id="surveyWrap" ${String(q).trim() ? 'hidden' : ''}>${renderSurveyBox()}</div>`
    + `<div id="searchResults">${renderSearchResults({ q, trip, searchLimit, bagCountOf, basePath })}</div>`;
}

export function renderAiTab({ trip, bagCountOf = () => 0, basePath = '' }) {
  const cards = aiShown
    .map((x) => pb.getProduct(x.id, trip))
    .filter(Boolean);
  return `<div class="mode-intro">`
    + `<h1>AI 답변에 나온 제품</h1>`
    + `<p>${esc(pb.period.credit)} (${esc(pb.period.weeks[0])} ~ ${esc(pb.period.weeks.at(-1))}, 답변 ${fmt(pb.period.answers)}개 기준 판정)</p>`
    + `</div>`
    + (trip.route === 'chinaDomestic'
      ? `<div class="notice">중국 국내선은 실물 CCC 각인 확인 전까지 구매 후보 모두 확인 필요로 표시</div>`
      : '')
    + `<div class="sechead"><h2>목록 ${cards.length}개</h2><button type="button" class="textlink" style="min-height:auto;font-size:12px" data-act="openSources">질문별 원문 ↗</button></div>`
    + `<div class="plist">${cards.map((c) => renderCard(c, { bagCount: bagCountOf(c.lookupModel ?? c.id), showMentions: true, basePath })).join('')}</div>`;
}

export function renderBagTab({ bag = [], trip }) {
  if (!bag.length) {
    return `<div class="mode-intro">`
      + `<h1>내 가방 여러 개 확인</h1>`
      + `<p>함께 들고 탈 실물을 담으면 총개수와 각 실물 상태를 한꺼번에 판정</p>`
      + `</div>`
      + `<div class="empty">아직 담긴 배터리 없음<br>목록에서 <b>가방+</b>를 눌러 2개 이상 연속 담기 가능</div>`
      + `<button class="btn light" data-act="addBagDemo">예시 담기 (삼성 1만 + 앤커 1만)</button>`;
  }
  const bagTrip = { airline: trip.airline, route: trip.route };
  const br = pb.checkTrip(bag.map((u) => ({
    model: u.model,
    mah: u.mah || undefined,
    wh: u.wh || undefined,
    kc: u.kc || undefined,
    ccc: u.ccc === '' ? undefined : u.ccc === 'yes',
    inBatch: u.inBatch === '' ? undefined : u.inBatch === 'yes',
  })), bagTrip);

  const leadTxt = br.verdict === 'pass'
    ? `담긴 실물 ${br.count}개 현재 입력 기준 통과`
    : br.verdict === 'no'
      ? '담긴 실물 중 반입 불가 항목 존재, 아래 목록 확인'
      : '담긴 실물 중 추가 확인 필요 항목 존재, 아래에서 제조분 또는 CCC 확인';

  return `<div class="mode-intro">`
    + `<h1>내 가방 판정 (${br.count}개)</h1>`
    + `<p>개수는 담긴 실물 수로 자동 계산, 각 실물 상태 개별 확인</p>`
    + `</div>`
    + `<div class="verdict-card tone-${br.verdict}">`
    + `<div class="verdict-meta">${esc(trip.airline || '그 외 항공사')} / ${esc(ROUTE_LABEL[trip.route] || '일반 노선')} / 총 ${br.count}개</div>`
    + `<div class="verdict-title">${VERDICT_LABEL[br.verdict]}</div>`
    + (br.reasons.length
      ? `<ul class="verdict-reasons">${br.reasons.map(([, msg]) => `<li>${esc(msg)}</li>`).join('')}</ul>`
      : `<p class="verdict-lead">${leadTxt}</p>`)
    + `</div>`
    + `<div class="sechead"><h2>담긴 배터리 ${br.count}개</h2><button class="textlink" style="min-height:auto" data-act="clearBag">전체 비우기</button></div>`
    + `<div class="plist">`
    + bag.map((u, idx) => {
      const ur = br.results[idx];
      const firstR = ur.reasons.find(([v]) => v === ur.verdict) || ur.reasons[0];
      const hit = ur.recalls.length === 1 ? ur.recalls[0] : null;
      const specTxt = [u.id && u.id !== u.label ? u.id : '', u.spec || (ur.product?.mah ? `${fmt(ur.product.mah)}mAh` : '')].filter(Boolean).join(' ');
      return `<div class="bag-item">`
        + `<div class="bag-head"><div style="min-width:0;flex:1">`
        + `<b style="font-size:14px">${esc(u.label || u.model)}</b>`
        + (specTxt ? `<span class="pcard-sub">${esc(specTxt)}</span>` : '')
        + `<p class="sub" style="margin-top:3px">${esc(firstR ? firstR[1] : '')}</p>`
        + `</div><span class="badge ${ur.verdict}">${VERDICT_LABEL[ur.verdict]}</span></div>`
        + (trip.route === 'chinaDomestic'
          ? `<div class="seg" style="margin-top:0;background:var(--surface-soft)">`
            + [['', 'CCC 모름'], ['yes', '선명함'], ['no', '없음/흐림']]
              .map(([v, lbl]) => `<button data-act="bagCcc" data-idx="${idx}" data-val="${v}" aria-pressed="${(u.ccc || '') === v}">${lbl}</button>`).join('')
            + `</div>`
          : '')
        + (hit?.batch
          ? `<div style="margin-top:2px"><p class="sub" style="font-size:11.5px">리콜 제조분: ${esc(hit.batch)}${hit.checkUrl ? ` ${link(hit.checkUrl, '조회 ↗')}` : ''}</p>`
            + `<div class="seg" style="margin-top:6px;background:var(--surface-soft)">`
            + [['', '제조분 모름'], ['yes', '해당됨'], ['no', '해당 없음']]
              .map(([v, lbl]) => `<button data-act="bagBatch" data-idx="${idx}" data-val="${v}" aria-pressed="${(u.inBatch || '') === v}">${lbl}</button>`).join('')
            + `</div></div>`
          : '')
        + `<div class="bag-actions">`
        + (u.id ? `<button class="bag-mini" data-act="openBagUnit" data-idx="${idx}">상세/체크</button>` : '')
        + `<button class="bag-mini danger" data-act="delBag" data-idx="${idx}">삭제</button>`
        + `</div></div>`;
    }).join('')
    + `</div>`
    + `<button class="btn" data-act="shareBag">가방 판정 링크 공유</button>`
    + `<button class="btn light" data-act="goTabCheck">다른 배터리 추가</button>`;
}

export function resultScene(r, { trip = { airline: data.airlines[0], count: 1, route: 'general' }, modelLabel = '', recall = batchOf(r), unit = {}, checked = {}, copiedMsg = '', basePath = '', bagCountOf = () => 0 } = {}) {
  const route = trip.route || (trip.chinaDomestic ? 'chinaDomestic' : 'general');
  const normTrip = { airline: trip.airline ?? data.airlines[0], count: trip.count ?? 1, route, chinaDomestic: route === 'chinaDomestic', ccc: trip.ccc };
  const product = r.product;
  const prodId = product ? (product.models[0] ?? product.name) : (unit.id || '');
  const card = prodId ? pb.getProduct(prodId, normTrip) : null;
  const displayName = product
    ? `${product.name}${product.models[0] && !product.name.includes(product.models[0]) ? ` (${product.models[0]})` : ''}`
    : (modelLabel || unit.name || unit.model || '용량 직접 입력');
  const badReasons = r.reasons.filter(([v]) => v !== 'pass');
  const whVal = product?.wh ?? (unit.wh ? Number(unit.wh) : null);
  const mahVal = product?.mah ?? (unit.mah ? Number(String(unit.mah).replaceAll(',', '')) : null);
  const gaugeWh = whVal ?? (mahVal ? mahVal * 0.0037 : 0);
  const capStatus = r.reasons[1]?.[0] || r.verdict;
  const shareUrl = buildShareUrl({
    product,
    trip: normTrip,
    inBatch: unit.inBatch,
    kc: unit.kc,
    modelLabel: modelLabel || unit.model,
    mah: unit.mah,
    wh: unit.wh,
  });

  // Official & reason proof links (strictly preserve ankerRecall without safetykorea.kr when Anker recall!)
  const linkSet = new Set();
  if (r.links?.length) {
    for (const u of r.links) linkSet.add(u);
  } else {
    const notice = Object.hasOwn(data.sources.airlineNotices || {}, normTrip.airline) ? data.sources.airlineNotices[normTrip.airline] : null;
    if (notice) linkSet.add(notice);
    for (const [, , key] of r.reasons) if (key && data.sources[key]) linkSet.add(data.sources[key]);
    for (const hit of r.recalls || []) {
      const pKey = hit.proof || 'recall';
      if (data.sources[pKey]) linkSet.add(data.sources[pKey]);
    }
    if (!r.recalls?.some((h) => h.proof === 'ankerRecall')) linkSet.add(data.sources.rule100Wh);
  }

  const showAlts = r.verdict === 'no' || (r.verdict === 'check' && recall && unit.inBatch !== 'no');
  const alts = showAlts && prodId ? pb.alternatives(prodId, normTrip) : [];

  const clItems = getChecklist(r, normTrip);
  const clPrefix = `${prodId || unit.model || 'cap'}|${r.verdict}|${route}|`;
  const doneN = clItems.filter(([k]) => checked[clPrefix + k]).length;
  const pct = Math.round((doneN / clItems.length) * 100);

  return `<div class="verdict-card tone-${r.verdict}">`
    + `<div class="verdict-prod" id="detailNameLabel">${esc(displayName)}</div>`
    + `<div class="verdict-meta">${esc(normTrip.airline)} / ${normTrip.count}개 / ${esc(ROUTE_LABEL[route] || '일반 노선')}</div>`
    + `<h1 class="verdict-title">${VERDICT_LABEL[r.verdict]}</h1>`
    + (badReasons.length
      ? `<ul class="verdict-reasons">${badReasons.map(([, msg]) => `<li>${esc(msg)}</li>`).join('')}</ul>`
      : `<p class="verdict-lead">기내 휴대 가능, 위탁 수하물(캐리어) 절대 불가</p>`)
    + (r.similarRecall?.model ? `<button class="btn sm" data-act="openId" data-id="${esc(r.similarRecall.model)}">혹시 ${esc(r.similarRecall.model)}인지 확인</button>` : '')
    + `</div>`

    + (gaugeWh > 0 && capStatus !== 'check'
      ? `<div class="box white tone-${capStatus}">`
        + `<div class="gauge-top"><span>${capStatus === 'pass' ? '용량 기준 통과' : '용량 기준 초과'}</span><b>${whVal ? '' : '약 '}${whVal ?? Math.round(gaugeWh)}Wh</b></div>`
        + `<div class="gauge"><i style="width:${Math.min(gaugeWh / 1.5, 100)}%"></i></div>`
        + `<div class="scale"><span>0Wh</span><b>${data.rule.maxWh}Wh</b><span>150Wh</span></div></div>`
      : '')

    + (product?.shopSays
      ? `<div class="notice">판매 페이지에는 아직 "${esc(product.shopSays)}"으로 적혀 있음</div>`
      : '')

    + (route === 'chinaDomestic'
      ? `<div class="box"><h2>이 실물의 CCC(3C) 표시 상태</h2>`
        + `<p>현재 실물에만 적용, 구매 후보에 미반영</p>`
        + `<div class="seg">`
        + [['', '모름'], ['yes', '선명함'], ['no', '없음/흐림']]
          .map(([v, lbl]) => `<button data-act="unitCcc" data-val="${v}" aria-pressed="${(unit.ccc || '') === v}">${lbl}</button>`).join('')
        + `</div><button class="textlink" style="margin-top:6px" data-act="openCcc">CCC 마크 모양 확인</button></div>`
      : '')

    + batchForm(recall, unit.inBatch)

    + (r.recalls?.length > 1 || unit.kc
      ? `<div class="box"><h2>KC 안전인증번호 재확인</h2>`
        + `<label class="field full"><input id="unitKc" maxlength="64" placeholder="예: XU101100-24003" value="${esc(unit.kc || '')}"></label>`
        + `<button class="btn light sm" data-act="applyKc">인증번호 적용</button></div>`
      : '')

    + (normTrip.count > data.rule.maxCount
      ? `<div class="box"><h2>수량 조정</h2><p>1인당 최대 ${data.rule.maxCount}개까지 허용</p>`
        + `<button class="btn sm" data-act="setTrip2">2개로 바꿔 다시 확인</button></div>`
      : '')

    + (alts.length
      ? `<div class="box"><h2>현재 조건 통과 대체 제품</h2><p>용량이 가장 가까운 순서로 최대 3개</p>`
        + `<div class="plist" style="margin-top:10px">${alts.map((x) => renderCard(x, { bagCount: bagCountOf(x.lookupModel ?? x.id), showMentions: true, basePath })).join('')}</div></div>`
      : '')

    + `<div class="box"><h2>탑승 준비 체크리스트</h2>`
    + `<div class="cl-head" style="margin-top:2px"><span class="sub">직접 눌러 준비 상태 체크</span><span class="cl-count">완료 ${doneN} / ${clItems.length}</span></div>`
    + `<div class="cl-bar"><i style="width:${pct}%"></i></div>`
    + `<div class="cl-list">`
    + clItems.map(([k, txt]) => {
      const fk = clPrefix + k;
      const ok = Boolean(checked[fk]);
      return `<label class="cl-item ${ok ? 'done' : ''}"><input type="checkbox" data-cl="${esc(fk)}" ${ok ? 'checked' : ''}><span>${esc(txt)}</span></label>`;
    }).join('')
    + `</div></div>`

    + (card?.stats
      ? `<div class="box white"><h2>AI 답변 언급 기록</h2>`
        + `<p>${esc(mentionText(card))} (${esc(pb.period.credit)}, ${esc(pb.period.weeks[0])} ~ ${esc(pb.period.weeks.at(-1))})</p>`
        + `<div class="links" style="margin-top:8px;display:flex;flex-direction:column;gap:5px;font-size:12.5px">`
        + pb.period.questions.map((q) => {
          const cnt = card.stats.byQuestion?.[q.id] || 0;
          return `<div>${link(q.url, `${Q_LABEL[q.id] || q.id} 질문 ↗`)} (${cnt}건)</div>`;
        }).join('')
        + `</div></div>`
      : '')

    + `<details><summary>공식 안내와 출처 링크 (${linkSet.size}개)</summary><div class="links">`
    + [...linkSet].map((u) => link(u, `${safeHost(u)} ↗`)).join('')
    + (product?.source || product?.whSource ? link(product.source || product.whSource, '제품 사양 출처 ↗') : '')
    + (product?.note ? `<span class="sub">${esc(product.note)}</span>` : '')
    + `</div></details>`

    + `<button class="btn" data-act="shareResult" data-url="${esc(shareUrl)}">동행자에게 결과 공유</button>`
    + `<button class="btn light" data-act="addCurrentToBag">내 가방에 담기 (여러 개 판정)</button>`
    + (copiedMsg ? `<p class="sub" role="status" style="text-align:center;margin-top:6px">${esc(copiedMsg)}</p>` : '')
    + `<p class="foot">공유 주소는 누구나 수정 가능, 실물 표기와 항공사 최종 판단 우선. 개인정보와 일련번호 입력 금지. <span style="display:none">${esc(shareUrl)}</span></p>`;
}

export function page({ initialProduct = null, basePath = '' } = {}) {
  const trip = { airline: data.airlines[0], count: 1, route: 'general' };
  if (initialProduct) {
    const modelKey = initialProduct.models[0] ?? initialProduct.name;
    const r = pb.check({ model: modelKey }, trip);
    return renderHeader({ view: 'detail', trip, basePath })
      + `<div class="wrap">${resultScene(r, { trip, modelLabel: modelKey, basePath })}</div>`;
  }
  return renderHeader({ view: 'home', tab: 'check', trip, basePath })
    + `<div class="wrap">`
    + `<div class="mode-tabs" role="tablist" aria-label="메뉴">`
    + `<button role="tab" aria-selected="true" data-act="setTab" data-val="check">내 배터리</button>`
    + `<button role="tab" aria-selected="false" data-act="setTab" data-val="ai">AI 답변에 나온 제품</button>`
    + `<button role="tab" aria-selected="false" data-act="setTab" data-val="bag">내 가방</button>`
    + `</div>`
    + `<section id="panelCheck">${renderCheckTab({ trip, basePath })}</section>`
    + `<section id="panelAi" hidden>${renderAiTab({ trip, basePath })}</section>`
    + `<div class="foot">대한항공 기준 ${link(data.sources.rule100Wh, '공식 공지 ↗')} / ${esc(pb.period.credit)}</div>`
    + `</div>`;
}
