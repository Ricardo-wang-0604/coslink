// CDP 截图：/b 约拍页 + 地图 tab（第 8 轮验收）
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9338;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-r8';
const BASE = 'http://127.0.0.1:5278';

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`,
  '--window-size=560,1000', 'about:blank',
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
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (method, params = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method, params })); return new Promise(r => pending.set(mid, r)); };

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });

async function shot(path, file, waitMs = 4000, clickMap = false) {
  await send('Page.navigate', { url: BASE + path });
  await sleep(waitMs);
  if (clickMap) {
    await send('Runtime.evaluate', {
      expression: `(() => { const b=[...document.querySelectorAll('button,div')].filter(e=>e.textContent.trim()==='\u5730\u56fe'); if(b.length) b[0].click(); return b.length; })()`,
      returnByValue: true,
    });
    await sleep(6000);
  }
  const s = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(file, Buffer.from(s.result.data, 'base64'));
  const txt = await send('Runtime.evaluate', { expression: 'document.body.innerText.slice(0,160).replace(/\\n/g," | ")', returnByValue: true });
  console.log(file, '→', txt.result?.result?.value);
}

await shot('/b', 'D:\\ds工作区\\coslink-app\\_r8_b.png', 4500);
await shot('/', 'D:\\ds工作区\\coslink-app\\_r8_map.png', 3500, true);

ws.close(); chrome.kill(); await sleep(500);
rmSync(PROF, { recursive: true, force: true });
process.exit(0);
