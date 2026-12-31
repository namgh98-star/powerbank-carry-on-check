import { data, judge } from '../judge.mjs';
import { askLabel, batchForm, batchOf, facts, list, result, valuesOf } from './view.mjs';

const $ = (s) => document.querySelector(s);
const field = (n) => $(`.pack [name=${n}]`);
const num = (s) => parseFloat(s.replace(/,/g, '')) || undefined;
const trip = $('.trip').elements;
let picked = 0, all = false, asked = null; // picked: 목록에서 고른 제품 번호, 직접 적는 중이면 null

function fill(values) {
  for (const n of ['model', 'mah', 'wh', 'kc']) field(n).value = values?.[n] ?? '';
}

function draw() {
  const china = trip.china.checked;
  trip.ccc.parentElement.hidden = !china;
  const t = { airline: trip.airline.value, count: +trip.count.value, chinaDomestic: china, ccc: china ? trip.ccc.checked : undefined };
  const label = { model: field('model').value.trim(), kc: field('kc').value.trim(), wh: num(field('wh').value), mah: num(field('mah').value) };

  let r = judge({ ...label, ...t });
  const recall = batchOf(r);
  if (recall !== asked) { // 같은 리콜이면 고른 답과 초점을 지키려고 다시 그리지 않는다.
    asked = recall;
    $('.ask').innerHTML = batchForm(recall);
  }
  const answer = $('.ask :checked')?.value;
  if (answer) r = judge({ ...label, ...t, inBatch: answer === 'yes' });

  const empty = !Object.values(label).some(Boolean);
  $('.from').textContent = picked === null ? '라벨에 적힌 대로 입력' : 'AI가 추천한 제품';
  $('.title').textContent = picked === null ? '내 보조배터리' : data.products[picked].name;
  $('.result').innerHTML = empty ? askLabel : result(r, label);
  $('.facts').innerHTML = facts(r.product);
  $('.cta').hidden = picked === null && empty;
  $('.cta button').textContent = picked === null ? '다시 적기' : '내 보조배터리로 확인';
  $('.list').innerHTML = list(t, picked, all);
}

function show(index) {
  picked = index;
  fill(index === null ? null : valuesOf(data.products[index]));
  draw();
  $('.top').scrollIntoView();
}

$('.pack').addEventListener('input', () => { picked = null; draw(); });
$('.ask').addEventListener('change', draw);
$('.trip').addEventListener('input', draw);
$('.trip').addEventListener('submit', (e) => e.preventDefault());
$('.list').addEventListener('click', (e) => {
  const row = e.target.closest('.row');
  if (row) {
    show(+row.dataset.i);
    $(`[data-i="${picked}"]`).focus({ preventScroll: true });
  } else if (e.target.closest('.more')) {
    all = !all;
    draw();
    $('.more').focus({ preventScroll: true });
  }
});
$('.cta button').addEventListener('click', () => {
  show(null);
  field('model').focus({ preventScroll: true });
});

draw(); // 새로 고침 때 브라우저가 되살린 여행 조건에 맞춘다.
