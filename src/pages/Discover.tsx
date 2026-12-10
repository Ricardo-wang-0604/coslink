import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  api,
  type Event,
  type Team,
  type Booking,
  type Tag,
  type UserSearchResult,
} from '../lib/api';
import EventCard from '../components/EventCard';
import Empty from '../components/ui/Empty';
import GreetingSheet from '../components/GreetingSheet';

// 地图懒加载（Leaflet 整包不小，不能进首屏 bundle）
// 抽成具名 loader，方便 requestIdleCallback 空闲时预加载
const loadMapView = () => import('../components/MapView');
const MapView = lazy(loadMapView);

type Tab = 'list' | 'map';

interface SearchResults {
  events: { item: Event; score: number }[];
  teams: { item: Team; score: number }[];
  bookings: { item: Booking; score: number }[];
  users: UserSearchResult[];
}

const CAN_DO_LABEL: Record<string, string> = {
  cos: '出 Cos', photo: '摄影', makeup: '妆造', prop: '道具',
  retouch: '后期', visit: '逛展',
};

export default function Discover() {
  const [events, setEvents] = useState<Event[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('list');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [hotTags, setHotTags] = useState<Tag[]>([]);
  const [greetTarget, setGreetTarget] = useState<UserSearchResult | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    api
      .listEvents()
      .then((r) => {
        if (cancelled) return;
        if (r.data) setEvents(r.data);
        else setError(r.error);
      })
      .catch((e) => {
        if (!cancelled) setError(String(e));
      });
    api.listHotTags().then((r) => {
      if (!cancelled && r.data) setHotTags(r.data);
    });

    // 空闲时预加载地图 chunk，用户点「地图」tab 时不用再等 ~160KB 下载
    // requestIdleCallback 不支持时退回 setTimeout
    const supportsRic =
      typeof window !== 'undefined' && 'requestIdleCallback' in window;
    let idleId: number;
    if (supportsRic) {
      idleId = (window as any).requestIdleCallback(
        () => {
          loadMapView().catch(() => {
            /* 预加载失败不影响主流程，真点 tab 时 lazy 会再试 */
          });
        },
        { timeout: 2000 },
      );
    } else {
      idleId = window.setTimeout(() => {
        loadMapView().catch(() => {});
      }, 1500);
    }

    return () => {
      cancelled = true;
      if (supportsRic) (window as any).cancelIdleCallback(idleId);
      else window.clearTimeout(idleId);
    };
  }, []);

  // 搜索 debounce
  useEffect(() => {
    if (!q.trim()) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(() => {
      api.search(q).then((r) => {
        setSearching(false);
        if (r.data) setResults(r.data);
      });
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="p-4 pb-6">
      {/* 顶部：搜索 + 提交活动 */}
      <header className="mb-3">
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="搜活动、团队，或输入短 ID 找人，如 CL-8F3K2"
              className="w-full h-9 pl-9 pr-3 rounded-input border border-border bg-white text-sm outline-none focus:border-accent"
            />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">
              🔍
            </span>
          </div>
          <button
            onClick={() => navigate('/e/new')}
            className="shrink-0 h-9 px-3 rounded-input bg-accent/10 border border-accent text-accent text-xs font-medium"
          >
            + 提交活动
          </button>
        </div>
      </header>

      {/* 搜索结果区 */}
      {q.trim() && (
        <>
          {searching && (
            <div className="h-32 grid place-items-center text-sm text-text-muted">
              搜一搜…
            </div>
          )}

          {!searching && results && (
            <div className="space-y-4">
              {results.events.length === 0 &&
                results.teams.length === 0 &&
                results.bookings.length === 0 &&
                results.users.length === 0 && (
                  <Empty
                    title="没搜到"
                    description="试试只搜 IP，比如“明日方舟”，或输入对方的短 ID"
                  />
                )}

              {/* 用户（找人）排最前 */}
              {results.users.length > 0 && (
                <section>
                  <h2 className="text-[12px] font-medium text-text-muted mb-2">
                    同好 ({results.users.length})
                  </h2>
                  <div className="space-y-2">
                    {results.users.map((u) => (
                      <div
                        key={u.id}
                        className="bg-card rounded-card border border-border shadow-card p-3"
                      >
                        <div className="flex items-start gap-2.5">
                          {/* 头像 */}
                          <div className="shrink-0 w-11 h-11 rounded-full overflow-hidden bg-border/40 border border-border">
                            {u.avatar_url ? (
                              <img src={u.avatar_url} alt={u.nickname} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full grid place-items-center text-text-muted text-sm">
                                {u.nickname[0]}
                              </div>
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-[14px] font-medium text-text-primary">
                                {u.nickname}
                              </p>
                              {u.is_minor && (
                                <span className="text-[10px] bg-warning/10 text-warning rounded-full px-1.5 py-0.5">
                                  未成年
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-text-muted mt-0.5">
                              {u.handle} · {u.city ?? '未填城市'}
                            </p>
                            {u.can_do.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {u.can_do.slice(0, 4).map((v) => (
                                  <span
                                    key={v}
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-accent/10 text-accent"
                                  >
                                    {CAN_DO_LABEL[v] ?? v}
                                  </span>
                                ))}
                              </div>
                            )}
                            {u.bio && (
                              <p className="mt-1 text-[12px] text-text-secondary line-clamp-2">
                                {u.bio}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() => setGreetTarget(u)}
                          className="mt-2.5 w-full h-8 rounded-md bg-accent/10 border border-accent text-accent text-[12px] font-medium active:opacity-80"
                        >
                          打招呼
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {results.events.length > 0 && (
                <section>
                  <h2 className="text-[12px] font-medium text-text-muted mb-2">
                    活动 ({results.events.length})
                  </h2>
                  <div className="space-y-3">
                    {results.events.slice(0, 6).map(({ item: ev }) => (
                      <EventCard key={ev.id} event={ev} />
                    ))}
                  </div>
                </section>
              )}

              {results.teams.length > 0 && (
                <section>
                  <h2 className="text-[12px] font-medium text-text-muted mb-2">
                    团队 ({results.teams.length})
                  </h2>
                  <div className="space-y-2">
                    {results.teams.slice(0, 6).map(({ item: team }) => (
                      <button
                        key={team.id}
                        onClick={() => navigate(`/t/${team.id}`)}
                        className="block w-full bg-card rounded-card border border-border shadow-card px-3 py-2.5 text-left active:opacity-80"
                      >
                        <p className="text-[14px] font-medium text-text-primary">
                          {team.name}
                        </p>
                        <p className="text-[11px] text-text-muted mt-0.5">
                          {team.ip ?? '—'} · {team.city ?? '—'} ·{' '}
                          {team.status === 'open' ? '招募中' : '已组建'}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {results.bookings.length > 0 && (
                <section>
                  <h2 className="text-[12px] font-medium text-text-muted mb-2">
                    约拍 ({results.bookings.length})
                  </h2>
                  <div className="space-y-2">
                    {results.bookings.slice(0, 6).map(({ item: b }) => {
                      const kinds: Record<string, string> = {
                        photo: '摄影',
                        makeup: '妆造',
                        prop: '道具',
                        retouch: '后期',
                        costume: '服装',
                      };
                      return (
                        <button
                          key={b.id}
                          onClick={() => navigate(`/b/${b.id}`)}
                          className="block w-full bg-card rounded-card border border-border shadow-card px-3 py-2.5 text-left active:opacity-80"
                        >
                          <p className="text-[14px] font-medium text-text-primary">
                            {b.city} · {b.date}
                          </p>
                          <p className="text-[11px] text-text-muted mt-0.5">
                            {kinds[b.kind]} ·{' '}
                            {b.style ? b.style.slice(0, 30) : '—'}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* 分割线，搜索为空时不继续 */}
          {!q.trim() && <hr className="border-border my-3" />}

          {/* tab 切换 */}
          <div className="inline-flex bg-bg border border-border rounded-input p-1 mb-4">
            {([
              { k: 'list', label: '活动' },
              { k: 'map', label: '地图' },
            ] as const).map((t) => (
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

          <ListBody
            events={events}
            error={error}
            loading={events === null}
          />
        </>
      )}

      {/* 空搜索：正常列表 + 热门标签 + tab */}
      {!q.trim() && (
        <>
          {/* 热门标签 */}
          {hotTags.length > 0 && (
            <div className="mb-4">
              <p className="text-[11px] text-text-muted mb-1.5">热门标签</p>
              <div className="flex flex-wrap gap-1.5">
                {hotTags.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setQ(t.name)}
                    className="h-6 px-2 rounded-full text-[11px] bg-bg border border-border text-text-secondary hover:border-accent hover:text-accent"
                  >
                    # {t.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* tab 切换 */}
          <div className="inline-flex bg-bg border border-border rounded-input p-1 mb-4">
            {([
              { k: 'list', label: '活动' },
              { k: 'map', label: '地图' },
            ] as const).map((t) => (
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

          {/* 地图 tab */}
          {tab === 'map' && (
            <Suspense
              fallback={
                <div className="h-72 grid place-items-center text-sm text-text-muted">
                  地图加载中…
                </div>
              }
            >
              <MapView />
            </Suspense>
          )}

          {/* 列表 tab */}
          {tab === 'list' && (
            <ListBody
              events={events}
              error={error}
              loading={events === null}
            />
          )}
        </>
      )}

      {/* 找人：打招呼弹层 */}
      <GreetingSheet
        open={greetTarget !== null}
        onClose={() => setGreetTarget(null)}
        toUserId={greetTarget?.id ?? null}
        reasonId="user"
        reasonText={
          greetTarget
            ? `你好，我在 CosLink 上搜到了你（${greetTarget.handle}），想认识一下`
            : ''
        }
      />
    </div>
  );
}

function ListBody({
  events,
  error,
  loading,
}: {
  events: Event[] | null;
  error: string | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-card rounded-card border border-border animate-pulse"
          >
            <div className="h-28 bg-border/40 rounded-t-card" />
            <div className="p-3 space-y-2">
              <div className="h-4 w-3/4 bg-border/40 rounded" />
              <div className="h-3 w-1/2 bg-border/40 rounded" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <Empty
        title="加载失败了"
        description={error}
        action={
          <button
            onClick={() => window.location.reload()}
            className="text-sm text-accent underline"
          >
            点这里重试
          </button>
        }
      />
    );
  }
  if (events && events.length === 0) {
    return (
      <Empty
        title="暂时没有漫展信息"
        description="可能是本地演示数据被清了，点下面按钮重置一下"
        action={
          <button
            onClick={() => {
              localStorage.removeItem('coslink.mock.v1');
              localStorage.removeItem('coslink.mock.current_user');
              window.location.reload();
            }}
            className="text-sm text-accent underline"
          >
            重置演示数据
          </button>
        }
      />
    );
  }
  return (
    <div className="space-y-3">
      {events?.map((ev) => (
        <EventCard key={ev.id} event={ev} />
      ))}
    </div>
  );
}
