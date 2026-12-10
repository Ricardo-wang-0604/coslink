// 用 CDP 真正点一下「地图」tab，再截图。Node 24 自带 WebSocket，不需要依赖。
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 9334;
const PROF = 'C:\\Users\\69405\\AppData\\Local\\Temp\\cdp-coslink';
const URL_ = 'http://127.0.0.1:5277/';

rmSync(PROF, { recursive: true, force: true });

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${PROF}`,
  '--window-size=560,1000',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function getWs() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    } catch { /* 还没起来 */ }
    await sleep(400);
  }
  throw new Error('CDP 连不上');
}

const wsUrl = await getWs();
const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let id = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
function send(method, params = {}) {
  const mid = ++id;
  ws.send(JSON.stringify({ id: mid, method, params }));
  return new Promise(r => pending.set(mid, r));
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 390, height: 1000, deviceScaleFactor: 2, mobile: true,
});
await send('Page.navigate', { url: URL_ });
await sleep(3500);

// 找「地图」tab 并点击
const clickRes = await send('Runtime.evaluate', {
  expression: `(() => {
    const btns = [...document.querySelectorAll('button, [role=tab], div')]
      .filter(el => el.textContent.trim() === '地图');
    if (!btns.length) return 'NOT_FOUND';
    btns[0].click();
    return 'CLICKED:' + btns.length;
  })()`,
  returnByValue: true,
});
console.log('点击结果：', clickRes.result?.result?.value);

await sleep(6000); // 等 echarts 懒加载 + 地图渲染

// 检查 canvas 是否真的画出来了
const canvasCheck = await send('Runtime.evaluate', {
  expression: `(() => {
    const cs = [...document.querySelectorAll('canvas')];
    return JSON.stringify({
      canvases: cs.length,
      sizes: cs.map(c => c.width + 'x' + c.height),
      text: document.body.innerText.slice(0, 200).replace(/\\n/g, ' | '),
    });
  })()`,
  returnByValue: true,
});
console.log('canvas 检查：', canvasCheck.result?.result?.value);

const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync('D:\\ds工作区\\coslink-app\\_r7_map_real.png', Buffer.from(shot.result.data, 'base64'));
console.log('截图已保存');

ws.close();
chrome.kill();
await sleep(500);
rmSync(PROF, { recursive: true, force: true });
process.exit(0);
