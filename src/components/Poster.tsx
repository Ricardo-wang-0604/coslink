import { useMemo } from 'react';

/**
 * 由字符串确定性生成 hash（FNV-1a 32-bit）
 * 同一个 seed 每次渲染必须完全一致
 */
function hash32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// 六组配色 —— 饱和度克制，不刺眼
// [主色, 次色]，纸色 '#F7F5F2' 和墨 '#17151F' 也混入
const PALETTES: [string, string, string][] = [
  ['#7566E8', '#FF806E', '#F7F5F2'], // 紫 / 珊瑚 / 纸
  ['#7566E8', '#A5D9D0', '#F7F5F2'], // 紫 / 薄荷 / 纸
  ['#FF806E', '#A5D9D0', '#F7F5F2'], // 珊瑚 / 薄荷 / 纸
  ['#A5D9D0', '#17151F', '#F7F5F2'], // 薄荷 / 墨 / 纸
  ['#7566E8', '#17151F', '#F7F5F2'], // 紫 / 墨 / 纸
  ['#FF806E', '#E8C7BE', '#F7F5F2'], // 珊瑚 / 珊瑚淡 / 纸
];

const RATIO_ASPECT: Record<string, string> = {
  '16:10': '16 / 10',
  '3:1': '3 / 1',
  '4:3': '4 / 3',
  '3:4': '3 / 4',
};

export interface PosterProps {
  seed: string;
  ratio?: '16:10' | '3:1' | '4:3' | '3:4';
  label?: string;
  className?: string;
}

export default function Poster({
  seed,
  ratio = '16:10',
  label,
  className = '',
}: PosterProps) {
  const archetype = useMemo(() => {
    const h = hash32(seed);
    // 注意：JavaScript `>>` 是**有符号**右移，hash 值超过 2^31 会变成负号，
    // 导致 (h >> 3) % N 返回负数（-4、-3…），PALETTES[-4] = undefined。
    // 必须用 `>>>` 无符号右移，保证结果始终是非负整数。
    return {
      type: h % 5,
      palette: PALETTES[((h >>> 3) % PALETTES.length + PALETTES.length) % PALETTES.length],
      accentMix: ((h >>> 8) & 0xff) / 255,
    };
  }, [seed]);

  const [c1, c2, base] = archetype.palette;

  return (
    <div
      className={`relative overflow-hidden rounded-poster select-none ${className}`}
      style={{
        aspectRatio: RATIO_ASPECT[ratio],
        backgroundColor: base,
      }}
    >
      <Archetype type={archetype.type} c1={c1} c2={c2} base={base} mix={archetype.accentMix} />

      {/* 标签（活动名/IP 名）——可选，大字压底 */}
      {label && (
        <div className="absolute inset-0 flex items-end justify-start p-3 pointer-events-none">
          <span
            className="font-semibold tracking-tight line-clamp-2"
            style={{
              fontSize: 'clamp(14px, 3.2vw, 22px)',
              color: archetype.type === 2 ? '#F7F5F2' : '#17151F',
              mixBlendMode: archetype.type === 2 ? 'normal' : 'multiply',
              opacity: archetype.type === 2 ? 0.95 : 0.85,
              textShadow: archetype.type === 2 ? '0 1px 8px rgba(0,0,0,0.25)' : 'none',
            }}
          >
            {label}
          </span>
        </div>
      )}

      {/* 左下角角标：必须保留 */}
      <div
        className="absolute left-2 bottom-1.5 text-[9px] leading-none tracking-wide"
        style={{ color: 'rgba(23,21,31,0.35)' }}
      >
        演示数据 · 视觉为生成图
      </div>
    </div>
  );
}

// ============ 五种原型（全部纯 CSS，零图片请求） ============

function Archetype({
  type,
  c1,
  c2,
  base,
  mix,
}: {
  type: number;
  c1: string;
  c2: string;
  base: string;
  mix: number;
}) {
  switch (type) {
    case 0:
      return <ArcheRadial c1={c1} c2={c2} mix={mix} />;
    case 1:
      return <ArcheDiagonal c1={c1} c2={c2} base={base} />;
    case 2:
      return <ArcheDotGrid c1={c1} c2={c2} />;
    case 3:
      return <ArcheOrbit c1={c1} c2={c2} />;
    case 4:
    default:
      return <ArcheWave c1={c1} c2={c2} />;
  }
}

// 原型 0 · 放射：conic-gradient 细条纹 + 虚化圆
function ArcheRadial({ c1, c2, mix }: { c1: string; c2: string; mix: number }) {
  // mix 控制两色的比例倾斜，确定性但每张不一样
  const stripes = 14 + Math.floor(mix * 10);
  return (
    <>
      <div
        className="absolute inset-0"
        style={{
          background: `conic-gradient(from ${mix * 360}deg, ${c1} 0deg, ${c1} ${360 / stripes}deg, ${c2} ${360 / stripes}deg, ${c2} ${(360 / stripes) * 2}deg)`,
          opacity: 0.85,
          filter: `blur(${0.6 + mix * 1.4}px)`,
        }}
      />
      <div
        className="absolute inset-1/4 rounded-full"
        style={{
          background: `radial-gradient(circle at center, ${c2} 0%, transparent 60%)`,
          filter: 'blur(6px)',
          opacity: 0.7,
        }}
      />
    </>
  );
}

// 原型 1 · 斜切：45° repeating-linear-gradient + 纯色斜块
function ArcheDiagonal({ c1, c2, base }: { c1: string; c2: string; base: string }) {
  return (
    <>
      <div
        className="absolute inset-0"
        style={{
          background: `
            ${c1},
            repeating-linear-gradient(
              -45deg,
              transparent 0,
              transparent 10px,
              ${c2}33 10px,
              ${c2}33 11px
            )
          `,
        }}
      />
      {/* 斜块：右上角到左下角 */}
      <div
        className="absolute"
        style={{
          top: '-10%',
          right: '-30%',
          width: '70%',
          height: '140%',
          background: c2,
          opacity: 0.72,
          clipPath: 'polygon(100% 0, 60% 0, 0 100%, 100% 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background: base,
          mixBlendMode: 'color',
          opacity: 0.18,
        }}
      />
    </>
  );
}

// 原型 2 · 网点：radial-gradient 网点 + 一段大字压底
function ArcheDotGrid({ c1, c2 }: { c1: string; c2: string }) {
  return (
    <>
      <div
        className="absolute inset-0"
        style={{
          background: c1,
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(circle, ${c2} 1.2px, transparent 1.2px)`,
          backgroundSize: '12px 12px',
          opacity: 0.55,
        }}
      />
      {/* 大底字（装饰性，用拉丁符号避免中文加载） */}
      <div
        className="absolute right-[-4%] bottom-[-8%] pointer-events-none"
        style={{
          fontSize: 'clamp(72px, 14vw, 160px)',
          fontWeight: 700,
          lineHeight: 1,
          color: 'rgba(247,245,242,0.18)',
          letterSpacing: '-0.05em',
          transform: 'rotate(-4deg)',
        }}
      >
        COLINK
      </div>
    </>
  );
}

// 原型 3 · 环轨：两个不同粗细圆环 + 偏色圆
function ArcheOrbit({ c1, c2 }: { c1: string; c2: string }) {
  return (
    <>
      <div className="absolute inset-0" style={{ background: '#F7F5F2' }} />
      {/* 外轨 */}
      <div
        className="absolute"
        style={{
          top: '15%',
          left: '15%',
          right: '15%',
          bottom: '15%',
          borderRadius: '50%',
          border: `3px solid ${c1}`,
          opacity: 0.8,
        }}
      />
      {/* 内轨 */}
      <div
        className="absolute"
        style={{
          top: '30%',
          left: '30%',
          right: '30%',
          bottom: '30%',
          borderRadius: '50%',
          border: `1px solid ${c2}`,
          opacity: 0.65,
        }}
      />
      {/* 偏色圆（离中心） */}
      <div
        className="absolute rounded-full"
        style={{
          top: '28%',
          left: '60%',
          width: '18%',
          height: '18%',
          background: c2,
          boxShadow: `0 0 0 6px ${c1}22`,
        }}
      />
    </>
  );
}

// 原型 4 · 波段：多层椭圆错位叠
function ArcheWave({ c1, c2 }: { c1: string; c2: string }) {
  return (
    <>
      <div className="absolute inset-0" style={{ background: c1 }} />
      {/* 两层波段：用超长椭圆 */}
      <div
        className="absolute"
        style={{
          top: '40%',
          left: '-15%',
          width: '130%',
          height: '80%',
          background: c2,
          borderRadius: '50%',
          opacity: 0.72,
        }}
      />
      <div
        className="absolute"
        style={{
          top: '55%',
          left: '-10%',
          width: '120%',
          height: '60%',
          background: '#F7F5F2',
          borderRadius: '50%',
          opacity: 0.55,
        }}
      />
      <div
        className="absolute"
        style={{
          top: '10%',
          left: '-5%',
          width: '110%',
          height: '55%',
          background: c2,
          borderRadius: '50%',
          opacity: 0.35,
        }}
      />
    </>
  );
}
