import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, type ApiResult } from '../lib/api';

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

// 出生年份范围：1990 至 2015（未满 18 会自动识别为未成年人）
const BIRTH_YEARS = (() => {
  const now = new Date().getFullYear();
  const arr: number[] = [];
  for (let y = now - 35; y <= now - 10; y++) arr.push(y);
  return arr.reverse();
})();

export default function Register() {
  const navigate = useNavigate();

  // 所有 state 必须在任何 early return 之前声明（hooks 顺序规则）
  const [nickname, setNickname] = useState('');
  const [city, setCity] = useState('');
  const [birthYear, setBirthYear] = useState<number | null>(null);
  const [canDo, setCanDo] = useState<string[]>([]);
  const [nicknameResult, setNicknameResult] = useState<ApiResult<{ available: boolean }> | null>(null);
  const [nicknameChecking, setNicknameChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const checkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // debounce 检查昵称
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

  const toggleCanDo = (v: string) => {
    setCanDo((prev) =>
      prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v],
    );
  };

  const nicknameOk =
    nickname.trim().length >= 2 &&
    nickname.trim().length <= 12 &&
    nicknameResult?.data?.available === true;

  const canSubmit =
    nicknameOk &&
    city.trim() !== '' &&
    birthYear !== null;

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setErr(null);
    const r = await api.register({
      nickname: nickname.trim(),
      city: city.trim(),
      birth_year: birthYear!,
      can_do: canDo,
    });
    setSubmitting(false);
    if (r.error) {
      setErr(r.error);
      return;
    }
    // 自动登录后跳 onboarding
    navigate('/onboarding', { replace: true });
  };

  return (
    <div className="min-h-screen bg-bg pb-20">
      <div className="sticky top-0 z-10 bg-bg/92 backdrop-blur border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-text-secondary text-xl leading-none">
          ‹
        </button>
        <span className="font-semibold text-[16px] flex-1">注册新账号</span>
      </div>

      <div className="p-4 space-y-5">
        {/* 昵称 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">昵称</p>
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="2–12 字，取个好记的"
            maxLength={12}
            className="w-full h-10 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
          />
          <div className="mt-1 text-[12px] min-h-[16px]">
            {nicknameChecking && (
              <span className="text-text-muted">检查中…</span>
            )}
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
            {!nicknameChecking && !nicknameResult && nickname.trim() && nickname.trim().length < 2 && (
              <span className="text-text-muted">至少 2 字</span>
            )}
          </div>
        </div>

        {/* 城市 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">常驻城市</p>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full h-10 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
          >
            <option value="">请选择城市</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* 出生年份 */}
        <div>
          <p className="text-sm text-text-secondary mb-1.5">出生年份</p>
          <select
            value={birthYear ?? ''}
            onChange={(e) => setBirthYear(e.target.value ? Number(e.target.value) : null)}
            className="w-full h-10 rounded-input border border-border bg-white px-3 text-sm outline-none focus:border-accent"
          >
            <option value="">请选择年份</option>
            {BIRTH_YEARS.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          {birthYear !== null && new Date().getFullYear() - birthYear < 18 && (
            <p className="mt-1 text-[12px] text-warning">未满 18 岁，部分功能受限（约拍只能公共场所或摄影棚）</p>
          )}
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
          <p className="mt-1 text-[11px] text-text-muted">可以跳过，之后在「我的 → 编辑资料」里改</p>
        </div>

        {err && (
          <div className="bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}
      </div>

      <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] px-3 pt-3 pb-3 bg-card/94 backdrop-blur border-t border-border z-30">
        <button
          onClick={handleSubmit}
          disabled={!canSubmit || submitting}
          className="w-full h-10 rounded-input bg-accent text-white text-sm font-medium disabled:opacity-50 active:opacity-80"
        >
          {submitting ? '注册中…' : '注册并继续'}
        </button>
      </div>
    </div>
  );
}
