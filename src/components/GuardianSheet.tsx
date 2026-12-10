import { useState } from 'react';
import Button from './ui/Button';
import Sheet from './ui/Sheet';
import type { GuardianState } from '../lib/api';
import { api } from '../lib/api';

// 监护同意 Sheet（简化版：一条勾选，10 秒内完成）
// 未成年人在发完第一个需求单、接完第一个约拍后，服务方看到「未声明」角标，
// 从底部导航或任何监护相关入口进来，勾一下就变成「已声明」。
//
// Supabase 版要做的 24h 冷静期：
//   async function isGuardianCoolingDown(profile) {
//     if (!profile?.guardian_declared_at) return false;
//     const since = Date.now() - new Date(profile.guardian_declared_at).getTime();
//     return since < 24 * 60 * 60 * 1000;
//   }
//   冷距期内：功能仍放行，但角标显示「待确认」，Supabase 后端对这段时间内的 booking 做审计追踪

interface GuardianSheetProps {
  open: boolean;
  onClose: () => void;
  onSubmitted: () => void;
}

export default function GuardianSheet({
  open,
  onClose,
  onSubmitted,
}: GuardianSheetProps) {
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!agreed) return;
    setSubmitting(true);
    setErr(null);
    const r = await api.updateProfile({
      guardian_state: 'declared' as GuardianState,
      guardian_declared_at: new Date().toISOString(),
    });
    setSubmitting(false);
    if (r.error) {
      setErr(r.error);
      return;
    }
    setAgreed(false);
    onSubmitted();
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="监护同意声明">
      <div className="space-y-3">
        <p className="text-[12.5px] text-text-secondary leading-relaxed">
          我已告知监护人并取得同意：
        </p>
        <label className="flex items-start gap-2 text-[12.5px] text-text-secondary leading-relaxed cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 accent-accent"
          />
          <span>
            监护人知晓我在 CosLink 上的活动；线下见面时监护人知晓对方身份、时间和地点；约拍费用由监护人确认并参与结算。
          </span>
        </label>
        <p className="text-[11px] text-text-muted leading-relaxed pt-1">
          CosLink 不对监护人身份做核验，也不收集证件。声明的真实性由你和监护人负责。
        </p>

        {err && (
          <div className="bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-border">
        <Button
          variant="primary"
          size="md"
          fullWidth
          disabled={!agreed || submitting}
          onClick={handleSubmit}
        >
          {submitting ? '提交中…' : '提交声明'}
        </Button>
      </div>
    </Sheet>
  );
}
