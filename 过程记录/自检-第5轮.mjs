// 第 5 轮独立自检：闭环是否真的通了
// 用法： node 过程记录/自检-第5轮.mjs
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

// ============ 1. 五种状态齐全 ============
console.log('\n[1] 五种槽位状态是否都能看到');
const ev = (await api.listEvents()).data;
let teams = [];
for (const e of ev) teams = teams.concat((await api.listTeamsByEvent(e.id)).data ?? []);

let allRoles = [];
for (const t of teams) {
  const full = (await api.getTeam(t.id)).data;
  allRoles = allRoles.concat((full?.roles ?? []).map(r => ({ ...r, team: t.name, leader: t.leader_id })));
}
const dist = {};
for (const r of allRoles) dist[r.state] = (dist[r.state] ?? 0) + 1;
console.log('  槽位状态分布：', JSON.stringify(dist));
for (const s of ['confirmed', 'recruiting', 'reviewing', 'closed', 'left']) {
  ok(`有 ${s} 状态的槽位`, (dist[s] ?? 0) > 0, `实际 ${dist[s] ?? 0} 个`);
}
// 单团队内是否五态同屏
const byTeam = {};
for (const r of allRoles) { (byTeam[r.team] ??= new Set()).add(r.state); }
const richest = Object.entries(byTeam).sort((a, b) => b[1].size - a[1].size)[0];
console.log(`  状态最多的团队「${richest[0]}」有 ${richest[1].size} 种：${[...richest[1]].join(' / ')}`);
ok('至少一个团队同屏 ≥4 种状态', richest[1].size >= 4, `实际 ${richest[1].size} 种`);

// ============ 2. 只能对 recruiting 申请 ============
console.log('\n[2] 申请入口的限制');
const closedRole = allRoles.find(r => r.state === 'closed');
const outsider = api.listDemoAccounts().find(a => a.id !== closedRole.leader && !a.is_minor);
api.setCurrentUserId(outsider.id);
const r1 = await api.submitApplication({ team_id: teams.find(t => t.name === closedRole.team).id, role_id: closedRole.id, message: '自检' });
ok('对「未开放」槽位申请被拒', !!r1.error, r1.error ? String(r1.error.message ?? r1.error) : '居然成功了');

const confirmedRole = allRoles.find(r => r.state === 'confirmed');
const r2 = await api.submitApplication({ team_id: teams.find(t => t.name === confirmedRole.team).id, role_id: confirmedRole.id, message: '自检' });
ok('对「已确认」槽位申请被拒', !!r2.error, r2.error ? String(r2.error.message ?? r2.error) : '居然成功了');

// ============ 3. 完整闭环 A → B → A ============
console.log('\n[3] A 申请 → B 审核 → A 入队');
const freeRole = allRoles.find(r => r.state === 'recruiting' && r.team === richest[0]);
const teamObj = teams.find(t => t.name === freeRole.team);
const outsider2 = api.listDemoAccounts().find(a => a.id !== teamObj.leader_id && !a.is_minor);

api.setCurrentUserId(outsider2.id);
const apply = await api.submitApplication({ team_id: teamObj.id, role_id: freeRole.id, message: '自检-闭环' });
ok('A 申请成功', !apply.error, apply.error ? String(apply.error.message ?? apply.error) : '');

api.setCurrentUserId(teamObj.leader_id);
const teamAfterApply = (await api.getTeam(teamObj.id)).data;
const roleAfterApply = teamAfterApply.roles.find(r => r.id === freeRole.id);
ok('A 申请后槽位变成 reviewing（或挂在申请上）',
   roleAfterApply.state === 'reviewing' || roleAfterApply.state === 'recruiting',
   `实际 ${roleAfterApply.state}`);

const review = await api.reviewApplication(apply.data.id, 'accept');
ok('B 审核通过', !review.error, review.error ? String(review.error.message ?? review.error) : '');

const teamAfter = (await api.getTeam(teamObj.id)).data;
const roleAfter = teamAfter.roles.find(r => r.id === freeRole.id);
ok('槽位变 confirmed', roleAfter.state === 'confirmed', `实际 ${roleAfter.state}`);
ok('assignee = A', roleAfter.assignee_id === outsider2.id, `实际 ${roleAfter.assignee_id}`);

api.setCurrentUserId(outsider2.id);
const convs = (await api.listConversations()).data ?? [];
ok('A 进了团队会话', convs.some(c => c.kind === 'team' && c.ref_id === teamObj.id));
const mine = (await api.listMyApplications()).data ?? [];
ok('A 的申请状态是 accepted', mine.some(a => a.id === apply.data.id && a.status === 'accepted'));

// ============ 4. 移除成员 ============
console.log('\n[4] 团长移除成员');
api.setCurrentUserId(teamObj.leader_id);
const rm = await api.updateRole(freeRole.id, { state: 'recruiting', assignee_id: null });
ok('移除调用成功', !rm.error, rm.error ? String(rm.error.message ?? rm.error) : '');
const afterRm = (await api.getTeam(teamObj.id)).data.roles.find(r => r.id === freeRole.id);
ok('槽位回到 recruiting', afterRm.state === 'recruiting', `实际 ${afterRm.state}`);
ok('assignee 被清空', !afterRm.assignee_id, `实际 ${afterRm.assignee_id}`);

// ============ 5. 非团长不能动 ============
console.log('\n[5] 权限：非团长不能改槽位');
api.setCurrentUserId(outsider2.id);
const bad = await api.updateRole(freeRole.id, { state: 'closed' });
ok('非团长改槽位被拒', !!bad.error, bad.error ? String(bad.error.message ?? bad.error) : '居然成功了');

// ============ 汇总 ============
console.log('\n' + '='.repeat(56));
console.log(`  通过 ${pass} 项，失败 ${fail} 项`);
if (fail) { console.log('\n  需要修的：'); problems.forEach(p => console.log('   ✗ ' + p)); }
console.log('='.repeat(56) + '\n');
process.exit(fail ? 1 : 0);
