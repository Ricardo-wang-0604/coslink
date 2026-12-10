import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type Tag } from '../lib/api';
import { compressAvatar } from '../lib/image';

export default function Onboarding() {
  const navigate = useNavigate();

  // hooks 全前置
  const [avatar, setAvatar] = useState<string | null>(null);
  const [tags, setTags] = useState<Tag[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [customIp, setCustomIp] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.listTags().then((r) => {
      if (r.data) setTags(r.data);
    });
  }, []);

  const handlePickAvatar = () => fileRef.current?.click();

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      setErr('只能选图片文件');
      return;
    }
    try {
      const b64 = await compressAvatar(f);
      setAvatar(b64);
      setErr(null);
    } catch (err) {
      setErr('图片处理失败，换一张试试');
    }
    e.target.value = '';
  };

  const toggleTag = (name: string) => {
    setSelected((prev) => {
      if (prev.includes(name)) return prev.filter((x) => x !== name);
      if (prev.length >= 6) {
        setErr('最多选 6 个 IP');
        return prev;
      }
      setErr(null);
      return [...prev, name];
    });
  };

  const addCustomIp = () => {
    const n = customIp.trim();
    if (!n) return;
    if (n.length > 12) {
      setErr('IP 名不能超过 12 字');
      return;
    }
    if (selected.includes(n)) return;
    if (selected.length >= 6) {
      setErr('最多选 6 个 IP');
      return;
    }
    setSelected([...selected, n]);
    setCustomIp('');
    setErr(null);
  };

  const canFinish = avatar || selected.length > 0;

  const handleFinish = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErr(null);
    const patch: { avatar_url?: string | null; interest_ips?: string[] } = {};
    if (avatar) patch.avatar_url = avatar;
    if (selected.length > 0) patch.interest_ips = selected;
    if (Object.keys(patch).length === 0) {
      navigate('/', { replace: true });
      return;
    }
    const r = await api.updateProfile(patch);
    setSubmitting(false);
    if (r.error) {
      setErr(r.error);
      return;
    }
    navigate('/', { replace: true });
  };

  const handleSkip = () => {
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg pb-24">
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <span className="font-semibold text-[16px] flex-1">让别人认识一下你</span>
        <button onClick={handleSkip} className="text-sm text-text-muted active:text-text-secondary">
          跳过 →
        </button>
      </div>

      <div className="p-4 space-y-6">
        {/* 头像 */}
        <div className="flex flex-col items-center pt-4">
          <button
            onClick={handlePickAvatar}
            className="w-24 h-24 rounded-full border-2 border-dashed border-border overflow-hidden bg-white grid place-items-center active:opacity-80"
          >
            {avatar ? (
              <img src={avatar} alt="头像" className="w-full h-full object-cover" />
            ) : (
              <div className="text-center">
                <span className="block text-2xl text-text-muted">+</span>
                <span className="text-[11px] text-text-muted">选头像</span>
              </div>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarFile}
            className="hidden"
          />
          <p className="mt-2 text-[12px] text-text-muted">可选，之后能在「我的 → 编辑」里换</p>
        </div>

        {/* 兴趣 IP */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">选几个你感兴趣的 IP（最多 6 个）</p>
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3">
              {tags.map((t) => {
                const on = selected.includes(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTag(t.name)}
                    className={`h-8 px-3 rounded-full text-[12px] border transition-colors ${
                      on
                        ? 'bg-accent/10 border-accent text-accent'
                        : 'bg-white border-border text-text-secondary'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center gap-2">
            <input
              value={customIp}
              onChange={(e) => setCustomIp(e.target.value)}
              placeholder="自定义 IP，比如 排球少年"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomIp();
                }
              }}
              className="flex-1 h-9 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={addCustomIp}
              className="h-9 px-3 rounded-input bg-accent/10 border border-accent text-accent text-xs font-medium shrink-0"
            >
              添加
            </button>
          </div>
          {selected.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selected.map((s) => (
                <span
                  key={s}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-accent/10 text-accent text-[11px]"
                >
                  {s}
                  <button
                    type="button"
                    onClick={() => setSelected((p) => p.filter((x) => x !== s))}
                    className="text-accent/60 hover:text-accent"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {err && (
          <div className="bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30">
        <button
          onClick={handleFinish}
          disabled={submitting}
          className="w-full h-10 rounded-input bg-accent text-white text-sm font-medium disabled:opacity-50 active:opacity-80"
        >
          {submitting ? '保存中…' : canFinish ? '完成，开始用 CosLink' : '完成'}
        </button>
      </div>
    </div>
  );
}
