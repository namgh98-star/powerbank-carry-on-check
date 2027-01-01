import {data,judge,norm,parseCount,parseCapacity,findRecalls} from './judge.mjs';
import stats from './data/stats.json' with {type:'json'};
import {serializeShare,restoreShare} from './share.mjs';

const catalog = data.products.map(p=>({...p,id:p.models[0]||p.name}));
for(const r of data.recalls) {
  if(!catalog.some(p=>p.id===r.models[0])){
    const name=r.brand+' '+r.models[0];
    catalog.push({id:r.models[0],name,models:r.models,lookupModel:name});
  }
}
const lookup=id=>catalog.find(p=>p.id===id);
const copy=x=>structuredClone(x);
const issue=(r,status,message)=>{
  r.reasons.push([status,message]);
  if(r.verdict!=='no') r.verdict=status;
};
function capacity(text){
  const m=/^([+-]?[\d.,]+)\s*(mah|wh)?$/i.exec(text);
  if(!m) return {};
  const wh=m[2]?.toLowerCase()==='wh';
  return wh?{wh:m[1]}:{mah:m[1]};
}
// Unit-specific answers are accepted only for this check, never on the trip.
function check(unit={},trip={}){
  let model=String(unit.model??'').trim();
  if(!unit.mah&&!unit.wh&&/^\d{4,6}$/.test(model)&&!catalog.some(p=>p.models.includes(model))){
    unit={...unit,mah:model};model='';
  }
  const route=trip.route??'general';
  const chinaDomestic=route==='chinaDomestic'||route==='china'||trip.chinaDomestic===true;
  const airline=trip.airline??'대한항공';
  const count=parseCount(trip.count);
  const inline=model.length<=100?[...model.matchAll(/(?:^|[\s(])([\d.,]+)\s*(mah|wh)\b/gi)]:[];
  const embedded=u=>inline.find(m=>m[2].toLowerCase()===u)?.[1];
  const mah=parseCapacity(unit.mah??embedded('mah')), wh=parseCapacity(unit.wh??embedded('wh'),true);
  const args={model,kc:unit.kc,mah,wh,airline,count,chinaDomestic,
    ccc:unit.ccc,inBatch:unit.inBatch};
  const r=judge(args);
  if(inline.some(m=>m[2].toLowerCase()==='mah'?parseCapacity(m[1])!==mah:parseCapacity(m[1],true)!==wh))
    issue(r,'check','입력한 용량이 서로 다릅니다');
  if(unit.inBatch===true&&!r.recalls.length) issue(r,'no','리콜 대상이라고 입력한 제품은 사용 중지');
  if(chinaDomestic && count>1 && unit.ccc===true) issue(r,'check','각 실물의 CCC 표시를 별도로 확인하세요');
  if(airline!=='대한항공') {
    r.reasons=r.reasons.map(([s,t,k])=>s==='no'&&k==='rule100Wh'?
      ['check','대한항공 기준 초과. 이용 항공사에 확인 필요',k]:[s,t,k]);
    r.verdict=r.reasons.some(([s])=>s==='no')?'no':'check';
    issue(r,'check','이용 항공사의 최신 규정 확인 필요');
  }
  if(!['general','intl','japan','china','chinaDomestic'].includes(route))
    issue(r,'check','환승 구간과 출발지 규정 확인 필요');
  if(trip.chinaDomestic!==undefined&&typeof trip.chinaDomestic!=='boolean')
    issue(r,'check','중국 국내선 포함 여부 확인 필요');
  if(!Number.isFinite(mah??1)||!Number.isFinite(wh??1)||!count)
    issue(r,'check','용량과 개수는 올바른 양수로 입력하세요');
  if(r.product && ![r.product.name,...r.product.models].some(m=>norm(m)===norm(model))) {
    const base=model.replace(/(?:^|\s)[\d.,]+\s*(?:mah|wh|w)\b/gi,'').trim();
    const known=r.product.models.some(m=>[norm(m),norm(r.product.name.split(' ')[0]+m)].includes(norm(base)));
    if(!known) issue(r,'check','검색 목록에서 정확한 모델을 선택하세요');
  }
  if(r.product && /(^|[\s(])[+-]\s*\d/.test(model)) issue(r,'check','용량 부호 확인 필요');
  if(unit.kc && model.length<=100) {
    for(const hit of findRecalls(model)) {
      if(!r.recalls.includes(hit)){
        r.recalls.push(hit);
        issue(r,judge({...args,kc:undefined,inBatch:undefined}).verdict==='no'?'no':'check','모델과 인증번호가 서로 다릅니다');
      }
    }
  }
  const links=r.reasons.map(([, ,key])=>data.sources[key]).filter(Boolean);
  for(const hit of r.recalls) links.push(data.sources[hit.proof||'recall']);
  const recallStatus=r.recalls.length>1?'ambiguous':r.recalls.length===0?
    (unit.inBatch===true?'reported':r.product?'notListed':'unknown'):
    r.recalls[0].batch?(unit.inBatch===true?'affected':unit.inBatch===false?'excludedBatch':'checkBatch'):
    (r.recalls[0].scopeConfirmed||r.recalls[0].airlineListed)&&!r.recalls[0].scopeUnknown?'affected':'checkScope';
  const notice=Object.hasOwn(data.sources.airlineNotices,airline)?data.sources.airlineNotices[airline]:null;
  const official=airline==='대한항공'?[notice,data.sources.transport]:notice?[notice]:[];
  return copy({...r,recallStatus,links:[...new Set([...official,...links])],
    asOf:data.asOf,airline,count,route:chinaDomestic?'chinaDomestic':route});
}
function checkTrip(units,trip={}){
  if(!Array.isArray(units)||!units.length) throw Error('배터리를 추가하세요');
  const results=units.map(u=>check(u,{...trip,count:1}));
  const exceeded=units.length>data.rule.maxCount;
  const isKe=(trip.airline??'대한항공')==='대한항공';
  const reasons=exceeded?[[isKe?'no':'check',isKe?'1인 2개 초과':'1인 수량 기준 확인 필요','rule100Wh']]:[];
  const codes=[...results.map(x=>x.verdict),...reasons.map(x=>x[0])];
  return {count:units.length,results,reasons,verdict:codes.includes('no')?'no':codes.includes('check')?'check':'pass'};
}
function search(query='',trip={}) {
  const q=String(query).trim();
  const key=norm(q);
  const cap=capacity(q);
  const matches=key?catalog.filter(p=>[p.name,...p.models].some(m=>norm(m).includes(key))):[];
  const exact=p=>p.models.some(m=>norm(m)===key);
  matches.sort((a,b)=>Number(exact(b))-Number(exact(a)));
  const unit=Object.keys(cap).length&&!matches.some(exact)?cap:{model:q};
  const result=q?check(unit,trip):null;
  return {result,unit,exactId:matches.filter(exact).length===1?matches.find(exact).id:null,
    items:matches.map(p=>card(p,trip,[])),total:matches.length};
}
function card(p,trip,offers){
  const rating=check({model:p.lookupModel??p.id},trip);
  return copy({tags:[],...p,stats:stats.products[p.id]??null,rating,recallStatus:rating.recallStatus,
    offers:offers.filter(o=>o.model===p.id)});
}
function commerce(rows){
  const seen=new Set();
  for(const o of rows){
    const domain={danawa:'prod.danawa.com',coupang:'www.coupang.com'}[o.platform];
    const key=o.model+'|'+o.platform;
    if(!domain||!lookup(o.model)?.models.length||seen.has(key)||
       !o.url?.startsWith('https://'+domain+'/')||
       !/^\d{4}-\d\d-\d\d$/.test(o.date)||!Number.isFinite(Date.parse(o.date))||
       new Date(o.date).toISOString().slice(0,10)!==o.date||
       (o.reviews==null&&o.price==null)||
       (o.reviews!=null&&(!Number.isSafeInteger(o.reviews)||o.reviews<0))||
       (o.price!=null&&(!Number.isSafeInteger(o.price)||o.price<=0)))
      throw Error('판매처, 모델, 날짜, 가격, 리뷰 수와 중복 여부를 확인하세요');
    seen.add(key);
  }
  return rows.map(({platform,model,url,date,reviews,price})=>({platform,model,url,date,reviews,price}));
}
function createBackend(input=data.marketSnapshot){
  const offers=commerce(input);
  function getProduct(id,trip={}){const p=lookup(id);return p?card(p,trip,offers):null}
  function list(trip={}, {sort='services',platform,onlyPass=false,minMah=0,maxMah=Infinity,mentionedOnly=true,tag}={}){
    const metric={services:'serviceCount',weeks:'weekCount',mentions:'mentions'}[sort];
    const market=['reviews','price'].includes(sort);
    if(!market&&!['services','weeks','mentions'].includes(sort)) throw Error('지원하지 않는 정렬');
    if(market&&!['coupang','danawa'].includes(platform)) throw Error('판매처 선택 필요');
    const val=p=>market?p.offers.find(o=>o.platform===platform)?.[sort]:p.stats?.[metric];
    const items=catalog.filter(p=>(!tag||p.tags?.includes(tag))&&(!mentionedOnly||stats.products[p.id]?.mentions>0)&&
      (!minMah||p.mah>=minMah)&&(maxMah===Infinity||p.mah<=maxMah))
      .map(p=>card(p,trip,offers)).filter(p=>!onlyPass||p.rating.verdict==='pass');
    items.sort((a,b)=>Number(val(a)==null)-Number(val(b)==null)||
      (sort==='price'?1:-1)*((val(a)??0)-(val(b)??0))||
      (b.stats?.mentions??0)-(a.stats?.mentions??0)||a.id.localeCompare(b.id,'en'));
    const available=items.filter(p=>val(p)!=null).length;
    return {items,total:items.length,available,sort,platform,
      message:!items.length?'조건에 맞는 제품이 없습니다':market&&!available?'판매처 자료 미확보':null};
  }
  function compare(ids,trip={}){
    if(ids.length!==2||new Set(ids).size!==2||!ids.every(lookup)) throw Error('서로 다른 두 제품을 선택하세요');
    return ids.map(id=>card(lookup(id),trip,offers));
  }
  function alternatives(id,trip={},options={}){
    const target=lookup(id)?.mah;
    const candidates=list(trip,{...options,onlyPass:true}).items.filter(p=>p.id!==id);
    if(target&&!options.sort) candidates.sort((a,b)=>Math.abs(a.mah-target)-Math.abs(b.mah-target));
    return candidates.slice(0,3);
  }
  const {products,...period}=stats;
  const s=data.reviewedSurvey;
  const survey=s.from===period.weeks[0]&&s.through===period.weeks.at(-1)&&s.answers===period.answers?copy(s):null;
  return {getProduct,serializeShare,restoreShare,survey,check,checkTrip,
    search(q,trip){const res=search(q,trip);for(const p of res.items)p.offers=copy(offers.filter(o=>o.model===p.id));return res},
    list,compare,alternatives,period:copy(period),sources:copy(data.sources),
    airlines:copy(data.airlines),rule:copy(data.rule),createBackend};
}
export {createBackend};
export default createBackend([]);
