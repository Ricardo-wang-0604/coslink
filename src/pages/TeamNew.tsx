import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Event } from '../lib/api';
import { api } from '../lib/api';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';

export default function TeamNew() {
  const navigate = useNavigate();

  const [events, setEvents] = useState<Event[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // 表单
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
  const [eventId, setEventId] = useState('');
  const [city, setCity] = useState('');
  const [feeMode, setFeeMode] = useState<'aa' | 'negotiate'>('aa');
  const [cooperation, setCooperation] = useState<'shoot' | 'visit'>('shoot');
  const [intro, setIntro] = useState('');
  const [initialSlots, setInitialSlots] = useState<number>(4);

  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.listEvents().then((r) => {
      if (r.data) setEvents(r.data);
    });
  }, []);

  const handleSubmit = async () => {
    setErr(null);
    if (!name.trim()) return setErr('团名不能空');
    if (!ip.trim()) return setErr('IP 不能空，比如「原神」「明日方舟」');
    if (initialSlots < 1 || initialSlots > 12)
      return setErr('空槽位数量在 1–12 之间');

    setSubmitting(true);
    const teamR = await api.createTeam({
      name: name.trim(),
      ip: ip.trim(),
      event_id: eventId || null,
      city: city.trim() || null,
      fee_mode: feeMode,
      cooperation,
      intro: intro.trim() || null,
      capacity: initialSlots,
    });
    if (teamR.error || !teamR.data) {
      setErr(teamR.error ?? '建团失败');
      setSubmitting(false);
      return;
    }
    const teamId = teamR.data.id;

    // 自动生成 N 个 closed 空槽位，让团长逐个开放
    for (let i = 0; i < initialSlots; i++) {
      await api.createRole(teamId, {
        name: `新槽位 ${i + 1}`,
        state: 'closed',
        sort: i,
      });
    }

    setSubmitting(false);
    navigate(`/t/${teamId}`);
  };

  return (
    <div className="min-h-screen bg-bg">
      {/* 顶栏 */}
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="text-text-secondary text-xl leading-none"
        >
          ‹
        </button>
        <span className="font-semibold text-[16px]">创建团队</span>
      </div>

      <form
        className="p-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
      >
        {/* 必填 */}
        <div className="bg-card rounded-card border border-border shadow-card p-4 space-y-3">
          <Input
            label="团队名称"
            placeholder="如：罗德岛行动小组"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={30}
          />
          <Input
            label="IP"
            placeholder="如：明日方舟 / 原神 / 葬送的芙莉莲"
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            maxLength={30}
          />
        </div>

        {/* 关联漫展 */}
        <div className="bg-card rounded-card border border-border shadow-card p-4 space-y-2">
          <p className="text-sm text-text-secondary mb-1">找一场漫展（可选）</p>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => setEventId('')}
              className={`w-full text-left h-10 px-3 rounded-input border text-sm transition-colors ${
                !eventId
                  ? 'bg-accent/10 border-accent text-accent'
                  : 'bg-white border-border text-text-secondary'
              }`}
            >
              我先不关联，之后再补
            </button>
            {events.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => setEventId(ev.id)}
                className={`w-full text-left h-10 px-3 rounded-input border text-sm transition-colors truncate ${
                  eventId === ev.id
                    ? 'bg-accent/10 border-accent text-accent'
                    : 'bg-white border-border text-text-primary'
                }`}
              >
                {ev.name}
                <span className="text-text-muted ml-1">
                  · {ev.start_date.slice(0, 10)} · {ev.city}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* 费用 / 合作方式 */}
        <div className="bg-card rounded-card border border-border shadow-card p-4 space-y-3">
          <div>
            <p className="text-sm text-text-secondary mb-1.5">合作方式</p>
            <div className="flex gap-2">
              {(['shoot', 'visit'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCooperation(k)}
                  className={`flex-1 h-10 rounded-input border text-sm transition-colors ${
                    cooperation === k
                      ? 'bg-accent/10 border-accent text-accent'
                      : 'bg-white border-border text-text-secondary'
                  }`}
                >
                  {k === 'shoot' ? '团片（拍正片）' : '逛展（一起玩）'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm text-text-secondary mb-1.5">费用方式</p>
            <div className="flex gap-2">
              {(['aa', 'negotiate'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFeeMode(k)}
                  className={`flex-1 h-10 rounded-input border text-sm transition-colors ${
                    feeMode === k
                      ? 'bg-accent/10 border-accent text-accent'
                      : 'bg-white border-border text-text-secondary'
                  }`}
                >
                  {k === 'aa' ? 'AA 制' : '费用协商'}
                </button>
              ))}
            </div>
          </div>

          <Input
            label="城市（可选，漫展之外的集合城市）"
            placeholder="如：上海"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </div>

        {/* 介绍 */}
        <div className="bg-card rounded-card border border-border shadow-card p-4">
          <p className="text-sm text-text-secondary mb-2">想说的话（选填）</p>
          <textarea
            value={intro}
            onChange={(e) => setIntro(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder="想拍的风格、服装道具情况、集合要求……"
            className="w-full rounded-input border border-border bg-white px-3 py-2 text-sm outline-none focus:border-accent resize-none"
          />
        </div>

        {/* 初始空槽位 */}
        <div className="bg-card rounded-card border border-border shadow-card p-4">
          <p className="text-sm text-text-secondary mb-1">
            先开几个空槽位（状态都是「未开放」，建完逐个命名、开放）
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[3, 4, 5, 6, 7, 8].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setInitialSlots(n)}
                className={`h-9 px-4 rounded-input border text-sm transition-colors ${
                  initialSlots === n
                    ? 'bg-accent text-white border-accent'
                    : 'bg-white border-border text-text-secondary'
                }`}
              >
                {n} 个
              </button>
            ))}
          </div>
        </div>

        {/* 错误 */}
        {err && (
          <div className="bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}

        {/* 提交按钮（底部固定） */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-4 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            type="submit"
            disabled={submitting}
          >
            {submitting ? '建团中…' : '创建团队'}
          </Button>
        </div>
        {/* 为固定按钮留 padding-bottom */}
        <div className="h-24" />
      </form>
    </div>
  );
}
