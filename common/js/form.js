export const formHTML = `<section aria-labelledby="input-heading" class="input-panel panel" id="input-panel">
<header class="panel-head">
<div><h2 id="input-heading">공통 대출 정보</h2><p class="sharehint">모든 계산기에 함께 적용돼요</p></div>
<button class="reset" id="reset" type="button">
       <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 1 3 6.7M3 5v7h7"/></svg> 초기화
      </button>
<button class="head-toggle" aria-label="공통 대출 정보 접기·펼치기" aria-controls="loan-form" aria-expanded="true" id="input-toggle" type="button"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></svg></button></header><div id="input-summary" hidden></div><form id="loan-form" novalidate="">
<div class="input-scroll">
<section class="input-card">
<div class="field-heading"><label for="amount">
         대출 금액
        </label><div class="quick-buttons">
<button data-add="100000000" type="button">
          +1억
         </button>
<button data-add="10000000" type="button">
          +1천만
         </button>
<button data-add="1000000" type="button">
          +1백만
         </button>
</div></div>
<div class="amount-field">
<input autocomplete="off" id="amount" inputmode="numeric" value="0"/>
<span>
          원
         </span>
</div>


</section>
<section class="input-card">
<div class="field-heading"><label for="years">
         대출 기간
        </label><div class="quick-buttons">
<button data-quick-field="years" data-quick-value="10" type="button">
          +10년
         </button>
<button data-quick-field="years" data-quick-value="5" type="button">
          +5년
         </button>
<button data-quick-field="years" data-quick-value="1" type="button">
          +1년
         </button>
</div></div>
<div class="stepper">

<div>
<input autocomplete="off" id="years" inputmode="numeric" placeholder="예: 30" value="30"/>
<span>
           년
          </span>
</div>

</div>

</section>
<section class="input-card">
<div class="field-heading"><label for="rate">
         연 금리
        </label><div class="quick-buttons">
<button data-quick-field="rate" data-quick-value="1.0" type="button">
          +1.0
         </button>
<button data-quick-field="rate" data-quick-value="0.1" type="button">
          +0.1
         </button>
<button data-quick-field="rate" data-quick-value="0.01" type="button">
          +0.01
         </button>
</div></div>
<div class="stepper">

<div>
<input autocomplete="off" id="rate" inputmode="decimal" placeholder="예: 4.25" value="4.00"/>
<span>
           %
          </span>
</div>

</div>

</section>
<section class="input-card">
<label for="date-open">
         대출 실행일
        </label>
<div class="date-field"><input id="date" type="hidden"/><button aria-haspopup="dialog" id="date-open" type="button"><span id="date-label"></span><span aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2m4 0h2"/></svg></span></button></div><dialog aria-label="대출 실행일 선택" id="date-dialog"><div class="calendar-head"><button id="cal-prev" type="button" aria-label="이전">‹</button><button id="cal-year" type="button" aria-label="연도 선택"></button><button id="cal-month" type="button" aria-label="월 선택"></button><button id="cal-next" type="button" aria-label="다음">›</button></div><div class="calendar-content"><div id="cal-range" hidden><button id="cal-group-prev" type="button" aria-label="이전 연도 그룹">‹</button><span id="cal-range-text"></span><button id="cal-group-next" type="button" aria-label="다음 연도 그룹">›</button></div><div class="calendar-grid" id="cal-grid"></div><div id="cal-limits" hidden></div></div><div class="calendar-actions"><button id="cal-today" type="button">오늘</button><div id="cal-selected" aria-live="polite"></div><button id="cal-confirm" type="button">선택 완료</button></div></dialog>
</section>
<section class="input-card fee-card">
<div class="field-heading"><label for="fee">중도상환수수료율</label><div class="quick-buttons">
<button data-quick-field="fee" data-quick-value="0.1" type="button">+0.1</button>
<button data-quick-field="fee" data-quick-value="0.05" type="button">+0.05</button>
<button data-quick-field="fee" data-quick-value="0.01" type="button">+0.01</button>
</div></div>
<div class="stepper"><div><input autocomplete="off" id="fee" inputmode="decimal" value="0.00"/><span>%</span></div></div>
<p class="field-note">실행일부터 3년간 매일 줄어요</p>
</section>
<p class="error" hidden="" id="error" role="alert">
</p>
</div>
<div class="form-action">
<button class="primary" disabled="" id="calculate" type="submit">
        계산하기
       </button>
</div>
</form>
</section>`;
