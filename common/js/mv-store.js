/* =========================================================
   이주비 조건 공유 저장소 — 주담대 전환 비교 ↔ 이주비 이자방식 비교
   한쪽에서 넣은 이주비 금액·금리·받는 날·입주 예정·이자 방식·수수료율을 다른 쪽에서도 그대로 씀
   (공통 대출 정보는 inputs.js 의 sodam-hees-loan-v1 로 따로 공유)
   ========================================================= */
const KEY = 'sodam-hees-mv-v1';
export function getMv() { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } }
export function setMv(patch) { try { sessionStorage.setItem(KEY, JSON.stringify({ ...getMv(), ...patch })); } catch {} }
/** 받는 날: 전환 비교는 YYYY-MM-DD, 이자방식은 YYYY-MM. 같은 달이면 날짜(일)는 유지 */
export function mergeStart(prev, month) { return prev && prev.slice(0, 7) === month ? prev : `${month}-01`; }
