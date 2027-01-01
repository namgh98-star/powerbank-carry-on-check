// dist/ 화면을 헤드리스 Chrome/Edge로 직접 검증한다. (외부 패키지 불필요, Node 24+)
// 실행: node checks/browser.cjs
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const distDir = path.join(process.cwd(), 'dist');
const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-check-'));
const mime = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.xml': 'application/xml; charset=utf-8' };

const chromePath = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => fs.existsSync(p));

if (!chromePath) {
  console.error('Chrome/Edge executable not found');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    let p = path.join(distDir, decodeURIComponent(u.pathname));
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
    res.end(fs.readFileSync(p));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const port = 9355;
  const browser = spawn(chromePath, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });

  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      try { const r = await fetch(`http://127.0.0.1:${port}/json/list`); if (r.ok) { targets = await r.json(); break; } } catch {}
      await sleep(150);
    }
    if (!targets) throw new Error('CDP timeout');

    const ws = new WebSocket((targets.find((t) => t.type === 'page') || targets[0]).webSocketDebuggerUrl);
    let seq = 0;
    const pending = new Map();
    const errors = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
      else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
      else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    });
    await new Promise((r) => ws.addEventListener('open', r));

    const send = (method, params = {}) => new Promise((res) => { const n = ++seq; pending.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description || ''));
      return r.result.value;
    };
    const setVp = (width, height = 760) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    const go = async (rel) => {
      await send('Page.navigate', { url: baseUrl + (rel.startsWith('/') ? rel : '/' + rel) });
      await sleep(260);
    };
    const wide = async (label) => {
      const ov = await evalJs('document.documentElement.scrollWidth - document.documentElement.clientWidth');
      assert.ok(ov <= 1, `${label} overflow ${ov}`);
    };
    // 누르는 자리 높이 44px. 글 속 링크와 체크박스는 제외
    const small = async (label) => {
      const list = await evalJs('[...document.querySelectorAll("button, summary")].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.trim() + " " + e.getBoundingClientRect().height)');
      assert.deepEqual(list, [], `${label} 작은 버튼`);
    };
    const ver = () => evalJs('document.querySelector(".verdict-title")?.textContent?.trim() || ""');

    await send('Page.enable');
    await send('Runtime.enable');

    // 1. 320px & 360px 레이아웃 + 검색 시 조사 상자 숨김 + /m/ 전체 페이지
    for (const width of [320, 360, 390]) {
      await setVp(width);
      await go('');
      await wide(`home-${width}`);
      await small(`home-${width}`);
      await evalJs('document.querySelector("[data-act=toggleCap]").click()');
      await sleep(100);
      await wide(`cap-${width}`);
      assert.ok(await evalJs('document.getElementById("capWh").parentElement.getBoundingClientRect().right <= document.querySelector(".cappanel").getBoundingClientRect().right'), `Wh 칸이 상자 안에 있음 ${width}`);
      await evalJs('document.querySelector("[data-act=toggleCap]").click()');
      await sleep(100);
      assert.equal(await evalJs('document.getElementById("surveyWrap")?.hidden'), false, '빈 검색 시 조사 상자 표시');
      await evalJs('(() => { const q = document.getElementById("q"); q.value = "EB-P3400"; q.dispatchEvent(new Event("input", { bubbles: true })); })()');
      await sleep(100);
      assert.equal(await evalJs('document.getElementById("surveyWrap")?.hidden'), true, '검색어 입력 시 조사 상자 숨김');
      assert.equal(await evalJs('document.querySelector(".instant-box .badge")?.textContent'), '반입 가능');
      await evalJs('document.querySelector("[data-act=setTab][data-val=ai]").click()');
      await sleep(120);
      await wide(`ai-${width}`);
      for (const slug of fs.readdirSync(path.join(distDir, 'm'))) {
        await go(`m/${slug}/`);
        await wide(`m-${slug}-${width}`);
        assert.ok(await ver(), `empty verdict on /m/${slug}/`);
      }
      await go('?q=' + 'X'.repeat(80) + '&mah=20000');
      await wide(`long-${width}`);
      console.log(width, 'layout OK');
    }

    // 2. 공유 링크 및 충돌/경계 판정
    await setVp(360);
    const shareCases = [
      ['m/EB-P3400/?n=5', '반입 불가'],
      ['m/EB-P3400/?n=-1', '확인 필요'],
      ['m/EB-P3400/?n=0', '확인 필요'],
      ['m/EB-P3400/?n=2', '반입 가능'],
      ['m/EB-P3400/?mah=40000', '반입 불가'],
      ['m/3007PD/?mah=20000', '반입 불가'],
      ['m/PB2030MI/?a=' + encodeURIComponent('제주항공') + '&n=2&cn=1&ccc=1&b=1', '반입 불가'],
      ['?q=ICN-MP36-10K&cn=1&ccc=1', '반입 불가'],
      ['?q=A1647&b=1', '반입 불가'],
      ['?q=EB-P3400&mah=20000abc', '확인 필요'],
      ['?q=PB2030M1&mah=20000', '확인 필요'],
    ];
    for (const [url, expected] of shareCases) {
      await go(url);
      assert.equal(await ver(), expected, url);
    }

    // 3. A1647 제조분 토글 및 앤커 링크 유지
    await go('?q=A1647');
    for (const choice of ['no', 'yes', '']) {
      await evalJs(`document.querySelector('[data-act="unitBatch"][data-val="${choice}"]').click()`);
      await sleep(100);
      assert.equal(await ver(), choice === 'yes' ? '반입 불가' : '확인 필요', `A1647 ${choice}`);
      assert.equal(await evalJs('[...document.querySelectorAll("a")].some((a) => a.href.includes("anker.com/rc2506"))'), true, 'A1647 anker link');
    }

    // 4. 내 가방 3개 대한항공 -> "1인 2개 초과" & pb2 공유 복원
    const pb2Ke3 = encodeURIComponent(JSON.stringify({
      trip: { airline: '대한항공', count: 1, route: 'general' },
      unit: null,
      bag: [{ model: 'EB-P3400' }, { model: 'EB-P4520' }, { model: 'A1664' }],
    }));
    await go('?pb2=' + pb2Ke3);
    assert.equal(await ver(), '반입 불가');
    assert.equal(await evalJs('document.querySelector(".verdict-reasons")?.textContent?.includes("1인 2개 초과")'), true);

    // 5. 가방은 새로고침 뒤에도 남고, 받은 공유 링크가 내 가방을 덮어쓰지 않음
    const count = () => evalJs('document.querySelectorAll(".bag-item").length');
    const openBag = async () => { await evalJs('document.querySelector("[data-act=setTab][data-val=bag]").click()'); await sleep(100); };
    await go('');
    await evalJs('["EB-P3400", "PB2030MI"].forEach((id) => document.querySelector(`[data-act=quickBag][data-id="${id}"]`).click())');
    await go('?n=-1');
    await openBag();
    assert.equal(await count(), 2, '새로고침 뒤 가방 유지');
    await wide('bag');
    await small('bag');
    await go('?pb2=' + pb2Ke3);
    assert.equal(await count(), 3);
    await go('');
    await openBag();
    assert.equal(await count(), 2, '공유 링크가 내 가방을 덮어쓰지 않음');
    await evalJs('document.querySelector("[data-act=clearBag]").click()');
    await go('');
    await openBag();
    assert.equal(await count(), 0, '비운 가방은 빈 채로 유지');
    await evalJs('localStorage.setItem("powerbank-bag", "깨진 값")');
    await go('');
    await openBag();
    assert.equal(await count(), 0, '깨진 저장값은 무시');

    assert.deepEqual(errors, []);
    console.log('browser passed');
    ws.close();
  } finally {
    browser.kill();
    server.close();
    await sleep(250);
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

run().catch((e) => { console.error(e); process.exitCode = 1; });
