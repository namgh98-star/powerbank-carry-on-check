# 보조배터리 기내 반입 확인

보조배터리의 모델명과 용량을 적으면, 이번 비행기에 들고 탈 수 있는지 알려 주는 휴대폰 웹 화면입니다. GenRank 2027 공모전 개발 트랙 출품작입니다.

2027년 1월 1일 탑승분부터 100Wh를 넘는 보조배터리는 기내에 들고 탈 수 없습니다. 그런데 GenRank의 보조배터리 질문 3개에 달린 10주치 AI 답변 216개를 직접 세어 보니, 27개에 100Wh를 넘는 제품이 나왔습니다. 표시 용량 30,000mAh 이상을 100Wh 초과로 추정한 값입니다.

바로 열기: https://namgh98-star.github.io/powerbank-carry-on-check/

## 실행

`dist/index.html`을 브라우저로 열어도 됩니다. 설치할 것은 없습니다.

Node 24 이상에서:

```
node build.mjs     # dist/index.html 다시 만들기
node --test        # 검사
node collect.mjs   # GenRank 답변 다시 집계. 환경변수 GENRANK_API_KEY 필요
```

## 문서

판정 규칙, 자료, 집계 결과, 아직 모르는 것은 [보조배터리-기내반입.md](보조배터리-기내반입.md)에 있습니다.

## 출처

- AI 답변: 출처: GenRank.com. 답변 216개의 집계는 직접 한 것으로 GenRank의 발표가 아닙니다.
- 리콜: 제품안전정보센터
- 색과 모양 참고: [ko-design-md](https://github.com/CaesiumY/ko-design-md)의 토스, 쏘카 문서(CC BY 4.0)를 참고해 고쳐 씀. 두 회사와 관계없는 서비스입니다.
- 글꼴: Pretendard(SIL Open Font License 1.1)

최종 결정은 항공사와 보안검색에서 합니다.
