// 采样瓦片像素，判断是真地图还是占位图
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9350;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-pix';
const BASE = 'http://127.0.0.1:5290';

rmSync(PROF, { recursive: true, force: true });
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`, `--user-data-dir=${PROF}`, '--window-size=420,1000', 'about:blank'], { stdio: 'ignore' });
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

await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 1000, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: BASE + '/' });
await sleep(2500);
await js(`(() => { const cb=document.querySelector('input[type=checkbox]'); if(cb&&!cb.checked) cb.click();
  const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='继续使用'); if(b)b.click(); })()`);
await sleep(700);
await js(`(() => { const b=[...document.querySelectorAll('button,div')].filter(e=>e.textContent.trim()==='\u5730\u56fe'); if(b.length) b[0].click(); })()`);
await sleep(9000);

const out = await js(`(async () => {
  const tiles = [...document.querySelectorAll('img.leaflet-tile')];
  const results = [];
  for (const t of tiles.slice(0, 3)) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    try {
      g.drawImage(t, 0, 0, 64, 64);
      const d = g.getImageData(0, 0, 64, 64).data;
      const set = new Set();
      let r=0,gg=0,b=0;
      for (let i = 0; i < d.length; i += 4) {
        set.add(d[i] + ',' + d[i+1] + ',' + d[i+2]);
        r += d[i]; gg += d[i+1]; b += d[i+2];
      }
      const n = d.length / 4;
      results.push({ src: t.src.split('/').slice(2,4).join('/'), colors: set.size, avg: [Math.round(r/n), Math.round(gg/n), Math.round(b/n)] });
    } catch (e) {
      results.push({ src: 'ERR', error: String(e) });
    }
  }
  return JSON.stringify(results);
})()`);
console.log(out);

// 再直接抓一张瓦片字节大小
const sz = await js(`(async () => {
  try {
    const r = await fetch('https://a.tile.openstreetmap.org/7/106/51.png');
    const b = await r.blob();
    return 'status=' + r.status + ' bytes=' + b.size + ' type=' + b.type;
  } catch (e) { return 'err: ' + e.message; }
})()`);
console.log('直取瓦片:', sz);

ws.close(); chrome.kill(); await sleep(300);
try { rmSync(PROF, { recursive: true, force: true }); } catch {}
process.exit(0);
