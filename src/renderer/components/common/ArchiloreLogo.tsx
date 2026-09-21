// ============================================================================
// Archilore (筑界) — 极简扁平官方矢量品牌标识 (Archilore Flat Vector Logo)
// 设计哲学：纯 2D 扁平、包豪斯几何、零渐变、去 AI 味
// 核心隐喻：A 字母大厦骨架 + 虚实界门 (Archway Portal) + 创世笔锋 (Pen Nib)
// ============================================================================

import React from 'react';

export interface ArchiloreLogoProps {
  /** 尺寸大小（像素或 CSS 字符串），默认 32 */
  size?: number | string;
  /** 容器自定义 CSS 类名 */
  className?: string;
  /** 是否带有圆角 Squircle 底座容器（标准应用图标模式） */
  withBackground?: boolean;
  /** 底座色彩主题：'brand' 为 Iris 理智蓝底座，'dark' 为深墨砚底座 */
  bgTheme?: 'brand' | 'dark';
  /** 单色模式：设为 true 或 variant='monochrome' 时跟随当前文字颜色 currentColor */
  monochrome?: boolean;
  /** 主题变体：'brand' 或 'monochrome' */
  variant?: 'brand' | 'monochrome';
}

export const ArchiloreLogo: React.FC<ArchiloreLogoProps> = ({
  size = 32,
  className = '',
  withBackground = false,
  bgTheme = 'brand',
  monochrome = false,
  variant,
}) => {
  const pixelSize = typeof size === 'number' ? `${size}px` : size;
  const isMono = monochrome || variant === 'monochrome';

  // 1. 带独立 Squircle 底座的应用图标模式 (App Icon Mode)
  if (withBackground) {
    const isBrandBg = bgTheme === 'brand';
    const bgColor = isBrandBg ? 'bg-[#5671CB]' : 'bg-[#16161A]';
    const aColor = isBrandBg ? '#FFFFFF' : '#5671CB';
    const cutoutColor = isBrandBg ? '#5671CB' : '#16161A';
    const nibColor = isBrandBg ? '#FFFFFF' : '#5671CB';

    return (
      <div
        className={`inline-flex items-center justify-center shrink-0 rounded-2xl ${bgColor} p-2 selection:bg-transparent ${className}`}
        style={{ width: pixelSize, height: pixelSize }}
      >
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
          aria-label="Archilore App Icon"
        >
          {/* 字母 A 外轮廓 */}
          <path d="M24 7L10 41H38L24 7Z" fill={aColor} />
          {/* A 顶端负空间三角 */}
          <polygon points="24,14 21.6,18.8 26.4,18.8" fill={cutoutColor} />
          {/* 拱形界门负空间通道 */}
          <path d="M17 41V28C17 24.134 20.134 21 24 21C27.866 21 31 24.134 31 28V41H17Z" fill={cutoutColor} />
          {/* 界门内笔尖 */}
          <path d="M24 24L20.8 32.2C20.4 33.2 20.9 34.1 21.8 34.5C22.5 34.8 23.2 35 24 35C24.8 35 25.5 34.8 26.2 34.5C27.1 34.1 27.6 33.2 27.2 32.2L24 24Z" fill={nibColor} />
          <rect x="22.6" y="35" width="2.8" height="6" fill={nibColor} />
          {/* 笔尖出墨中缝与呼吸孔 */}
          <line x1="24" y1="25.5" x2="24" y2="32.5" stroke={cutoutColor} strokeWidth="0.8" strokeLinecap="round" />
          <circle cx="24" cy="33.4" r="0.8" fill={cutoutColor} />
        </svg>
      </div>
    );
  }

  // 2. 独立纯矢量 Glyph 模式 (自适应明暗背景)
  const brandColor = monochrome ? 'currentColor' : '#5671CB';

  return (
    <div
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: pixelSize, height: pixelSize }}
    >
      <svg
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
        aria-label="Archilore Logo"
      >
        {/* A 字母大厦双足与横梁 */}
        <path
          d="M24 8L11 40H18L21 32H27L30 40H37L24 8Z"
          fill={brandColor}
        />
        {/* 顶部钢笔尖锐刃 */}
        <path
          d="M24 7L20.5 17.5C20.5 20.5 22 22.5 24 23.5C26 22.5 27.5 20.5 27.5 17.5L24 7Z"
          fill={brandColor}
        />
        {/* 笔尖出墨中缝 (透明负空间) */}
        <line
          x1="24"
          y1="8.5"
          x2="24"
          y2="18.5"
          stroke={monochrome ? '#000000' : '#FFFFFF'}
          strokeWidth="1"
          strokeLinecap="round"
        />
        <circle
          cx="24"
          cy="19.5"
          r="1"
          fill={monochrome ? '#000000' : '#FFFFFF'}
        />

        {/* 底部拱形界门 (Portal Archway) */}
        <path
          d="M19 40V33C19 30.239 21.239 28 24 28C26.761 28 29 30.239 29 33V40"
          stroke={brandColor}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
