# 소담히스 금융 통합 계산기

대출 정보를 한 번만 입력하면 여러 금융 계산기에서 함께 쓰는 정적 웹 계산기입니다.
배포: https://sodam-hees.github.io/finance/

## 실행
- 빌드 도구 없음(HTML + JS ES modules). 폴더를 VS Code로 열고 Live Server로 `index.html` 실행.
- `npm test`: 계산 엔진 테스트 (Node.js).

## 폴더 구조
```
index.html                 메인 (공통 대출 정보 + 계산기 메뉴 4개)
common/css/app.css         디자인 시스템
common/js/finance.js       대출 계산 엔진 (원리금균등·원금균등)
common/js/relocation-calc.js   주담대 유지 vs 이주비 갈아타기 계산
common/js/relocation-modes.js  이주비 이자방식(매월·후불·후불+매달 상환·무이자) 계산
common/js/charts.js        SVG 그래프
common/js/format.js        금액·날짜 표시 형식
common/js/form.js, inputs.js   공통 대출 정보 입력 + 달력 (sessionStorage: sodam-hees-loan-v1)
common/js/datepicker.js    받는 달·입주 예정 등 날짜 선택
common/js/mv-store.js      이주비 조건 공유 (두 이주비 계산기, sessionStorage: sodam-hees-mv-v1)
loan/                      대출 상환방식 비교
relocation/                주담대 전환 비교 (유지 vs 이주비 갈아타기)
interest/                  이주비 이자방식 비교
early/                     중도상환 계산기 (준비 중)
tests/                     계산 테스트
```

## 개발 이력

### v1.7.1 (2026-12-18) 전체 시안 반영
- 메인 메뉴 4개: 상환방식 비교 / 주담대 전환 비교 / 이주비 이자방식 비교 / 중도상환(준비 중: 카드 전체 흐리게, 작은 회색 배지, 클릭 안 됨).
- 공통 대출 정보 기본값 0(금액·기간·금리·수수료율), 날짜는 오늘. 중도상환수수료율을 공통 대출 정보에 추가.
- 주담대 전환 비교: 이주비 금액, 받는 날 ~ 입주 예정, 금리·이자 방식, 입력 바 두 개 따로 접기, 누적 비용·매달 내는 돈·남은 원금 그래프, 손익분기 금리, 역전·재역전 시점.
- 이주비 이자방식 비교: 요약 카드 4개, 입주 뒤 주담대까지 이어지는 그래프, 후불 중 매달 상환액 슬라이더, 상환액별 손익표(예금 비교), 월별 일정.
- 두 이주비 계산기의 이주비 조건 공유, 서로 오가는 링크. 모바일 화면 축소(헤더, 입력칸, 표·그래프 글씨).
- 계산 테스트 18개 통과.

### v1.6.1 (2026-12-13) GitHub 첫 배포
- 메인, 대출 상환방식 비교 계산기 공개.
