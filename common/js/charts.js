/* =========================================================
   공통 SVG 차트 (외부 라이브러리 없음, 모든 계산기에서 재사용)
   - 선(line) / 영역(area) 레이어, 기준선 표시(marks), 회차 커서와 툴팁
   - 호스트 폭에 맞춰 다시 그림(ResizeObserver)
   ========================================================= */
import { axis, dots } from './format.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** 0부터 시작하는 보기 좋은 축 최대값과 간격 */
export function niceScale(max) {
  if (!(max > 0)) return { max: 1, step: 1, flat: true };
  // 데이터 최대값 바로 위에서 끝나도록: 눈금 4~7개 중 여백이 가장 작은 보기 좋은 간격 선택
  const target = max * 1.01, pow = 10 ** Math.floor(Math.log10(max));
  let best = null;
  for (const p of [pow / 10, pow, pow * 10])
    for (const k of [1, 1.5, 2, 2.5, 3, 4, 5]) {
      const step = k * p, top = step * Math.ceil(target / step - 1e-9), ticks = Math.round(top / step);
      if (ticks < 3 || ticks > 8) continue;
      if (!best || top < best.max - 1e-9 || (Math.abs(top - best.max) < 1e-9 && step > best.step)) best = { max: top, step };
    }
  return best || { max: target, step: target / 4 };
}

/**
 * @param {HTMLElement} host
 * @param {object} o
 *  n: 데이터 개수, dates: 'YYYY-MM-DD'[] (x축 라벨),
 *  layers: [{type:'line', values, cls} | {type:'area', lower?, upper, cls}],
 *  dots: [{values, cls}] 커서 위치에 찍을 점, max?: y축 최대값(공통 스케일용),
 *  marks: [{i, label}] 세로 기준선, ends: [{values, cls, text}] 오른쪽 끝 라벨,
 *  tip: i => html, onSelect: i => void
 */
export function createChart(host, o) {
  let svg, ov, tipEl, geo, selected = 0;
  host.classList.add('chart');
  const wrap = host.parentElement;

  function draw() {
    const w = Math.max(260, host.clientWidth), h = Math.max(180, host.clientHeight);
    const small = w < 480;
    const n = o.n, all = o.layers.flatMap(l => l.type === 'area' ? l.upper : l.values);
    // o.min: 0이 아닌 바닥값. 간격에 맞춰 내림
    const dataMax = o.max ?? Math.max(...all);
    let lo = o.min > 0 ? o.min : 0, sc = niceScale(dataMax - lo);
    if (lo) { lo = Math.floor(lo / sc.step) * sc.step; sc = niceScale(dataMax - lo); lo = Math.floor(lo / sc.step) * sc.step; }
    const step = sc.step; let max = lo + sc.max; while (max < dataMax) max += step;
    const left = small ? 40 : 48, right = o.ends?.length ? (small ? 64 : 84) : 12, top = 22, bottom = h - 26;
    const x = i => left + (n === 1 ? 0 : i / (n - 1)) * (w - left - right);
    const y = v => bottom - (v - lo) / (max - lo) * (bottom - top);
    geo = { x, y, left, right, w, top, bottom, n };

    let s = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="presentation">`;
    for (let v = lo; v <= (sc.flat ? lo : max + 1e-6); v += step) {
      const yy = y(v).toFixed(1);
      s += `<line class="${v === lo ? 'base' : 'grid'}" x1="${left}" x2="${w - right}" y1="${yy}" y2="${yy}"/>`;
      s += `<text x="${left - 8}" y="${+yy + 4}" text-anchor="end">${axis(v)}</text>`;
    }
    // x축: 시작일 + 일정 연수 간격
    const pxPerYear = (w - left - right) / Math.max(1, (n - 1) / 12);
    const yearStep = [1, 2, 5, 10, 20, 25, 50].find(k => k * pxPerYear >= (small ? 48 : 60)) || 50;
    s += `<text x="${x(0)}" y="${h - 6}" text-anchor="start">${dots(o.dates[0])}</text>`;
    for (let yr = yearStep; yr * 12 < n - 1; yr += yearStep) {
      const xx = x(yr * 12);
      if (xx - x(0) < (small ? 60 : 72) || x(n - 1) - xx < (small ? 60 : 72)) continue;
      s += `<text x="${xx}" y="${h - 6}" text-anchor="middle">${yr}년</text>`;
    }
    s += `<text x="${x(n - 1)}" y="${h - 6}" text-anchor="end">${dots(o.dates[n - 1])}</text>`;

    const pts = (vals, from = 0, to = n - 1) => { let p = ''; for (let i = from; i <= to; i++) p += `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(vals[i]).toFixed(1)}`; return p; };
    const back = vals => { let p = ''; for (let i = n - 1; i >= 0; i--) p += `L${x(i).toFixed(1)},${y(vals ? vals[i] : lo).toFixed(1)}`; return p; };
    for (const l of o.layers) {
      if (l.type === 'area') s += `<path class="${l.cls}" d="${pts(l.upper)}${back(l.lower)}Z"/>`;
      else s += `<path class="${l.cls}" d="${pts(l.values)}"/>`;
    }
    for (const m of o.marks || []) {
      const xx = x(m.i).toFixed(1), anchor = m.i / n > .6 ? 'end' : 'start', dx = anchor === 'end' ? -8 : 8;
      s += `<line class="mark" x1="${xx}" x2="${xx}" y1="${top - 10}" y2="${bottom}"/>`;
      s += `<text class="mark-label" x="${+xx + dx}" y="${top - 6}" text-anchor="${anchor}">${esc(small && m.short ? m.short : m.label)}</text>`;
    }
    // 끝 라벨: 겹치지 않도록 최소 간격 보정
    const ends = (o.ends || []).map(e => ({ ...e, yy: y(e.values[n - 1]) })).sort((a, b) => a.yy - b.yy);
    for (let k = 1; k < ends.length; k++) if (ends[k].yy - ends[k - 1].yy < 16) ends[k].yy = ends[k - 1].yy + 16;
    for (const e of ends) s += `<text class="end-label ${e.cls}" x="${x(n - 1) + 8}" y="${(e.yy + 4).toFixed(1)}">${esc(e.text)}</text>`;

    s += `<g class="ov"></g><rect x="${left}" y="0" width="${w - left - right}" height="${h}" fill="transparent" class="hit"/></svg>`;
    host.innerHTML = s;
    svg = host.firstChild;
    ov = svg.querySelector('.ov');
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.hidden = true; wrap.append(tipEl); }
    const hit = svg.querySelector('.hit');
    const pick = e => {
      const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) * (w / r.width);
      const i = Math.round((px - left) / (w - left - right) * (n - 1));
      o.onSelect?.(Math.max(0, Math.min(n - 1, i)));
      tipEl.hidden = false;
    };
    hit.addEventListener('pointermove', pick);
    hit.addEventListener('pointerdown', pick);
    hit.addEventListener('pointerleave', () => { tipEl.hidden = true; });
    set(selected, false);
  }

  function set(i, showTip) {
    selected = i;
    if (!ov) return;
    const { x, y, top, bottom, w } = geo, xx = x(i);
    let s = `<line class="cursor" x1="${xx}" x2="${xx}" y1="${top}" y2="${bottom}"/>`;
    for (const d of o.dots || []) s += `<circle class="${d.cls}" cx="${xx}" cy="${y(d.values[i])}" r="5"/>`;
    ov.innerHTML = s;
    if (o.tip && tipEl) {
      tipEl.innerHTML = o.tip(i);
      const hostLeft = host.offsetLeft, scale = host.clientWidth / w;
      const half = tipEl.offsetWidth / 2 || 90;
      const left = Math.max(half, Math.min(host.clientWidth - half, xx * scale));
      tipEl.style.left = `${hostLeft + left}px`;
      tipEl.style.top = `${host.offsetTop + 4}px`;
      if (showTip === false) tipEl.hidden = true;
    }
  }

  const ro = new ResizeObserver(() => draw());
  ro.observe(host);
  draw();
  return { set: i => set(i), redraw: draw, destroy: () => { ro.disconnect(); tipEl?.remove(); } };
}
