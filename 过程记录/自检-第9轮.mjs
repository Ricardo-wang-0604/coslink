// 第 9 轮自检：未成年策略 v2 + 日期修复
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

let pass = 0, fail = 0;
const problems = [];
const ok = (n, c, d = '') => {
  if (c) { pass++; console.log(`  PASS  ${n}`); }
  else { fail++; problems.push(`${n}${d ? ' → ' + d : ''}`); console.log(`  FAIL  ${n}${d ? ' → ' + d : ''}`); }
};
const msg = (e) => String(e?.message ?? e);

const accounts = api.listDemoAccounts();
const minor = accounts.find(a => a.is_minor);
const adult = accounts.find(a => !a.is_minor && a.id !== minor.id);

// ============ 1. 未成年未声明 → 拦 ============
console.log('\n[1] 未成年 · 未声明');
api.setCurrentUserId(minor.id);
const p0 = (await api.getProfile(minor.id)).data;
ok('小明初始 guardian_state 不是 declared', p0?.guardian_state !== 'declared', `实际 ${p0?.guardian_state}`);

const b1 = await api.createBooking({ kind: 'photo', city: '成都', date: '2026-03-20' });
ok('未声明发单被拒', !!b1.error, b1.error ? msg(b1.error) : '居然成功了');

const g1 = await api.sendGreeting({ to: adult.id, reason_type: 'event', reason_id: null, text: '测试' });
ok('未声明也能发私信（组队逛展不设门槛）', !g1.error, g1.error ? msg(g1.error) : '');

// ============ 2. 声明后 ============
console.log('\n[2] 未成年 · 完成监护同意后');
await api.updateProfile({ guardian_state: 'declared', guardian_relation: 'parent', guardian_declared_at: new Date().toISOString() });
const p1 = (await api.getProfile(minor.id)).data;
ok('guardian_state 写入 declared', p1?.guardian_state === 'declared', `实际 ${p1?.guardian_state}`);

const b2 = await api.createBooking({ kind: 'photo', city: '成都', date: '2026-03-20' });
ok('声明后缺「陪同人/场所」应被拒', !!b2.error, b2.error ? msg(b2.error) : '居然成功了');

const b3 = await api.createBooking({
  kind: 'photo', city: '成都', date: '2026-03-20',
  companion_relation: 'parent', venue_type: 'public',
});
ok('填全陪同人 + 公共场所 → 放行', !b3.error, b3.error ? msg(b3.error) : '');
if (b3.data) {
  ok('需求单带 minor_declared 标记', b3.data.minor_declared === true, `实际 ${b3.data.minor_declared}`);
  ok('场所类型被记录', b3.data.venue_type === 'public', `实际 ${b3.data.venue_type}`);
}

const b4 = await api.createBooking({
  kind: 'photo', city: '成都', date: '2026-03-20',
  companion_relation: 'parent', venue_type: 'home',
});
ok('场所类型填 home 被拒', !!b4.error, b4.error ? msg(b4.error) : '居然成功了');

// ============ 3. 未成年招呼日上限 ============
console.log('\n[3] 未成年私信日上限（SPEC 14.2 要求 3）');
const targets = accounts.filter(a => a.id !== minor.id);
let sent = 0, lastErr = null;
for (let i = 0; i < 6; i++) {
  const r = await api.sendGreeting({ to: targets[i % targets.length].id, reason_type: 'event', reason_id: null, text: `上限测试 ${i + 1}` });
  if (r.error) { lastErr = r.error; break; }
  sent++;
}
console.log(`  实际发出 ${sent} 条后被拦：${lastErr ? msg(lastErr) : '没被拦'}`);
ok('未成年日上限为 3（不是 10）', sent <= 3, `实际发出 ${sent} 条`);

// ============ 4. 日期不再有过去时 ============
console.log('\n[4] 需求单日期');
api.setCurrentUserId(adult.id);
const today = new Date().toISOString().slice(0, 10);
const bks = (await api.listBookings()).data ?? [];
const past = bks.filter(b => b.date && b.date < today);
ok('没有过去日期的需求单', past.length === 0, past.map(b => b.date).join(', '));
console.log(`  （今天 ${today}，可见 ${bks.length} 条，最早 ${bks.map(b => b.date).sort()[0] ?? '-'}）`);

// ============ 5. 成年人不受影响 ============
console.log('\n[5] 成年人不被误伤');
const ba = await api.createBooking({ kind: 'makeup', city: '上海', date: '2026-03-15' });
ok('成年人发单不需要陪同人和场所类型', !ba.error, ba.error ? msg(ba.error) : '');

console.log('\n' + '='.repeat(56));
console.log(`  通过 ${pass} 项，失败 ${fail} 项`);
if (fail) { console.log('\n  需要修的：'); problems.forEach(p => console.log('   ✗ ' + p)); }
console.log('='.repeat(56) + '\n');
process.exit(fail ? 1 : 0);
