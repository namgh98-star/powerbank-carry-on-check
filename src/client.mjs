import { data, judge, norm } from '../judge.mjs';
import { aiListHtml, batchOf, hitRow, items, resultScene } from './view.mjs';

const $ = (s) => document.querySelector(s);
const escAttr = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const chevR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

const state = {
  scene: 1,
  q: '',
  pickKey: null,
  pickName: '',
  capMode: false,
  mah: '',
  wh: '',
  airline: data.airlines[0],
  count: 1,
  china: false,
  ccc: '',
  batch: '',
  kc: '',
  all: false,
};

const tripObj = () => ({
  airline: state.airline,
  count: state.count,
  chinaDomestic: state.china,
  ccc: state.china ? (state.ccc === 'yes' ? true : state.ccc === 'no' ? false : undefined) : undefined,
});

const parseNum = (s) => {
  const n = parseFloat(String(s ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

function go(sceneNum) {
  state.scene = sceneNum;
  $('#scene1').hidden = sceneNum !== 1;
  $('#scene2').hidden = sceneNum !== 2;
  $('#scene3').hidden = sceneNum !== 3;
  $('#belowFold').hidden = sceneNum !== 1;
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function selectItem(item) {
  state.pickKey = item.key;
  state.pickName = item.name;
  state.q = item.key;
  state.capMode = false;
  state.mah = '';
  state.wh = '';
  state.batch = '';
  state.kc = '';
  $('#q').value = item.key;
  go(2);
}

function renderScene1() {
  const raw = state.q.trim();
  const qn = norm(raw);
  const exact = qn ? items.find((x) => x.models.some((m) => norm(m) === qn)) : null;
  const hits = qn ? items.filter((x) => norm(x.name + x.models.join('')).includes(qn)) : [];

  $('#clearQ').hidden = !raw;

  const mahVal = parseNum(state.mah);
  const whVal = parseNum(state.wh);
  const needWh = Boolean(mahVal && mahVal > 25000 && mahVal <= 31250);

  const activeId = document.activeElement?.id;
  const caret = (activeId === 'mah' || activeId === 'wh') ? document.activeElement.selectionStart : null;

  if (state.capMode || (raw && !exact && hits.length === 0)) {
    $('#s1Dynamic').innerHTML = `<div class="cap-panel">
      <div class="cap-panel-head">
        <b>${raw ? '목록에 없는 모델' : '용량으로 바로 확인'}</b>
        ${state.capMode && !raw ? '<button class="cap-back" type="button" data-cap-off>모델명 입력</button>' : ''}
      </div>
      <p>라벨에 적힌 용량(mAh)을 숫자로 입력</p>
      <label class="field">
        <input id="mah" inputmode="numeric" value="${escAttr(state.mah)}" placeholder="예: 10,000" aria-label="용량">
        <span class="unit">mAh</span>
      </label>
      <div class="wh-box" id="whBox" ${needWh || whVal ? '' : 'hidden'}>
        <label for="wh">애매한 구간이라 라벨의 정격 Wh 입력 필요</label>
        <div class="field">
          <input id="wh" inputmode="decimal" value="${escAttr(state.wh)}" placeholder="예: 99.75" aria-label="정격 Wh">
          <span class="unit">Wh</span>
        </div>
      </div>
    </div>`;
    if ((activeId === 'mah' || activeId === 'wh') && $(`#${activeId}`)) {
      $(`#${activeId}`).focus({ preventScroll: true });
      if (caret !== null) $(`#${activeId}`).setSelectionRange(caret, caret);
    }
    $('#toS2').disabled = !(mahVal || whVal);
  } else if (hits.length) {
    $('#s1Dynamic').innerHTML = `<div class="hits-box">
      <div class="hits-head"><span>모델을 눌러 선택</span><span>일치 ${hits.length}개</span></div>
      <ul class="hits-list">${hits.slice(0, 6).map((x) => hitRow(x, tripObj())).join('')}</ul>
      <button class="other-hit" type="button" data-cap-on><span>여기에 없음, 용량(mAh)으로 확인</span>${chevR}</button>
    </div>`;
    $('#toS2').disabled = !exact;
  } else {
    $('#s1Dynamic').innerHTML = `
      <div class="examples">
        <span>예시</span>
        <button class="ex-link" type="button" data-pick="EB-P3400">EB-P3400</button>
        <button class="ex-link" type="button" data-pick="3007PD">3007PD</button>
        <button class="ex-link" type="button" data-pick="PB2030MI">PB2030MI</button>
      </div>
      <button class="alt-btn" type="button" data-cap-on>모델명을 모르면 용량(mAh)으로 확인 ${chevR}</button>`;
    $('#toS2').disabled = true;
  }

  $('#aiList').innerHTML = aiListHtml(tripObj(), state.all);
}

function renderScene2() {
  const mahVal = parseNum(state.mah);
  const whVal = parseNum(state.wh);
  const pickedText = state.pickName
    ? (state.pickKey && state.pickKey !== state.pickName ? `${state.pickName} (${state.pickKey})` : state.pickName)
    : `${state.q.trim() || '목록 외 모델'} (${whVal ? `${whVal}Wh` : `${mahVal?.toLocaleString('ko-KR') ?? ''}mAh`})`;
  $('#pickedTag').textContent = pickedText;
  $('#airline').value = state.airline;

  $('#countSeg').innerHTML = [1, 2, 3, 4]
    .map((n) => `<button class="seg-btn" type="button" data-count="${n}" aria-pressed="${state.count === n}">${n}개</button>`)
    .join('');
  $('#countWarn').hidden = state.count <= data.rule.maxCount;

  $('#china').checked = state.china;
  $('#cccSub').hidden = !state.china;
  $('#cccSeg').innerHTML = [['', '모름'], ['yes', '있음'], ['no', '없음']]
    .map(([v, label]) => `<button class="seg-btn" type="button" data-ccc="${v}" aria-pressed="${state.ccc === v}">${label}</button>`)
    .join('');
}

function renderScene3() {
  const modelInput = state.pickKey ?? state.q.trim();
  const mahVal = state.pickKey ? undefined : parseNum(state.mah);
  const whVal = state.pickKey ? undefined : parseNum(state.wh);
  const trip = tripObj();

  const base = judge({ model: modelInput, mah: mahVal, wh: whVal, ...trip });
  const showKc = base.recalls.length > 1 || Boolean(state.kc);
  const withKc = judge({ model: modelInput, kc: state.kc.trim() || undefined, mah: mahVal, wh: whVal, ...trip });
  const recall = batchOf(withKc);
  const r = judge({
    model: modelInput,
    kc: state.kc.trim() || undefined,
    mah: mahVal,
    wh: whVal,
    ...trip,
    inBatch: recall && state.batch ? state.batch === 'yes' : undefined,
  });

  const activeId = document.activeElement?.id;
  const caret = activeId === 'kc' ? document.activeElement.selectionStart : null;

  $('#scene3').innerHTML = resultScene(r, {
    modelLabel: state.q.trim(),
    mah: mahVal,
    wh: whVal,
    trip,
    recall,
    batch: state.batch,
    showKc,
    kc: state.kc,
  });

  if (activeId === 'kc' && $('#kc')) {
    $('#kc').focus({ preventScroll: true });
    if (caret !== null) $('#kc').setSelectionRange(caret, caret);
  }
}

function render() {
  if (state.scene === 1) renderScene1();
  else if (state.scene === 2) renderScene2();
  else renderScene3();
}

$('#q').addEventListener('input', (e) => {
  state.q = e.target.value;
  state.pickKey = null;
  state.pickName = '';
  state.batch = '';
  state.kc = '';
  renderScene1();
});

$('#clearQ').addEventListener('click', () => {
  state.q = '';
  state.pickKey = null;
  state.pickName = '';
  state.capMode = false;
  state.mah = '';
  state.wh = '';
  $('#q').value = '';
  renderScene1();
  $('#q').focus();
});

$('#toS2').addEventListener('click', () => {
  const qn = norm(state.q.trim());
  const exact = qn ? items.find((x) => x.models.some((m) => norm(m) === qn)) : null;
  if (exact) {
    selectItem(exact);
    return;
  }
  if (parseNum(state.mah) || parseNum(state.wh)) {
    state.pickKey = null;
    state.pickName = '';
    go(2);
  }
});

$('#airline').addEventListener('change', (e) => { state.airline = e.target.value; });
$('#china').addEventListener('change', (e) => {
  state.china = e.target.checked;
  if (!state.china) state.ccc = '';
  renderScene2();
});
$('#toS3').addEventListener('click', () => go(3));

document.addEventListener('input', (e) => {
  if (e.target.id === 'mah') {
    state.mah = e.target.value;
    const n = parseNum(state.mah);
    if (!(n && n > 25000 && n <= 31250) && !parseNum(state.wh)) state.wh = '';
    renderScene1();
  } else if (e.target.id === 'wh') {
    state.wh = e.target.value;
    renderScene1();
  } else if (e.target.id === 'kc') {
    state.kc = e.target.value;
    renderScene3();
  }
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.pick) {
    const found = items.find((x) => x.key === b.dataset.pick);
    if (found) selectItem(found);
  } else if ('capOn' in b.dataset) {
    state.capMode = true;
    renderScene1();
    $('#mah')?.focus();
  } else if ('capOff' in b.dataset) {
    state.capMode = false;
    state.mah = '';
    state.wh = '';
    renderScene1();
    $('#q').focus();
  } else if (b.dataset.go) {
    go(+b.dataset.go);
  } else if (b.dataset.count) {
    state.count = +b.dataset.count;
    renderScene2();
  } else if ('ccc' in b.dataset) {
    state.ccc = b.dataset.ccc;
    renderScene2();
  } else if ('batch' in b.dataset) {
    state.batch = b.dataset.batch;
    renderScene3();
  } else if ('all' in b.dataset) {
    state.all = !state.all;
    renderScene1();
  } else if (b.id === 'restart') {
    state.q = '';
    state.pickKey = null;
    state.pickName = '';
    state.capMode = false;
    state.mah = '';
    state.wh = '';
    state.batch = '';
    state.kc = '';
    $('#q').value = '';
    go(1);
    $('#q').focus();
  }
});

render();
