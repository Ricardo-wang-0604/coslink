import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type ApiResult } from '../lib/api';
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

const BIRTH_YEARS = (() => {
  const now = new Date().getFullYear();
  const arr: number[] = [];
  for (let y = now - 35; y <= now - 10; y++) arr.push(y);
  return arr.reverse();
})();

// 默认头像：蓝灰底 + 昵称首字 SVG
function makeDefaultAvatar(nickname: string): string {
  const ch = (nickname.trim()[0] ?? '?').trim();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#94A3B8"/><text x="100" y="132" text-anchor="middle" font-family="sans-serif" font-size="100" font-weight="bold" fill="white" opacity="0.92">${ch}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const STEPS = [
  { n: 1, label: '昵称' },
  { n: 2, label: '头像' },
  { n: 3, label: '地区' },
  { n: 4, label: '属性' },
  { n: 5, label: '签名' },
];

export default function Register() {
  const navigate = useNavigate();

  // hooks 全前置
  const [step, setStep] = useState(1);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [useDefaultAvatar, setUseDefaultAvatar] = useState(false);
  const [city, setCity] = useState('');
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [canDo, setCanDo] = useState<string[]>([]);
  const [bio, setBio] = useState('');
  const [nicknameResult, setNicknameResult] = useState<ApiResult<{ available: boolean }> | null>(null);
  const [nicknameChecking, setNicknameChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const checkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // 昵称 debounce 查重
  useEffect(() => {
    if (checkTimer.current) clearTimeout(checkTimer.current);
    const n = nickname.trim();
    if (n.length < 2 || n.length > 12) {
      setNicknameResult(null);
      setNicknameChecking(false);
      return;
    }
    setNicknameChecking(true);
    checkTimer.current = setTimeout(async () => {
      const r = await api.checkNickname(n);
      setNicknameResult(r);
      setNicknameChecking(false);
    }, 300);
    return () => {
      if (checkTimer.current) clearTimeout(checkTimer.current);
    };
  }, [nickname]);

  const nicknameOk =
    nickname.trim().length >= 2 &&
    nickname.trim().length <= 12 &&
    nicknameResult?.data?.available === true;

  // 每一步的「下一步」是否可用（签名为选填，第 5 步始终可提交）
  const stepValid =
    step === 1 ? nicknameOk
    : step === 2 ? avatar !== null || useDefaultAvatar
    : step === 3 ? city.trim() !== '' && birthYear !== null
    : step === 4 ? canDo.length > 0
    : true;

  const goNext = () => {
    setErr(null);
    setStep((s) => Math.min(5, s + 1));
  };

  const goBack = () => {
    setErr(null);
    if (step === 1) navigate('/welcome');
    else setStep((s) => Math.max(1, s - 1));
  };

  const toggleCanDo = (v: string) => {
    setCanDo((prev) =>
      prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v],
    );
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
      setUseDefaultAvatar(false);
      setErr(null);
    } catch {
      setErr('图片处理失败，换一张试试');
    }
    e.target.value = '';
  };

  const handleUseDefault = () => {
    setAvatar(makeDefaultAvatar(nickname));
    setUseDefaultAvatar(true);
    setErr(null);
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErr(null);
    const finalAvatar = avatar ?? (nickname ? makeDefaultAvatar(nickname) : null);
    const r = await api.register({
      nickname: nickname.trim(),
      avatar_url: finalAvatar,
      city: city.trim(),
      birth_year: birthYear!,
      can_do: canDo,
      bio: bio.trim() || null,
    });
    setSubmitting(false);
    if (r.error) {
      setErr(r.error);
      return;
    }
    // register 内部已自动登录
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg flex flex-col">
      {/* 顶栏：步骤指示 */}
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3">
        <div className="flex items-center gap-3">
          <button onClick={goBack} className="text-text-secondary text-xl leading-none w-6">
            ‹
          </button>
          <div className="flex-1 flex items-center gap-1.5">
            {STEPS.map((s) => (
              <div
                key={s.n}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  s.n <= step ? 'bg-accent' : 'bg-border'
                }`}
              />
            ))}
          </div>
          <span className="text-[11px] text-text-muted w-14 text-right">
            {step}/5
          </span>
        </div>
        <p className="mt-2 text-[15px] font-medium text-text-primary">
          {STEPS[step - 1].label}
        </p>
      </div>

      <div className="flex-1 px-4 py-5">
        {/* ① 昵称 */}
        {step === 1 && (
          <div>
            <p className="text-sm text-text-secondary mb-1.5">给自己取个昵称</p>
            <input
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="2–12 字，好记一点"
              maxLength={12}
              autoFocus
              className="w-full h-11 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
            />
            <div className="mt-1.5 text-[12px] min-h-[18px]">
              {nicknameChecking && <span className="text-text-muted">检查中…</span>}
              {!nicknameChecking && nicknameResult?.data && nickname.trim().length >= 2 && (
                nicknameResult.data.available ? (
                  <span className="text-success">这个昵称没人用</span>
                ) : (
                  <span className="text-danger">有人用了，换一个试试</span>
                )
              )}
              {nicknameResult?.error && (
                <span className="text-danger">{nicknameResult.error}</span>
              )}
            </div>
          </div>
        )}

        {/* ② 头像 */}
        {step === 2 && (
          <div className="flex flex-col items-center pt-4">
            <button
              onClick={handlePickAvatar}
              className="w-28 h-28 rounded-full overflow-hidden bg-white border-2 border-dashed border-border grid place-items-center active:opacity-80"
            >
              {avatar ? (
                <img src={avatar} alt="头像预览" className="w-full h-full object-cover" />
              ) : (
                <div className="text-center">
                  <span className="block text-2xl text-text-muted">+</span>
                  <span className="text-[11px] text-text-muted">从相册选图</span>
                </div>
              )}
            </button>
            <input ref={fileRef} type="file" accept="image/*" onChange={handleAvatarFile} className="hidden" />
            <div className="mt-3 flex items-center gap-3">
              <button onClick={handlePickAvatar} className="text-[12px] text-accent underline">
                {avatar ? '换一张' : '上传头像'}
              </button>
              <button onClick={handleUseDefault} className="text-[12px] text-text-secondary underline">
                先用默认头像
              </button>
            </div>
            <p className="mt-3 text-[11px] text-text-muted text-center max-w-[260px]">
              选图后会自动居中裁成正方形，压缩到 200×200 存储
            </p>
            {useDefaultAvatar && (
              <p className="mt-2 text-[11px] text-success">已选默认头像，之后能在「我的」里换</p>
            )}
          </div>
        )}

        {/* ③ 地区 + 出生年份 */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <p className="text-sm text-text-secondary mb-1.5">常驻城市</p>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-11 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
              >
                <option value="">请选择城市</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <p className="text-sm text-text-secondary mb-1.5">出生年份</p>
              <select
                value={birthYear ?? ''}
                onChange={(e) => setBirthYear(e.target.value ? Number(e.target.value) : null)}
                className="w-full h-11 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
              >
                <option value="">请选择年份</option>
                {BIRTH_YEARS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              {birthYear !== null && new Date().getFullYear() - birthYear < 18 && (
                <p className="mt-1.5 text-[12px] text-warning">
                  未满 18 岁，约拍等功能会有安全限制（只允许公共场所或摄影棚）
                </p>
              )}
            </div>
          </div>
        )}

        {/* ④ 属性 */}
        {step === 4 && (
          <div>
            <p className="text-sm text-text-secondary mb-1.5">我能做什么（可多选，至少选一个）</p>
            <div className="flex flex-wrap gap-2">
              {CAN_DO_OPTIONS.map((opt) => {
                const on = canDo.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => toggleCanDo(opt.value)}
                    className={`h-9 px-4 rounded-full text-[13px] border transition-colors ${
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
        )}

        {/* ⑤ 签名 */}
        {step === 5 && (
          <div>
            <p className="text-sm text-text-secondary mb-1.5">一句话签名（选填，最多 40 字）</p>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value.slice(0, 40))}
              rows={3}
              maxLength={40}
              placeholder="比如：常年在上海，主要玩原神和方舟"
              className="w-full rounded-input border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-accent resize-none"
            />
            <p className="mt-1 text-[11px] text-text-muted text-right">{bio.length}/40</p>
          </div>
        )}

        {err && (
          <div className="mt-4 bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}
      </div>

      {/* 底部操作 */}
      <div className="sticky bottom-0 px-4 py-3 bg-card/94 backdrop-blur border-t border-border">
        {step < 5 ? (
          <button
            onClick={goNext}
            disabled={!stepValid}
            className="w-full h-11 rounded-input bg-accent text-white text-sm font-medium disabled:opacity-40 active:opacity-80"
          >
            下一步
          </button>
        ) : (
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full h-11 rounded-input bg-accent text-white text-sm font-medium disabled:opacity-50 active:opacity-80"
          >
            {submitting ? '创建中…' : '完成，进入 CosLink'}
          </button>
        )}
      </div>
    </div>
  );
}
