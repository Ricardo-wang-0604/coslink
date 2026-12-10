import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Booking, Profile } from '../lib/api';
import { api } from '../lib/api';
import Empty from '../components/ui/Empty';
import Button from '../components/ui/Button';
import Tag from '../components/ui/Tag';

const KIND_LABEL: Record<string, string> = {
  photo: '摄影',
  makeup: '妆造',
  prop: '道具',
  retouch: '后期',
  costume: '服装',
};

const STATUS_LABEL: Record<Booking['status'], { text: string; tone: 'default' | 'accent' | 'warning' }> = {
  open: { text: '招募中', tone: 'accent' },
  draft: { text: '草稿', tone: 'default' },
  confirmed: { text: '已确认', tone: 'default' },
  done: { text: '已完成', tone: 'default' },
  cancelled: { text: '已取消', tone: 'default' },
};

interface BookingPlus extends Booking {
  client?: Profile;
  provider?: Profile | null;
}

type Tab = 'plaza' | 'mine';

export default function Bookings() {
  const [tab, setTab] = useState<Tab>('plaza');
  const [plaza, setPlaza] = useState<BookingPlus[] | null>(null);
  const [mine, setMine] = useState<BookingPlus[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [meProfile, setMeProfile] = useState<Profile | null>(null);
  const navigate = useNavigate();
  const meId = api.getCurrentUserId();

  useEffect(() => {
    api.getProfile(meId).then((r) => {
      if (r.data) setMeProfile(r.data);
    });
  }, [meId]);

  const hydrate = async (arr: Booking[]) => {
    return await Promise.all(
      arr.map(async (b) => {
        const [cR, pR] = await Promise.all([
          api.getProfile(b.client_id),
          b.provider_id ? api.getProfile(b.provider_id) : Promise.resolve({ data: null }),
        ]);
        return { ...b, client: cR.data ?? undefined, provider: pR.data ?? null };
      }),
    );
  };

  const loadPlaza = async () => {
    const r = await api.listOpenBookings();
    if (r.error) {
      setErr(r.error);
      setPlaza([]);
      return;
    }
    setPlaza(await hydrate(r.data ?? []));
  };

  const loadMine = async () => {
    const r = await api.listMyBookings();
    if (r.error) {
      setErr(r.error);
      setMine([]);
      return;
    }
    setMine(await hydrate(r.data ?? []));
  };

  useEffect(() => {
    loadPlaza();
    loadMine();
  }, []);

  const isMineLoaded = mine !== null;
  const isPlazaLoaded = plaza !== null;

  // 广场按 created_at 倒序（mock 已排好，hydrate 不影响）
  const plazaList = plaza ?? [];
  // 我的单：分招募中 + 已确认
  const mineOpen = mine?.filter((b) => b.status === 'open') ?? [];
  const mineConfirmed = mine?.filter((b) => b.status === 'confirmed' || b.status === 'done') ?? [];

  if (!isPlazaLoaded && !isMineLoaded && !err) {
    return <div className="p-4 text-sm text-text-muted">加载中…</div>;
  }

  return (
    <div className="p-4 pb-6">
      <header className="flex items-center justify-between mb-3">
        <h1 className="text-xl font-semibold text-text-primary">约拍</h1>
        <Button variant="primary" size="sm" onClick={() => navigate('/b/new')}>
          发需求单
        </Button>
      </header>

      {/* 未成年动态提示 */}
      {meProfile?.is_minor && meProfile.guardian_state !== 'declared' && (
        <button
          onClick={() => navigate('/b/new')}
          className="block w-full mb-3 text-[11.5px] text-warning underline underline-offset-2"
        >
          你还未成年，发布约拍需求前需要先完成监护同意 →
        </button>
      )}

      {err && (
        <Empty
          title="加载失败了"
          description={err}
          action={
            <button className="text-sm text-accent underline" onClick={() => { loadPlaza(); loadMine(); }}>
              点这里重试
            </button>
          }
        />
      )}

      {/* Tab */}
      <div className="inline-flex bg-bg border border-border rounded-input p-1 mb-4">
        {([
          { k: 'plaza' as Tab, label: '广场' },
          { k: 'mine' as Tab, label: '我的' },
        ]).map((t) => (
          <button
            key={t.k}
            onClick={() => setTab(t.k)}
            className={`h-7 px-4 rounded-md text-xs font-medium transition-colors ${
              tab === t.k
                ? 'bg-white text-text-primary shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 广场 */}
      {tab === 'plaza' && (
        <>
          {isPlazaLoaded && plazaList.length === 0 ? (
            <Empty title="广场上还没有招募单" description="第一个发一个吧" />
          ) : (
            <div className="space-y-2">
              {plazaList.map((b) => (
                <BookingCard key={b.id} b={b} meId={meId} />
              ))}
            </div>
          )}
        </>
      )}

      {/* 我的 */}
      {tab === 'mine' && (
        <>
          {isMineLoaded && mineOpen.length === 0 && mineConfirmed.length === 0 ? (
            <Empty
              title="暂时没有你的单"
              description="发一个，或者在广场接"
            />
          ) : (
            <div className="space-y-5">
              {mineOpen.length > 0 && (
                <section>
                  <h2 className="text-[13px] font-medium text-text-secondary mb-2 flex items-center gap-1.5">
                    招募中
                    <span className="text-text-muted text-xs">{mineOpen.length}</span>
                  </h2>
                  <div className="space-y-2">
                    {mineOpen.map((b) => (
                      <BookingCard key={b.id} b={b} meId={meId} />
                    ))}
                  </div>
                </section>
              )}
              {mineConfirmed.length > 0 && (
                <section>
                  <h2 className="text-[13px] font-medium text-text-secondary mb-2 flex items-center gap-1.5">
                    已确认 / 已完成
                    <span className="text-text-muted text-xs">{mineConfirmed.length}</span>
                  </h2>
                  <div className="space-y-2">
                    {mineConfirmed.map((b) => (
                      <BookingCard key={b.id} b={b} meId={meId} />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function BookingCard({ b, meId }: { b: BookingPlus; meId: string }) {
  const s = STATUS_LABEL[b.status];
  const isMine = b.client_id === meId;
  const budget =
    b.budget_min !== null && b.budget_max !== null
      ? `¥${b.budget_min} ~ ¥${b.budget_max}`
      : b.budget_min !== null
      ? `¥${b.budget_min}+`
      : '预算面议';

  return (
    <Link
      to={`/b/${b.id}`}
      className="block bg-card rounded-card border border-border shadow-card p-3 active:opacity-70"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Tag tone="accent">{KIND_LABEL[b.kind]}</Tag>
            <Tag tone={s.tone}>{s.text}</Tag>
            {b.minor_declared === true && (
              <span className="inline-flex items-center h-5 px-1.5 rounded-md text-[10.5px] bg-success/10 text-success font-medium">
                未成年 · 已声明
              </span>
            )}
            {b.minor_declared === false && b.client?.is_minor && (
              <span className="inline-flex items-center h-5 px-1.5 rounded-md text-[10.5px] bg-warning/10 text-warning font-medium">
                未成年 · 未声明监护同意
              </span>
            )}
            {isMine ? (
              <span className="text-[10px] text-text-muted">我发的</span>
            ) : (
              <span className="text-[10px] text-text-muted">
                {b.client?.nickname ?? '…'} 发的
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[14px] font-medium text-text-primary truncate">
            {b.city} · {b.date}
            {b.duration_h ? ` · ${b.duration_h}h` : ''}
          </p>
          {b.style && (
            <p className="mt-1 text-[12.5px] text-text-secondary line-clamp-2">
              {b.style}
            </p>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className="text-[13px] font-medium text-accent">{budget}</p>
        </div>
      </div>
    </Link>
  );
}
