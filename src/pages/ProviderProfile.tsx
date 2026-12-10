import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Profile, ProviderProfile } from '../lib/api';
import { api } from '../lib/api';
import Empty from '../components/ui/Empty';
import Button from '../components/ui/Button';
import GreetingSheet from '../components/GreetingSheet';

const KIND_LABEL: Record<string, string> = {
  photo: '摄影',
  makeup: '妆造',
  costume: '服装',
  prop: '道具',
};

export default function ProviderProfile() {
  const { uid } = useParams<{ uid: string }>();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [provider, setProvider] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [greetingOpen, setGreetingOpen] = useState(false);

  const meId = api.getCurrentUserId();
  const isSelf = profile?.id === meId;

  useEffect(() => {
    if (!uid) {
      setErr('链接无效');
      setLoading(false);
      return;
    }
    api.getProfile(uid).then((r) => {
      if (r.data) setProfile(r.data);
      else setErr(r.error ?? '用户不存在');
    });
    api.getProvider(uid).then((r) => {
      if (r.data) {
        setProvider(r.data);
        setLoading(false);
      } else {
        // 没有 ProviderProfile 不代表用户不存在，可能只是没开服务方身份
        api.getProfile(uid).then((pr) => {
          if (pr.data) setErr('这个人还没开服务方身份');
          else setErr(r.error ?? '用户不存在');
          setLoading(false);
        });
      }
    });
  }, [uid]);

  if (loading) {
    return <div className="p-4 text-text-muted">加载中…</div>;
  }

  if (err) {
    return (
      <div className="p-4">
        <button onClick={() => navigate(-1)} className="text-sm text-text-secondary mb-3">
          ← 返回
        </button>
        <Empty title={err} description="先回上一个页面看看别的" />
      </div>
    );
  }

  if (!profile || !provider) return null;

  return (
    <div className="min-h-screen bg-bg pb-28">
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-text-secondary text-xl leading-none">
          ‹
        </button>
        <span className="font-semibold text-[16px] flex-1">服务方主页</span>
      </div>

      <section className="mx-4 mt-3 bg-card rounded-card border border-border shadow-card p-4">
        <div className="flex items-start gap-3">
          <div className="w-14 h-14 rounded-full bg-accent/10 grid place-items-center text-accent text-xl font-medium shrink-0">
            {profile.nickname[0]}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="font-semibold text-text-primary text-lg truncate">
              {profile.nickname}
            </h1>
            <p className="text-sm text-text-muted mt-0.5">
              {profile.city} · 服务方
              {profile.is_minor && (
                <span className="ml-2 text-xs bg-warning/10 text-warning rounded-full px-1.5">
                  未成年
                </span>
              )}
            </p>
          </div>
        </div>

        {profile.bio && (
          <p className="mt-3 text-[13.5px] text-text-secondary leading-relaxed">
            {profile.bio}
          </p>
        )}

        {/* 服务方信息 */}
        <div className="mt-4 pt-4 border-t border-border space-y-2.5">
          <div>
            <p className="text-xs text-text-muted mb-1">能做的服务</p>
            <div className="flex flex-wrap gap-1.5">
              {provider.kinds.map((k) => (
                <span
                  key={k}
                  className="inline-flex items-center h-6 px-2.5 rounded-md text-xs bg-accent/10 text-accent font-medium"
                >
                  {KIND_LABEL[k] ?? k}
                </span>
              ))}
            </div>
          </div>
          {(provider.price_min || provider.price_max) && (
            <div className="flex items-center gap-2 text-sm text-text-secondary">
              <span className="text-xs text-text-muted">价格参考</span>
              <span className="font-medium">
                {provider.price_min !== null && provider.price_min !== undefined
                  ? `¥${provider.price_min}`
                  : '—'}
                {provider.price_min !== null &&
                provider.price_max !== null &&
                provider.price_min !== undefined &&
                provider.price_max !== undefined
                  ? ` ~ ¥${provider.price_max}`
                  : ''}
              </span>
            </div>
          )}
          {provider.intro && (
            <div className="flex items-start gap-2 text-sm text-text-secondary">
              <span className="text-xs text-text-muted shrink-0">介绍</span>
              <span className="flex-1 leading-relaxed">{provider.intro}</span>
            </div>
          )}
        </div>
      </section>

      {/* 底部固定操作栏 */}
      {!isSelf && profile.accept_booking && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30">
          <Button
            variant="primary"
            size="md"
            fullWidth
            onClick={() => setGreetingOpen(true)}
          >
            打招呼 · 约档期
          </Button>
        </div>
      )}
      {!isSelf && !profile.accept_booking && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30">
          <div className="text-center text-[12px] text-text-muted">
            对方关闭了接受约拍邀约
          </div>
        </div>
      )}

      {/* GreetingSheet */}
      <GreetingSheet
        open={greetingOpen}
        onClose={() => setGreetingOpen(false)}
        toUserId={profile.id}
        reasonId="booking"
        reasonText={`您好，想约 ${KIND_LABEL[provider.kinds[0]]} 服务，档期还空吗？`}
      />
    </div>
  );
}
