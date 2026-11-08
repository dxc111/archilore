import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'tinted' | 'danger' | 'ghost-danger' | 'link';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** 选中或展开中的幽灵按钮 */
  active?: boolean;
}

/** 统一按钮。每个视图只放一个 primary，其余用 secondary / ghost / tinted。 */
export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', block, active, className = '', type = 'button', ...rest },
  ref,
) {
  const classes = ['ui-btn', `ui-btn--${variant}`, size !== 'md' && `ui-btn--${size}`, block && 'ui-btn--block', active && 'is-on', className]
    .filter(Boolean)
    .join(' ');
  return <button ref={ref} type={type} className={classes} {...rest} />;
});

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** 可访问名称，同时作为悬停提示 */
  label: string;
  size?: 'sm' | 'md';
  tone?: 'default' | 'accent' | 'danger';
  active?: boolean;
}

/** 只有图标的按钮，必须给出 label。 */
export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = 'md', tone = 'default', active, className = '', type = 'button', title, ...rest },
  ref,
) {
  const classes = ['ui-icon-btn', size === 'sm' && 'ui-icon-btn--sm', tone !== 'default' && `ui-icon-btn--${tone}`, active && 'is-on', className]
    .filter(Boolean)
    .join(' ');
  return <button ref={ref} type={type} aria-label={label} title={title ?? label} className={classes} {...rest} />;
});
