import { useEffect, useState } from 'react';
import type { UUID } from '../lib/api';
import { api } from '../lib/api';
import Sheet from './ui/Sheet';
import Button from './ui/Button';

const REASONS: { key: string; label: string }[] = [
  { key: 'slot', label: '申请槽位 / 想进你的团' },
  { key: 'booking', label: '约档期 / 想请你做服务' },
  { key: 'meetup', label: '一起逛展 / 想搭伴' },
  { key: 'feedback', label: '回应你的作品 / 想聊两句' },
  { key: 'user', label: '想认识你 / 交个同好' },
];

const MAX = 60;

interface Props {
  open: boolean;
  onClose: () => void;
  toUserId: UUID | null;
  reasonId?: string;
  reasonText?: string;
  onSent?: (greetingId: UUID) => void;
}

export default function GreetingSheet({
  open,
  onClose,
  toUserId,
  reasonId = '',
  reasonText = '',
  onSent,
}: Props) {
  const [reasonType, setReasonType] = useState(reasonId);
  const [text, setText] = useState(reasonText);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // 组件常驻挂载，open 由 false → true 时把外部传入的事由/文案同步进来
  useEffect(() => {
    if (open) {
      setReasonType(reasonId);
      setText(reasonText);
      setErr(null);
      setSubmitting(false);
    }
  }, [open, reasonId, reasonText]);

  const handleOpen = () => {
    setReasonType(reasonId);
    setText(reasonText);
    setErr(null);
    setSubmitting(false);
  };

  const handleSubmit = async () => {
    if (!toUserId) return;
    if (!reasonType) {
      setErr('请先选一个事由');
      return;
    }
    if (!text.trim()) {
      setErr('内容不能为空');
      return;
    }
    if (text.trim().length > MAX) {
      setErr(`内容不能超过 ${MAX} 字`);
      return;
    }

    setSubmitting(true);
    setErr(null);
    const r = await api.sendGreeting({
      to: toUserId,
      reason_type: reasonType,
      text: text.trim(),
    });
    setSubmitting(false);

    if (r.error || !r.data) {
      setErr(r.error ?? '发送失败');
      return;
    }
    onSent?.(r.data.id);
    onClose();
  };

  const remaining = MAX - text.trim().length;

  return (
    <Sheet
      open={open}
      onClose={() => {
        handleOpen();
        onClose();
      }}
      title="发起打招呼"
    >
      <div className="p-4 space-y-4">
        <p className="text-xs text-text-muted leading-relaxed">
          CosLink 只允许陌生人通过「打招呼」接触。对方会先看到事由和内容，通过后你们才进到同一个会话里。
        </p>

        {/* 事由 */}
        <div>
          <p className="text-sm text-text-secondary mb-2">选一个事由</p>
          <div className="space-y-1.5">
            {REASONS.map((r) => (
              <button
                key={r.key}
                onClick={() => setReasonType(r.key)}
                className={`w-full text-left h-10 px-3 rounded-input border text-sm transition-colors ${
                  reasonType === r.key
                    ? 'bg-accent/10 border-accent text-accent font-medium'
                    : 'bg-white border-border text-text-secondary'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* 内容 */}
        <div>
          <div className="flex items-baseline justify-between mb-1.5">
            <p className="text-sm text-text-secondary">想说的话</p>
            <span
              className={`text-xs tabular-nums ${
                remaining < 10 ? 'text-danger' : 'text-text-muted'
              }`}
            >
              {remaining}/{MAX}
            </span>
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, MAX))}
            rows={3}
            placeholder="别太长，事由说清楚就行，比如「我出过阿米娅，档期在 CP30 都空着」"
            className="w-full rounded-input border border-border bg-white px-3 py-2 text-sm outline-none focus:border-accent resize-none"
          />
        </div>

        {/* 错误（服务端原文） */}
        {err && (
          <div className="bg-danger/10 border border-danger/30 rounded-input px-3 py-2 text-sm text-danger">
            {err}
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            取消
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            disabled={submitting || !reasonType || !text.trim()}
          >
            {submitting ? '发送中…' : '发起'}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
