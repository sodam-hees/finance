import { validDate } from './finance.js';
import {formHTML} from './form.js';
document.querySelector('#common-form-host').innerHTML=formHTML;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const amount = $('#amount'), years = $('#years'), rate = $('#rate'), date = $('#date'), fee = $('#fee');
const usesFee = () => document.body.classList.contains('uses-fee');
import { money, won, dateText, today } from './format.js';
import { markInvalid, unmark } from './invalid.js';
function korean(v) {
  if (!v)
    return '0원';
  return [[1e8, '억'], [1e4, '만'], [1, '']].map(([n, s]) => {
    const k = Math.floor(v / n);
    v %= n;
    return k ? `${money(k)}${s}` : '';
  }).filter(Boolean).join(' ') + '원';
}
function read() {
  return {
    amount: Number(amount.value.replaceAll(',', '')), years: years.value === '' ? NaN : Number(years.value), rate: rate.value === '' ? NaN : Number(rate.value), date: date.value, fee: Number(fee.value) || 0
  };
}
function valid(c) {
  return Number.isSafeInteger(c.amount) && c.amount > 0 && c.amount <= 999999999999 && Number.isInteger(c.years) && c.years >= 1 && c.years <= 100 && Number.isFinite(c.rate) && c.rate >= 0 && c.rate <= 100 && allowedDate(c.date);
}
// 칸별 확인: 고칠 칸 이름과 요소
const FIELDS = [
  ['대출 금액', c => Number.isSafeInteger(c.amount) && c.amount > 0 && c.amount <= 999999999999, () => amount],
  ['대출 기간(1~100년)', c => Number.isInteger(c.years) && c.years >= 1 && c.years <= 100, () => years],
  ['연 금리(0~100%)', c => Number.isFinite(c.rate) && c.rate >= 0 && c.rate <= 100, () => rate],
  ['대출 실행일', c => allowedDate(c.date), () => $('#date-open')]
];
function badFields(c = read()) { return FIELDS.filter(([, ok]) => !ok(c)).map(([name, , el]) => ({ name, el: el() })); }
function markCommon(scroll) { const b = badFields(); markInvalid(b.map(x => x.el), { scope: $('#loan-form'), scroll }); return b.map(x => x.name); }
function update() {
  const c = read();
  // 고친 칸은 바로 표시 지움
  for (const [, ok, el] of FIELDS) if (ok(c)) { const card = el().closest('.input-card'); if (card?.classList.contains('is-invalid')) unmark(card); }
  $('#date-label').textContent = validDate(c.date) ? dateText(c.date) : '날짜 선택';
  $('#calculate').disabled = false; // 누르면 고칠 칸을 표시
  save();
  document.dispatchEvent(new Event("loan-input-changed"));
  $('#input-summary').textContent = `${won(c.amount || 0)} · ${c.years || 0}년 · 연 ${Number(c.rate || 0).toFixed(2)}%${usesFee() ? ` · 중도상환수수료 ${Number(c.fee).toFixed(2)}%` : ''}`;
  if (validDate(c.date)) { const line = document.createElement('span'); line.className = 'summary-date'; line.append('대출 실행일: '); const strong = document.createElement('strong'); strong.textContent = dateText(c.date); line.append(strong); $('#input-summary').append(line); }
  $('#error').hidden = true;
}
amount.oninput = () => {
  amount.value = money(Number(amount.value.replace(/\D/g, '').slice(0, 12)) || 0);
  update();
};
years.oninput = () => {
  years.value = years.value.replace(/\D/g, '').slice(0, 3);
  update();
};
rate.oninput = () => {
  let s = rate.value.replace(/[^0-9.]/g, '');
  const i = s.indexOf('.');
  if (i >= 0)
    s = s.slice(0, i + 1) + s.slice(i + 1).replaceAll('.', '').slice(0, 2);
  rate.value = s.slice(0, 6);
  update();
};
fee.oninput = () => { let s = fee.value.replace(/[^0-9.]/g, ''); const i = s.indexOf('.'); if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replaceAll('.', '').slice(0, 2); fee.value = s.slice(0, 5); update(); };
fee.onblur = () => { if (fee.value !== '' && Number.isFinite(Number(fee.value))) fee.value = Math.min(10, Number(fee.value)).toFixed(2); update(); };
rate.onblur = () => {
  if (rate.value !== '' && Number.isFinite(Number(rate.value)))
    rate.value = Number(rate.value).toFixed(2);
  update();
};
date.oninput = date.onchange = update;
$$('[data-add]').forEach(b => b.onclick = () => {
  amount.value = money(Math.min(999999999999, read().amount + Number(b.dataset.add)));
  update();
});
/* ===== 1-1. 빠른 기간 및 금리 입력 ===== */
$$('[data-quick-field]').forEach(button => button.onclick = () => {
    const increment = Number(button.dataset.quickValue);
    if (button.dataset.quickField === 'years') {
        years.value = String(Math.min(100, Math.max(1, (Number(years.value) || 0) + increment)));
    } else if (button.dataset.quickField === 'fee') {
        fee.value = Math.min(10, Math.max(0, (Number(fee.value) || 0) + increment)).toFixed(2);
    } else {
        rate.value = Math.min(100, Math.max(0, (Number(rate.value) || 0) + increment)).toFixed(2);
    }
    update();
});

const KEY='sodam-hees-loan-v1';
function save(){try{sessionStorage.setItem(KEY,JSON.stringify({amount:amount.value,years:years.value,rate:rate.value,date:date.value,fee:fee.value}));}catch{}}
export function defaults(){amount.value='0';years.value='0';rate.value='0.00';fee.value='0.00';date.value=today();}
export function load(){defaults();try{const v=JSON.parse(sessionStorage.getItem(KEY));if(v){for(const [el,key] of [[amount,'amount'],[years,'years'],[rate,'rate'],[date,'date'],[fee,'fee']])if(typeof v[key]==='string')el.value=v[key];}}catch{} if(!allowedDate(date.value))date.value=today();update();}
export function resetInputs(){defaults();update();markInvalid([],{scope:$('#loan-form')});}
window.addEventListener('pageshow',e=>{if(e.persisted){load();document.dispatchEvent(new Event('loan-restored'));}});
const dlg=$('#date-dialog'), grid=$('#cal-grid');
const bounds=()=>{const y=new Date().getFullYear();return [y-30,y+1]};
function allowedDate(v){const [lo,hi]=bounds();return validDate(v)&&v>=`${lo}-01-01`&&v<=`${hi}-12-31`}
const iso=(y,m,d)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
let y,m,d,mode='day',group=0;
function groups(){const [lo,hi]=bounds(),g=[];for(let end=hi;end>=lo;end-=12)g.unshift([Math.max(lo,end-11),end]);return g;}
function clampDay(){d=Math.min(d,new Date(y,m,0).getDate());}
function chooseGroup(){group=groups().findIndex(([a,b])=>y>=a&&y<=b);}
function cell(label,selected,click,cls=''){const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;b.setAttribute('aria-pressed',String(selected));b.onclick=click;grid.append(b);return b;}
function calendar(){const [lo,hi]=bounds(),gs=groups();grid.replaceChildren();grid.dataset.mode=mode;$('#cal-year').textContent=y+'년 ▼';$('#cal-month').textContent=m+'월 ▼';$('#cal-year').setAttribute('aria-pressed',String(mode==='year'));$('#cal-month').setAttribute('aria-pressed',String(mode==='month'));$('#cal-range').hidden=mode!=='year';$('#cal-limits').hidden=mode!=='year';$('#cal-prev').hidden=$('#cal-next').hidden=mode==='year';
if(mode==='year'){const [a,b]=gs[group];$('#cal-range-text').textContent=`${a}년 ~ ${b}년`;$('#cal-limits').textContent=`선택 가능 연도: ${lo}년 ~ ${hi}년`;$('#cal-group-prev').disabled=group===0;$('#cal-group-next').disabled=group===gs.length-1;for(let v=a;v<=b;v++)cell(v,v===y,()=>{y=v;clampDay();mode='month';calendar()});}
else if(mode==='month'){for(let v=1;v<=12;v++)cell(v+'월',v===m,()=>{m=v;clampDay();mode='day';calendar()});}
else{for(const [i,label] of ['일','월','화','수','목','금','토'].entries()){const e=document.createElement('span');e.textContent=label;e.className='weekday day-'+i;grid.append(e)}const first=new Date(y,m-1,1).getDay(),n=new Date(y,m,0).getDate();for(let i=0;i<first;i++)grid.append(document.createElement('span'));for(let v=1;v<=n;v++){const value=iso(y,m,v);const b=cell(v,v===d,()=>{d=v;calendar()},'day-'+new Date(y,m-1,v).getDay());b.setAttribute('aria-label',value);if(value===today())b.classList.add('calendar-today')}while(grid.children.length<49)grid.append(document.createElement('span'));}
$('#cal-prev').disabled=mode==='month'?y===lo:y===lo&&m===1;$('#cal-next').disabled=mode==='month'?y===hi:y===hi&&m===12;$('#cal-selected').textContent=dateText(iso(y,m,d));}
function shift(k){const [lo,hi]=bounds();const t=new Date(y,m-1+(mode==='month'?12:1)*k,1);if(t.getFullYear()<lo||t.getFullYear()>hi)return;y=t.getFullYear();m=t.getMonth()+1;clampDay();calendar()}
$('#date-open').onclick=()=>{[y,m,d]=(allowedDate(date.value)?date.value:today()).split('-').map(Number);mode='day';chooseGroup();calendar();dlg.showModal()};
$('#cal-year').onclick=()=>{mode=mode==='year'?'day':'year';chooseGroup();calendar()};$('#cal-month').onclick=()=>{mode=mode==='month'?'day':'month';calendar()};$('#cal-prev').onclick=()=>shift(-1);$('#cal-next').onclick=()=>shift(1);$('#cal-group-prev').onclick=()=>{if(group>0)group--;calendar()};$('#cal-group-next').onclick=()=>{if(group<groups().length-1)group++;calendar()};$('#cal-today').onclick=()=>{[y,m,d]=today().split('-').map(Number);mode='day';calendar()};$('#cal-confirm').onclick=()=>{const v=iso(y,m,d);if(!allowedDate(v))return;date.value=v;update();dlg.close();$('#date-open').focus()};dlg.addEventListener('click',e=>{if(e.target===dlg){const r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close();}});
/* ===== 초기화 2단계 확인 (브라우저 confirm 대신, 임베드 환경에서도 동작) ===== */
export function armReset(onConfirm) {
  const b = $('#reset'), label = b.innerHTML;
  let timer;
  b.onclick = () => {
    if (b.dataset.armed !== undefined) {
      clearTimeout(timer); delete b.dataset.armed; b.innerHTML = label; onConfirm(); return;
    }
    b.dataset.armed = ''; b.textContent = '한 번 더 누르면 초기화';
    timer = setTimeout(() => { delete b.dataset.armed; b.innerHTML = label; }, 3000);
  };
}
export {read,valid,update,today,badFields,markCommon};
