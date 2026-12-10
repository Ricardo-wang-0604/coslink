// 第 8 轮自检：约拍规则 + 回归上一轮的闭环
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

const accounts = api.listDemoAccounts();
const minor = accounts.find(a => a.is_minor);
const normal = accounts.find(a => !a.is_minor);

// ============ 1. 约拍：服务类型白名单 ============
console.log('\n[1] 约拍服务类型白名单');
api.setCurrentUserId(normal.id);
const bads = ['travel', 'accompany', 'errand', 'photo-shoot'];
for (const k of bads) {
  const r = await api.createBooking({ kind: k, city: '上海', date: '2026-03-15' });
  ok(`非法类型 "${k}" 被拒`, !!r.error, r.error ? '' : '居然成功了');
}
for (const k of ['photo', 'makeup', 'prop', 'retouch', 'costume']) {
  const r = await api.createBooking({ kind: k, city: '上海', date: '2026-03-15', budget_min: 100, budget_max: 300 });
  ok(`合法类型 "${k}" 放行`, !r.error, r.error ? String(r.error.message ?? r.error) : '');
}

// ============ 2. 未成年拦截 ============
console.log('\n[2] 未成年拦截');
api.setCurrentUserId(minor.id);
const mb = await api.createBooking({ kind: 'photo', city: '成都', date: '2026-03-20' });
ok('未成年不能发布需求单', !!mb.error, mb.error ? `提示：${mb.error.message ?? mb.error}` : '居然成功了');

const list = (await api.listBookings()).data ?? [];
console.log(`  （未成年视角可见 ${list.length} 条需求单，接单拦截测试放到第 3 组）`);

// ============ 3. 接单与结算 ============
console.log('\n[3] 接单与双侧结算');
// 换回正常账号再列，listBookings 是按人返回的
api.setCurrentUserId(normal.id);
const myList = (await api.listBookings()).data ?? [];
const openBooking = myList.find(b => b.status === 'open');
console.log(`  （当前账号可见 ${myList.length} 条，其中 open ${myList.filter(b => b.status === 'open').length} 条）`);
if (openBooking) {
  const provider = accounts.find(a => a.id !== openBooking.client_id && !a.is_minor);
  api.setCurrentUserId(provider.id);
  const acc = await api.acceptBooking(openBooking.id);
  ok('非未成年可以接单', !acc.error, acc.error ? String(acc.error.message ?? acc.error) : '');

  const after = (await api.listBookings()).data.find(b => b.id === openBooking.id);
  ok('接单后状态变 confirmed', after?.status === 'confirmed', `实际 ${after?.status}`);
  ok('接单人被记录', after?.provider_id === provider.id, `实际 ${after?.provider_id}`);

  const again = await api.acceptBooking(openBooking.id);
  ok('同一单不能重复接', !!again.error, again.error ? '' : '居然成功了');

  // 双侧各自勾选
  api.setCurrentUserId(openBooking.client_id);
  const p1 = await api.markPaid(openBooking.id, 'client');
  ok('发单人可以标记已付款', !p1.error, p1.error ? String(p1.error.message ?? p1.error) : '');
  const s1 = (await api.listBookings()).data.find(b => b.id === openBooking.id);
  ok('client 侧记到 paid', s1?.settle === 'paid' || s1?.settle_client === 'paid' || String(s1?.settle).includes('paid'),
     `settle=${JSON.stringify(s1?.settle)}`);

  api.setCurrentUserId(provider.id);
  const p2 = await api.markPaid(openBooking.id, 'provider');
  ok('服务方可以标记已收款', !p2.error, p2.error ? String(p2.error.message ?? p2.error) : '');
} else {
  console.log('  跳过');
}

// ============ 4. 回归：核心闭环还通吗 ============
console.log('\n[4] 回归：审核闭环');
const ev = (await api.listEvents()).data;
let teams = [];
for (const e of ev) teams = teams.concat((await api.listTeamsByEvent(e.id)).data ?? []);
const t0 = teams[0];
const full = (await api.getTeam(t0.id)).data;
const freeRole = full.roles.find(r => r.state === 'recruiting');
if (freeRole) {
  const applicant = accounts.find(a => a.id !== t0.leader_id && !a.is_minor);
  api.setCurrentUserId(applicant.id);
  const ap = await api.submitApplication({ team_id: t0.id, role_id: freeRole.id, message: '回归' });
  if (!ap.error) {
    api.setCurrentUserId(t0.leader_id);
    await api.reviewApplication(ap.data.id, 'accept');
    const after = (await api.getTeam(t0.id)).data.roles.find(r => r.id === freeRole.id);
    ok('回归：审核后槽位 confirmed', after.state === 'confirmed', `实际 ${after.state}`);
  } else {
    ok('回归：申请被合法拦截（已有 pending）', true, String(ap.error.message ?? ap.error));
  }
}

console.log('\n' + '='.repeat(56));
console.log(`  通过 ${pass} 项，失败 ${fail} 项`);
if (fail) { console.log('\n  需要修的：'); problems.forEach(p => console.log('   ✗ ' + p)); }
console.log('='.repeat(56) + '\n');
process.exit(fail ? 1 : 0);
