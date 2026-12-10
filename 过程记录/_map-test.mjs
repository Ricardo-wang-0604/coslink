// 地图验收：瓦片加载 / 断网降级
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9346;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-map';
const BASE = 'http://127.0.0.1:5290';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\预览';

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
let id = 0; const pending = new Map(); const errs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 140));
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 140));
};
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });

async function openMapAndProbe(tag) {
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(2600);
  await js(`(() => { const cb=document.querySelector('input[type=checkbox]'); if(cb&&!cb.checked) cb.click();
    const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='继续使用'); if(b)b.click(); })()`);
  await sleep(800);
  await js(`(() => { const b=[...document.querySelectorAll('button,div')].filter(e=>e.textContent.trim()==='\u5730\u56fe'); if(b.length) b[0].click(); })()`);
  await sleep(9000);

  const probe = await js(`(() => {
    const tiles = [...document.querySelectorAll('img.leaflet-tile')];
    const loaded = tiles.filter(t => t.complete && t.naturalWidth > 0).length;
    const pins = document.querySelectorAll('.leaflet-marker-icon').length;
    const de = document.documentElement;
    return JSON.stringify({
      tiles: tiles.length, loaded, pins,
      textLen: (document.body.innerText || '').trim().length,
      overflow: de.scrollWidth - window.innerWidth,
    });
  })()`);
  const p = JSON.parse(probe ?? '{}');
  console.log(`[${tag}] 瓦片 ${p.loaded}/${p.tiles} 加载成功 ｜ 标记 ${p.pins} 个 ｜ 文字 ${p.textLen} ｜ 溢出 ${p.overflow}px ｜ 错误 ${errs.length}`);
  errs.slice(0, 3).forEach(e => console.log('    ' + e));
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1200, deviceScaleFactor: 2, mobile: true });
  await sleep(600);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}\\${tag}.png`, Buffer.from(shot.result.data, 'base64'));
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });
  return p;
}

await openMapAndProbe('17-地图-在线');

// 断网
errs.length = 0;
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
await openMapAndProbe('18-地图-断网');
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

ws.close(); chrome.kill(); await sleep(400);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
