import type { Profile, TeamRole } from '../lib/api';

interface Props {
  role: TeamRole;
  assignee: Profile | null;
  isLeader: boolean;
  // 当前 user 对这个 role 是否有 pending 申请（用于显示"已申请"）
  minePending: boolean;
  // 所有 pending 申请数（用于显示"N 人申请"）
  applicantCount: number;
  onApply?: (roleId: string) => void;
  onReview?: (roleId: string) => void;
  onOpenSlot?: (roleId: string) => void;
  onRemoveSlot?: (roleId: string) => void;
}

const stateDot = {
  confirmed: 'bg-success',
  recruiting: 'bg-accent shadow-[0_0_0_3px_rgba(91,91,214,0.18)]',
  reviewing: 'bg-warning',
  closed: 'bg-border',
  left: 'bg-border',
};

const stateTag = {
  confirmed: 'bg-success/10 text-success',
  recruiting: 'bg-accent/10 text-accent',
  reviewing: 'bg-warning/10 text-warning',
  closed: 'bg-bg text-text-muted border border-border',
  left: 'bg-bg text-text-muted border border-border',
};

const stateLabel: Record<TeamRole['state'], string> = {
  confirmed: '已确认',
  recruiting: '招募中',
  reviewing: '审核中',
  closed: '未开放',
  left: '已退出',
};

export default function SlotRow({
  role,
  assignee,
  isLeader,
  minePending,
  applicantCount,
  onApply,
  onReview,
  onOpenSlot,
  onRemoveSlot,
}: Props) {
  // 标签文字：recruiting 且有人申请 → N 人申请；否则按 stateLabel
  let tagText = stateLabel[role.state];
  if (role.state === 'recruiting' && applicantCount > 0) {
    tagText = `${applicantCount} 人申请`;
  }

  // who 区域
  let whoText: string;
  let whoClass = 'text-text-secondary';
  switch (role.state) {
    case 'confirmed':
      whoText = assignee?.nickname ?? '（待分配）';
      break;
    case 'recruiting':
      whoText = '空缺';
      whoClass = 'text-text-muted';
      break;
    case 'reviewing':
      whoText = '（待分配）';
      whoClass = 'text-text-muted';
      break;
    case 'closed':
      whoText = '—';
      whoClass = 'text-text-muted';
      break;
    case 'left':
      whoText = '（已退出）';
      whoClass = 'text-text-muted';
      break;
  }

  // 操作区（严格按 SPEC 第 5 节状态表）
  let action: React.ReactNode = null;

  if (isLeader) {
    // Leader 视角
    if (role.state === 'recruiting' && applicantCount > 0 && onReview) {
      action = (
        <button
          onClick={() => onReview(role.id)}
          className="text-xs text-accent active:opacity-70 whitespace-nowrap shrink-0"
        >
          审核
        </button>
      );
    } else if (role.state === 'reviewing' && onReview) {
      action = (
        <button
          onClick={() => onReview(role.id)}
          className="text-xs text-accent active:opacity-70 whitespace-nowrap shrink-0"
        >
          审核
        </button>
      );
    } else if (role.state === 'closed' && onOpenSlot) {
      action = (
        <button
          onClick={() => onOpenSlot(role.id)}
          className="text-xs text-accent active:opacity-70 whitespace-nowrap shrink-0"
        >
          开放招募
        </button>
      );
    } else if (role.state === 'confirmed' && onRemoveSlot) {
      action = (
        <button
          onClick={() => onRemoveSlot(role.id)}
          className="text-xs text-danger active:opacity-70 whitespace-nowrap shrink-0"
        >
          移除
        </button>
      );
    }
  } else {
    // Coser 视角
    if (role.state === 'recruiting') {
      if (minePending) {
        action = (
          <span className="text-xs bg-warning/10 text-warning rounded-md px-2 py-[3px] shrink-0 whitespace-nowrap">
            已申请
          </span>
        );
      } else if (onApply) {
        action = (
          <button
            onClick={() => onApply(role.id)}
            className="text-xs text-accent active:opacity-70 whitespace-nowrap shrink-0"
          >
            申请
          </button>
        );
      }
    }
  }

  return (
    <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border last:border-b-0 transition-colors active:bg-bg">
      <span
        className={`w-[9px] h-[9px] rounded-full shrink-0 ${stateDot[role.state]}`}
      />
      <span className="text-[14.5px] font-medium text-text-primary shrink-0 whitespace-nowrap">
        {role.name}
      </span>
      <span className={`flex-1 min-w-0 text-[13px] truncate ${whoClass}`}>
        {whoText}
      </span>
      <span
        className={`text-[11.5px] px-2 py-[3px] rounded-md shrink-0 whitespace-nowrap ${stateTag[role.state]}`}
      >
        {tagText}
      </span>
      <div className="shrink-0">{action}</div>
    </div>
  );
}
