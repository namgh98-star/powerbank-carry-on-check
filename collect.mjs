// GenRank 질문 3개의 주별 AI 답변을 받아 제품 등장 횟수를 센다. 실행: node collect.mjs (환경변수 GENRANK_API_KEY 필요)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { data, norm, phrases } from './judge.mjs';

const at = (p) => new URL(p, import.meta.url);
const WEEKS = 12; // 질문 3개 × 12주 = 36회. 키 한도는 하루 100회, 1분 10회.

export function tally(results) {
  const count = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
  const summary = { weeks: [...new Set(results.map((r) => r.week_start))].sort(), answers: 0, products: {}, recalls: {} };
  const review = [];
  for (const { week_start, responses } of results) {
    // 다른 주의 답변이 섞여 와도 두 번 세지 않는다.
    for (const a of responses.filter((x) => x.status === 'ok' && (x.week_start ?? week_start) === week_start)) {
      summary.answers++;
      const lines = [...a.response_text.split('\n'), ...a.entities.map((e) => e.name)].map((l) => l.trim()).filter(Boolean);
      const plain = (l) => l.replace(/https?:\/\/\S+/g, ' ').replace(/[^\p{L}\p{N}\s.-]/gu, ' '); // 링크 주소와 **굵은 글씨** 표시 제거
      const typed = new Set(lines.flatMap((l) => [...phrases(plain(l))]));
      // 21700은 전지 규격 이름이기도 해서 답변에 나왔다고 리콜 제품은 아니다.
      const named = (models) => models.some((m) => m !== '21700' && typed.has(norm(m)));
      for (const p of data.products) if (named([p.name, ...p.models])) count(summary.products, p.name);
      for (const r of data.recalls) if (named(r.models)) count(summary.recalls, `${r.brand} ${r.models[0]}`);
      for (const line of new Set(lines)) {
        const mah = [...line.matchAll(/([\d,.]+)\s*(만)?\s*mAh/gi)].map((m) => parseFloat(m[1].replace(/,/g, '')) * (m[2] ? 10000 : 1));
        const wh = [...line.matchAll(/([\d,.]+)\s*Wh/gi)].map((m) => parseFloat(m[1].replace(/,/g, '')));
        if (mah.some((n) => n > 25000) || wh.some((n) => n > data.rule.maxWh)) review.push({ week: week_start, ai: a.model_id, line });
      }
    }
  }
  return { summary, review };
}

const wait = (s) => new Promise((ok) => setTimeout(ok, s * 1000));

async function read(slug, week, key) {
  const url = `https://www.genrank.com/api/v2/questions/${slug}/results?language=ko${week ? `&week=${week}` : ''}`;
  for (let tries = 0; tries < 3; tries++) {
    await wait(6.5);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
    const body = await res.json();
    if (res.ok) return body;
    if (body.code === 'WEEK_NOT_MEASURED') return null;
    if (body.code !== 'RATE_LIMITED' && body.code !== 'UNAVAILABLE') throw new Error(`${res.status} ${body.code}: ${body.error}`);
    await wait(+res.headers.get('retry-after') || 60);
  }
  throw new Error(`${slug} ${week}: 세 번 시도했지만 받지 못함`);
}

async function main() {
  const key = process.env.GENRANK_API_KEY?.replace(/[^\x21-\x7e]/g, ''); // 붙여 넣을 때 딸려 온 제어 문자 제거
  if (!key) throw new Error('환경변수 GENRANK_API_KEY가 없음');
  mkdirSync(at('data/raw'), { recursive: true });
  const out = { credit: data.sources.genrank.credit, questions: {} }, review = [];
  for (const q of ['best', 'value', 'magnetic']) {
    const slug = data.sources.genrank[q].split('/').pop();
    const results = [];
    let week = '';
    for (let i = 0; i < WEEKS; i++) {
      const file = at(`data/raw/${slug}-${week}.json`);
      const r = week && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : await read(slug, week, key);
      if (!r) break;
      writeFileSync(at(`data/raw/${slug}-${r.week_start}.json`), JSON.stringify(r));
      results.push(r);
      week = new Date(Date.parse(r.week_start) - 7 * 864e5).toISOString().slice(0, 10);
    }
    const t = tally(results);
    out.questions[q] = t.summary;
    review.push(...t.review.map((x) => ({ question: q, ...x })));
    console.log(q, t.summary);
  }
  writeFileSync(at('data/genrank-weeks.json'), `${JSON.stringify(out, null, 2)}\n`);
  writeFileSync(at('data/raw/review.json'), JSON.stringify(review, null, 2));
  console.log(`용량 확인 필요 ${review.length}줄: data/raw/review.json`);
}

if (import.meta.main) await main();
