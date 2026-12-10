import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { EventKind } from '../lib/api';
import { api } from '../lib/api';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';

const KINDS: { k: EventKind; label: string }[] = [
  { k: 'convention', label: '漫展' },
  { k: 'cafe', label: '主题餐厅' },
  { k: 'citywalk', label: 'City Walk' },
  { k: 'tea_party', label: '茶会' },
  { k: 'other', label: '自定义' },
];

export default function EventSubmit() {
  const navigate = useNavigate();
  const [kind, setKind] = useState<EventKind>('convention');
  const [customKind, setCustomKind] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [venue, setVenue] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [officialUrl, setOfficialUrl] = useState('');
  const [desc, setDesc] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canSubmit =
    name.trim() &&
    city.trim() &&
    startDate.trim() &&
    (kind !== 'other' || (customKind.trim().length >= 2 && customKind.trim().length <= 8));

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setErr(null);
    const tag_names = tagsInput
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    const r = await api.submitEvent({
      kind,
      custom_kind: kind === 'other' ? customKind.trim() : null,
      name: name.trim(),
      city: city.trim(),
      venue: venue.trim() || null,
      start_date: startDate,
      end_date: endDate || null,
      official_url: officialUrl.trim() || null,
      description: desc.trim() || null,
      tag_names,
    });
    setSubmitting(false);
    if (r.error) {
      setErr(r.error);
      return;
    }
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-bg pb-28">
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="text-text-secondary text-xl leading-none"
        >
          ‹
        </button>
        <span className="font-semibold text-[16px] flex-1">提交活动</span>
      </div>

      <div className="p-4 space-y-4">
        <div className="bg-warning/10 border border-warning/30 rounded-input px-3 py-2 text-[11.5px] text-warning leading-relaxed">
          请填写真实信息，编造活动会被下架。提交后进入待审核，24 小时内处理。
        </div>

        {/* 类型 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">活动类型</p>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button
                key={k.k}
                onClick={() => setKind(k.k)}
                className={`h-9 px-3 rounded-input border text-[12px] font-medium transition-colors ${
                  kind === k.k
                    ? 'bg-accent/10 border-accent text-accent'
                    : 'bg-white border-border text-text-secondary'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
          {kind === 'other' && (
            <div className="mt-2">
              <input
                value={customKind}
                onChange={(e) => setCustomKind(e.target.value)}
                maxLength={8}
                placeholder="比如 同好会、线下交流会（2–8 字）"
                className="w-full h-9 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
              />
            </div>
          )}
        </div>

        <Input
          label="活动名称"
          placeholder="比如 上海 CP31"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          label="城市"
          placeholder="上海"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        <Input
          label="场馆（选填）"
          placeholder="世博中心"
          value={venue}
          onChange={(e) => setVenue(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Input
            label="开始日期"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <Input
            label="结束日期（选填）"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
        <Input
          label="官方链接（选填）"
          placeholder="https://..."
          value={officialUrl}
          onChange={(e) => setOfficialUrl(e.target.value)}
        />

        <div>
          <p className="text-sm text-text-secondary mb-1.5">一句介绍（选填）</p>
          <textarea
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            rows={2}
            placeholder="一句话描述这个活动"
            className="w-full rounded-input border border-border bg-white px-3 py-2 text-sm outline-none focus:border-accent resize-none"
          />
        </div>

        <div>
          <p className="text-sm text-text-secondary mb-1.5">标签（选填，逗号分隔）</p>
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            placeholder="明日方舟, 原神"
            className="w-full h-9 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
          />
        </div>

        {err && (
          <div className="bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30">
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
        >
          {submitting ? '提交中…' : '提交'}
        </Button>
      </div>
    </div>
  );
}
