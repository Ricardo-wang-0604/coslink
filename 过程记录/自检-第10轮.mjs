// 第 10 轮自检：放宽后的未成年策略
import { pathToFileURL } from 'node:url';

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
  clear: () => mem.clear(),
  key: (i) => Array.from(mem.keys())[i] ?? null,
  get length() { return mem.size; },
};
const { api } = await import(pathToFileURL('./过程记录/.verify/mock.mjs').href);

let pass = 0, fail = 0; const problems = [];
const ok = (n, c, d = '') => { if (c) { pass++; console.log(`  PASS  ${n}`); } else { fail++; problems.push(`${n}${d ? ' → ' + d : ''}`); console.log(`  FAIL  ${n}${d ? ' → ' + d : ''}`); } };
const msg = (e) => String(e?.message ?? e);

const accounts = api.listDemoAccounts();
const minor = accounts.find(a => a.is_minor);
const adult = accounts.find(a => !a.is_minor);

console.log('\n[1] 未成年 · 未声明就能发单');
api.setCurrentUserId(minor.id);
const p0 = (await api.getProfile(minor.id)).data;
ok('小明还是未声明状态', p0?.guardian_state !== 'declared', `实际 ${p0?.guardian_state}`);
const b1 = await api.createBooking({ kind: 'photo', city: '成都', date: '2026-03-20' });
ok('未声明未成年可以发单', !b1.error, b1.error ? msg(b1.error) : '');
if (b1.data) ok('标记为未声明', b1.data.minor_declared === false, `实际 ${b1.data.minor_declared}`);

console.log('\n[2] 场所白名单（唯一硬拦，应该对"所有未成年"生效）');
const b2 = await api.createBooking({ kind: 'photo', city: '成都', date: '2026-03-21', venue_type: 'home' });
ok('未声明未成年传 home 也应被拒', !!b2.error, b2.error ? msg(b2.error) : '居然成功了 ← 就是这里漏了');
const b2b = await api.createBooking({ kind: 'photo', city: '成都', date: '2026-03-21', venue_type: 'public' });
ok('public 放行', !b2b.error, b2b.error ? msg(b2b.error) : '');

console.log('\n[3] 未成年私信日上限 3');
const targets = accounts.filter(a => a.id !== minor.id);
let sent = 0, lastErr = null;
for (let i = 0; i < 6; i++) {
  const r = await api.sendGreeting({ to: targets[i % targets.length].id, reason_type: 'event', reason_id: null, text: `放宽测试 ${i + 1}` });
  if (r.error) { lastErr = r.error; break; }
  sent++;
}
console.log(`  发出 ${sent} 条后被拦：${lastErr ? msg(lastErr) : '没被拦'}`);
ok('未成年能发私信了', sent > 0, `实际 ${sent} 条`);
ok('日上限 = 3', sent === 3, `实际 ${sent}`);

console.log('\n[4] 成年人不受影响');
api.setCurrentUserId(adult.id);
const ba = await api.createBooking({ kind: 'makeup', city: '上海', date: '2026-03-15' });
ok('成年人发单正常', !ba.error, ba.error ? msg(ba.error) : '');
ok('成年人不带未成年标记', ba.data?.minor_declared === false, `实际 ${ba.data?.minor_declared}`);

console.log('\n' + '='.repeat(56));
console.log(`  通过 ${pass} 项，失败 ${fail} 项`);
if (fail) { console.log('\n  需要修的：'); problems.forEach(p => console.log('   ✗ ' + p)); }
console.log('='.repeat(56) + '\n');
process.exit(fail ? 1 : 0);
