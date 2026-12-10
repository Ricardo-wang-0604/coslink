import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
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

export default function BookingDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const meId = api.getCurrentUserId();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [client, setClient] = useState<Profile | null>(null);
  const [provider, setProvider] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [agree, setAgree] = useState(false); // 确认单页勾选
  const [confirming, setConfirming] = useState(false);

  const load = async () => {
    if (!id) return;
    const r = await api.listBookings();
    if (r.error) {
      setErr(r.error);
      setLoading(false);
      return;
    }
    const b = (r.data ?? []).find((x) => x.id === id);
    if (!b) {
      setErr('需求单不存在或已被删除');
      setLoading(false);
      return;
    }
    setBooking(b);
    const [cR, pR] = await Promise.all([
      api.getProfile(b.client_id),
      b.provider_id ? api.getProfile(b.provider_id) : Promise.resolve({ data: null }),
    ]);
    setClient(cR.data ?? null);
    setProvider(pR.data ?? null);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [id]);

  const isClient = booking?.client_id === meId;
  const isProvider = booking?.provider_id === meId;
  const isOpen = booking?.status === 'open';
  const isConfirmed = booking?.status === 'confirmed';

  const handleAccept = async () => {
    if (!booking) return;
    setConfirming(true);
    const r = await api.acceptBooking(booking.id);
    setConfirming(false);
    if (r.error) {
      setToast(r.error);
      return;
    }
    setToast('接下了这个需求单，已和发单人配对');
    load();
  };

  const handleMarkPaid = async (who: 'client' | 'provider') => {
    if (!booking) return;
    const r = await api.markPaid(booking.id, who);
    if (r.error) {
      setToast(r.error);
      return;
    }
    setToast('已标记结算');
    load();
  };

  if (loading) return <div className="p-4 text-sm text-text-muted">加载中…</div>;
  if (err || !booking) {
    return (
      <div className="p-4">
        <button
          onClick={() => navigate(-1)}
          className="text-sm text-text-secondary mb-3"
        >
          ← 返回
        </button>
        <Empty title={err ?? '需求单不存在'} description="回到约拍广场再挑一个" />
      </div>
    );
  }

  const budget =
    booking.budget_min !== null && booking.budget_max !== null
      ? `¥${booking.budget_min} ~ ¥${booking.budget_max}`
      : booking.budget_min !== null
      ? `¥${booking.budget_min}+`
      : '预算面议';

  return (
    <div className="min-h-screen bg-bg pb-32">
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="text-text-secondary text-xl leading-none"
        >
          ‹
        </button>
        <span className="font-semibold text-[16px] flex-1">需求单详情</span>
      </div>

      {/* 核心信息卡 */}
      <section className="mx-4 mt-3 bg-card rounded-card border border-border shadow-card p-4">
        <div className="flex items-center gap-1.5 flex-wrap mb-2">
          <Tag tone="accent">{KIND_LABEL[booking.kind]}</Tag>
          {isOpen && <Tag tone="accent">招募中</Tag>}
          {isConfirmed && <Tag tone="default">已确认</Tag>}
          {booking.status === 'cancelled' && (
            <Tag tone="warning">已取消</Tag>
          )}
        </div>

        <p className="text-[16px] font-semibold text-text-primary">
          {booking.city} · {booking.date}
          {booking.duration_h ? ` · ${booking.duration_h}h` : ''}
        </p>
        <p className="mt-1 text-[11px] text-text-muted">预算</p>
        <p className="text-[15px] font-medium text-accent">{budget}</p>

        {booking.style && (
          <>
            <p className="mt-3 text-[11px] text-text-muted">风格 / 需求</p>
            <p className="text-[13.5px] text-text-secondary leading-relaxed">
              {booking.style}
            </p>
          </>
        )}
        {booking.cancel_rule && (
          <>
            <p className="mt-3 text-[11px] text-text-muted">取消规则</p>
            <p className="text-[13px] text-text-secondary">{booking.cancel_rule}</p>
          </>
        )}
      </section>

      {/* 发单人 / 服务方 */}
      <section className="mx-4 mt-3 bg-card rounded-card border border-border shadow-card p-4 space-y-3">
        <div>
          <p className="text-[11px] text-text-muted mb-1">发单人</p>
          <p className="text-[14px] font-medium text-text-primary">
            {client?.nickname ?? '…'}
          </p>
        </div>
        {booking.team_id && (
          <div>
            <p className="text-[11px] text-text-muted mb-1">关联团队</p>
            <Link
              to={`/t/${booking.team_id}`}
              className="text-[14px] text-accent"
            >
              查看团队 →
            </Link>
          </div>
        )}
        {isConfirmed && provider && (
          <div>
            <p className="text-[11px] text-text-muted mb-1">接单人</p>
            <Link
              to={`/p/${provider.id}`}
              className="text-[14px] text-accent"
            >
              {provider.nickname} · 服务方主页 →
            </Link>
          </div>
        )}
      </section>

      {/* 结算状态：双方各自勾 */}
      {isConfirmed && (
        <section className="mx-4 mt-3 bg-card rounded-card border border-border shadow-card p-4">
          <p className="text-[13px] font-semibold text-text-primary mb-2">
            结算
          </p>
          <p className="text-[11.5px] text-text-secondary leading-relaxed mb-3">
            平台不参与资金往来，款项由双方线下自行结算。双方各自确认付款状态。
          </p>
          <div className="space-y-2">
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[13px] text-text-secondary">发单人已付款</span>
              {booking.settle === 'paid' ? (
                <span className="text-xs text-success">✓ 已标记</span>
              ) : isClient ? (
                <button
                  className="h-7 px-3 rounded-md text-xs text-accent border border-accent"
                  onClick={() => handleMarkPaid('client')}
                >
                  我来确认
                </button>
              ) : (
                <span className="text-xs text-text-muted">未确认</span>
              )}
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-[13px] text-text-secondary">服务方已收款</span>
              {booking.settle === 'paid' ? (
                <span className="text-xs text-success">✓ 已标记</span>
              ) : isProvider ? (
                <button
                  className="h-7 px-3 rounded-md text-xs text-accent border border-accent"
                  onClick={() => handleMarkPaid('provider')}
                >
                  我来确认
                </button>
              ) : (
                <span className="text-xs text-text-muted">未确认</span>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 底部固定操作栏 */}
      {isOpen && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30">
          {!isClient && (
            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={handleAccept}
              disabled={confirming}
            >
              {confirming ? '处理中…' : '接这个需求'}
            </Button>
          )}
          {isClient && (
            <Button variant="secondary" size="md" fullWidth disabled>
              等服务方接单
            </Button>
          )}
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-text-primary text-white text-[13.5px] px-4 py-2.5 rounded-full shadow-card">
          {toast}
        </div>
      )}

      {/* 确认单页底部声明 + 勾选（acceptBooking 之前要勾） */}
      {isOpen && !isClient && !agree && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 z-20">
          <button
            onClick={() => setAgree(true)}
            className="w-full text-[11.5px] text-text-muted underline underline-offset-2 py-2"
          >
            接这个需求之前请先点我同意：平台不参与资金往来，款项由双方线下自行结算
          </button>
        </div>
      )}
      {isOpen && !isClient && agree && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 z-20">
          <div className="flex items-center gap-2 text-[11.5px] text-text-muted">
            <span className="text-success">✓</span>
            已同意「平台不参与资金往来，款项由双方线下自行结算」
          </div>
        </div>
      )}
    </div>
  );
}
