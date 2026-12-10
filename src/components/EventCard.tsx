import { Link } from 'react-router-dom';
import type { Event, Team, EventKind } from '../lib/api';
import { api } from '../lib/api';
import { useEffect, useState } from 'react';

const KIND_LABEL: Record<EventKind, string> = {
  convention: '漫展',
  cafe: '主题餐厅',
  citywalk: 'City Walk',
  tea_party: '茶会',
  other: '自定义',
};

const KIND_COLOR: Record<EventKind, string> = {
  convention: 'bg-accent/10 text-accent border-accent/25',
  cafe: 'bg-warning/10 text-warning border-warning/25',
  citywalk: 'bg-success/10 text-success border-success/25',
  tea_party: 'bg-text-muted/10 text-text-secondary border-border',
  other: 'bg-accent/5 text-text-secondary border-border',
};

interface Props {
  event: Event;
}

export default function EventCard({ event }: Props) {
  const [teamCount, setTeamCount] = useState<number | null>(null);

  useEffect(() => {
    api.listTeamsByEvent(event.id).then((r) => {
      if (r.data) {
        // 只算"有正在招募的槽位"的团队，才算在招募中
        const recruiting = r.data.filter((t: Team) => t.status === 'open');
        setTeamCount(recruiting.length);
      } else {
        setTeamCount(0);
      }
    });
  }, [event.id]);

  const fmtDate = (start: string, end: string | null) => {
    if (end) return `${start.slice(5)} — ${end.slice(5)}`;
    return start.slice(5);
  };

  return (
    <Link
      to={`/e/${event.id}`}
      className="block bg-card rounded-card border border-border shadow-card overflow-hidden active:opacity-80 transition-opacity"
    >
      {/* 海报位 */}
      <div className="relative h-28 bg-gradient-to-br from-accent/20 to-accent/5 flex items-center justify-center">
        {event.poster_url ? (
          <img
            src={event.poster_url}
            alt={event.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="text-center">
            <p className="text-accent font-medium text-lg">{event.name}</p>
            <p className="text-text-muted text-xs mt-1">海报占位</p>
          </div>
        )}
        {event.demo && (
          <span className="absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-full bg-warning/10 text-warning border border-warning/30">
            演示数据
          </span>
        )}
      </div>

      {/* 信息区 */}
      <div className="p-3">
        <div className="flex items-start gap-2">
          <h3 className="flex-1 font-medium text-text-primary text-sm leading-snug line-clamp-2">
            {event.name}
          </h3>
          <span
            className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded border ${KIND_COLOR[event.kind]}`}
          >
            {event.kind === 'other' && event.custom_kind
              ? event.custom_kind
              : KIND_LABEL[event.kind]}
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-xs text-text-secondary">
          <span>{event.city}</span>
          <span className="text-text-muted">·</span>
          <span>{fmtDate(event.start_date, event.end_date)}</span>
        </div>
        {event.venue && (
          <p className="mt-0.5 text-xs text-text-muted truncate">{event.venue}</p>
        )}

        {/* 招募数 */}
        <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between">
          <span className="text-xs text-text-secondary">
            {teamCount === null ? '…' : teamCount} 个团队在招募
          </span>
          <span className="text-xs text-accent">查看 →</span>
        </div>
      </div>
    </Link>
  );
}
