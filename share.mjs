// State is public, never authoritative. Recalculate on receipt.
const reject=()=>{throw Error('공유 링크의 입력 형식이나 길이를 확인하세요')};
function field(s,max=100){
  if(s==null)return '';
  if(typeof s!=='string'&&typeof s!=='number')reject();
  if(String(s).length>max||/[<>\u0000-\u001f\u007f]/.test(String(s)))reject();
  return String(s);
}
function flag(x){
  if(x==null||x==='')return undefined;
  if(x===true||x==='yes')return true;
  if(x===false||x==='no')return false;
  reject();
}
function unitFields(x){
  if(!x||typeof x!=='object'||Array.isArray(x))reject();
  const u={model:field(x.model),kc:field(x.kc,64),mah:field(x.mah,30),wh:field(x.wh,30),
    ccc:flag(x.ccc),inBatch:flag(x.inBatch)};
  if(!u.model&&!u.mah&&!u.wh&&!u.kc)reject();
  return u;
}
function clean(s){
  if(!s||typeof s!=='object'||!s.trip||typeof s.trip!=='object'||Array.isArray(s.trip))reject();
  const {airline,count,route}=s.trip;
  if(typeof airline!=='string'||!['general','japan','chinaDomestic','transit'].includes(route)||
    !/^[1-9]\d{0,2}$/.test(String(count))||!['string','number'].includes(typeof count))reject();
  const bag=s.bag===undefined?[]:s.bag;
  if(!Array.isArray(bag)||bag.length>12)reject();
  return {trip:{airline:field(airline,36),count:Number(count),route},
    unit:s.unit==null?null:unitFields(s.unit),bag:bag.map(unitFields)};
}
export function serializeShare(state){
  const query=new URLSearchParams({pb2:JSON.stringify(clean(state))}).toString();
  if(query.length>4096)reject();
  return '?'+query;
}
export function restoreShare(query){
  if(typeof query!=='string'||query.length>4097)reject();
  const params=new URLSearchParams(query);
  if(params.size!==1||!params.has('pb2'))reject();
  try{return clean(JSON.parse(params.get('pb2')))}catch{reject()}
}
