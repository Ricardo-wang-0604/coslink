import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type {
  Application,
  ApplicationWithUser,
  Event,
  Profile,
  TeamWithRoles,
  UUID,
} from '../lib/api';
import { api } from '../lib/api';
import RoleTile from '../components/RoleTile';
import Poster from '../components/Poster';
import Empty from '../components/ui/Empty';
import Sheet from '../components/ui/Sheet';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import Tag from '../components/ui/Tag';
import GreetingSheet from '../components/GreetingSheet';

// Apply 表单选项
const EXP_OPTIONS = ['出过，有正片', '出过，没正片', '没出过，很想试'];
const COST_OPTIONS = ['全套已有', '部分已有，还在做', '需要从头准备'];

type Snapshot = {
  team: TeamWithRoles;
  applications: Application[];
  assigneeMap: Map<string, Profile>;
};

export default function TeamDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [team, setTeam] = useState<TeamWithRoles | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [tasks, setTasks] = useState<{ id: string; title: string; done: boolean }[]>([]);
  const [event, setEvent] = useState<Event | null>(null);
  const [assigneeMap, setAssigneeMap] = useState<Map<string, Profile>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleKind, setRoleKind] = useState<'role' | 'crew'>('role');

  // Sheet 状态
  const [toast, setToast] = useState<string | null>(null);
  const [applyingRoleId, setApplyingRoleId] = useState<string | null>(null);
  const [reviewRoleId, setReviewRoleId] = useState<string | null>(null);
  const [removeConfirmRoleId, setRemoveConfirmRoleId] = useState<string | null>(null);
  const [applyExp, setApplyExp] = useState(EXP_OPTIONS[0]);
  const [applyCost, setApplyCost] = useState(COST_OPTIONS[0]);
  const [applyNote, setApplyNote] = useState('');
  const [reviewCandidates, setReviewCandidates] = useState<ApplicationWithUser[]>([]);

  // GreetingSheet 入口：Cosers 联系团长
  const [greetingOpen, setGreetingOpen] = useState(false);
  const greetingLeaderId: UUID | null = team?.leader_id ?? null;

  // ===== 加载 =====

  const loadAll = useCallback(async () => {
    if (!id) {
      setError('链接无效');
      setLoading(false);
      return;
    }
    const teamR = await api.getTeam(id);
    if (teamR.error || !teamR.data) {
      setError(teamR.error ?? '团队不存在');
      setLoading(false);
      return;
    }
    const t = teamR.data;
    setTeam(t);

    const newAssigneeMap = new Map<string, Profile>();
    const uids = new Set<string>();
    t.roles.forEach((r) => {
      if (r.assignee_id) uids.add(r.assignee_id);
    });
    await Promise.all(
      [...uids].map(async (uid) => {
        const pr = await api.getProfile(uid);
        if (pr.data) newAssigneeMap.set(uid, pr.data);
      }),
    );
    setAssigneeMap(newAssigneeMap);

    if (t.event_id) {
      const er = await api.listEvents();
      if (er.data) {
        const ev = er.data.find((e) => e.id === t.event_id);
        if (ev) setEvent(ev);
      }
    }

    const ar = await api.listApplicationsByTeam(t.id);
    if (ar.data) setApplications(ar.data);

    const tr = await api.listTasks(t.id);
    if (tr.data) setTasks(tr.data);

    setLoading(false);
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Toast 自动消失
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const meId = api.getCurrentUserId();
  const isLeader = team?.leader_id === meId;

  // 每个 role 的 pending 申请数
  const applicantCountByRole = useMemo(() => {
    const m = new Map<string, number>();
    applications.forEach((a) => {
      if (a.status === 'pending') m.set(a.role_id, (m.get(a.role_id) ?? 0) + 1);
    });
    return m;
  }, [applications]);

  // 当前 user 对每个 role 是否有 pending 申请
  const minePendingByRole = useMemo(() => {
    const m = new Set<string>();
    applications.forEach((a) => {
      if (a.status === 'pending' && a.user_id === meId) m.add(a.role_id);
    });
    return m;
  }, [applications, meId]);

  const confirmed = team?.roles.filter((r) => r.state === 'confirmed').length ?? 0;
  const total = team?.roles.length ?? 0;
  const doneTasks = tasks.filter((t) => t.done).length;
  const totalTasks = tasks.length;
  const fmtDate = (d?: string) => d?.slice(0, 10) ?? '—';

  // ===== 乐观更新工具 =====

  const snapshot = (): Snapshot => ({
    team: JSON.parse(JSON.stringify(team!)) as TeamWithRoles,
    applications: JSON.parse(JSON.stringify(applications)) as Application[],
    assigneeMap: new Map(assigneeMap),
  });

  const rollback = (s: Snapshot) => {
    setTeam(s.team);
    setApplications(s.applications);
    setAssigneeMap(s.assigneeMap);
  };

  // ===== Coser：申请 =====

  const handleApplySubmit = async () => {
    if (!team || !applyingRoleId) return;
    const roleId = applyingRoleId;
    const role = team.roles.find((r) => r.id === roleId);
    if (!role) return;

    const note = `出过角色：${applyExp}\n服装道具：${applyCost}${
      applyNote ? `\n\n${applyNote}` : ''
    }`;

    const snap = snapshot();

    // 乐观更新：applications +1 (pending)
    const newApp: Application = {
      id: 'temp-' + Date.now(),
      team_id: team.id,
      role_id: roleId,
      user_id: meId,
      message: note,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    setApplications((prev) => [...prev, newApp]);
    setApplyingRoleId(null);
    setToast('申请已提交，等团长审核');

    const r = await api.submitApplication({
      team_id: team.id,
      role_id: roleId,
      message: note,
    });
    if (r.error) {
      rollback(snap);
      setToast(r.error);
      return;
    }
    // 成功：重新拉真实数据（api 已经写进 localStorage 了）
    loadAll();
  };

  // ===== Leader：审核 =====

  const openReview = async (roleId: string) => {
    if (!team) return;
    setReviewRoleId(roleId);
    const ar = await api.listApplications(roleId);
    if (ar.data) {
      setReviewCandidates(ar.data.filter((a) => a.status === 'pending'));
    } else {
      setReviewCandidates([]);
    }
  };

  const handleReviewDecision = async (
    appId: string,
    decision: 'accept' | 'reject',
  ) => {
    if (!team || !reviewRoleId) return;
    const snap = snapshot();
    const roleId = reviewRoleId;
    const app = applications.find((a) => a.id === appId);
    const applicantName = assigneeMap.get(app?.user_id ?? '')?.nickname ?? '申请人';

    // 乐观更新
    // accept：这个 role 变 confirmed + assignee + 同槽其他 pending 变 rejected
    // reject：这个 app 变 rejected
    const newRoles = team.roles.map((r) => {
      if (r.id !== roleId) return r;
      if (decision === 'accept') {
        return { ...r, state: 'confirmed' as const, assignee_id: app?.user_id ?? null };
      }
      return r;
    });
    const newApps = applications.map((a) => {
      if (a.id !== appId) return a;
      return {
        ...a,
        status: (decision === 'accept' ? 'accepted' : 'rejected') as Application['status'],
      };
    });
    // 同槽其他 pending 全部 rejected
    if (decision === 'accept') {
      newApps.forEach((a) => {
        if (a.role_id === roleId && a.status === 'pending') {
          a.status = 'rejected' as const;
        }
      });
    }
    const newTeam = { ...team, roles: newRoles };
    setTeam(newTeam);
    setApplications(newApps);
    if (decision === 'accept' && app?.user_id) {
      const uid = app.user_id;
      if (!assigneeMap.has(uid)) {
        // 尝试拉 profile
        const pr = await api.getProfile(uid);
        if (pr.data) setAssigneeMap(new Map(assigneeMap).set(uid, pr.data));
      }
    }
    setToast(decision === 'accept' ? `已通过，${applicantName} 进工作区` : '已拒绝');
    setReviewCandidates((prev) =>
      prev.filter((c) => c.id !== appId),
    );

    // 调 api（原子 RPC：通过后槽位 confirmed + 其他 rejected + 进会话）
    const r = await api.reviewApplication(appId, decision);
    if (r.error) {
      rollback(snap);
      setToast(r.error);
      // 重新拉 review candidates
      const ar = await api.listApplications(roleId);
      if (ar.data) {
        setReviewCandidates(ar.data.filter((a) => a.status === 'pending'));
      }
      return;
    }
    // 成功：重新拉真实数据
    loadAll();
    setReviewRoleId(null);
  };

  // ===== Leader：移除成员 =====

  const handleConfirmRemove = async () => {
    if (!team || !removeConfirmRoleId) return;
    const roleId = removeConfirmRoleId;
    const snap = snapshot();
    const roleName = team.roles.find((r) => r.id === roleId)?.name ?? '';
    const whoName = assigneeMap.get(
      team.roles.find((r) => r.id === roleId)?.assignee_id ?? '',
    )?.nickname ?? '成员';

    // 乐观更新：role → recruiting + assignee null
    const newRoles = team.roles.map((r) =>
      r.id === roleId ? { ...r, state: 'recruiting' as const, assignee_id: null } : r,
    );
    setTeam({ ...team, roles: newRoles });
    setToast(`「${roleName}」已退团，${whoName} 被退回招募状态`);
    setRemoveConfirmRoleId(null);

    const r = await api.updateRole(roleId, { state: 'recruiting', assignee_id: null });
    if (r.error) {
      rollback(snap);
      setToast(r.error);
      return;
    }
    loadAll();
  };

  // ===== Leader：开放招募 / 加槽位 / 任务 =====

  const handleOpenSlot = async (roleId: string) => {
    const r = await api.updateRole(roleId, { state: 'recruiting' });
    if (r.error) {
      setToast(r.error);
      return;
    }
    loadAll();
  };

  const handleAddRole = async () => {
    if (!team || !roleName.trim()) return;
    const r = await api.createRole(team.id, {
      name: roleName.trim(),
      kind: roleKind,
      state: 'recruiting',
    });
    if (r.error) {
      setToast(r.error);
      return;
    }
    setRoleDraft(false);
    setRoleName('');
    loadAll();
  };

  const handleToggleTask = async (taskId: string, done: boolean) => {
    if (!isLeader) return;
    const r = await api.toggleTaskDone(taskId, !done);
    if (r.error) {
      setToast(r.error);
      return;
    }
    loadAll();
  };

  // ===== 加载态 =====

  if (loading) {
    return (
      <div className="min-h-screen bg-bg">
        <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-2">
          <span className="text-text-secondary">←</span>
          <span className="font-semibold">团队详情</span>
        </div>
        <div className="p-4 space-y-3">
          <div className="h-32 bg-border/40 rounded-card animate-pulse" />
          <div className="h-40 bg-border/40 rounded-card animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !team) {
    return (
      <div className="p-4">
        <button
          onClick={() => navigate(-1)}
          className="text-sm text-text-secondary mb-3"
        >
          ← 返回
        </button>
        <Empty
          title={error ?? '团队不存在'}
          description="可能已被团长解散，或是链接错了"
          action={
            <Button variant="secondary" onClick={() => navigate('/')}>
              回到发现
            </Button>
          }
        />
      </div>
    );
  }

  const applyingRole = team.roles.find((r) => r.id === applyingRoleId);
  const removeConfirmRole = team.roles.find((r) => r.id === removeConfirmRoleId);

  return (
    <div className="min-h-screen bg-bg pb-28">
      {/* 顶栏 */}
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="text-text-secondary text-xl leading-none"
        >
          ‹
        </button>
        <span className="font-semibold flex-1 text-[16px]">团队详情</span>
        <Tag tone={isLeader ? 'accent' : 'default'}>
          {isLeader ? '团长视角' : 'Coser 视角'}
        </Tag>
      </div>

      {/* Hero · 3:1 生成海报封面 */}
      <section className="mt-3">
        <div className="relative rounded-card overflow-hidden">
          <Poster seed={team.ip + team.name} ratio="3:1" className="block w-full" />
          {/* 压字 */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
          <div className="absolute inset-x-4 bottom-3 text-white">
            <span className="kicker text-white/90">{team.ip}</span>
            <h1 className="mt-1 font-semibold tracking-tight" style={{ fontSize: 'clamp(18px, 5vw, 26px)', lineHeight: 1.15 }}>
              {team.name}
            </h1>
          </div>
        </div>

        {/* 信息带：日期 · 城市 · 费用 · 阵容 M/N */}
        <div className="mt-3 px-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-text-secondary">
          {event && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <span className="kicker text-text-muted">DATE</span>
              {fmtDate(event.start_date)}
            </span>
          )}
          {team.city && (
            <span className="inline-flex items-center gap-1">
              <span className="kicker text-text-muted">CITY</span>
              {team.city}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <span className="kicker text-text-muted">FEE</span>
            {team.fee_mode === 'aa' ? 'AA' : '协商'}
          </span>
          <span className="inline-flex items-center gap-1 ml-auto">
            <span className="kicker text-text-muted">ROSTER</span>
            <span className="tabular-nums text-text-primary">
              {confirmed}/{total}
            </span>
            <span
              className="inline-block w-2 h-2 rounded-full"
              style={{ background: total > 0 ? '#2F9E6E' : '#E3DFD8' }}
            />
          </span>
        </div>

        {team.intro && (
          <p className="mt-2 text-[13px] leading-[1.7] text-text-secondary">
            {team.intro}
          </p>
        )}
      </section>

      {/* 阵容墙（三列 RoleTile · 手机 1:1 · md+ 3:4 · 不要白卡包） */}
      <section className="mt-6 border-b border-border pb-4 px-4">
        <div className="flex items-end gap-2 mb-3">
          <span className="kicker text-text-muted">01</span>
          <h2 className="text-[16.5px] font-semibold text-text-primary leading-none pb-0.5">阵容</h2>
          <span className="kicker text-text-muted ml-1">ROSTER</span>
          <div className="flex-1" />
          {isLeader && (
            <button
              onClick={() => setRoleDraft(true)}
              className="kicker text-accent shrink-0 hover:underline"
            >
              + 加槽位
            </button>
          )}
        </div>
        {team.roles.length === 0 ? (
          <Empty
            title="这个团还没建槽位"
            description="团长可以点右上角「+ 加槽位」逐个补上角色"
          />
        ) : (
          <div className="grid grid-cols-3 gap-2.5 md:gap-3 lg:grid-cols-4 lg:gap-4">
            {team.roles
              .sort((a, b) => a.sort - b.sort)
              .map((role) => (
                <RoleTile
                  key={role.id}
                  role={role}
                  assignee={
                    role.assignee_id
                      ? assigneeMap.get(role.assignee_id) ?? null
                      : null
                  }
                  isLeader={isLeader}
                  minePending={minePendingByRole.has(role.id)}
                  applicantCount={applicantCountByRole.get(role.id) ?? 0}
                  onApply={(rid) => {
                    setApplyExp(EXP_OPTIONS[0]);
                    setApplyCost(COST_OPTIONS[0]);
                    setApplyNote('');
                    setApplyingRoleId(rid);
                  }}
                  onReview={openReview}
                  onOpenSlot={handleOpenSlot}
                  onRemoveSlot={(rid) => setRemoveConfirmRoleId(rid)}
                />
              ))}
          </div>
        )}
      </section>

      {/* 筹备清单（发丝线分隔 · 不要白卡包） */}
      <section className="mt-6 pb-4">
        <div className="flex items-end gap-2 mb-3">
          <span className="kicker text-text-muted">02</span>
          <h2 className="text-[16.5px] font-semibold text-text-primary leading-none pb-0.5">筹备</h2>
          <span className="kicker text-text-muted ml-1 tabular-nums">
            {doneTasks}/{totalTasks}
          </span>
        </div>
        {tasks.length === 0 ? (
          <p className="text-[13px] text-text-muted">还没有待办项，团长可以先建几个</p>
        ) : (
          <div>
            {tasks.map((t) => (
              <div
                key={t.id}
                className={`flex items-center gap-3 py-3 border-b border-border last:border-b-0 text-[14px] ${
                  t.done ? 'opacity-60' : ''
                }`}
              >
                <button
                  onClick={() => handleToggleTask(t.id, t.done)}
                  disabled={!isLeader}
                  className={`w-[18px] h-[18px] rounded-[5px] border-[1.5px] shrink-0 grid place-items-center transition-all ${
                    t.done
                      ? 'bg-success border-success text-white'
                      : 'border-border bg-white'
                  } ${!isLeader ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  aria-label={t.done ? '取消勾选' : '标记完成'}
                >
                  {t.done && <span className="text-[11px] leading-none">✓</span>}
                </button>
                <span
                  className={`flex-1 ${
                    t.done ? 'line-through text-text-muted' : 'text-text-primary'
                  }`}
                >
                  {t.title}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 底部固定操作栏 */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border flex gap-2.5 z-30">
        <Button
          variant="secondary"
          size="md"
          className="w-24"
          onClick={() => setToast('原型：分享链接会带上团队卡片')}
        >
          分享
        </Button>
        {isLeader ? (
          <Button
            variant="primary"
            size="md"
            fullWidth
            onClick={() => setToast('编辑团队 · 下一轮做')}
          >
            编辑团队
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              size="md"
              className="w-24"
              onClick={() => setGreetingOpen(true)}
            >
              联系团长
            </Button>
            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={() => setToast('申请加入 · 直接点某一行的「申请」按钮')}
            >
              申请加入
            </Button>
          </>
        )}
      </div>

      {/* ============ Sheet：Coser 申请 ============ */}
      <Sheet
        open={!!applyingRole}
        onClose={() => setApplyingRoleId(null)}
        title={`申请「${applyingRole?.name ?? ''}」`}
      >
        <div className="p-4 space-y-3">
          <p className="text-xs text-text-muted">
            申请会挂到这个槽位上，团长审核后你再进工作区。
          </p>

          <SheetSelect
            label="有没有出过这个角色"
            options={EXP_OPTIONS}
            value={applyExp}
            onChange={setApplyExp}
          />
          <SheetSelect
            label="服装道具准备情况"
            options={COST_OPTIONS}
            value={applyCost}
            onChange={setApplyCost}
          />

          <div>
            <p className="text-sm text-text-secondary mb-1.5">想说的话（选填）</p>
            <textarea
              value={applyNote}
              onChange={(e) => setApplyNote(e.target.value)}
              maxLength={100}
              rows={3}
              placeholder="档期、想拍的感觉、能不能到场彩排……"
              className="w-full rounded-input border border-border bg-white px-3 py-2 text-sm outline-none focus:border-accent resize-none"
            />
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setApplyingRoleId(null)}
            >
              取消
            </Button>
            <Button variant="primary" onClick={handleApplySubmit}>
              提交申请
            </Button>
          </div>
        </div>
      </Sheet>

      {/* ============ Sheet：Leader 审核 ============ */}
      <Sheet
        open={!!reviewRoleId}
        onClose={() => setReviewRoleId(null)}
        title={`审核 · ${
          team.roles.find((r) => r.id === reviewRoleId)?.name ?? ''
        }`}
      >
        <div className="p-4">
          {reviewCandidates.length === 0 ? (
            <Empty
              title="没有待审核的申请"
              description="所有申请要么已处理，要么槽位没人"
            />
          ) : (
            <div className="space-y-3">
              {reviewCandidates.map((c) => (
                <div
                  key={c.id}
                  className="bg-bg rounded-card p-3 border border-border"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-text-primary">
                        {c.user.nickname}
                      </p>
                      <p className="text-xs text-text-muted mt-0.5">
                        {c.user.city ?? '—'}
                      </p>
                    </div>
                  </div>
                  {c.message && (
                    <p className="mt-2 text-xs text-text-secondary leading-relaxed">
                      {c.message}
                    </p>
                  )}
                  <div className="mt-3 flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        handleReviewDecision(c.id, 'reject')
                      }
                    >
                      拒绝
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        handleReviewDecision(c.id, 'accept')
                      }
                    >
                      通过
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Sheet>

      {/* ============ Sheet：移除成员二次确认 ============ */}
      <Sheet
        open={!!removeConfirmRole}
        onClose={() => setRemoveConfirmRoleId(null)}
        title="确认移除"
      >
        <div className="p-4">
          <p className="text-sm text-text-primary">
            把「
            <span className="font-medium">
              {removeConfirmRole?.name ?? ''}
            </span>
            」移出阵容？
          </p>
          {removeConfirmRole?.assignee_id && (
            <p className="mt-2 text-xs text-text-secondary">
              成员「
              {assigneeMap.get(removeConfirmRole.assignee_id)?.nickname}
              」会被退回「招募中」状态。之前的申请记录不会删。
            </p>
          )}
          <div className="mt-4 flex gap-2">
            <Button
              variant="secondary"
              onClick={() => setRemoveConfirmRoleId(null)}
            >
              再想想
            </Button>
            <Button variant="danger" onClick={handleConfirmRemove}>
              确认移除
            </Button>
          </div>
        </div>
      </Sheet>

      {/* ============ Sheet：加槽位 ============ */}
      <Sheet
        open={roleDraft}
        onClose={() => setRoleDraft(false)}
        title="加一个槽位"
      >
        <div className="p-4 space-y-3">
          <Input
            label="角色 / 岗位名"
            placeholder="如：阿米娅、摄影师、妆造"
            value={roleName}
            onChange={(e) => setRoleName(e.target.value)}
          />
          <div>
            <p className="text-sm text-text-secondary mb-1.5">类型</p>
            <div className="flex gap-2">
              {(['role', 'crew'] as const).map((k) => (
                <button
                  key={k}
                  onClick={() => setRoleKind(k)}
                  className={`flex-1 h-10 rounded-input border text-sm transition-colors ${
                    roleKind === k
                      ? 'bg-accent/10 border-accent text-accent'
                      : 'bg-white border-border text-text-secondary'
                  }`}
                >
                  {k === 'role' ? '角色' : '岗位（摄影/妆造等）'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <Button variant="secondary" onClick={() => setRoleDraft(false)}>
              取消
            </Button>
            <Button
              variant="primary"
              onClick={handleAddRole}
              disabled={!roleName.trim()}
            >
              加入
            </Button>
          </div>
        </div>
      </Sheet>

      {/* ============ GreetingSheet：联系团长 ============ */}
      {!isLeader && greetingLeaderId && (
        <GreetingSheet
          open={greetingOpen}
          onClose={() => setGreetingOpen(false)}
          toUserId={greetingLeaderId}
          reasonId="slot"
          reasonText={`您好，看到您在招 ${team?.ip} 的团片，想问一下……`}
          onSent={() => setToast('打招呼已发出，等团长回你')}
        />
      )}

      {/* ============ Toast ============ */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-text-primary text-white text-[13.5px] px-4 py-2.5 rounded-full shadow-card animate-[toastIn_200ms_ease-out]">
          {toast}
        </div>
      )}

      <style>{`
        @keyframes toastIn {
          from { transform: translate(-50%, 10px); opacity: 0; }
          to { transform: translate(-50%, 0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

// 小工具：Sheet 里的选择器（避免再做一个组件文件）
function SheetSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="text-sm text-text-secondary mb-1.5">{label}</p>
      <div className="space-y-1.5">
        {options.map((opt) => (
          <button
            key={opt}
            onClick={() => onChange(opt)}
            className={`w-full text-left h-9 px-3 rounded-input border text-sm transition-colors ${
              value === opt
                ? 'bg-accent/10 border-accent text-accent font-medium'
                : 'bg-white border-border text-text-secondary'
            }`}
          >
            {opt}
          </button>
        ))}
      </div>
    </div>
  );
}
