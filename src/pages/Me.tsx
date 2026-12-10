import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, resetMock, type Profile, type ProfileWork } from '../lib/api';
import Button from '../components/ui/Button';
import { compressImage, approxBytesOfDataURL } from '../lib/image';

export default function Me() {
  const navigate = useNavigate();
  const [current, setCurrent] = useState<Profile | null>(null);
  const [accounts, setAccounts] = useState<Profile[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [works, setWorks] = useState<ProfileWork[]>([]);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const worksFileRef = useRef<HTMLInputElement>(null);

  const reloadProfile = () => {
    const curId = api.getCurrentUserId();
    api.getProfile(curId).then((r) => {
      if (r.data) setCurrent(r.data);
    });
  };

  useEffect(() => {
    reloadProfile();
    setAccounts(api.listDemoAccounts());
    api.listWorks(api.getCurrentUserId()).then((r) => {
      if (r.data) setWorks(r.data);
    });
  }, []);

  const reloadWorks = () => {
    api.listWorks(api.getCurrentUserId()).then((r) => {
      if (r.data) setWorks(r.data);
    });
  };

  const handleSwitch = (id: string) => {
    api.setCurrentUserId(id);
    const next = accounts.find((a) => a.id === id);
    if (next) setCurrent(next);
    else reloadProfile();
    setShowPicker(false);
  };

  const handleReset = () => {
    if (!confirm('重置演示数据？所有申请、消息、打招呼都会清空，并回到欢迎页。')) return;
    resetMock();
    navigate('/welcome', { replace: true });
  };

  const handleLogout = () => {
    if (!confirm('退出当前账号？')) return;
    api.logout();
    navigate('/welcome', { replace: true });
  };

  const handleCopyHandle = async () => {
    if (!current?.handle) return;
    try {
      await navigator.clipboard.writeText(current.handle);
      alert('短 ID 已复制：' + current.handle);
    } catch {
      // 剪贴板权限被拒时的兜底
      prompt('复制这个短 ID：', current.handle);
    }
  };

  const toggleField = async (field: 'accept_contact' | 'accept_booking' | 'show_attendance') => {
    if (!current) return;
    const next = !current[field];
    const r = await api.updateProfile({ [field]: next });
    if (r.error) {
      alert(r.error);
      return;
    }
    setCurrent((c) => (c ? { ...c, [field]: next } : c));
  };

  const handleUploadWork = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      alert('只能选图片');
      e.target.value = '';
      return;
    }
    if (works.length >= 6) {
      alert('演示版每个用户最多 6 张作品，正式版走云端存储');
      e.target.value = '';
      return;
    }
    try {
      const b64 = await compressImage(f, 1200, 0.8);
      const bytes = approxBytesOfDataURL(b64);
      if (bytes > 120 * 1024) {
        alert(`图片太大了（${Math.round(bytes / 1024)}KB），再压一次试试`);
        const b64_2 = await compressImage(f, 800, 0.7);
        const bytes2 = approxBytesOfDataURL(b64_2);
        if (bytes2 > 120 * 1024) {
          alert(`还是太大（${Math.round(bytes2 / 1024)}KB），换张更小的`);
          e.target.value = '';
          return;
        }
        await api.addWork({ image_url: b64_2 });
      } else {
        await api.addWork({ image_url: b64 });
      }
      reloadWorks();
    } catch {
      alert('图片处理失败');
    }
    e.target.value = '';
  };

  const handleRemoveWork = async (id: string) => {
    if (!confirm('确定删掉这张作品吗？')) return;
    const r = await api.removeWork(id);
    if (r.error) alert(r.error);
    else reloadWorks();
  };

  const canDoLabel: Record<string, string> = {
    cos: '出 Cos', photo: '摄影', makeup: '妆造', prop: '道具',
    retouch: '后期', visit: '逛展',
  };

  return (
    <div className="p-4 space-y-4">
      {/* 演示模式提示 */}
      <div className="bg-warning/10 border border-warning/30 rounded-card px-4 py-3">
        <p className="text-sm font-medium text-warning">演示模式 · 数据仅存本地</p>
        <p className="mt-1 text-xs text-text-secondary">
          这是 CosLink 第一阶段 mock 数据，不连 Supabase。换浏览器或清 localStorage 就会丢。
        </p>
      </div>

      {/* 当前账号卡 */}
      <div className="bg-card rounded-card shadow-card p-4">
        <div className="flex gap-3">
          {/* 头像 */}
          <div className="shrink-0">
            <div className="w-16 h-16 rounded-full overflow-hidden bg-border/40 border border-border">
              {current?.avatar_url ? (
                <img src={current.avatar_url} alt="头像" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full grid place-items-center text-[11px] text-text-muted text-center px-1">
                  无头像
                </div>
              )}
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-text-muted">当前身份</p>
                <p className="text-lg font-medium text-text-primary mt-1">
                  {current?.nickname ?? '加载中…'}
                  {current?.is_minor && (
                    <span className="ml-2 text-xs bg-warning/10 text-warning rounded-full px-2 py-0.5">
                      未成年
                    </span>
                  )}
                </p>
                <p className="text-sm text-text-secondary mt-0.5">
                  {current?.city ?? '未填城市'}
                </p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => navigate('/me/edit')}>
                编辑
              </Button>
            </div>

            {/* 我的短 ID */}
            {current?.handle && (
              <div className="mt-2.5 pt-2.5 border-t border-border">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] text-text-muted">我的 ID：</span>
                  <span className="text-[13px] font-mono font-medium text-accent tracking-wide">
                    {current.handle}
                  </span>
                  <button
                    onClick={handleCopyHandle}
                    className="text-[11px] text-accent underline underline-offset-2"
                  >
                    复制
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-text-muted leading-relaxed">
                  把这个 ID 发给朋友，对方在搜索框里搜它就能找到你
                </p>
              </div>
            )}

            {/* 简介 */}
            {current?.bio && (
              <p className="mt-2 text-[12px] text-text-secondary leading-relaxed">
                {current.bio}
              </p>
            )}

            {/* 我能做什么 */}
            {current?.can_do && current.can_do.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {current.can_do.map((v) => (
                  <span
                    key={v}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-accent/10 text-accent"
                  >
                    {canDoLabel[v] ?? v}
                  </span>
                ))}
              </div>
            )}

            {/* 兴趣 IP */}
            {current?.interest_ips && current.interest_ips.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {current.interest_ips.map((v) => (
                  <span
                    key={v}
                    className="text-[10px] px-1.5 py-0.5 rounded bg-border/40 text-text-secondary"
                  >
                    # {v}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 用户协议 */}
        <Link
          to="/terms"
          className="mt-3 block border-t border-border pt-3 text-[12px] text-accent active:opacity-70"
        >
          用户协议与风险提示 →
        </Link>

        {/* 账号切换 + 退出 + 重置 */}
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <Button size="sm" variant="ghost" onClick={() => setShowPicker((v) => !v)}>
            {showPicker ? '收起账号' : '切换演示账号'}
          </Button>
          <Button size="sm" variant="ghost" onClick={handleLogout}>
            退出登录
          </Button>
          <Button size="sm" variant="ghost" onClick={handleReset}>
            重置数据
          </Button>
        </div>

        {/* 账号下拉 */}
        {showPicker && (
          <div className="mt-2 border-t border-border pt-3 space-y-2">
            {accounts.map((a) => {
              const isCur = a.id === current?.id;
              return (
                <button
                  key={a.id}
                  disabled={isCur}
                  onClick={() => handleSwitch(a.id)}
                  className={`w-full text-left flex items-center justify-between rounded-input px-3 py-2 transition-colors ${
                    isCur
                      ? 'bg-accent/10 text-accent cursor-default'
                      : 'bg-bg hover:bg-border/40 text-text-primary'
                  }`}
                >
                  <span className="text-sm">
                    {a.nickname}
                    {a.is_minor && <span className="ml-2 text-xs text-warning">未成年</span>}
                  </span>
                  {isCur && <span className="text-xs text-accent">当前</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 作品集 */}
      <div className="bg-card rounded-card shadow-card p-4">
        <div className="flex items-center justify-between mb-3">
          <p className="font-medium text-text-primary">作品集（{works.length}/6）</p>
          {works.length < 6 && (
            <button
              onClick={() => worksFileRef.current?.click()}
              className="text-[12px] text-accent underline"
            >
              + 添加
            </button>
          )}
          <input
            ref={worksFileRef}
            type="file"
            accept="image/*"
            onChange={handleUploadWork}
            className="hidden"
          />
        </div>
        {works.length === 0 ? (
          <p className="text-[12px] text-text-muted text-center py-6">
            还没有作品。加几张展示一下你出过什么角色
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {works.map((w) => (
              <div key={w.id} className="relative group aspect-square overflow-hidden rounded-md border border-border bg-border/20">
                <img
                  src={w.image_url}
                  alt={w.caption ?? '作品'}
                  onClick={() => setPreviewImg(w.image_url)}
                  className="w-full h-full object-cover cursor-pointer active:opacity-80"
                />
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveWork(w.id);
                  }}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 text-white text-[10px] leading-none grid place-items-center opacity-0 group-hover:opacity-100 active:opacity-70"
                  title="删除"
                >
                  ×
                </button>
                {(w.ip_name || w.character_name) && (
                  <div className="absolute bottom-0 left-0 right-0 bg-black/40 text-white text-[10px] px-1.5 py-0.5 truncate">
                    {[w.ip_name, w.character_name].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {works.length >= 6 && (
          <p className="mt-2 text-[11px] text-text-muted">
            演示版最多 6 张，正式版走云端存储
          </p>
        )}
      </div>

      {/* 隐私开关 */}
      <div className="bg-card rounded-card shadow-card p-4">
        <p className="font-medium text-text-primary mb-1">隐私开关</p>
        <p className="text-xs text-text-muted mb-3">
          默认关闭，需要你主动打开。关掉之后，别人就看不到你的这些信息。
        </p>
        <div className="space-y-3">
          <ToggleRow
            label="接受扩列"
            hint="允许别人通过打招呼联系你"
            on={current?.accept_contact ?? false}
            onToggle={() => toggleField('accept_contact')}
          />
          <ToggleRow
            label="接受约拍邀约"
            hint="约拍广场的需求单可以被服务方看到"
            on={current?.accept_booking ?? false}
            onToggle={() => toggleField('accept_booking')}
          />
          <ToggleRow
            label="活动页显示我会去"
            hint="漫展详情页的「我也去」名单会显示你的昵称"
            on={current?.show_attendance ?? false}
            onToggle={() => toggleField('show_attendance')}
          />
        </div>
      </div>

      {/* 图片预览弹层 */}
      {previewImg && (
        <div
          className="fixed inset-0 z-50 bg-black/80 grid place-items-center"
          onClick={() => setPreviewImg(null)}
        >
          <img
            src={previewImg}
            alt="大图"
            className="max-w-[95vw] max-h-[95vh] object-contain"
          />
        </div>
      )}
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm text-text-primary">{label}</p>
        <p className="text-xs text-text-muted mt-0.5">{hint}</p>
      </div>
      <button
        onClick={onToggle}
        className={`relative h-6 w-11 rounded-full transition-colors ${
          on ? 'bg-accent' : 'bg-border'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 bg-white rounded-full shadow transition-transform ${
            on ? 'translate-x-5' : ''
          }`}
        />
      </button>
    </div>
  );
}
