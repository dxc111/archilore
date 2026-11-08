import React from 'react';

export type Tone = 'neutral' | 'accent' | 'danger' | 'warning' | 'success';

export interface NoticeProps {
  tone?: Tone;
  icon?: React.ReactNode;
  /** 可展开的错误详情 */
  details?: React.ReactNode;
  detailsLabel?: string;
  role?: 'alert' | 'status';
  /** 提示下方的操作（例如「重试」「检查配置」），不计入 role 区域的朗读文字 */
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** 提示条：说明、警告与错误。错误详情默认收起。 */
export function Notice({ tone = 'neutral', icon, details, detailsLabel = '查看错误详情', role, action, className = '', children }: NoticeProps): React.JSX.Element {
  return (
    <div className={`ui-notice${tone !== 'neutral' ? ` ui-notice--${tone}` : ''} ${className}`}>
      {icon}
      <div className="min-w-0 flex-1">
        <div role={role}>{children}</div>
        {action && <div className="ui-notice-action">{action}</div>}
        {details && <details><summary>{detailsLabel}</summary><pre>{details}</pre></details>}
      </div>
    </div>
  );
}

export interface TagProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> {
  tone?: Tone | 'character' | 'world' | 'story';
  /** 长文字允许换行 */
  wrap?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Tag({ tone = 'neutral', wrap, className = '', children, ...rest }: TagProps): React.JSX.Element {
  return <span {...rest} className={`ui-tag${tone !== 'neutral' ? ` ui-tag--${tone}` : ''}${wrap ? ' ui-tag--wrap' : ''} ${className}`}>{children}</span>;
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  /** 可省略：只有一句说明时只给 description */
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  /** 人物、地点、设定各自的底色 */
  tone?: 'neutral' | 'character' | 'world' | 'story';
  className?: string;
}

/** 空状态：一枚图标、一句宋体标题（可省）、一句说明、至多一个主要动作。 */
export function EmptyState({ icon, title, description, action, tone = 'neutral', className = '' }: EmptyStateProps): React.JSX.Element {
  return (
    <div className={`ui-empty${tone !== 'neutral' ? ` ui-empty--${tone}` : ''} ${className}`}>
      {icon && <span className="ui-empty-mark" aria-hidden="true">{icon}</span>}
      {title && <p className="ui-empty-title">{title}</p>}
      {description && <p className="ui-empty-desc">{description}</p>}
      {action && <div className="ui-empty-action">{action}</div>}
    </div>
  );
}

export interface SectionTitleProps {
  aside?: React.ReactNode;
  plain?: boolean;
  as?: 'h2' | 'h3';
  className?: string;
  children: React.ReactNode;
}

/** 分节标题：宋体，后接一道细界栏。 */
export function SectionTitle({ aside, plain, as: Tag = 'h2', className = '', children }: SectionTitleProps): React.JSX.Element {
  return (
    <Tag className={`ui-section-title${plain ? ' ui-section-title--plain' : ''} ${className}`}>
      <span>{children}</span>
      {aside && <span className="ui-section-aside">{aside}</span>}
    </Tag>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
}

export interface SegmentedProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

/** 分段选择：按钮保留 aria-pressed 语义，适合两到五个互斥的小选项。 */
export function Segmented<T extends string>({ options, value, onChange, label, className = '' }: SegmentedProps<T>): React.JSX.Element {
  return (
    <div role="group" aria-label={label} className={`segmented ${className}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          title={option.title}
          className={`segmented-item px-2.5 text-[12px]${value === option.value ? ' is-on' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
