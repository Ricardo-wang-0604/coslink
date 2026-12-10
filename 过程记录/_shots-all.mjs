// 全页面截图：逐页访问并存图，用于整体预览
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync, mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9342;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-shots';
const BASE = 'http://127.0.0.1:5278';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\预览';
mkdirSync(OUT, { recursive: true });

const PAGES = [
  ['/', '01-发现页-列表', false],
  ['/', '02-发现页-地图', true],
  ['/e/e-demo-01', '03-漫展详情', false],
  ['/e/e-demo-04', '04-联动餐厅', false],
  ['/t/t-demo-1', '05-团队阵容表', false],
  ['/m', '06-消息列表', false],
  ['/b', '07-约拍广场', false],
  ['/me', '08-我的与隐私', false],
  ['/p/u-demo-02', '09-服务方主页', false],
  ['/t/new', '10-创建团队', false],
  ['/e/new', '11-提交活动', false],
  ['/terms', '12-用户协议', false],
];

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`,
  '--window-size=420,1000', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const l = await r.json();
      const p = l.find(t => t.type === 'page');
      if (p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl;
    } catch { /* wait */ }
    await sleep(400);
  }
  throw new Error('cdp fail');
}

const ws = new WebSocket(await getWs());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 120));
  }
};
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => pending.set(mid, r)); };

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });

// 先把首次协议点掉，否则每张图都被弹层盖住
await send('Page.navigate', { url: BASE + '/' });
await sleep(2600);
const agree = await send('Runtime.evaluate', {
  expression: `(() => {
    const cb = document.querySelector('input[type=checkbox]');
    if (cb && !cb.checked) cb.click();
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '继续使用');
    if (btn) { btn.click(); return 'clicked'; }
    return 'no-button';
  })()`,
  returnByValue: true,
});
console.log('协议弹层处理：', agree.result?.result?.value);
await sleep(1500);

const results = [];
for (const [path, name, clickMap] of PAGES) {
  errors.length = 0;
  await send('Page.navigate', { url: BASE + path });
  await sleep(2800);
  if (clickMap) {
    await send('Runtime.evaluate', {
      expression: `(() => { const b=[...document.querySelectorAll('button,div')].filter(e=>e.textContent.trim()==='\u5730\u56fe'); if(b.length) b[0].click(); return 1; })()`,
      returnByValue: true,
    });
    await sleep(6000);
  }
  // 拉伸到内容高度，避免截断
  const h = await send('Runtime.evaluate', {
    expression: `Math.min(Math.max(document.body.scrollHeight, 900), 2600)`,
    returnByValue: true,
  });
  const height = Math.min(Math.max(h.result?.result?.value ?? 900, 900), 2600);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 2, mobile: true });
  await sleep(700);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}\\${name}.png`, Buffer.from(shot.result.data, 'base64'));
  results.push({ name, path, height, errors: errors.length });
  console.log(`${name.padEnd(14)} h=${height}  err=${errors.length}`);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });
}

writeFileSync('D:\\ds工作区\\coslink-app\\过程记录\\预览\\_index.json', JSON.stringify(results, null, 2));
ws.close(); chrome.kill(); await sleep(500);
rmSync(PROF, { recursive: true, force: true });
process.exit(0);
