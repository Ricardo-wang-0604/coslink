import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, type Event, type Team, type UUID } from '../lib/api';
import Empty from '../components/ui/Empty';
import Button from '../components/ui/Button';
import Tag from '../components/ui/Tag';
import GreetingSheet from '../components/GreetingSheet';

// 演示用的默认"逛展搭伴"招呼对象
const DEFAULT_MEETUP_PEER: UUID = 'u-demo-04'; // Coser 璃月

export default function EventDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [event, setEvent] = useState<Event | null>(null);
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [attended, setAttended] = useState<boolean>(false);
  const [attendCount, setAttendCount] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [greetingOpen, setGreetingOpen] = useState(false);

  useEffect(() => {
    if (!id) {
      setError('链接无效');
      return;
    }
    let cancelled = false;

    api.listEvents().then((r) => {
      if (cancelled) return;
      if (!r.data) {
        setError(r.error);
        return;
      }
      const ev = r.data.find((e) => e.id === id);
      if (!ev) {
        setError('这场漫展不存在，可能已被删除');
        return;
      }
      setEvent(ev);

      api.listTeamsByEvent(ev.id).then((tr) => {
        if (!cancelled) setTeams(tr.data ?? []);
      });

      const me = api.getCurrentUserId();
      api.hasAttendedEvent(ev.id, me).then((hr) => {
        if (!cancelled && hr.data !== null) setAttended(hr.data);
      });
      api.countAttendance(ev.id).then((cr) => {
        if (!cancelled && cr.data !== null) setAttendCount(cr.data);
      });
    });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const handleToggleAttend = async () => {
    if (!event || toggling) return;
    setToggling(true);
    const next = !attended;
    const r = await api.setAttendance(event.id, next);
    setToggling(false);
    if (r.error) {
      alert(r.error);
      return;
    }
    setAttended(next);
    // 重新算人数
    const cr = await api.countAttendance(event.id);
    if (cr.data !== null) setAttendCount(cr.data);
  };

  const fmtDate = (start: string, end: string | null) => {
    if (end) return `${start.slice(0, 10)} — ${end.slice(0, 10)}`;
    return start.slice(0, 10);
  };

  // 错误态
  if (error) {
    return (
      <div className="p-4">
        <button
          onClick={() => navigate(-1)}
          className="text-sm text-text-secondary mb-3"
        >
          ← 返回
        </button>
        <Empty
          title={error}
          description="这场漫展可能还没录入，先回发现页看看"
          action={
            <Button variant="secondary" onClick={() => navigate('/')}>
              回到发现
            </Button>
          }
        />
      </div>
    );
  }

  // 加载态
  if (!event) {
    return (
      <div className="p-4">
        <div className="h-6 w-24 bg-border/40 rounded mb-4 animate-pulse" />
        <div className="h-40 bg-border/40 rounded-card mb-4 animate-pulse" />
        <div className="h-6 w-3/4 bg-border/40 rounded mb-2 animate-pulse" />
        <div className="h-4 w-1/2 bg-border/40 rounded animate-pulse" />
      </div>
    );
  }

  const recruitingTeams = (teams ?? []).filter((t) => t.status === 'open');

  return (
    <div className="pb-24">
      {/* 顶部海报 */}
      <div className="relative h-44 bg-gradient-to-br from-accent/15 to-accent/5">
        <button
          onClick={() => navigate(-1)}
          className="absolute top-3 left-3 h-8 px-3 rounded-full bg-card/80 backdrop-blur text-sm text-text-primary shadow-card"
        >
          ← 返回
        </button>
        {event.poster_url && (
          <img
            src={event.poster_url}
            alt={event.name}
            className="w-full h-full object-cover"
          />
        )}
        {event.demo && (
          <span className="absolute top-3 right-3 text-[10px] px-2 py-0.5 rounded-full bg-warning/10 text-warning border border-warning/30">
            演示数据
          </span>
        )}
      </div>

      {/* 活动信息 */}
      <section className="p-4 space-y-3">
        <h1 className="text-lg font-semibold text-text-primary leading-snug">
          {event.name}
        </h1>
        <div className="text-sm text-text-secondary space-y-1">
          <p>时间：{fmtDate(event.start_date, event.end_date)}</p>
          <p>城市：{event.city}{event.venue ? ` · ${event.venue}` : ''}</p>
          <p>
            来源：
            {event.official_url ? (
              <a
                href={event.official_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent underline"
              >
                查看官方公告 →
              </a>
            ) : (
              <span className="text-text-muted">
                {event.source ?? '暂无官方链接'}
              </span>
            )}
          </p>
        </div>
      </section>

      {/* 我会去 + 人数 */}
      <section className="px-4 mb-4 space-y-2">
        <div className="bg-card rounded-card border border-border shadow-card p-3 flex items-center justify-between">
          <div>
            <p className="font-medium text-text-primary text-sm">我会去</p>
            <p className="text-xs text-text-muted mt-0.5">
              {attendCount > 0
                ? `${attendCount} 人打算去`
                : '还没有人报名，你来第一个吧'}
            </p>
          </div>
          <button
            onClick={handleToggleAttend}
            disabled={toggling}
            className={`h-10 px-5 rounded-input font-medium text-sm transition-colors ${
              attended
                ? 'bg-accent text-white'
                : 'bg-white border border-border text-text-secondary hover:bg-bg'
            } disabled:opacity-50`}
          >
            {attended ? '已报名' : '我会去'}
          </button>
        </div>
        <button
          onClick={() => setGreetingOpen(true)}
          className="w-full h-10 rounded-card border border-border bg-white hover:bg-bg transition-colors text-[13.5px] text-text-secondary font-medium"
        >
          找一起去的人 →
        </button>
      </section>

      {/* 招募团队列表 */}
      <section className="px-4">
        <h2 className="text-sm font-semibold text-text-primary mb-3 flex items-center gap-2">
          本场招募中的团队
          {recruitingTeams.length > 0 && (
            <span className="text-xs text-text-muted font-normal">
              （{recruitingTeams.length}）
            </span>
          )}
        </h2>

        {teams === null && (
          <div className="space-y-2">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-20 bg-border/40 rounded-card animate-pulse"
              />
            ))}
          </div>
        )}

        {teams !== null && recruitingTeams.length === 0 && (
          <Empty
            title="暂时没人在这场漫展招团"
            description="要么等团长建团，要么自己开一个"
            action={
              <Link to="/t/new">
                <Button size="sm">创建自己的团队</Button>
              </Link>
            }
          />
        )}

        {recruitingTeams.length > 0 && (
          <div className="space-y-2">
            {recruitingTeams.map((t) => (
              <Link
                key={t.id}
                to={`/t/${t.id}`}
                className="block bg-card rounded-card border border-border shadow-card p-3 active:opacity-80 transition-opacity"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-text-primary text-sm truncate">
                      {t.name}
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5 truncate">
                      {t.ip}
                    </p>
                  </div>
                  <Tag tone="accent" className="ml-2 shrink-0">
                    招募中
                  </Tag>
                </div>
                {t.intro && (
                  <p className="mt-2 text-xs text-text-muted line-clamp-2">
                    {t.intro}
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* GreetingSheet：找一起去的人 */}
      <GreetingSheet
        open={greetingOpen}
        onClose={() => setGreetingOpen(false)}
        toUserId={DEFAULT_MEETUP_PEER}
        reasonId="meetup"
        reasonText={`${event?.name ?? '这场漫展'}，想找个人一起逛展、拍拍照……`}
      />
    </div>
  );
}
