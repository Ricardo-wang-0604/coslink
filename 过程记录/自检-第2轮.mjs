// 第 2 轮独立自检：不信汇报，直接跑 mock 的业务规则
// 用法： node 过程记录/自检-第2轮.mjs
import { pathToFileURL } from 'node:url';
import path from 'node:path';

// ---- 造一个假的 localStorage ----
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
  clear: () => mem.clear(),
  key: (i) => Array.from(mem.keys())[i] ?? null,
  get length() { return mem.size; },
};

const root = path.resolve(process.cwd());
// 用 esbuild 把 TS 打成单文件再导入（Node 不认无扩展名的相对引用）
const mod = await import(pathToFileURL(path.join(root, '过程记录/.verify/mock.mjs')).href);
const api = mod.api;
const resetMock = mod.resetMock;

let pass = 0, fail = 0;
const problems = [];
function ok(name, cond, detail = '') {
  if (cond) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; problems.push(`${name}${detail ? ' → ' + detail : ''}`); console.log(`  FAIL  ${name}${detail ? ' → ' + detail : ''}`); }
}

// ============ 1. 种子数据 ============
console.log('\n[1] 种子数据');
const accounts = api.listDemoAccounts();
ok('演示账号 6 个', accounts.length === 6, `实际 ${accounts.length}`);
ok('有未成年账号', accounts.some(a => a.is_minor));

const ev = await api.listEvents();
ok('漫展 3 场', ev.data?.length === 3, `实际 ${ev.data?.length}`);

let allTeams = [];
for (const e of ev.data ?? []) {
  const t = await api.listTeamsByEvent(e.id);
  allTeams = allTeams.concat(t.data ?? []);
}
ok('团队 8 个', allTeams.length === 8, `实际 ${allTeams.length}`);

// 找一支有"招募中"槽位、且有待审申请的队伍
let target = null, targetApp = null, targetRoleId = null;
for (const t of allTeams) {
  const full = (await api.getTeam(t.id)).data;
  if (!full) continue;
  for (const r of full.roles ?? []) {
    if (r.state !== 'recruiting') continue;
    api.setCurrentUserId(full.leader_id);
    const apps = await api.listApplications(r.id);
    const pending = (apps.data ?? []).find(a => a.status === 'pending');
    if (pending) { target = full; targetApp = pending; targetRoleId = r.id; break; }
  }
  if (target) break;
}

if (!target) {
  console.log('\n  ! 没有找到「有招募中槽位 + 有待审申请」的团队，后面的审核测试跳过');
} else {
  console.log(`\n[2] 重复申请（团队「${target.name}」）`);
  const role = target.roles.find(r => r.id === targetRoleId);
  const outsider = accounts.find(a => a.id !== target.leader_id && !a.is_minor);
  api.setCurrentUserId(outsider.id);

  const first = await api.submitApplication({ team_id: target.id, role_id: role.id, message: '自检-第一次' });

  // 如果这个人本来就有 pending，第一次就会失败，也算规则生效
  if (first.error) {
    ok('已有 pending 时再次申请被拦', true, `（首次即被拦：${first.error.message ?? first.error}）`);
  } else {
    const second = await api.submitApplication({ team_id: target.id, role_id: role.id, message: '自检-第二次' });
    ok('同一槽位重复申请被拦', !!second.error, second.error ? `提示：${second.error.message ?? second.error}` : '居然成功了');
  }

  console.log('\n[3] 团长审核 accept 的原子性');
  api.setCurrentUserId(target.leader_id);
  const before = (await api.getTeam(target.id)).data;
  const beforeRole = before.roles.find(r => r.id === role.id);
  const beforeApps = (await api.listApplications(role.id)).data ?? [];

  const rv = await api.reviewApplication(targetApp.id, 'accept');
  ok('reviewApplication 调用成功', !rv.error, rv.error ? String(rv.error.message ?? rv.error) : '');

  const after = (await api.getTeam(target.id)).data;
  const afterRole = after.roles.find(r => r.id === role.id);
  ok('槽位变 confirmed', afterRole?.state === 'confirmed', `实际 ${afterRole?.state}`);
  ok('槽位 assignee 指向申请人', afterRole?.assignee_id === targetApp.user_id, `实际 ${afterRole?.assignee_id} / 期望 ${targetApp.user_id}`);

  const afterApps = (await api.listApplications(role.id)).data ?? [];
  const othersPending = afterApps.filter(a => a.id !== targetApp.id && a.status === 'pending');
  ok('同槽其他申请自动变拒绝', othersPending.length === 0, `还剩 ${othersPending.length} 条 pending`);

  api.setCurrentUserId(targetApp.user_id);
  const convs = (await api.listConversations()).data ?? [];
  const teamConv = convs.find(c => c.kind === 'team' && c.ref_id === target.id);
  ok('申请人被自动拉进团队会话', !!teamConv, teamConv ? '' : '没找到该团队的会话');
}

// ============ 4. 私信风控 ============
console.log('\n[4] 私信风控');
const minor = accounts.find(a => a.is_minor);
const normal = accounts.find(a => !a.is_minor && a.id !== minor.id);

api.setCurrentUserId(minor.id);
const g1 = await api.sendGreeting({ to: normal.id, reason_type: 'event', reason_id: null, text: '自检-未成年' });
ok('未成年不能主动发私信', !!g1.error, g1.error ? `提示：${g1.error.message ?? g1.error}` : '居然发成功了');

api.setCurrentUserId(normal.id);
const tooLong = '这是一条故意写得很长的打招呼测试文本'.repeat(8); // 约 136 字
console.log(`  （测试串长度 ${tooLong.length} 字）`);
const g2 = await api.sendGreeting({ to: minor.id, reason_type: 'event', reason_id: null, text: tooLong });
ok('超过 60 字被拦', !!g2.error, g2.error ? `提示：${g2.error.message ?? g2.error}` : '居然发成功了');

// 正常发一条，看 24 小时冷却是否误伤
const g3 = await api.sendGreeting({ to: accounts.find(a => a.id !== normal.id).id, reason_type: 'event', reason_id: null, text: '自检-正常打招呼' });
if (g3.error) {
  const m = String(g3.error.message ?? g3.error);
  ok('正常打招呼不应被拦', false, `被拦了：${m}  ← 如果这条是"24小时"，说明种子账号的 created_at 是现在，演示时会发不出私信`);
} else {
  ok('正常打招呼放行', true);
  // 日上限
  let sent = 1, lastErr = null;
  const targets = accounts.filter(a => a.id !== normal.id);
  for (let i = 0; i < 12; i++) {
    const t = targets[i % targets.length];
    const r = await api.sendGreeting({ to: t.id, reason_type: 'event', reason_id: null, text: `自检-第${i + 2}条` });
    if (r.error) { lastErr = r.error; break; }
    sent++;
  }
  ok('日上限 10 条生效', sent <= 10 && !!lastErr, `实际发出 ${sent} 条，拦截信息：${lastErr ? (lastErr.message ?? lastErr) : '无'}`);
}

// ============ 5. 约拍白名单 ============
console.log('\n[5] 约拍服务类型白名单');
api.setCurrentUserId(normal.id);
const b1 = await api.createBooking({ kind: 'travel', city: '上海', date: '2026-03-15' });
ok('非法服务类型被拒', !!b1.error, b1.error ? `提示：${b1.error.message ?? b1.error}` : '居然成功了');
const b2 = await api.createBooking({ kind: 'photo', city: '上海', date: '2026-03-15' });
ok('合法服务类型放行', !b2.error, b2.error ? String(b2.error.message ?? b2.error) : '');

// ============ 汇总 ============
console.log('\n' + '='.repeat(56));
console.log(`  通过 ${pass} 项，失败 ${fail} 项`);
if (fail) { console.log('\n  需要修的：'); problems.forEach(p => console.log('   ✗ ' + p)); }
console.log('='.repeat(56) + '\n');
process.exit(fail ? 1 : 0);
