// 全路由审计 v2：含新增页面，并自动发现一个会话 URL
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync, mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9344;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-audit2';
const BASE = 'http://127.0.0.1:5290';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\预览';
mkdirSync(OUT, { recursive: true });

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
let id = 0; const pending = new Map(); let errs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errs.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 160));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push('ERROR: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 160));
};
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => pending.set(mid, r)); };
const evalJs = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });

// 先过协议弹层
await send('Page.navigate', { url: BASE + '/' });
await sleep(2600);
await evalJs(`(() => {
  const cb = document.querySelector('input[type=checkbox]');
  if (cb && !cb.checked) cb.click();
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '继续使用');
  if (b) b.click();
})()`);
await sleep(1200);

// 自动发现一个会话 id
await send('Page.navigate', { url: BASE + '/m' });
await sleep(2600);
const convHref = await evalJs(`(() => {
  const a = [...document.querySelectorAll('a[href^="/m/"]')][0];
  return a ? a.getAttribute('href') : null;
})()`);
console.log('发现会话：', convHref ?? '没找到');

const ROUTES = [
  ['/', '01-发现页'],
  ['/e/e-demo-01', '03-漫展详情'],
  ['/e/new', '11-提交活动'],
  ['/t/t-demo-1', '05-团队阵容表'],
  ['/m', '06-消息列表'],
  convHref ? [convHref, '13-团队会话'] : null,
  ['/b', '07-约拍广场'],
  ['/me', '08-我的'],
  ['/me/edit', '14-资料编辑'],
  ['/register', '15-注册'],
  ['/onboarding', '16-引导'],
  ['/p/u-demo-02', '09-服务方主页'],
  ['/terms', '12-用户协议'],
].filter(Boolean);

const rows = [];
for (const [path, name] of ROUTES) {
  errs = [];
  await send('Page.navigate', { url: BASE + path });
  await sleep(2600);
  const probe = await evalJs(`(() => {
    const de = document.documentElement;
    return JSON.stringify({
      textLen: (document.body.innerText || '').trim().length,
      overflow: de.scrollWidth - window.innerWidth,
      imgs: document.querySelectorAll('img').length
    });
  })()`);
  const p = JSON.parse(probe ?? '{}');
  const errList = [...errs];

  const h = await evalJs(`Math.min(Math.max(document.body.scrollHeight, 900), 2400)`);
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: Math.min(Math.max(h ?? 900, 900), 2400), deviceScaleFactor: 2, mobile: true });
  await sleep(600);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}\\${name}.png`, Buffer.from(shot.result.data, 'base64'));
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });

  const flag = errList.length ? '✗' : (p.textLen < 20 ? '⚠' : '✓');
  console.log(`${flag} ${name.padEnd(12)} ${path.padEnd(18)} 文字${String(p.textLen).padStart(4)} 图${String(p.imgs).padStart(2)} 溢出${String(p.overflow).padStart(3)}px 错${errList.length}`);
  errList.slice(0, 2).forEach(e => console.log('     ' + e));
  rows.push({ name, path, ...p, errors: errList });
}

const bad = rows.filter(r => r.errors.length || r.textLen < 20 || r.overflow > 2);
console.log('\n' + '='.repeat(64));
console.log(`  ${rows.length} 个页面，问题页 ${bad.length} 个`);
bad.forEach(b => console.log(`   ⚠ ${b.name} ${b.path}｜文字${b.textLen}｜溢出${b.overflow}｜错${b.errors.length}`));
console.log('='.repeat(64));
writeFileSync('D:\\ds工作区\\coslink-app\\过程记录\\审计报告-v2.json', JSON.stringify(rows, null, 2));
ws.close(); chrome.kill(); await sleep(400);
rmSync(PROF, { recursive: true, force: true });
process.exit(0);
