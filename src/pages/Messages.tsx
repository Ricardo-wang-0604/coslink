import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { ConvWithLast, Greeting } from '../lib/api';
import { api } from '../lib/api';
import Empty from '../components/ui/Empty';
import Tag from '../components/ui/Tag';

function fmtRel(iso: string): string {
  const t = new Date(iso).getTime();
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60_000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} 天前`;
  return iso.slice(5, 10);
}

function greetingReasonText(t: string): string {
  const map: Record<string, string> = {
    slot: '想进你的团',
    booking: '想约你做服务',
    meetup: '一起逛展',
    feedback: '回应作品',
  };
  return map[t] ?? t;
}

function convKindText(c: ConvWithLast['kind']): string {
  return { team: '团队', inquiry: '事务', dm: '私信' }[c];
}

interface ConvView extends ConvWithLast {
  team_name?: string;
  title?: string;
}

export default function Messages() {
  const navigate = useNavigate();
  const [convs, setConvs] = useState<ConvView[] | null>(null);
  const [incoming, setIncoming] = useState<Greeting[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const meId = api.getCurrentUserId();

  const loadAll = async () => {
    const [cR, gR] = await Promise.all([
      api.listConversations(),
      api.listIncomingGreetings(),
    ]);
    if (cR.error) {
      setErr(cR.error);
    } else {
      const raw = cR.data.map((c): ConvView => {
        if (c.kind === 'team') {
          return { ...c, title: '团队会话' };
        }
        if (c.kind === 'dm') {
          const peer = c.members.find((m) => m.id !== meId);
          return { ...c, title: peer?.nickname ?? '私信' };
        }
        return { ...c, title: '事务会话' };
      });
      // 团队名预取
      const teamIdSet = new Set<string>();
      raw.forEach((c) => {
        if (c.kind === 'team' && c.ref_id && c.ref_type === 'team') {
          teamIdSet.add(c.ref_id);
        }
      });
      const teamNameMap = new Map<string, string>();
      for (const tid of teamIdSet) {
        const tR = await api.getTeam(tid);
        if (tR.data) teamNameMap.set(tid, tR.data.name);
      }
      const withNames = raw.map((c) => {
        if (c.kind === 'team' && c.ref_id && teamNameMap.has(c.ref_id)) {
          return { ...c, team_name: teamNameMap.get(c.ref_id), title: teamNameMap.get(c.ref_id) };
        }
        return c;
      });
      setConvs(withNames);
    }
    setIncoming((gR.data ?? []).filter((g) => g.status === 'pending'));
    setLoading(false);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAccept = async (g: Greeting) => {
    const r = await api.acceptGreeting(g.id);
    if (r.error) {
      alert(r.error);
      return;
    }
    setIncoming((prev) => prev.filter((x) => x.id !== g.id));
    if (r.data) {
      // 用 React Router 站内跳转，避免整页刷新 + 丢 base 前缀导致 404
      navigate(`/m/${r.data.id}`);
    } else {
      loadAll();
    }
  };

  const handleDecline = async (g: Greeting) => {
    const r = await api.declineGreeting(g.id);
    if (r.error) {
      alert(r.error);
      return;
    }
    setIncoming((prev) => prev.filter((x) => x.id !== g.id));
  };

  if (loading) {
    return (
      <div className="p-4 space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 bg-border/40 rounded-card animate-pulse" />
        ))}
      </div>
    );
  }

  if (err) {
    return (
      <div className="p-4">
        <Empty
          title="加载失败了"
          description={err}
          action={
            <button className="text-sm text-accent underline" onClick={loadAll}>
              点这里重试
            </button>
          }
        />
      </div>
    );
  }

  const convList = convs ?? [];
  const groups = {
    team: convList.filter((c) => c.kind === 'team'),
    inquiry: convList.filter((c) => c.kind === 'inquiry'),
    dm: convList.filter((c) => c.kind === 'dm'),
  } as const;

  return (
    <div className="pb-6">
      {/* 待处理打招呼（顶部独立栏） */}
      {incoming.length > 0 && (
        <div className="bg-warning/10 border-b border-warning/30 px-4 py-3">
          <p className="text-xs font-medium text-warning">
            待处理的打招呼（{incoming.length}）
          </p>
          <div className="mt-2 space-y-2">
            {incoming.slice(0, 3).map((g) => (
              <GreetingItem
                key={g.id}
                greeting={g}
                onAccept={() => handleAccept(g)}
                onDecline={() => handleDecline(g)}
              />
            ))}
          </div>
        </div>
      )}

      {convList.length === 0 && incoming.length === 0 && (
        <Empty
          title="暂时没有会话"
          description="要么进一个团队，要么找个人打招呼，就有啦"
        />
      )}

      {(groups.team.length > 0 ||
        groups.inquiry.length > 0 ||
        groups.dm.length > 0) && (
        <div className="divide-y divide-border">
          {[
            { label: '团队会话', items: groups.team },
            { label: '事务会话', items: groups.inquiry },
            { label: '私信', items: groups.dm },
          ].map((g) =>
            g.items.length > 0 ? (
              <section key={g.label} className="bg-card">
                <div className="px-4 pt-3 pb-1.5 flex items-baseline gap-2">
                  <h2 className="text-[13px] font-medium text-text-secondary">
                    {g.label}
                  </h2>
                  <span className="text-xs text-text-muted">{g.items.length}</span>
                </div>
                <div>
                  {g.items.map((c) => (
                    <Link
                      key={c.id}
                      to={`/m/${c.id}`}
                      className="flex items-start gap-3 px-4 py-3 border-b border-border last:border-b-0 hover:bg-bg transition-colors"
                    >
                      <div className="w-10 h-10 rounded-full bg-accent/10 grid place-items-center shrink-0 text-accent text-sm font-medium">
                        {c.kind === 'team'
                          ? (c.team_name ?? 'T').slice(0, 2)
                          : c.members.find((m) => m.id !== meId)
                              ?.nickname[0] ?? '?'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-medium text-text-primary truncate">
                            {c.title}
                            {c.kind !== 'team' && (
                              <Tag tone="default" className="ml-1 align-middle !h-4 !text-[10px]">
                                {convKindText(c.kind)}
                              </Tag>
                            )}
                          </span>
                          <span className="text-[11px] text-text-muted shrink-0 tabular-nums">
                            {fmtRel(c.last_msg_at)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1 gap-2">
                          <span className="text-[12.5px] text-text-secondary truncate">
                            {c.last_message?.body ?? '—'}
                          </span>
                          {c.unread > 0 && (
                            <span className="shrink-0 min-w-[18px] h-[18px] px-1 rounded-full bg-danger text-white text-[10px] grid place-items-center font-medium">
                              {c.unread > 99 ? '99+' : c.unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

function GreetingItem({
  greeting,
  onAccept,
  onDecline,
}: {
  greeting: Greeting;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const [fromProfile, setFromProfile] = useState<{ nickname: string } | null>(null);

  useEffect(() => {
    api.getProfile(greeting.from_id).then((r) => {
      if (r.data) setFromProfile(r.data);
    });
  }, [greeting.from_id]);

  return (
    <div className="bg-white rounded-card p-3 border border-border">
      <p className="text-[13px] font-medium text-text-primary">
        {fromProfile?.nickname ?? '…'} 发来打招呼
        <Tag tone="accent" className="ml-1 align-middle">
          {greetingReasonText(greeting.reason_type)}
        </Tag>
      </p>
      <p className="mt-1 text-[13px] text-text-secondary line-clamp-2">
        {greeting.text}
      </p>
      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={onDecline}
          className="h-7 px-3 rounded-md text-xs text-text-secondary border border-border hover:bg-bg"
        >
          拒绝
        </button>
        <button
          onClick={onAccept}
          className="h-7 px-3 rounded-md text-xs text-white bg-accent hover:opacity-90"
        >
          接受，进会话
        </button>
        <span className="ml-auto text-[11px] text-text-muted">
          {fmtRel(greeting.created_at)}
        </span>
      </div>
    </div>
  );
}
