import React from 'react';

export interface FieldProps {
  label: React.ReactNode;
  /** 与控件 id 对应 */
  htmlFor?: string;
  /** 标签后的轻声说明，例如“可稍后填写” */
  optional?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** 表单字段：标签在上，控件居中，说明或错误在下。控件用 ui-input / ui-select / ui-textarea。 */
export function Field({ label, htmlFor, optional, hint, error, className = '', children }: FieldProps): React.JSX.Element {
  return (
    <div className={`ui-field ${className}`}>
      <label htmlFor={htmlFor} className="ui-label">
        {label}
        {optional && <small>{optional}</small>}
      </label>
      {children}
      {error ? <p className="ui-error" role="alert">{error}</p> : hint ? <p className="ui-hint">{hint}</p> : null}
    </div>
  );
}
