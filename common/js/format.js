/* ===== 공통 표시 형식 (모든 계산기에서 재사용) ===== */
export const money = v => { const r = Math.round(v) || 0; return (r < 0 ? '−' : '') + Math.abs(r).toLocaleString('ko-KR'); };
export const won = v => `${money(v)}원`;
export const ym = d => d.slice(0, 7);
export const dots = d => ym(d).replace('-', '.');
export const dayText = d => ['일', '월', '화', '수', '목', '금', '토'][new Date(d + 'T00:00:00Z').getUTCDay()];
export const dateText = d => {
  const [y, m, dd] = d.split('-').map(Number);
  return `${y}년 ${m}월 ${dd}일 (${dayText(d)})`;
};
export const monthText = d => `${Number(d.slice(0, 4))}년 ${Number(d.slice(5, 7))}월`;
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** 큰 금액을 읽기 쉽게: 35,108,519 → "3,511만원", 300,000,000 → "3억원", 1,432,246 → "143만원" */
export function short(v, unit = '원') {
  const a = Math.abs(v), sign = v < 0 && Math.round(a) >= 1 ? '−' : '';
  if (a < 1e4) return sign + money(a) + unit;
  const man = Math.round(a / 1e4);
  if (man < 1e4) return `${sign}${man.toLocaleString('ko-KR')}만${unit}`;
  const eok = Math.floor(man / 1e4), rest = man % 1e4;
  return `${sign}${eok.toLocaleString('ko-KR')}억${rest ? ' ' + rest.toLocaleString('ko-KR') + '만' : ''}${unit}`;
}
/** 축 눈금용 짧은 금액: 1,500,000 → "150만", 300,000,000 → "3억" */
export function axis(v) {
  if (v === 0) return '0';
  if (v >= 1e8) return `${Number((v / 1e8).toFixed(2)).toLocaleString('ko-KR')}억`;
  if (v >= 1e4) return `${Math.round(v / 1e4).toLocaleString('ko-KR')}만`;
  return money(v);
}
/** 회차를 기간으로: 146 → "12년 2개월" */
export function span(months) {
  const y = Math.floor(months / 12), m = months % 12;
  return [y ? `${y}년` : '', m ? `${m}개월` : ''].filter(Boolean).join(' ') || '0개월';
}
