import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ProviderKind } from '../lib/api';
import { api } from '../lib/api';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';

const KINDS: ProviderKind[] = ['photo', 'makeup', 'prop', 'retouch', 'costume'];
const KIND_LABEL: Record<ProviderKind, string> = {
  photo: '摄影',
  makeup: '妆造',
  prop: '道具',
  retouch: '后期',
  costume: '服装',
};

export default function BookingNew() {
  const navigate = useNavigate();
  const meId = api.getCurrentUserId();

  // 未成年 + 监护状态
  const [isMinor, setIsMinor] = useState(false);
  const [guardianDeclared, setGuardianDeclared] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // 表单
  const [kind, setKind] = useState<ProviderKind>('photo');
  const [city, setCity] = useState('');
  const [date, setDate] = useState('');
  const [duration, setDuration] = useState('');
  const [budgetMin, setBudgetMin] = useState('');
  const [budgetMax, setBudgetMax] = useState('');
  const [style, setStyle] = useState('');

  // 未成年已声明 → 额外两个必填字段
  const [companionRelation, setCompanionRelation] = useState<'parent' | 'other' | null>(null);
  const [venueType, setVenueType] = useState<'public' | 'studio' | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadProfile = async () => {
    const r = await api.getProfile(meId);
    if (r.data) {
      setIsMinor(r.data.is_minor);
      setGuardianDeclared(r.data.guardian_state === 'declared');
      setProfileLoaded(true);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [meId]);

  if (!profileLoaded) {
    return <div className="p-4 text-sm text-text-muted">加载中…</div>;
  }

  // 注：不再前置拦截，未成年发单放行，事后在卡片上挂「未成年 · 未声明/已声明」角标

  const canSubmit =
    city.trim() &&
    date.trim() &&
    style.trim();

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setErr(null);
    const r = await api.createBooking({
      kind,
      city: city.trim(),
      date: date.trim(),
      duration_h: duration ? Number(duration) : null,
      budget_min: budgetMin ? Number(budgetMin) : null,
      budget_max: budgetMax ? Number(budgetMax) : null,
      style: style.trim(),
      // 未成年已声明的额外字段（选填）
      companion_relation: isMinor ? companionRelation : null,
      venue_type: isMinor ? venueType : null,
    });
    setSubmitting(false);
    if (r.error) {
      setErr(r.error);
      return;
    }
    navigate('/b');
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
        <span className="font-semibold text-[16px] flex-1">发一个需求单</span>
      </div>

      <div className="p-4 space-y-4">
        {/* 未成年角标提示 */}
        {isMinor && !guardianDeclared && (
          <div className="bg-warning/10 border border-warning/30 rounded-input px-3 py-2 text-[12px] text-warning">
            未成年账号 · 可先发布，事后可随时完成监护同意声明
          </div>
        )}
        {isMinor && guardianDeclared && (
          <div className="bg-success/10 border border-success/30 rounded-input px-3 py-2 text-[12px] text-success">
            未成年账号 · 已完成监护同意
          </div>
        )}

        {/* 服务类型五选一 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">想找的服务</p>
          <div className="grid grid-cols-5 gap-2">
            {KINDS.map((k) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={`h-10 rounded-input border text-xs font-medium transition-colors ${
                  kind === k
                    ? 'bg-accent/10 border-accent text-accent'
                    : 'bg-white border-border text-text-secondary'
                }`}
              >
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </div>

        <Input
          label="城市"
          placeholder="上海"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        <Input
          label="日期"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          label="时长（小时，选填）"
          type="number"
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
        />

        <div className="grid grid-cols-2 gap-2">
          <Input
            label="预算最低（¥，选填）"
            type="number"
            value={budgetMin}
            onChange={(e) => setBudgetMin(e.target.value)}
          />
          <Input
            label="预算最高（¥，选填）"
            type="number"
            value={budgetMax}
            onChange={(e) => setBudgetMax(e.target.value)}
          />
        </div>

        <div>
          <p className="text-sm text-text-secondary mb-1.5">风格 / 需求</p>
          <textarea
            value={style}
            onChange={(e) => setStyle(e.target.value)}
            rows={3}
            placeholder="比如：原神璃月角色妆，偏古典，下午光线好，想拍 4 小时正片"
            className="w-full rounded-input border border-border bg-white px-3 py-2 text-sm outline-none focus:border-accent resize-none"
          />
        </div>

        {/* 未成年专属字段（venue_type 白名单 + companion_relation 选填）*/}
        {isMinor && (
          <>
            <div className="pt-2 border-t border-border">
              <p className="text-sm text-text-secondary mb-1.5">陪同人关系 <span className="text-[11px] text-text-muted">（选填）</span></p>
              <div className="flex gap-2">
                {([
                  { k: 'parent', label: '父母' },
                  { k: 'other', label: '其他监护人' },
                ] as const).map((o) => (
                  <button
                    key={o.k}
                    onClick={() => setCompanionRelation(o.k)}
                    className={`flex-1 h-9 rounded-input border text-sm font-medium transition-colors ${
                      companionRelation === o.k
                        ? 'bg-accent/10 border-accent text-accent'
                        : 'bg-white border-border text-text-secondary'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm text-text-secondary mb-1.5">活动场所 <span className="text-danger">*</span></p>
              <div className="flex gap-2">
                {([
                  { k: 'public', label: '公共场所' },
                  { k: 'studio', label: '摄影棚' },
                ] as const).map((o) => (
                  <button
                    key={o.k}
                    onClick={() => setVenueType(o.k)}
                    className={`flex-1 h-9 rounded-input border text-sm font-medium transition-colors ${
                      venueType === o.k
                        ? 'bg-accent/10 border-accent text-accent'
                        : 'bg-white border-border text-text-secondary'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[11px] text-text-muted">
                公共场所（漫展场馆、商圈）或正规摄影棚，不允许家庭住址
              </p>
            </div>
          </>
        )}

        {err && (
          <div className="bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}
      </div>

      {/* 底部固定提交 + 声明 */}
      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30 space-y-2">
        <p className="text-[11px] text-text-muted text-center">
          平台不参与资金往来，款项由双方线下自行结算
        </p>
        <Button
          variant="primary"
          size="md"
          fullWidth
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
        >
          {submitting ? '发布中…' : '发布需求单'}
        </Button>
      </div>
    </div>
  );
}
