import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  api,
  type Event,
  type Team,
  type Booking,
  type Tag,
  type UserSearchResult,
} from '../lib/api';

// listPins 返回的是 GeoPin 的扩展（带 nickname/city 等），单独声明避免 import 冲突
type PeerPin = {
  user_id: string;
  lat: number;
  lng: number;
  precision: 'street' | 'district' | 'city';
  updated_at: string;
  nickname: string;
  avatar_url: string | null;
  city: string;
  is_minor: boolean;
};
import Poster from '../components/Poster';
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
  const [teams, setTeams] = useState<Team[]>([]);
  const [pins, setPins] = useState<PeerPin[]>([]);
  const [myCity, setMyCity] = useState<string>('');
  const [cities, setCities] = useState<string[]>([]);
  const [myNickname, setMyNickname] = useState<string>('');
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
    api.listEvents().then((r) => {
      if (cancelled) return;
      if (r.data) {
        setEvents(r.data);
        // 聚合城市列表给顶栏 select
        const cs = Array.from(new Set(r.data.map((e) => e.city).filter(Boolean))) as string[];
        setCities(cs);
      } else setError(r.error);
    });
    api.listTeams().then((r) => {
      if (!cancelled && r.data) setTeams(r.data);
    });
    api.listPins().then((r) => {
      if (!cancelled && r.data) setPins(r.data);
    });
    api.listHotTags().then((r) => {
      if (!cancelled && r.data) setHotTags(r.data);
    });
    // 当前用户城市（顶栏显示） + 昵称（头像旁）
    try {
      const uid = api.getCurrentUserIdOrNull();
      if (uid) {
        api.getProfile(uid).then((r) => {
          if (!cancelled && r.data) {
            setMyCity(r.data.city ?? '');
            setMyNickname(r.data.nickname ?? '');
          }
        });
      }
    } catch {
      /* 未登录不应发生在 Discover，但防御 */
    }

    // 空闲时预加载地图 chunk，用户点「地图」tab 时不用再等 ~160KB 下载
    const supportsRic =
      typeof window !== 'undefined' && 'requestIdleCallback' in window;
    let idleId: number;
    if (supportsRic) {
      idleId = (window as unknown as { requestIdleCallback: (cb: () => void, opts: { timeout: number }) => number })
        .requestIdleCallback(
          () => {
            loadMapView().catch(() => {});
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
      if (supportsRic) {
        (window as unknown as { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId);
      }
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

  // Hero 主视觉：优先"本城团队数最多的那场活动"—— 0 团队的活动不做 Hero
  const heroEvent = useMemo(() => {
    if (!events || events.length === 0) return null;
    // 按 event_id 聚合总槽位数（teams 里已有 role_count）
    const byEvent = new Map<string, { role: number; team: number }>();
    for (const t of teams) {
      if (!t.event_id) continue;
      const cur = byEvent.get(t.event_id) ?? { role: 0, team: 0 };
      cur.role += t.role_count ?? 0;
      cur.team += 1;
      byEvent.set(t.event_id, cur);
    }
    // 先在 events 里过滤出有槽位的（role_count > 0），再按 role_count desc
    const ranked = events
      .map((ev) => ({ ev, meta: byEvent.get(ev.id) ?? { role: 0, team: 0 } }))
      .filter((x) => x.meta.role > 0)
      .sort((a, b) => b.meta.role - a.meta.role);
    if (ranked.length > 0) return ranked[0].ev;
    // fallback：全没团队，还是显示第一个（空的也比没好）
    return events[0];
  }, [events, teams]);

  const openTeams = useMemo(
    () => teams.filter((t) => t.status === 'open').slice(0, 6),
    [teams],
  );

  return (
    <div className="section-gap">
      {q.trim() ? (
        /* ========== 搜索结果：保持原有分组，视觉换成编辑式 ========== */
        <SearchView
          q={q}
          searching={searching}
          results={results}
          onClear={() => setQ('')}
          onGreet={setGreetTarget}
        />
      ) : (
        /* ========== 空搜索：发现页主视觉布局 ========== */
        <DiscoverView
          hero={heroEvent}
          recentEvents={events ?? []}
          openTeams={openTeams}
          pins={pins}
          myCity={myCity}
          cities={cities}
          onCityChange={setMyCity}
          myNickname={myNickname}
          hotTags={hotTags}
          tab={tab}
          setTab={setTab}
          q={q}
          setQ={setQ}
          events={events}
          error={error}
          navigate={navigate}
          MapView={MapView}
        />
      )}

      {/* 打招呼弹层：保持不变 */}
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

// ==================== 发现页主视觉布局 ====================

function DiscoverView({
  hero,
  recentEvents,
  openTeams,
  pins,
  myCity,
  cities,
  onCityChange,
  myNickname,
  hotTags,
  tab,
  setTab,
  q,
  setQ,
  events,
  error,
  navigate,
  MapView,
}: {
  hero: Event | null;
  recentEvents: Event[];
  openTeams: Team[];
  pins: PeerPin[];
  myCity: string;
  cities: string[];
  onCityChange: (c: string) => void;
  myNickname: string;
  hotTags: Tag[];
  tab: Tab;
  setTab: (t: Tab) => void;
  q: string;
  setQ: (v: string) => void;
  events: Event[] | null;
  error: string | null;
  navigate: (path: string) => void;
  MapView: React.ComponentType;
}) {
  const activeCity = myCity || hero?.city || '全国';

  // 主视觉对应的招募团队数
  const [heroTeamCount, setHeroTeamCount] = useState<number | null>(null);
  useEffect(() => {
    if (!hero) return;
    api.listTeamsByEvent(hero.id).then((r) => {
      if (r.data) setHeroTeamCount(r.data.filter((t) => t.status === 'open').length);
    });
  }, [hero]);

  return (
    <div className="section-gap">
      {/* ===== 顶部栏 ===== */}
      <TopBar
        city={activeCity}
        cities={cities}
        onCityChange={onCityChange}
        nickname={myNickname}
        q={q}
        setQ={setQ}
        onSubmit={() => navigate('/e/new')}
        onAvatar={() => navigate('/me')}
      />

      {/* ===== 主视觉 · 通栏海报（桌面端两栏时靠左） ===== */}
      {/* 必须用 minmax(0,fr)，fr 默认 minmax(auto,fr) 会被内容固有宽度（横向滚动卡）撑爆 */}
      <section className="lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-6">
        <div className="min-w-0">
          {hero ? (
            <HeroBanner
              hero={hero}
              teamCount={heroTeamCount}
              onClick={() => navigate(`/e/${hero.id}`)}
            />
          ) : (
            <HeroPlaceholder />
          )}

          {/* ===== 01 近期 ===== */}
          {recentEvents.length > 0 && (
            <SectionHeader
              kicker="01"
              title="近期"
              action={
                <button className="kicker text-accent" onClick={() => setQ('漫展')}>
                  查看全部 →
                </button>
              }
            />
          )}
          {recentEvents.length > 0 && (
            <div className="-mx-4 lg:mx-0 overflow-x-auto snap-x snap-mandatory pb-2 -mb-2">
              <div className="flex gap-3 px-4 lg:px-0">
                {recentEvents.slice(0, 8).map((ev, idx) => (
                  <RecentCard
                    key={ev.id}
                    ev={ev}
                    idx={idx}
                    onClick={() => navigate(`/e/${ev.id}`)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ===== 桌面端右栏：02 / 03 + tab + 热门标签 ===== */}
        <div className="lg:space-y-8 min-w-0 overflow-hidden">
          {/* 移动端 tab（桌面端不需要 tab，直接两栏显示） */}
          <div className="lg:hidden">
            <TabBar tab={tab} setTab={setTab} />
          </div>

          {/* tab: list 或 桌面端 */}
          {(tab === 'list' || window.innerWidth >= 1024) && (
            <>
              {/* ===== 02 正在招募 ===== */}
              <SectionHeader
                kicker="02"
                title="正在招募"
                action={
                  openTeams.length > 0 && (
                    <span className="kicker text-text-muted">{openTeams.length} 个</span>
                  )
                }
              />
              {openTeams.length === 0 ? (
                <p className="text-[13px] text-text-muted">暂时没有在招的团队</p>
              ) : (
                <div className="space-y-3">
                  {openTeams.slice(0, 4).map((team) => (
                    <TeamCard
                      key={team.id}
                      team={team}
                      onClick={() => navigate(`/t/${team.id}`)}
                    />
                  ))}
                </div>
              )}

              {/* ===== 03 同好 ===== */}
              {pins.length > 0 && (
                <>
                  <SectionHeader kicker="03" title="同好" />
                  <div className="-mx-4 lg:mx-0 overflow-x-auto pb-2">
                    <div className="flex gap-3 px-4 lg:px-0">
                      {pins.slice(0, 10).map((p) => (
                        <PeerAvatar
                          key={p.user_id}
                          pin={p}
                          onClick={() => setQ(p.nickname)}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* ===== 热门标签（弱化，靠边） ===== */}
              {hotTags.length > 0 && (
                <div className="pt-2">
                  <p className="kicker text-text-muted mb-2">热门标签</p>
                  <div className="flex flex-wrap gap-1.5">
                    {hotTags.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setQ(t.name)}
                        className="h-[22px] px-2.5 rounded-pill text-[11.5px] bg-bg border border-border text-text-secondary hover:border-accent hover:text-accent transition-colors"
                      >
                        # {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* tab: map */}
          {tab === 'map' && (
            <div className="lg:hidden">
              <MapArea MapView={MapView} events={events} error={error} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

// ==================== 顶部栏 ====================

function TopBar({
  city,
  cities,
  onCityChange,
  nickname,
  q,
  setQ,
  onSubmit,
  onAvatar,
}: {
  city: string;
  cities: string[];
  onCityChange: (c: string) => void;
  nickname: string;
  q: string;
  setQ: (v: string) => void;
  onSubmit: () => void;
  onAvatar: () => void;
}) {
  const avatarInitial = (nickname || 'C')[0];
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      {/* 品牌字标 */}
      <div className="shrink-0">
        <div className="text-[19px] sm:text-[21px] font-semibold tracking-tight text-text-primary leading-none">
          Cos<span className="text-accent">Link</span>
        </div>
        <div className="kicker text-text-muted mt-1 hidden md:block">FIND · MAKE · START</div>
      </div>

      {/* 城市下拉（native select 最简单，样式走 Tailwind） */}
      {cities.length > 0 && (
        <select
          value={cities.includes(city) ? city : ''}
          onChange={(e) => onCityChange(e.target.value)}
          className="hidden md:flex h-8 pl-7 pr-2 rounded-card border border-border text-[12px] text-text-secondary bg-white appearance-none cursor-pointer hover:border-accent transition-colors relative"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path fill='none' stroke='%2398939F' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round' d='M1 1l4 4 4-4'/></svg>\")",
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'right 6px center, left 6px center',
          }}
        >
          <option value="">全部城市</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}
      {/* 移动端保留城市文字（不可点击） */}
      <div className="md:hidden shrink-0 text-[11.5px] text-text-muted">
        {city}
      </div>

      {/* 搜索 */}
      <div className="flex-1 relative min-w-0">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="搜活动、团队，或输入短 ID 找人，如 CL-8F3K2"
          className="w-full h-9 sm:h-10 pl-9 pr-3 rounded-input border border-border bg-white text-[13px] sm:text-sm outline-none focus:border-accent transition-colors placeholder:text-text-muted"
        />
        <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <circle cx="10.5" cy="10.5" r="7" />
          <path d="m16.5 16.5 4 4" />
        </svg>
      </div>

      {/* 头像（点击跳 /me）—— 禁止外部图片，用渐变色 + 昵称首字 */}
      <button
        onClick={onAvatar}
        className="shrink-0 w-9 h-9 rounded-full overflow-hidden border border-border grid place-items-center text-[14px] font-semibold text-white active:opacity-80 transition-opacity"
        style={{ background: 'linear-gradient(135deg, #7566E8, #A5D9D0)' }}
        title={nickname}
      >
        {avatarInitial}
      </button>

      {/* 提交活动（主按钮，pill 形） */}
      <button
        onClick={onSubmit}
        className="shrink-0 h-9 sm:h-10 px-3 sm:px-4 rounded-pill bg-accent text-white text-[12px] sm:text-[13px] font-semibold active:opacity-80 transition-opacity"
      >
        + 提交
      </button>
    </div>
  );
}

// ==================== 主视觉 Banner ====================

function HeroBanner({
  hero,
  teamCount,
  onClick,
}: {
  hero: Event;
  teamCount: number | null;
  onClick: () => void;
}) {
  const fmt = (d: string) => d.slice(5, 10).replace('-', '.'); // 12.23
  const city = hero.city;
  const venue = hero.venue?.replace(/^[-—·]+\s*/, '').slice(0, 14) ?? '';
  const date = hero.end_date
    ? `${fmt(hero.start_date)} — ${fmt(hero.end_date)}`
    : fmt(hero.start_date);

  return (
    <button
      onClick={onClick}
      className="relative block w-full rounded-card overflow-hidden group text-left active:scale-[0.995] transition-transform"
    >
      <Poster seed={hero.name} ratio="16:10" className="block w-full" />

      {/* 深色遮罩 + 压字 */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/10" />
      <div className="absolute inset-x-4 bottom-3 text-white">
        {/* kicker */}
        <div className="flex items-center gap-2 mb-1.5">
          <span className="kicker text-white/90">DISCOVER / 01</span>
          <span className="h-px flex-1 bg-white/25" />
          {teamCount !== null && (
            <span className="kicker text-white/80">{teamCount} 个团队在招募</span>
          )}
        </div>
        {/* 活动名 */}
        <h1 className="font-semibold leading-tight tracking-tight" style={{ fontSize: 'clamp(18px, 4.5vw, 28px)' }}>
          {hero.name.replace(/ · 演示数据$/, '')}
        </h1>
        {/* 日期 · 城市 · 场地 */}
        <p className="text-[11.5px] mt-1.5 text-white/85 tabular-nums">
          {date} · {city}
          {venue && ` · ${venue}`}
        </p>
      </div>
    </button>
  );
}

function HeroPlaceholder() {
  return (
    <div className="rounded-card border border-border bg-bg p-6 text-center">
      <p className="text-[13px] text-text-muted">活动加载中…</p>
    </div>
  );
}

// ==================== 章节头 ====================

function SectionHeader({
  kicker,
  title,
  action,
}: {
  kicker: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-end gap-3 mb-3 border-b border-border pb-2">
      <span className="kicker text-text-muted">{kicker}</span>
      <h2 className="text-[16.5px] font-semibold text-text-primary leading-none pb-0.5">{title}</h2>
      <div className="flex-1" />
      {action}
    </div>
  );
}

// ==================== 近期横向卡片 ====================

function RecentCard({
  ev,
  idx,
  onClick,
}: {
  ev: Event;
  idx: number;
  onClick: () => void;
}) {
  const fmt = (d: string) => d.slice(5, 10).replace('-', '.');
  return (
    <button
      onClick={onClick}
      className="snap-start shrink-0 w-[72vw] max-w-[320px] text-left group"
      style={{ scrollSnapAlign: 'start' }}
    >
      <div className="relative rounded-card overflow-hidden">
        <Poster seed={ev.name} ratio="16:10" className="block w-full" />
        {/* 叠一层浅色边框（Poster 有 poster 圆角，这里外层 card 圆角一致） */}
      </div>
      <div className="pt-2">
        <p className="text-[13.5px] font-medium text-text-primary line-clamp-2 leading-tight">
          {ev.name.replace(/ · 演示数据$/, '')}
        </p>
        <p className="text-[11.5px] text-text-muted mt-1 tabular-nums">
          {fmt(ev.start_date)} · {ev.city}
        </p>
      </div>
      {/* 序号，01 / 02 / 03 */}
      <div className="mt-1 text-[11px] text-text-muted/60 tabular-nums">
        {(idx + 1).toString().padStart(2, '0')}
      </div>
    </button>
  );
}

// ==================== 团队卡（02 正在招募） ====================

function TeamCard({
  team,
  onClick,
}: {
  team: Team & { confirmed_count?: number; role_count?: number };
  onClick: () => void;
}) {
  const confirmed = team.confirmed_count ?? 0;
  const total = team.role_count ?? team.capacity ?? 0;
  return (
    <button
      onClick={onClick}
      className="w-full flex gap-3 text-left active:opacity-80 transition-opacity"
    >
      <div className="shrink-0 w-[100px] aspect-[4/3] rounded-card overflow-hidden">
        <Poster seed={team.ip + team.name} ratio="4:3" className="block w-full h-full" />
      </div>
      <div className="flex-1 min-w-0 py-0.5">
        {/* IP 标签 + 团队名 */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center h-[18px] px-1.5 rounded-sm text-[10.5px] bg-accent/12 text-accent font-medium">
            {team.ip}
          </span>
          <p className="text-[13.5px] font-medium text-text-primary truncate">
            {team.name}
          </p>
        </div>
        {/* 信息 */}
        <p className="text-[11.5px] text-text-muted mt-1 truncate">
          {team.cooperation === 'shoot' ? '团片' : '逛展'} ·{' '}
          {team.city ?? '—'}
        </p>
        {/* 阵容 M/N */}
        <p className="text-[11.5px] text-text-secondary mt-1 tabular-nums">
          阵容 {confirmed}/{total}
        </p>
      </div>
    </button>
  );
}

// ==================== 同好横向头像 ====================

function PeerAvatar({
  pin,
  onClick,
}: {
  pin: PeerPin;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="snap-start shrink-0 flex flex-col items-center gap-1.5 w-[56px]"
      style={{ scrollSnapAlign: 'start' }}
    >
      <div
        className="w-[44px] h-[44px] rounded-full overflow-hidden border border-border/60 bg-bg flex items-center justify-center text-[18px] font-semibold text-text-primary/70"
        style={{
          background: `linear-gradient(135deg, #7566E8, #A5D9D0)`,
          color: '#FFFFFF',
        }}
      >
        {pin.nickname[0]}
      </div>
      <div className="text-center">
        <p className="text-[10.5px] text-text-primary line-clamp-1 leading-tight">
          {pin.nickname}
        </p>
        <p className="text-[9.5px] text-text-muted leading-none mt-0.5">
          {pin.city}
        </p>
      </div>
    </button>
  );
}

// ==================== tab 切换 ====================

function TabBar({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <div className="inline-flex bg-bg border border-border rounded-input p-1">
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
  );
}

function MapArea({
  MapView,
  events,
  error,
}: {
  MapView: React.ComponentType;
  events: Event[] | null;
  error: string | null;
}) {
  if (events === null) {
    return (
      <div className="rounded-card border border-border bg-bg p-6 text-center text-[13px] text-text-muted">
        地图加载中…
      </div>
    );
  }
  if (error) {
    return <Empty title="加载失败" description={error} />;
  }
  return (
    <div className="rounded-card overflow-hidden border border-border">
      <Suspense
        fallback={
          <div className="h-72 grid place-items-center text-sm text-text-muted">
            地图加载中…
          </div>
        }
      >
        <MapView />
      </Suspense>
    </div>
  );
}

// ==================== 搜索视图（保持原有分组逻辑） ====================

function SearchView({
  q,
  searching,
  results,
  onClear,
  onGreet,
}: {
  q: string;
  searching: boolean;
  results: SearchResults | null;
  onClear: () => void;
  onGreet: (u: UserSearchResult) => void;
}) {
  return (
    <div>
      {/* 搜索顶栏（简化） */}
      <div className="flex items-center gap-2 mb-3">
        <button onClick={onClear} className="text-text-secondary text-lg leading-none">
          ‹
        </button>
        <p className="kicker text-text-muted flex-1 truncate">
          {searching ? '搜索中…' : `搜索结果 · "${q}"`}
        </p>
      </div>

      {searching && (
        <div className="h-32 grid place-items-center text-sm text-text-muted">搜一搜…</div>
      )}

      {!searching && results && (
        <div className="space-y-6">
          {/* 用户组（同好）最前 */}
          {results.users.length > 0 && (
            <section>
              <SectionHeader kicker="01" title="同好" />
              <div className="space-y-2">
                {results.users.map((u) => (
                  <UserSearchCard key={u.id} u={u} onGreet={() => onGreet(u)} />
                ))}
              </div>
            </section>
          )}

          {results.events.length > 0 && (
            <section>
              <SectionHeader kicker="02" title="活动" />
              <div className="space-y-3">
                {results.events.slice(0, 6).map(({ item: ev }) => (
                  <EventCard key={ev.id} ev={ev} />
                ))}
              </div>
            </section>
          )}

          {results.teams.length > 0 && (
            <section>
              <SectionHeader kicker="03" title="团队" />
              <div className="space-y-2">
                {results.teams.slice(0, 6).map(({ item: team }) => (
                  <button
                    key={team.id}
                    className="block w-full text-left border-b border-border py-2.5 active:opacity-80"
                  >
                    <p className="text-[14px] font-medium text-text-primary">{team.name}</p>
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
              <SectionHeader kicker="04" title="约拍" />
              <div className="space-y-2">
                {results.bookings.slice(0, 6).map(({ item: b }) => (
                  <div key={b.id} className="border-b border-border py-2.5">
                    <p className="text-[14px] font-medium text-text-primary">
                      {b.city} · {b.date}
                    </p>
                    <p className="text-[11px] text-text-muted mt-0.5">
                      {b.style ? b.style.slice(0, 30) : '—'}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {results.users.length === 0 &&
            results.events.length === 0 &&
            results.teams.length === 0 &&
            results.bookings.length === 0 && (
              <Empty
                title="没搜到"
                description="试试只搜 IP，比如“明日方舟”，或输入对方的短 ID"
              />
            )}
        </div>
      )}
    </div>
  );
}

function EventCard({ ev, onClick }: { ev: Event; onClick?: () => void }) {
  const fmt = (d: string) => d.slice(5, 10).replace('-', '.');
  return (
    <button
      onClick={onClick}
      className="w-full text-left rounded-card overflow-hidden border border-border bg-card active:scale-[0.995] transition-transform"
    >
      <div className="relative">
        <Poster seed={ev.name} ratio="16:10" className="block w-full" />
        {/* 弱化的演示数据标识（覆盖 Poster 自带的，但这里也保留小字） */}
        {ev.demo && (
          <span className="absolute top-2 right-2 text-[9px] text-text-muted/70 bg-card/60 rounded-sm px-1.5 py-0.5">
            演示数据
          </span>
        )}
      </div>
      <div className="p-3">
        <p className="text-[14px] font-medium text-text-primary leading-tight line-clamp-2">
          {ev.name.replace(/ · 演示数据$/, '')}
        </p>
        <p className="text-[11.5px] text-text-muted mt-1 tabular-nums">
          {fmt(ev.start_date)} · {ev.city} · {ev.venue?.replace(/^[-—·]+\s*/, '').slice(0, 10) ?? ''}
        </p>
      </div>
    </button>
  );
}

function UserSearchCard({
  u,
  onGreet,
}: {
  u: UserSearchResult;
  onGreet: () => void;
}) {
  return (
    <div className="rounded-card border border-border bg-card p-3">
      <div className="flex items-start gap-2.5">
        {/* 头像（禁止外部图片 → 用首字 fallback） */}
        <div
          className="shrink-0 w-11 h-11 rounded-full overflow-hidden border border-border grid place-items-center text-text-primary/70 text-[16px] font-semibold"
          style={{ background: `linear-gradient(135deg, #7566E8, #A5D9D0)`, color: '#FFFFFF' }}
        >
          {u.nickname[0]}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="text-[14px] font-medium text-text-primary">{u.nickname}</p>
            {u.is_minor && (
              <span className="text-[10px] bg-warning/10 text-warning rounded-sm px-1.5 py-0.5">
                未成年
              </span>
            )}
          </div>
          <p className="text-[11px] text-text-muted mt-0.5 tabular-nums">
            {u.handle} · {u.city ?? '未填城市'}
          </p>
          {u.can_do.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1">
              {u.can_do.slice(0, 4).map((v) => (
                <span
                  key={v}
                  className="text-[10px] px-1.5 py-0.5 rounded-sm bg-accent/10 text-accent"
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
        onClick={onGreet}
        className="mt-2.5 w-full h-8 rounded-pill bg-accent/10 border border-accent text-accent text-[12px] font-medium active:opacity-80"
      >
        打招呼
      </button>
    </div>
  );
}
