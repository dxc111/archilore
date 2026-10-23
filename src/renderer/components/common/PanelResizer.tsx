// ============================================================================
// Archilore — 侧边栏拖拽调宽器 (Panel Resizer)
// 支持平滑鼠标拖拽调整左右侧边栏宽度、双击复位、防文本选中跳动
// ============================================================================

import React, { useState, useEffect, useCallback } from 'react';

interface PanelResizerProps {
  side: 'left' | 'right';
  currentWidth: number;
  minWidth?: number;
  maxWidth?: number;
  onResize: (width: number) => void;
  onReset?: () => void;
}

export const PanelResizer: React.FC<PanelResizerProps> = ({
  side,
  currentWidth,
  minWidth = side === 'left' ? 180 : 260,
  maxWidth = side === 'left' ? 480 : 600,
  onResize,
  onReset,
}) => {
  const [isDragging, setIsDragging] = useState(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);

    const startX = e.clientX;
    const initialWidth = currentWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      const targetWidth = side === 'left' ? initialWidth + delta : initialWidth - delta;
      const clamped = Math.max(minWidth, Math.min(maxWidth, targetWidth));
      onResize(clamped);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleDoubleClick = useCallback(() => {
    if (onReset) {
      onReset();
    } else {
      onResize(side === 'left' ? 260 : 340);
    }
  }, [onReset, onResize, side]);

  return (
    <>
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        title="按住拖拽调整面板宽度，双击恢复默认大小"
        className={`relative z-20 group h-full w-1.5 -mx-0.5 cursor-col-resize select-none shrink-0 transition-colors flex items-center justify-center ${
          isDragging ? 'bg-[#5671CB]' : 'hover:bg-[#5671CB]/40'
        }`}
      >
        {/* 细线指示条 */}
        <div
          className={`w-[1px] h-full transition-colors ${
            isDragging
              ? 'bg-[#5671CB]'
              : 'bg-transparent group-hover:bg-[#5671CB]'
          }`}
        />
      </div>

      {/* 拖拽期间全局鼠标捕获蒙层 */}
      {isDragging && (
        <div className="fixed inset-0 z-50 cursor-col-resize select-none bg-transparent" />
      )}
    </>
  );
};
