import { useEffect, useState } from 'react';
import type { Profile, TeamRole } from '../lib/api';

/**
 * 角色徽记卡 —— 阵容墙的基本单元
 *
 * 断点自适应：
 *   < 768px (md) → aspect 1:1, 紧凑排版, 三列一屏 6+ 张
 *   ≥ 768px      → aspect 3:4, 宽松排版
 *
 * 状态视觉（按 DESIGN-SYSTEM.md 第六节 + 用户本轮反馈）：
 *   confirmed  → 实边 + 实底 + 大字满不透明（已确认）
 *   recruiting → 虚线边 + 8% 透明底 + 大字 30% 不透明（招募中）
 *   recruiting + 有申请 → 同虚线 + 底 + 角标换 coral 数字
 *   reviewing  → 实边 + 实底 + 大字满不透明 + warning "审"角标
 *   closed     → 实边 + 灰底 + 大字灰色
 *   left       → 实边 + 灰底 + 删除线 + 大字灰色
 */

function hash32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// 基础底色池
const ROLE_PALETTES: string[] = [
  '#7566E8', '#FF806E', '#A5D9D0', '#6B5BD0',
  '#E86B58', '#8A7AF0', '#FFA092', '#7566E8',
];

const BASE_EMPTY = '#F0EDE8'; // 比 border 再深一点的"空"色

interface Props {
  role: TeamRole;
  assignee: Profile | null;
  isLeader: boolean;
  minePending: boolean;
  applicantCount: number;
  onApply?: (roleId: string) => void;
  onReview?: (roleId: string) => void;
  onOpenSlot?: (roleId: string) => void;
  onRemoveSlot?: (roleId: string) => void;
  /** 桌面端：role tile 里的"确认槽位"按钮在桌面也不能瞎改，传 false 关掉 action 区 */
  disableActions?: boolean;
}

export default function RoleTile({
  role,
  assignee,
  isLeader,
  minePending,
  applicantCount,
  onApply,
  onReview,
  onOpenSlot,
  onRemoveSlot,
  disableActions = false,
}: Props) {
  // 断点：< 768 → 紧凑（1:1），≥ 768 → 宽松（3:4）
  const [isWide, setIsWide] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 768,
  );
  useEffect(() => {
    const onResize = () => setIsWide(window.innerWidth >= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const h = hash32(role.name);
  const base = ROLE_PALETTES[h % ROLE_PALETTES.length];
  const firstChar = role.name[0] ?? '·';
  const state = role.state;

  // ========= 状态视觉（核心区分：边框虚实 + 底色实/透 + 大字不透明度） =========
  const isRecruiting = state === 'recruiting';
  const hasApplicants = isRecruiting && applicantCount > 0;

  // 边框：recruiting / recruiting+有申请 用虚线；其他实边；closed/left 用更浅的边
  const dashedBorder = isRecruiting || hasApplicants;
  const borderColor =
    isRecruiting || hasApplicants
      ? '#7566E8'   // 紫虚线
      : state === 'closed' || state === 'left'
        ? '#D9D4CC'
        : state === 'reviewing'
          ? '#C8811A'
          : '#E3DFD8';
  const borderClass = dashedBorder ? 'border-dashed' : 'border-solid';

  // 底色：recruiting / recruiting+有申请 → 8% 透明；confirmed/reviewing → 实底；closed/left → 灰底
  let tileBg: string;
  if (state === 'closed' || state === 'left') {
    tileBg = BASE_EMPTY;
  } else if (isRecruiting || hasApplicants) {
    // 8% 透明底（用 CSS 变量 calc 也行，但 inline style 直接 rgba 更直接）
    tileBg = hexToRgba(base, 0.08);
  } else if (state === 'reviewing') {
    tileBg = hexToRgba(base, 0.6); // reviewing 用 60% 透明底（跟 recruiting 有区别但又不是满实）
  } else {
    // confirmed → 实底
    tileBg = base;
  }

  // 大字不透明度：recruiting / recruiting+有申请 → 30%；其他（confirmed/reviewing/closed/left）→ 满
  const charOpacity = isRecruiting || hasApplicants ? 0.3 : 1;

  // 大字颜色：confirmed/reviewing 实底上用白字；closed/left 灰底用深色；recruiting 透明底用 base 本身色
  const charColor =
    state === 'closed' || state === 'left'
      ? '#98939F'
      : isRecruiting || hasApplicants
        ? base   // 透明底上用角色色本身
        : '#FFFFFF'; // confirmed/reviewing 实底 → 白字

  // ========= 角标 =========
  const badge = (() => {
    if (state === 'recruiting' && applicantCount > 0) {
      return { text: String(applicantCount), color: '#FF806E', right: true }; // 珊瑚色数字
    }
    if (state === 'reviewing') {
      return { text: '审', color: '#C8811A', right: false };
    }
    if (state === 'recruiting') {
      return { text: '募', color: '#7566E8', right: true };
    }
    if (state === 'closed') {
      return { text: '未', color: '#98939F', right: true };
    }
    if (state === 'left') {
      return { text: '退', color: '#98939F', right: true };
    }
    return null;
  })();

  // confirmed 右下角 mint 小圆点
  const confirmedDot = state === 'confirmed' && (
    <span
      className="absolute rounded-full bg-mint ring-2 ring-white"
      style={{
        ...(isWide
          ? { bottom: 10, right: 10, width: 10, height: 10 }
          : { bottom: 7, right: 7, width: 8, height: 8 }),
      }}
      aria-hidden
    />
  );

  // 大字尺寸（断点自适应）
  const charFontSize = isWide ? 56 : 32;

  // ========= 底部信息行 =========
  let whoLine: React.ReactNode;
  switch (state) {
    case 'confirmed':
      whoLine = (
        <span className="text-text-primary truncate">
          {assignee?.nickname ?? '（待分配）'}
        </span>
      );
      break;
    case 'recruiting':
      whoLine = (
        <span className={applicantCount > 0 ? 'text-coral' : 'text-text-muted'}>
          {applicantCount > 0 ? `${applicantCount} 人申请` : '招募中'}
        </span>
      );
      break;
    case 'reviewing':
      whoLine = isLeader ? <span className="text-warning">待你审核</span> : <span className="text-warning">有申请待处理</span>;
      break;
    case 'closed':
      whoLine = <span className="text-text-muted">未开放</span>;
      break;
    case 'left':
      whoLine = <span className="text-text-muted line-through">已退出</span>;
      break;
  }

  // ========= 操作按钮（保留所有原逻辑） =========
  let action: React.ReactNode = null;
  if (!disableActions) {
    if (isLeader) {
      if ((state === 'recruiting' && applicantCount > 0 && onReview) || (state === 'reviewing' && onReview)) {
        action = (
          <button onClick={() => onReview(role.id)} className="text-[10.5px] text-accent shrink-0">
            审核
          </button>
        );
      } else if (state === 'closed' && onOpenSlot) {
        action = (
          <button onClick={() => onOpenSlot(role.id)} className="text-[10.5px] text-accent shrink-0">
            开放
          </button>
        );
      } else if (state === 'confirmed' && onRemoveSlot) {
        action = (
          <button onClick={() => onRemoveSlot(role.id)} className="text-[10.5px] text-danger shrink-0">
            移除
          </button>
        );
      }
    } else {
      if (state === 'recruiting') {
        if (minePending) {
          action = (
            <span className="text-[10.5px] px-1.5 py-0.5 rounded-sm bg-warning/10 text-warning shrink-0">
              已申请
            </span>
          );
        } else if (onApply) {
          action = (
            <button onClick={() => onApply(role.id)} className="text-[10.5px] text-accent shrink-0">
              申请
            </button>
          );
        }
      }
    }
  }

  const tileClass = `relative rounded-card overflow-hidden border-[1.5px] ${borderClass}`;
  const tileStyle: React.CSSProperties = {
    background: tileBg,
    aspectRatio: isWide ? '3 / 4' : '1 / 1',
    borderColor,
  };

  return (
    <div className="flex flex-col">
      {/* 徽记本体 */}
      <div className={tileClass} style={tileStyle}>
        {/* 第一个字 */}
        <span
          className="absolute inset-0 grid place-items-center select-none"
          style={{
            fontSize: charFontSize,
            fontWeight: 700,
            color: charColor,
            opacity: charOpacity,
            lineHeight: 1,
          }}
        >
          {firstChar}
        </span>

        {/* 角标：小版（紧凑断点）字号更小 */}
        {badge && (
          <span
            className="absolute rounded-sm leading-none px-1.5 py-0.5"
            style={{
              top: isWide ? 8 : 6,
              right: badge.right ? (isWide ? 8 : 6) : 'auto',
              left: badge.right ? 'auto' : (isWide ? 8 : 6),
              backgroundColor: badge.color,
              color: '#FFFFFF',
              fontSize: isWide ? 11 : 10,
              fontWeight: 700,
            }}
          >
            {badge.text}
          </span>
        )}

        {confirmedDot}

        {/* confirmed 时底部 Coser 首字缩略（桌面端更明显） */}
        {state === 'confirmed' && assignee && (
          <div
            className="absolute rounded-full overflow-hidden border border-white/70"
            style={{
              ...(isWide
                ? { left: 10, bottom: 10, width: 24, height: 24 }
                : { left: 7, bottom: 7, width: 18, height: 18 }),
              background: 'rgba(0,0,0,0.08)',
            }}
          >
            <div
              className="w-full h-full grid place-items-center"
              style={{
                fontSize: isWide ? 10 : 9,
                color: 'rgba(0,0,0,0.55)',
                fontWeight: 600,
              }}
            >
              {assignee.nickname[0]}
            </div>
          </div>
        )}
      </div>

      {/* 名称 + 底部信息行（必修3：加一点 padding 防止贴边） */}
      <div className="mt-1.5 px-0.5 space-y-0.5">
        <div className="flex items-center justify-between gap-1">
          <p
            className={`font-medium text-text-primary truncate ${
              state === 'left' ? 'line-through text-text-muted' : ''
            }`}
            style={{ fontSize: isWide ? 13 : 11.5 }}
            title={role.name}
          >
            {role.name}
          </p>
          {action}
        </div>
        <p
          className="leading-tight truncate"
          style={{ fontSize: isWide ? 11.5 : 10.5 }}
        >
          {whoLine}
        </p>
      </div>
    </div>
  );
}

/** 16 进制色 → rgba */
function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const bigint = parseInt(h.length === 3
    ? h.split('').map((c) => c + c).join('')
    : h, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
