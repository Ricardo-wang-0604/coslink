// 六档宽度溢出实测 + 截图
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync, mkdirSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9368;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-verify';
const BASE = 'http://127.0.0.1:5290/coslink';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\视觉验收';
mkdirSync(OUT, { recursive: true });

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`, '--window-size=1440,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
async function getWs() {
  for (let i = 0; i < 40; i++) {
    try { const l = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json(); const p = l.find(t => t.type === 'page'); if (p?.webSocketDebuggerUrl) return p.webSocketDebuggerUrl; } catch {}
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
  if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 120));
};
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Runtime.enable'); await send('Page.enable');

async function vp(w, h) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 700 });
  await sleep(900);
}
async function agree() {
  await js(`(() => { const cb=document.querySelector('input[type=checkbox]'); if(cb&&!cb.checked) cb.click();
    const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='继续使用'); if(b)b.click(); })()`);
  await sleep(900);
}
async function go(path) {
  await send('Page.navigate', { url: BASE + path });
  await sleep(3200);
  await agree();
  await sleep(500);
}
const measure = async () => JSON.parse(await js(`(() => {
  const de = document.documentElement;
  return JSON.stringify({ vw: window.innerWidth, docW: de.scrollWidth, bodyW: document.body.scrollWidth });
})()`) ?? '{}');

// 登录
await vp(390, 900);
await go('/welcome');
await js(`(() => { const b=[...document.querySelectorAll('button,a')].find(x=>/演示/.test(x.textContent)); if(b) b.click(); })()`);
await sleep(2600);

const WIDTHS = [375, 390, 430, 768, 1280, 1440];
for (const path of ['/', '/t/t-demo-1']) {
  console.log(`\n=== ${path} ===`);
  for (const w of WIDTHS) {
    await vp(w, 900);
    await go(path);
    const m = await measure();
    const over = m.docW - m.vw;
    console.log(`  ${String(w).padStart(4)}px → vw=${m.vw} docW=${m.docW}  ${over > 1 ? '✗ 溢出 ' + over + 'px' : '✓ 无溢出'}`);
  }
}

// 截图
await vp(390, 900); await go('/'); await agree();
let h = Math.min(Math.max(await js('document.body.scrollHeight') ?? 900, 900), 3000);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: h, deviceScaleFactor: 2, mobile: true });
await sleep(600);
let s = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(`${OUT}\\C1-发现页-390.png`, Buffer.from(s.result.data, 'base64'));

await vp(1280, 1000); await go('/'); await agree();
h = Math.min(Math.max(await js('document.body.scrollHeight') ?? 900, 900), 2600);
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: h, deviceScaleFactor: 1, mobile: false });
await sleep(600);
s = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(`${OUT}\\C2-发现页-1280.png`, Buffer.from(s.result.data, 'base64'));

await vp(390, 900); await go('/t/t-demo-1'); await agree();
h = Math.min(Math.max(await js('document.body.scrollHeight') ?? 900, 900), 3200);
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: h, deviceScaleFactor: 2, mobile: true });
await sleep(600);
s = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(`${OUT}\\C3-团队详情-390.png`, Buffer.from(s.result.data, 'base64'));
console.log('\n截图已存，err =', errs.length);

ws.close(); chrome.kill(); await sleep(300);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
