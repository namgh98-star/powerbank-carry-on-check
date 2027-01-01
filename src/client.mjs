import { data, parseCount } from '../judge.mjs';
import pb from '../backend.mjs';
import {
  Q_LABEL,
  ROUTE_DESC,
  ROUTE_LABEL,
  SITE_URL,
  buildShareUrl,
  esc,
  fmt,
  link,
  renderAiTab,
  renderBagTab,
  renderCheckTab,
  renderHeader,
  renderSearchResults,
  resultScene,
  slugOf,
} from './view.mjs';

const app = document.getElementById('app');
const modal = document.getElementById('modal');
const toastRoot = document.getElementById('toastRoot');

const initialSlug = app?.dataset?.initialSlug || '';
const basePath = initialSlug ? '../../' : '';

const state = {
  tab: 'check', // 'check' | 'ai' | 'bag'
  view: 'home', // 'home' | 'detail'
  prevTab: 'check',
  trip: { airline: data.airlines[0], count: 1, route: 'general' },
  q: '',
  searchLimit: 12,
  capOpen: false,
  capMah: '',
  capWh: '',
  capModel: '',
  capErr: '',
  unit: null, // { id, name, model, mah, wh, kc, ccc, inBatch }
  bag: [],
  lastBagSnapshot: null,
  checked: {},
  copiedMsg: '',
  toast: null,
};

let toastTimer = null;
let isComposing = false;

const tripArg = () => ({ airline: state.trip.airline, count: state.trip.count, route: state.trip.route });
const bagCountOf = (modelKey) => state.bag.filter((u) => u.model === modelKey).length;

function flagToStr(v) {
  if (v === true) return 'yes';
  if (v === false) return 'no';
  return '';
}

const bagToShare = (trip = tripArg()) => pb.serializeShare({
  trip,
  unit: null,
  bag: state.bag.map((u) => ({
    model: u.model,
    mah: u.mah,
    wh: u.wh,
    kc: u.kc,
    ccc: u.ccc === '' ? undefined : u.ccc === 'yes',
    inBatch: u.inBatch === '' ? undefined : u.inBatch === 'yes',
  })),
});

const bagFromShare = (bag) => bag.map((u) => {
  const card = u.model ? pb.getProduct(u.model, tripArg()) : null;
  const mah = card?.mah || Number(String(u.mah || '').replaceAll(',', ''));
  const wh = card?.wh || Number(u.wh || 0);
  return {
    id: card?.id || '',
    label: card?.name || u.model || '용량 직접 입력',
    spec: [mah ? `${fmt(mah)}mAh` : '', wh ? `${wh}Wh` : ''].filter(Boolean).join(' / '),
    model: u.model,
    mah: u.mah,
    wh: u.wh,
    kc: u.kc,
    ccc: flagToStr(u.ccc),
    inBatch: flagToStr(u.inBatch),
  };
});

// 남이 보낸 가방 링크를 열었을 때 내가 저장한 가방을 덮어쓰지 않는다.
const isSharedBag = new URLSearchParams(location.search).has('pb2');
const BAG_KEY = 'powerbank-bag';

// 저장이 막힌 브라우저에서는 저장 없이 그대로 동작한다.
function saveBag() {
  if (isSharedBag) return;
  try {
    if (state.bag.length) localStorage.setItem(BAG_KEY, bagToShare({ airline: data.airlines[0], count: 1, route: 'general' })); // shortcut: 공유 형식의 최대 12개까지만 저장, 더 필요하면 별도 형식
    else localStorage.removeItem(BAG_KEY);
  } catch {}
}

function loadBag() {
  if (isSharedBag) return;
  try {
    const saved = localStorage.getItem(BAG_KEY);
    if (saved) state.bag = bagFromShare(pb.restoreShare(saved).bag);
  } catch {}
}

function hydrateFromUrl() {
  const qs = location.search;
  if (qs && new URLSearchParams(qs).has('pb2')) {
    try {
      const restored = pb.restoreShare(qs);
      state.trip = { ...restored.trip };
      state.bag = bagFromShare(restored.bag);
      if (restored.unit) {
        const card = restored.unit.model ? pb.getProduct(restored.unit.model, tripArg()) : null;
        state.unit = {
          id: card?.id || '',
          name: card?.name || restored.unit.model || '용량 직접 입력',
          model: restored.unit.model,
          mah: restored.unit.mah,
          wh: restored.unit.wh,
          kc: restored.unit.kc,
          ccc: flagToStr(restored.unit.ccc),
          inBatch: flagToStr(restored.unit.inBatch),
        };
        state.view = 'detail';
      } else if (state.bag.length) {
        state.tab = 'bag';
        state.view = 'home';
      }
      return;
    } catch {
      // 잘못된 pb2 링크는 기본 상태로 안전 복귀
    }
  }

  const p = new URLSearchParams(qs);
  if (p.has('a')) state.trip.airline = p.get('a') || '';
  if (p.has('n')) state.trip.count = parseCount(p.get('n'));
  if (p.get('cn') === '1') state.trip.route = 'chinaDomestic';
  else if (p.has('r') && ['general', 'japan', 'chinaDomestic', 'transit'].includes(p.get('r'))) state.trip.route = p.get('r');

  const cccParam = p.get('ccc') === '1' ? 'yes' : p.get('ccc') === '0' ? 'no' : '';
  const batchParam = p.get('b') === '1' ? 'yes' : p.get('b') === '0' ? 'no' : '';
  const kcParam = p.get('kc') || '';
  const qParam = p.get('q') || '';
  const mahParam = p.get('mah') || '';
  const whParam = p.get('wh') || '';

  if (initialSlug) {
    const prod = data.products.find((x) => slugOf(x) === initialSlug);
    if (prod) {
      const id = prod.models[0] ?? prod.name;
      state.unit = {
        id,
        name: prod.name,
        model: qParam || id,
        mah: mahParam,
        wh: whParam,
        kc: kcParam,
        ccc: cccParam,
        inBatch: batchParam,
      };
      state.view = 'detail';
      return;
    }
  }

  if (qParam || mahParam || whParam) {
    const card = qParam ? pb.getProduct(qParam, tripArg()) : null;
    state.unit = {
      id: card?.id || '',
      name: card?.name || qParam || '용량 직접 입력',
      model: qParam,
      mah: mahParam,
      wh: whParam,
      kc: kcParam,
      ccc: cccParam,
      inBatch: batchParam,
    };
    state.view = 'detail';
  }
}

function showToast(msg, actionLabel = '', actionAct = '') {
  clearTimeout(toastTimer);
  state.toast = { msg, actionLabel, actionAct };
  renderToast();
  toastTimer = setTimeout(() => { state.toast = null; renderToast(); }, 4000);
}

function renderToast() {
  if (!toastRoot) return;
  if (!state.toast || modal?.open) {
    toastRoot.innerHTML = '';
    return;
  }
  toastRoot.innerHTML =
    `<div class="toast" role="status"><span>${esc(state.toast.msg)}</span>`
    + (state.toast.actionLabel ? `<button class="toast-act" data-act="${esc(state.toast.actionAct)}">${esc(state.toast.actionLabel)}</button>` : '')
    + `</div>`;
}

function hydrateInstantLabel() {
  const lbl = document.getElementById('instantQueryLabel');
  if (!lbl) return;
  const qTrim = state.q.trim();
  const numMatch = /^(\d[\d,]*)$/.exec(qTrim);
  if (numMatch) {
    const n = Number(numMatch[1].replaceAll(',', ''));
    lbl.textContent = `${fmt(n)}mAh (약 ${Math.round(n * 0.0037)}Wh 추정)`;
  } else {
    lbl.textContent = qTrim;
  }
}

function updateSearchResultsOnly() {
  const root = document.getElementById('searchResults');
  if (!root) return;
  const sw = document.getElementById('surveyWrap');
  if (sw) sw.hidden = Boolean(state.q.trim());
  root.innerHTML = renderSearchResults({
    q: state.q,
    trip: tripArg(),
    searchLimit: state.searchLimit,
    bagCountOf,
    basePath,
  });
  const clr = document.getElementById('clearQBtn');
  if (clr) clr.hidden = !state.q;
  hydrateInstantLabel();
}

function renderDetailView() {
  const u = state.unit;
  const t = tripArg();
  const r = pb.check({
    model: u.model,
    mah: u.mah || undefined,
    wh: u.wh || undefined,
    kc: u.kc || undefined,
    ccc: u.ccc === '' ? undefined : u.ccc === 'yes',
    inBatch: u.inBatch === '' ? undefined : u.inBatch === 'yes',
  }, t);
  const fullTrip = { ...t, chinaDomestic: t.route === 'chinaDomestic', ccc: u.ccc === '' ? undefined : u.ccc === 'yes' };
  return resultScene(r, {
    trip: fullTrip,
    modelLabel: u.model,
    unit: u,
    checked: state.checked,
    copiedMsg: state.copiedMsg,
    basePath,
    bagCountOf,
  });
}

function render() {
  if (!app) return;
  saveBag();
  const t = tripArg();
  const body = state.view === 'detail'
    ? renderDetailView()
    : `<div class="mode-tabs" role="tablist" aria-label="메뉴">`
      + `<button role="tab" aria-selected="${state.tab === 'check'}" data-act="setTab" data-val="check">내 배터리</button>`
      + `<button role="tab" aria-selected="${state.tab === 'ai'}" data-act="setTab" data-val="ai">AI 답변에 나온 제품</button>`
      + `<button role="tab" aria-selected="${state.tab === 'bag'}" data-act="setTab" data-val="bag">내 가방${state.bag.length ? `<span class="tab-count">${state.bag.length}</span>` : ''}</button>`
      + `</div>`
      + (state.tab === 'check'
        ? renderCheckTab({ q: state.q, capOpen: state.capOpen, capErr: state.capErr, trip: t, searchLimit: state.searchLimit, bagCountOf, basePath })
        : state.tab === 'ai'
          ? renderAiTab({ trip: t, bagCountOf, basePath })
          : renderBagTab({ bag: state.bag, trip: t }))
      + `<div class="foot">대한항공 기준 ${link(data.sources.rule100Wh, '공식 공지 ↗')} / ${esc(pb.period.credit)}</div>`;

  app.innerHTML = renderHeader({
    view: state.view,
    prevTab: state.prevTab,
    trip: t,
    bagLen: state.bag.length,
    tab: state.tab,
    basePath,
  }) + `<div class="wrap">${body}</div>`;

  renderToast();

  const qInp = document.getElementById('q');
  if (qInp) qInp.value = state.q;
  hydrateInstantLabel();
  const capM = document.getElementById('capMah');
  if (capM) capM.value = state.capMah;
  const capW = document.getElementById('capWh');
  if (capW) capW.value = state.capWh;
  const capMod = document.getElementById('capModel');
  if (capMod) capMod.value = state.capModel;
  const kcInp = document.getElementById('unitKc');
  if (kcInp && state.unit) kcInp.value = state.unit.kc || '';
  const detailLbl = document.getElementById('detailNameLabel');
  if (detailLbl && state.unit) {
    const capTxt = [state.unit.mah ? `${fmt(String(state.unit.mah).replaceAll(',', ''))}mAh` : '', state.unit.wh ? `${state.unit.wh}Wh` : ''].filter(Boolean).join(' / ');
    detailLbl.textContent = (state.unit.name || state.unit.model || '용량 직접 입력') + (capTxt ? ` (${capTxt})` : '');
  }

  const form = document.getElementById('searchForm');
  if (form) {
    form.onsubmit = (e) => {
      e.preventDefault();
      const qTrim = state.q.trim();
      if (!qTrim) return;
      const sRes = pb.search(qTrim, tripArg());
      openFromInput(sRes.unit, sRes.exactId);
    };
  }
}

function openProductCard(card, preset = {}) {
  state.prevTab = state.tab;
  state.unit = {
    id: card.id,
    name: card.name,
    model: card.lookupModel ?? card.id,
    mah: preset.mah || '',
    wh: preset.wh || '',
    kc: preset.kc || '',
    ccc: preset.ccc || '',
    inBatch: preset.inBatch || '',
  };
  state.copiedMsg = '';
  state.view = 'detail';
  history.pushState({ view: 'detail' }, '');
  render();
  scrollTo(0, 0);
}

// backend-v2 README rule #1: exactId가 있을 때만 pb.getProduct(exactId, trip)로 연결, 1건 일치 자동 선택 금지
function openFromInput(unitObj = {}, exactId = null) {
  state.prevTab = state.tab;
  const card = exactId ? pb.getProduct(exactId, tripArg()) : null;
  state.unit = {
    id: card?.id || '',
    name: card?.name || unitObj.model || '용량 직접 입력',
    model: card ? (card.lookupModel ?? card.id) : (unitObj.model || ''),
    mah: unitObj.mah || '',
    wh: unitObj.wh || '',
    kc: '',
    ccc: '',
    inBatch: '',
  };
  state.copiedMsg = '';
  state.view = 'detail';
  history.pushState({ view: 'detail' }, '');
  render();
  scrollTo(0, 0);
}

function validateManualCap() {
  const m = state.capMah.trim().replaceAll(',', '');
  const w = state.capWh.trim().replaceAll(',', '');
  if (!m && !w) return 'mAh 또는 Wh 중 하나 이상 입력 필요';
  if (m && (!/^\d+$/.test(m) || Number(m) <= 0)) return 'mAh는 0보다 큰 정수로 입력 필요';
  if (w && (!/^\d+(\.\d+)?$/.test(w) || Number(w) <= 0)) return 'Wh는 0보다 큰 숫자로 입력 필요';
  return '';
}

function openModalWith(html) {
  if (!modal) return;
  modal.innerHTML = html;
  if (!modal.open) modal.showModal();
  renderToast();
}

function closeModalSafe() {
  if (modal?.open) modal.close();
  renderToast();
}

function openCondModal() {
  const bagActive = state.view === 'home' && state.tab === 'bag' && state.bag.length > 0;
  openModalWith(
    `<div class="dhead"><h2>탑승 조건 수정</h2><button class="dclose" data-act="closeModal" aria-label="닫기">×</button></div>`
    + `<div class="sheet-group"><h3>노선 구분</h3>`
    + `<div class="seg" style="background:var(--surface-soft);flex-wrap:wrap">`
    + Object.entries(ROUTE_LABEL)
      .map(([v, lbl]) => `<button data-trip="route" data-val="${v}" aria-pressed="${state.trip.route === v}" style="flex:1 1 44%">${lbl}</button>`).join('')
    + `</div><p class="sub" style="margin-top:6px">${esc(ROUTE_DESC[state.trip.route])}</p></div>`
    + (!bagActive
      ? `<div class="sheet-group"><h3>1인 개수 (단일 판정용)</h3><p class="sub">실물 여러 개 개별 확인은 내 가방 탭 이용</p>`
        + `<div class="seg" style="background:var(--surface-soft)">`
        + [[1, '1개'], [2, '2개'], [3, '3개'], [4, '4개+']]
          .map(([v, lbl]) => `<button data-trip="count" data-val="${v}" aria-pressed="${state.trip.count === v}">${lbl}</button>`).join('')
        + `</div></div>`
      : `<div class="notice" style="margin-top:12px">내 가방 탭에서는 담긴 실물 수(${state.bag.length}개)로 자동 계산</div>`)
    + `<div class="sheet-group"><label class="title" for="tripAir">탑승 항공사</label>`
    + `<select id="tripAir">${[...pb.airlines, ''].map((x) => `<option value="${esc(x)}" ${x === state.trip.airline ? 'selected' : ''}>${esc(x || '그 외 항공사')}</option>`).join('')}</select>`
    + `<p class="sub" style="margin-top:6px">대한항공 외 항공사는 최신 규정 추가 확인 필요</p></div>`
    + `<button class="btn" style="margin-top:16px" data-act="closeModal">적용 완료</button>`,
  );
  const sel = document.getElementById('tripAir');
  if (sel) sel.onchange = (e) => { state.trip.airline = e.target.value; render(); };
}

function openCccModal() {
  openModalWith(
    `<div class="dhead"><h2>CCC(3C) 표시 모양</h2><button class="dclose" data-act="closeModal" aria-label="닫기">×</button></div>`
    + `<div class="ccc-grid">`
    + `<div class="ccc-card ok"><svg viewBox="0 0 84 44" width="74" height="36" aria-hidden="true"><ellipse cx="42" cy="22" rx="37" ry="18" fill="none" stroke="currentColor" stroke-width="2.5"/><text x="42" y="28" text-anchor="middle" font-size="18" font-weight="700" letter-spacing="1" fill="currentColor">CCC</text></svg><b>CCC (필수)</b><small>타원 안 3C</small></div>`
    + `<div class="ccc-card"><svg viewBox="0 0 56 44" width="50" height="36" aria-hidden="true"><text x="28" y="29" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor">KC</text></svg><b>KC (불인정)</b><small>한국 인증</small></div>`
    + `<div class="ccc-card"><svg viewBox="0 0 56 44" width="50" height="36" aria-hidden="true"><text x="28" y="29" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor">CE</text></svg><b>CE (불인정)</b><small>유럽 인증</small></div>`
    + `</div><p class="sub">흐리거나 지워진 마크도 중국 국내선 보안검색에서 반입 불가</p>`
    + `<p class="sub" style="margin-top:8px">${link(data.sources.chinaDomestic, '중국 민항국 공식 공지 ↗')}</p>`,
  );
}

function openLabelModal() {
  openModalWith(
    `<div class="dhead"><h2>뒷면 라벨에서 찾기</h2><button class="dclose" data-act="closeModal" aria-label="닫기">×</button></div>`
    + `<svg viewBox="0 0 320 190" role="img" aria-label="Model 옆 EB-P3400과 Capacity 옆 용량 예시" width="100%"><rect x="10" y="14" width="300" height="162" rx="20" fill="#e9edf5"/><rect x="10" y="10" width="300" height="162" rx="20" fill="#f5f7fc"/><text x="28" y="42" font-size="12" fill="#485472" font-weight="700">POWER BANK</text><rect x="26" y="54" width="268" height="34" rx="8" stroke="#4053ed" fill="#e8ecff"/><text x="38" y="77" font-size="15" fill="#243fcb" font-weight="700">Model : EB-P3400</text><text x="38" y="114" font-size="14" fill="#202124">Capacity : 10,000mAh / 37Wh</text><text x="38" y="144" font-size="12.5" fill="#616e83">Output : 25W</text></svg>`
    + `<p class="sub" style="margin-top:8px">W는 출력, Wh가 기내 반입 기준</p>`
    + `<button class="btn sm" data-act="openId" data-id="EB-P3400">삼성 1만 (EB-P3400) 예시 보기</button>`,
  );
}

function openSourcesModal() {
  openModalWith(
    `<div class="dhead"><h2>GenRank 질문별 원문</h2><button class="dclose" data-act="closeModal" aria-label="닫기">×</button></div>`
    + `<p class="sub">${esc(pb.period.credit)}<br>${esc(pb.period.weeks[0])} ~ ${esc(pb.period.weeks.at(-1))} (답변 ${fmt(pb.period.answers)}개)</p>`
    + `<div class="box" style="margin-top:10px">`
    + pb.period.questions.map((q) => `<p style="margin:6px 0">${link(q.url, `${Q_LABEL[q.id] || q.id} 질문 원문 ↗`)}</p>`).join('')
    + `</div><p class="sub" style="margin-top:10px">동일 답변에서 같은 제품은 1회 집계, 부정적 언급 포함</p>`,
  );
}

if (modal) {
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModalSafe(); });
  modal.addEventListener('close', () => renderToast());
}

document.addEventListener('click', (e) => {
  const tripBtn = e.target.closest('[data-trip]');
  if (tripBtn) {
    const k = tripBtn.dataset.trip;
    state.trip[k] = k === 'count' ? Number(tripBtn.dataset.val) : tripBtn.dataset.val;
    openCondModal();
    render();
    return;
  }

  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (el.tagName === 'A' && (act === 'openId' || act === 'back')) e.preventDefault();

  if (act === 'closeModal') { closeModalSafe(); return; }
  if (act === 'openCond') { openCondModal(); return; }
  if (act === 'openCcc') { openCccModal(); return; }
  if (act === 'openLabel') { openLabelModal(); return; }
  if (act === 'openSources') { openSourcesModal(); return; }
  if (act === 'setTab') { state.tab = el.dataset.val; state.view = 'home'; render(); scrollTo(0, 0); return; }
  if (act === 'goTabBag') { state.tab = 'bag'; state.view = 'home'; state.toast = null; render(); scrollTo(0, 0); return; }
  if (act === 'goTabCheck') { state.tab = 'check'; state.view = 'home'; render(); scrollTo(0, 0); return; }
  if (act === 'back') { state.view = 'home'; state.tab = state.prevTab; render(); scrollTo(0, 0); return; }
  if (act === 'fillQ') {
    state.q = el.dataset.q;
    state.searchLimit = 12;
    const inp = document.getElementById('q');
    if (inp) inp.value = state.q;
    updateSearchResultsOnly();
    return;
  }
  if (act === 'clearQ') {
    state.q = '';
    state.searchLimit = 12;
    const inp = document.getElementById('q');
    if (inp) { inp.value = ''; inp.focus(); }
    updateSearchResultsOnly();
    return;
  }
  if (act === 'showMore') { state.searchLimit += 20; updateSearchResultsOnly(); return; }
  if (act === 'showAll') { state.searchLimit = 9999; updateSearchResultsOnly(); return; }
  if (act === 'toggleCap') { state.capOpen = !state.capOpen; state.capErr = ''; render(); return; }
  if (act === 'openCapFromQuery') { state.capOpen = true; state.capMah = state.q.replace(/[^0-9]/g, ''); state.capErr = ''; render(); return; }
  if (act === 'openCapFromEmpty') { state.capOpen = true; state.capModel = state.q.trim(); state.capErr = ''; render(); return; }
  if (act === 'runCap') {
    const err = validateManualCap();
    if (err) { state.capErr = err; render(); return; }
    state.capErr = '';
    const m = state.capModel.trim();
    const sRes = m ? pb.search(m, tripArg()) : { exactId: null };
    openFromInput({ model: m, mah: state.capMah.trim(), wh: state.capWh.trim() }, sRes.exactId);
    return;
  }
  if (act === 'openSearchResult') {
    const sRes = pb.search(state.q.trim(), tripArg());
    openFromInput(sRes.unit, sRes.exactId);
    return;
  }
  if (act === 'openId') {
    closeModalSafe();
    const id = el.dataset.id;
    const card = pb.getProduct(id, tripArg());
    if (card) openProductCard(card);
    else openFromInput({ model: id }, null);
    return;
  }
  if (act === 'openBagUnit') {
    const u = state.bag[Number(el.dataset.idx)];
    if (!u) return;
    const card = u.id ? pb.getProduct(u.id, tripArg()) : null;
    if (card) openProductCard(card, { mah: u.mah, wh: u.wh, kc: u.kc, ccc: u.ccc, inBatch: u.inBatch });
    return;
  }
  if (act === 'quickBag') {
    const card = pb.getProduct(el.dataset.id, tripArg());
    if (card) {
      const spec = [card.mah ? `${fmt(card.mah)}mAh` : '', card.wh ? `${card.wh}Wh` : ''].filter(Boolean).join(' / ');
      state.bag.push({ id: card.id, label: card.name, spec, model: card.lookupModel ?? card.id, mah: '', wh: '', kc: '', ccc: '', inBatch: '' });
      render();
      showToast(`${card.name} 담김 (총 ${state.bag.length}개)`, '가방 보기', 'goTabBag');
    }
    return;
  }
  if (act === 'addCurrentToBag' && state.unit) {
    const spec = [state.unit.mah ? `${fmt(String(state.unit.mah).replaceAll(',', ''))}mAh` : '', state.unit.wh ? `${state.unit.wh}Wh` : ''].filter(Boolean).join(' / ');
    state.bag.push({
      id: state.unit.id || '',
      label: state.unit.name || state.unit.model,
      spec,
      model: state.unit.model,
      mah: state.unit.mah || '',
      wh: state.unit.wh || '',
      kc: state.unit.kc || '',
      ccc: state.unit.ccc || '',
      inBatch: state.unit.inBatch || '',
    });
    render();
    showToast(`가방에 담김 (총 ${state.bag.length}개)`, '가방 보기', 'goTabBag');
    return;
  }
  if (act === 'addBagDemo') {
    state.bag.push(
      { id: 'EB-P3400', label: '삼성 10000mAh 25W', spec: '10,000mAh / 37Wh', model: 'EB-P3400', mah: '', wh: '', kc: '', ccc: '', inBatch: '' },
      { id: 'A1664', label: '앤커 맥고 10000mAh 30W', spec: '10,000mAh', model: 'A1664', mah: '', wh: '', kc: '', ccc: '', inBatch: '' },
    );
    render();
    return;
  }
  if (act === 'delBag') {
    state.lastBagSnapshot = state.bag.map((x) => ({ ...x }));
    state.bag.splice(Number(el.dataset.idx), 1);
    render();
    showToast('가방에서 삭제', '되돌리기', 'undoBag');
    return;
  }
  if (act === 'clearBag') {
    state.lastBagSnapshot = state.bag.map((x) => ({ ...x }));
    state.bag = [];
    render();
    showToast('가방 비움', '되돌리기', 'undoBag');
    return;
  }
  if (act === 'undoBag' && state.lastBagSnapshot) {
    state.bag = state.lastBagSnapshot;
    state.lastBagSnapshot = null;
    state.toast = null;
    render();
    return;
  }
  if (act === 'bagCcc') { state.bag[Number(el.dataset.idx)].ccc = el.dataset.val; render(); return; }
  if (act === 'bagBatch') { state.bag[Number(el.dataset.idx)].inBatch = el.dataset.val; render(); return; }
  if (act === 'unitCcc' && state.unit) { state.unit.ccc = el.dataset.val; render(); return; }
  if (act === 'unitBatch' && state.unit) { state.unit.inBatch = el.dataset.val; render(); return; }
  if (act === 'applyKc' && state.unit) { state.unit.kc = document.getElementById('unitKc')?.value.trim() || ''; render(); return; }
  if (act === 'setTrip2') { state.trip.count = 2; render(); return; }
  if (act === 'shareResult') {
    const shareUrl = el.dataset.url || SITE_URL;
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(shareUrl))
      .then(() => { state.copiedMsg = '공유 링크 복사 완료'; render(); })
      .catch(() => { state.copiedMsg = shareUrl; render(); });
    return;
  }
  if (act === 'shareBag') {
    try {
      const url = SITE_URL + bagToShare();
      Promise.resolve()
        .then(() => navigator.clipboard.writeText(url))
        .then(() => showToast('가방 공유 링크 복사 완료'))
        .catch(() => showToast('복사 제한 환경'));
    } catch {
      showToast('공유 링크 생성 실패 (최대 12개, 4,096자 제한)');
    }
  }
});

if (app) {
  app.addEventListener('change', (e) => {
    const cb = e.target.closest('input[data-cl]');
    if (cb) {
      if (cb.checked) state.checked[cb.dataset.cl] = true;
      else delete state.checked[cb.dataset.cl];
      render();
    }
  });
  app.addEventListener('compositionstart', (e) => { if (e.target.id === 'q') isComposing = true; });
  app.addEventListener('compositionend', (e) => {
    if (e.target.id === 'q') {
      isComposing = false;
      state.q = e.target.value;
      state.searchLimit = 12;
      updateSearchResultsOnly();
    }
  });
  app.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'q') {
      state.q = e.target.value;
      state.searchLimit = 12;
      if (!isComposing) updateSearchResultsOnly();
    } else if (id === 'capMah') { state.capMah = e.target.value; state.capErr = ''; }
    else if (id === 'capWh') { state.capWh = e.target.value; state.capErr = ''; }
    else if (id === 'capModel') { state.capModel = e.target.value; state.capErr = ''; }
  });
}

window.onpopstate = () => {
  closeModalSafe();
  if (state.view === 'detail') { state.view = 'home'; render(); }
};

loadBag();
hydrateFromUrl();
render();
