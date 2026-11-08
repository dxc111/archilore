import React from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: React.ReactNode;
}

export interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** 等分宽度，适合窄面板 */
  fill?: boolean;
  className?: string;
}

/** 文字标签页：选中项浅底，不加框。 */
export function Tabs<T extends string>({ items, value, onChange, label, fill, className = '' }: TabsProps<T>): React.JSX.Element {
  return (
    <div role="tablist" aria-label={label} className={`ui-tabs${fill ? ' ui-tabs--fill' : ''} ${className}`}>
      {items.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={value === item.id} className="ui-tab" onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}
