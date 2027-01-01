# 보조배터리 기내 반입 확인

보조배터리의 모델명과 비행 조건을 넣으면, 2027년 1월 1일 이후 비행기에 들고 탈 수 있는지 알려 주는 휴대폰 웹 화면입니다. GenRank 2027 공모전 개발 트랙 출품작입니다.

[대한항공 공식 공지](https://www.koreanair.com/contents/footer/customer-support/notice/2026/2612-powerbanks-guide)에 따라 2027년 1월 1일 탑승분부터 100Wh를 넘는 보조배터리는 기내에 들고 탈 수 없습니다. 2026년 10~12월 AI 답변 216개를 2027년 대한항공 기준으로 다시 본 결과, 30,000mAh 이상을 100Wh 초과로 본 추정 제품이 27개 답변에 나왔고 그중 13개에는 비행기 주의가 없었습니다.

바로 열기: https://namgh98-star.github.io/powerbank-carry-on-check/

## 실행

`dist/index.html`을 브라우저로 열어도 됩니다. 설치할 것은 없습니다.

Node 24 이상에서:

```
node build.mjs     # dist/index.html, dist/m/<모델명>/index.html, dist/og.png, dist/sitemap.xml 생성
node --test        # 검사
node collect.mjs   # GenRank 답변 다시 집계. 환경변수 GENRANK_API_KEY 필요
```

## 사용한 GenRank API

`collect.mjs`에서 아래 공개 API 경로를 사용합니다 (`Authorization: Bearer $GENRANK_API_KEY`, 분당 10회·일 100회 한도).

```
GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko&week=YYYY-MM-DD
```

- `power-banks-ko` (가장 좋은 제품 질문)
- `chargers-power-banks-offer-value-ko` (가성비 질문)
- `electronics-power-best-general` (무선 제품 질문)

응답 원문(`data/raw/`)은 공개 저장소에 올리지 않으며, 집계 결과(`data/genrank-weeks.json`)와 화면 요약 수치만 반영합니다.

## 갱신과 검증

- 주간 갱신은 수동 실행입니다. 수집 성공 후 `node --test`와 `node build.mjs`를 실행하면 저장한 질문별 기간과 답변 수가 첫 화면 아래 API 집계에 반영됩니다. 수집이 실패했다면 기존 공개본을 유지합니다.
- 216개 중 27개와 13개는 2026년 10월 25일~12월 27일 시작 주에 대한 수동 검토 결과입니다. 다른 주의 통계를 섞지 않습니다. 재검토 때 `data/batteries.json`의 `sources.genrank.survey`와 표본 테스트·문서를 함께 변경합니다.
- 제품별 4주 공개 수치는 `products[].ai`와 `sources.genrank.week`를 함께 검증·갱신합니다. API 모델명 일치 건수와 구별합니다.
- 대한항공 기준을 공통으로 비교합니다. 다른 항공사의 추가 제한, 출발국 규정, 신규 리콜에 따라 결과가 달라질 수 있습니다. 기내 사용·충전·선반 보관과 위탁은 금지합니다.
- 내 가방은 이 기기의 브라우저에만 저장하며 서버로 보내지 않습니다. 받은 공유 링크로 연 가방은 저장하지 않습니다.
- 등록 정격 및 입력 용량이 충돌하면 승인하지 않습니다. 공유는 공개 사이트의 URL을 만드므로 수정판 배포 전에는 현재 공개본이 표시될 수 있습니다.
- 선택 사항으로 Playwright와 Chrome이 있는 환경에서 빌드 후 `node checks/browser.cjs`를 실행하면 두 화면 폭과 공유 결과를 로컬에서 확인할 수 있습니다.

## 문서

판정 규칙, 자료, 집계 결과, 아직 모르는 것은 [보조배터리-기내반입.md](보조배터리-기내반입.md)에 있습니다.

## 출처

- AI 답변: 출처: GenRank.com. 답변 216개의 집계는 직접 한 것으로 GenRank의 발표가 아닙니다.
- 리콜: 제품안전정보센터
- 제품 사양 출처: 36개 중 35개에 사양 자료 연결. INIU 25,600mAh는 모델 미확인으로 승인 보류. 상세 정보는 `data/batteries.json`의 `source`·`whSource`
- 색과 모양 참고: [ko-design-md](https://github.com/CaesiumY/ko-design-md)의 공개 문서(CC BY 4.0)를 참고해 고쳐 씀. 해당 회사들과 관계없는 서비스입니다.
- 글꼴: Pretendard(SIL Open Font License 1.1)

최종 결정은 항공사와 보안검색에서 합니다.
