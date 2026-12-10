// 地图验收 v2：街道级缩放 + 断网降级
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9354;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-zoom';
const BASE = 'http://127.0.0.1:5290';
const OUT = 'D:\\ds工作区\\coslink-app\\过程记录\\预览';

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`, '--window-size=420,1000', 'about:blank'], { stdio: 'ignore' });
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
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
const send = (m, p = {}) => { const mid = ++id; ws.send(JSON.stringify({ id: mid, method: m, params: p })); return new Promise(r => pending.set(mid, r)); };
const js = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 900, deviceScaleFactor: 2, mobile: true });

async function gotoMap() {
  await send('Page.navigate', { url: BASE + '/' });
  await sleep(2500);
  await js(`(() => { const cb=document.querySelector('input[type=checkbox]'); if(cb&&!cb.checked) cb.click();
    const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='继续使用'); if(b)b.click(); })()`);
  await sleep(700);
  await js(`(() => { const b=[...document.querySelectorAll('button,div')].filter(e=>e.textContent.trim()==='\u5730\u56fe'); if(b.length) b[0].click(); })()`);
  await sleep(9000);
}
async function clip(name) {
  const box = JSON.parse(await js(`(() => { const c=document.querySelector('.leaflet-container'); if(!c) return 'null';
    const r=c.getBoundingClientRect(); return JSON.stringify({x:r.left,y:r.top,w:r.width,h:r.height}); })()`));
  const s = await send('Page.captureScreenshot', { format: 'png', clip: { x: box.x, y: box.y, width: box.w, height: box.h, scale: 2 } });
  writeFileSync(`${OUT}\\${name}.png`, Buffer.from(s.result.data, 'base64'));
  const info = await js(`(() => {
    const tiles=[...document.querySelectorAll('img.leaflet-tile')];
    return JSON.stringify({
      loaded: tiles.filter(t=>t.complete&&t.naturalWidth>0).length,
      total: tiles.length,
      zoom: document.querySelector('.leaflet-control-zoom') ? 'ctrl-ok' : 'no-ctrl',
      text: (document.body.innerText||'').match(/地图底图[^\n]*/)?.[0] ?? '无降级提示'
    });
  })()`);
  console.log(`${name}: ${info}`);
}

await gotoMap();
await clip('19-地图-默认');

// 放大到街道级：点 5 次 zoom-in
for (let i = 0; i < 5; i++) {
  await js(`(() => { const b=document.querySelector('.leaflet-control-zoom-in'); if(b) b.click(); })()`);
  await sleep(1400);
}
await sleep(4000);
const z = await js(`(() => { const t=[...document.querySelectorAll('img.leaflet-tile')].map(x=>x.src.match(/\\/(\\d+)\\/\\d+\\/\\d+/)?.[1]).filter(Boolean); return t[0] ?? '?'; })()`);
console.log('放大后瓦片 zoom =', z);
await clip('20-地图-街道级');

// 断网：保持页面已加载，只让新请求失败
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
// 缩放到从未加载过的级别（12 → 15），逼它发新瓦片请求
for (let i = 0; i < 3; i++) {
  await js(`(() => { const b=document.querySelector('.leaflet-control-zoom-in'); if(b) b.click(); })()`);
  await sleep(1800);
}
await sleep(4000);
await clip('21-地图-断网2');
await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

ws.close(); chrome.kill(); await sleep(300);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
