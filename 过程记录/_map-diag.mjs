// 地图诊断：瓦片到底在哪、容器多大
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9348;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-diag';
const BASE = 'http://127.0.0.1:5290';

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
    } catch {}
    await sleep(400);
  }
  throw new Error('cdp fail');
}
const ws = new WebSocket(await getWs());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
const netFails = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Network.loadingFailed') netFails.push(m.params);
};
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });

await send('Page.navigate', { url: BASE + '/' });
await sleep(2600);
await js(`(() => { const cb=document.querySelector('input[type=checkbox]'); if(cb&&!cb.checked) cb.click();
  const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='继续使用'); if(b)b.click(); })()`);
await sleep(800);
await js(`(() => { const b=[...document.querySelectorAll('button,div')].filter(e=>e.textContent.trim()==='\u5730\u56fe'); if(b.length) b[0].click(); })()`);
await sleep(10000);

const diag = await js(`(() => {
  const container = document.querySelector('.leaflet-container');
  const pane = document.querySelector('.leaflet-tile-pane');
  const tiles = [...document.querySelectorAll('img.leaflet-tile')];
  const cr = container ? container.getBoundingClientRect() : null;
  const pr = pane ? pane.getBoundingClientRect() : null;
  return JSON.stringify({
    container: cr ? {w: Math.round(cr.width), h: Math.round(cr.height), top: Math.round(cr.top)} : null,
    pane: pr ? {w: Math.round(pr.width), h: Math.round(pr.height), opacity: getComputedStyle(pane).opacity, visibility: getComputedStyle(pane).visibility} : null,
    tileCount: tiles.length,
    tiles: tiles.slice(0, 8).map(t => {
      const r = t.getBoundingClientRect();
      return {
        src: t.src.replace('https://', '').slice(0, 46),
        nw: t.naturalWidth,
        box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
        op: getComputedStyle(t).opacity,
        vis: getComputedStyle(t).visibility,
        disp: getComputedStyle(t).display,
      };
    }),
    innerText: (document.body.innerText || '').trim().slice(0, 120).replace(/\\n/g, ' | ')
  });
})()`);

console.log(diag);

// 直接在页面里 fetch 一张瓦片，看真实网络结果
const fetchTest = await js(`(async () => {
  try {
    const r = await fetch('https://a.tile.openstreetmap.org/7/106/53.png', { mode: 'no-cors' });
    return 'fetch ok type=' + r.type + ' status=' + r.status;
  } catch (e) { return 'fetch failed: ' + e.message; }
})()`);
console.log('瓦片直连:', fetchTest);
console.log('网络失败条数:', netFails.length);
netFails.slice(0, 5).forEach(f => console.log('  ', f.errorText, (f.blockedReason || ''), (f.corsErrorStatus?.corsError || '')));

ws.close(); chrome.kill(); await sleep(400);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
