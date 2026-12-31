import { data, judge } from '../judge.mjs';

const WORD = { no: '반입 불가', check: '확인 필요', pass: '반입 조건 충족' };
const ASKED = { best: '가장 좋은 제품 질문', value: '가성비 질문', magnetic: '무선 제품 질문' };
const PROOF = { rule100Wh: '100Wh 기준 보도', recall: '정부 리콜 공표', chinaDomestic: '중국 민항국 공지' };
const RANK = { no: 0, check: 1, pass: 2 };
const survey = data.sources.genrank.survey;
const SCALE = 150, SHORT = 7;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// 숫자는 굵게, 단위는 가늘게
const units = (s) => esc(s).replace(/(\d[\d.]*)(mAh|Wh)/g, (_, n, u) => `<b>${(+n).toLocaleString('ko-KR')}</b>${u}`);
const link = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
const whOf = (wh, mah) => wh ?? (mah ? mah * 3.7 / 1000 : 0);
const day = (iso) => iso.split('-').map((n, i) => +n + '년월일'[i]).join(' ');

export const valuesOf = (p) => ({ model: p.models[0] ?? p.name, mah: p.mah.toLocaleString('ko-KR'), wh: p.wh ?? '', kc: '' });

// 막대 색은 용량 판정만 따른다. 리콜로 막힌 작은 배터리가 100Wh를 넘은 것처럼 보이면 안 된다.
const bar = (r, wh) => `<div class="bar"><i class="${r.reasons[1][0]}" style="width:${Math.min(100, wh / SCALE * 100)}%"></i></div>`;
const scale = '<div class="scale"><span>100Wh</span></div>';

export function result(r, { wh, mah } = {}) {
  const proof = ([, , key]) => (key ? `<br>${link(data.sources[key], PROOF[key])}` : '');
  const size = whOf(wh ?? (mah ? undefined : r.product?.wh), mah ?? r.product?.mah);
  const open = r.reasons.filter(([v]) => v !== 'pass').sort((a, b) => RANK[a[0]] - RANK[b[0]]);
  const [main, ...others] = open.length ? open : [['pass', r.reasons.map((x) => x[1]).reverse().join(', ')]];
  return `<p class="verdict ${r.verdict}">${WORD[r.verdict]}</p>
    <p class="reason">${units(main[1])}${proof(main)}</p>
    ${others.length ? `<ul class="others">${others.map((x) => `<li>${units(x[1])}${proof(x)}</li>`).join('')}</ul>` : ''}
    <p>위탁 수하물로${r.verdict === 'no' ? '도' : '는'} 부칠 수 없음</p>
    ${size ? `<div class="gauge">${scale}${bar(r, size)}</div>` : ''}`;
}

export const askLabel = '<p class="verdict">라벨 확인</p><p class="reason">모델명과 용량을 적어 주세요.</p>';

// 리콜이 하나로 좁혀졌고 일부 제조분만 대상일 때만 묻는다.
export const batchOf = (r) => (r.recalls.length === 1 && r.recalls[0].batch ? r.recalls[0] : null);
export const batchForm = (recall) => (!recall ? '' : `<fieldset class="batch"><legend>리콜 제조분 해당 여부</legend>
    <p>${esc(recall.batch)}</p>
    ${recall.checkUrl ? link(recall.checkUrl, `${recall.brand} 제조번호 조회`) : ''}
    <div>${[['', '모름'], ['yes', '해당'], ['no', '해당 없음']].map(([v, t]) => `<label><input type="radio" name="batch" value="${v}"${v ? '' : ' checked'}>${t}</label>`).join('')}</div>
  </fieldset>`);

export const facts = (p) => (!p ? '' : `
    ${p.ai.map(([q, n]) => `<div><dt>${link(data.sources.genrank[q], ASKED[q])}의 AI 답변</dt><dd><b>24</b>개 중 <b>${n}</b>개에 나옴</dd></div>`).join('')}
    ${p.shopSays ? `<div><dt>${link(p.whSource, '다나와 상품 정보')}</dt><dd>${esc(p.shopSays)}</dd></div>` : ''}`);

export function list(trip, picked, all) {
  const rows = data.products.map((q, i) => ({ q, i, r: judge({ model: valuesOf(q).model, ...trip }) }))
    .sort((x, y) => RANK[x.r.verdict] - RANK[y.r.verdict] || whOf(y.q.wh, y.q.mah) - whOf(x.q.wh, x.q.mah));
  const n = (v) => rows.filter((x) => x.r.verdict === v).length;
  return `<h2>AI가 추천한 보조배터리</h2>
    <p><b>${rows.length}</b>개 중 반입 불가 <b>${n('no')}</b>개, 확인 필요 <b>${n('check')}</b>개</p>
    <p>AI 답변 <b>${survey.answers}</b>개 중 <b>${survey.over100Wh}</b>개가 100Wh 넘는 제품 언급</p>${scale}
    <ul class="rows">${rows.map(({ q, i, r }, at) => `<li${!all && at >= SHORT ? ' hidden' : ''}><button class="row" type="button" data-i="${i}" aria-current="${picked === i}">
      <span class="head"><span class="name">${esc(q.name)}</span><span class="state ${r.verdict}">${r.verdict === 'pass' ? units(`${q.wh ?? `약 ${Math.round(whOf(q.wh, q.mah))}`}Wh`) : WORD[r.verdict]}</span></span>
      ${bar(r, whOf(q.wh, q.mah))}</button></li>`).join('')}</ul>
    <button class="more" type="button">${all ? '접기' : `나머지 ${rows.length - SHORT}개 보기`}</button>`;
}

export function page() {
  const lead = data.products[0], v = valuesOf(lead), trip = { airline: data.airlines[0], count: 1 };
  const input = (name, label, placeholder, unit = '', mode = 'text') => `<label><span>${label}</span><input name="${name}" value="${esc(v[name])}" inputmode="${mode}" placeholder="${placeholder}" autocomplete="off" autocapitalize="off" spellcheck="false"><span>${unit}</span></label>`;
  return `
  <header class="top"><h1>보조배터리 기내 반입 확인</h1><small>${day(data.rule.from)} 기준</small></header>
  <section class="answer">
    <p class="small from">AI가 추천한 제품</p><h2 class="title">${esc(lead.name)}</h2>
    <div class="pack">
      ${input('model', '모델명', '라벨에 적힌 모델명')}
      ${input('mah', '용량', '예: 10,000', 'mAh', 'decimal')}
      ${input('wh', '정격', '없으면 비움', 'Wh', 'decimal')}
      ${input('kc', '인증번호', '없으면 비움')}
    </div>
    <div class="result" aria-live="polite">${result(judge({ model: v.model, mah: lead.mah, wh: lead.wh, ...trip }), lead)}</div>
    <div class="ask"></div>
    <dl class="facts">${facts(lead)}</dl>
  </section>
  <section><form class="trip"><h2>여행 조건</h2>
    <label><span class="small">항공사</span><select name="airline">${data.airlines.map((a) => `<option>${esc(a)}</option>`).join('')}<option value="">그 외 항공사</option></select></label>
    <label><span class="small">가져갈 개수</span><select name="count">${[1, 2, 3, 4].map((n) => `<option value="${n}">${n}개</option>`).join('')}</select></label>
    <label class="tick"><input type="checkbox" name="china">중국 국내선도 탑승</label>
    <label class="tick" hidden><input type="checkbox" name="ccc">제품에 CCC 인증 표시 있음</label>
  </form></section>
  <section class="list">${list(trip, 0, false)}</section>
  <footer class="src">${esc(data.sources.genrank.credit)}, ${day(data.sources.genrank.week)} 주까지 4주간 AI 6곳의 답변<br>
    답변 ${survey.answers}개는 ${day(survey.from)} 주부터 ${survey.weeks}주간 직접 집계, 30,000mAh 이상을 100Wh 초과로 추정<br>
    ${link(data.sources.recall, '제품안전정보센터 리콜')}, ${link(data.sources.airlineList, '항공사 리콜 목록 보도')}, ${link(data.sources.rule100Wh, '100Wh 기준 보도')}<br>
    자료 확인일 ${day(data.asOf)}<br>최종 결정은 항공사와 보안검색에서 합니다.</footer>
  <div class="cta"><button type="button">내 보조배터리로 확인</button></div>`;
}
