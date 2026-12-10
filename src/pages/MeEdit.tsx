import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type Profile } from '../lib/api';
import { compressAvatar } from '../lib/image';

const CITIES = [
  '上海', '北京', '成都', '杭州', '广州', '深圳',
  '南京', '武汉', '西安', '重庆', '长沙', '天津', '其他',
];

const CAN_DO_OPTIONS: { value: string; label: string }[] = [
  { value: 'cos', label: '出 Cos' },
  { value: 'photo', label: '摄影' },
  { value: 'makeup', label: '妆造' },
  { value: 'prop', label: '道具' },
  { value: 'retouch', label: '后期' },
  { value: 'visit', label: '逛展' },
];

export default function MeEdit() {
  const navigate = useNavigate();

  // hooks 全前置
  const [loading, setLoading] = useState(true);
  const [nickname, setNickname] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [canDo, setCanDo] = useState<string[]>([]);
  const [interestIps, setInterestIps] = useState<string[]>([]);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.getProfile(api.getCurrentUserId()).then((r) => {
      if (r.data) {
        setNickname(r.data.nickname);
        setCity(r.data.city ?? '');
        setBio(r.data.bio ?? '');
        setCanDo(r.data.can_do ?? []);
        setInterestIps(r.data.interest_ips ?? []);
        setAvatar(r.data.avatar_url);
      }
      setLoading(false);
    });
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-bg">
        <div className="h-14 border-b border-border bg-card animate-pulse" />
        <div className="p-4 space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 bg-border/40 rounded animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const toggleCanDo = (v: string) => {
    setCanDo((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  };

  const toggleIp = (name: string) => {
    setInterestIps((prev) => {
      if (prev.includes(name)) return prev.filter((x) => x !== name);
      if (prev.length >= 6) {
        setErr('最多选 6 个兴趣 IP');
        return prev;
      }
      setErr(null);
      return [...prev, name];
    });
  };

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
    } catch {
      setErr('图片处理失败，换一张试试');
    }
    e.target.value = '';
  };

  const handleClearAvatar = () => setAvatar(null);

  const nicknameValid =
    nickname.trim().length >= 2 && nickname.trim().length <= 12;
  const canSave = nicknameValid;

  const handleSave = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    setErr(null);
    const patch: Partial<Profile> = {
      nickname: nickname.trim(),
      city: city.trim() || null,
      bio: bio.trim() || null,
      can_do: canDo,
      interest_ips: interestIps,
      avatar_url: avatar,
    };
    const r = await api.updateProfile(patch);
    setSaving(false);
    if (r.error) {
      setErr(r.error);
      return;
    }
    navigate('/me', { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg pb-24">
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-text-secondary text-xl leading-none">
          ‹
        </button>
        <span className="font-semibold text-[16px] flex-1">编辑资料</span>
      </div>

      <div className="p-4 space-y-5">
        {/* 头像 */}
        <div className="flex flex-col items-center pt-2">
          <button
            onClick={handlePickAvatar}
            className="w-24 h-24 rounded-full overflow-hidden bg-white border border-border grid place-items-center active:opacity-80"
          >
            {avatar ? (
              <img src={avatar} alt="头像" className="w-full h-full object-cover" />
            ) : (
              <span className="text-[11px] text-text-muted">点头像上传</span>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarFile}
            className="hidden"
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              onClick={handlePickAvatar}
              className="text-[12px] text-accent underline"
            >
              {avatar ? '换一张' : '上传头像'}
            </button>
            {avatar && (
              <button onClick={handleClearAvatar} className="text-[12px] text-danger underline">
                移除
              </button>
            )}
          </div>
        </div>

        {/* 昵称 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">昵称（2–12 字）</p>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={12}
            className="w-full h-10 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
          />
        </div>

        {/* 城市 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">常驻城市</p>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full h-10 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
          >
            <option value="">未填写</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* 简介 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">一句简介（选填）</p>
          <textarea
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={2}
            maxLength={80}
            placeholder="比如：常年在上海，主要玩原神和方舟"
            className="w-full rounded-input border border-border bg-white px-3 py-2 text-sm outline-none focus:border-accent resize-none"
          />
          <p className="mt-0.5 text-[11px] text-text-muted text-right">{bio.length}/80</p>
        </div>

        {/* 我能做什么 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">我能做什么（可多选）</p>
          <div className="flex flex-wrap gap-2">
            {CAN_DO_OPTIONS.map((opt) => {
              const on = canDo.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleCanDo(opt.value)}
                  className={`h-8 px-3 rounded-full text-[12px] border transition-colors ${
                    on
                      ? 'bg-accent/10 border-accent text-accent'
                      : 'bg-white border-border text-text-secondary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 兴趣 IP */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">兴趣 IP（最多 6 个）</p>
          {interestIps.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {interestIps.map((s) => (
                <button
                  key={s}
                  onClick={() => toggleIp(s)}
                  className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-accent/10 text-accent text-[11px]"
                >
                  {s} ×
                </button>
              ))}
            </div>
          )}
          <input
            placeholder="回车添加，比如 原神"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const v = (e.target as HTMLInputElement).value.trim();
                if (!v) return;
                if (interestIps.includes(v)) return;
                if (interestIps.length >= 6) {
                  setErr('最多选 6 个兴趣 IP');
                  return;
                }
                setInterestIps([...interestIps, v]);
                (e.target as HTMLInputElement).value = '';
              }
            }}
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
        <button
          onClick={handleSave}
          disabled={!canSave || saving}
          className="w-full h-10 rounded-input bg-accent text-white text-sm font-medium disabled:opacity-50 active:opacity-80"
        >
          {saving ? '保存中…' : '保存'}
        </button>
      </div>
    </div>
  );
}
