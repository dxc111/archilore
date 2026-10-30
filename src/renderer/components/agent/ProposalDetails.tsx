import { useState, type ReactNode } from 'react';
import { Check, ChevronRight, Copy } from 'lucide-react';
import { showToast } from '../../stores/toast.store';

interface ProposalDetailsProps {
  children: ReactNode;
  visualAnchorPrompt?: string;
}

export function ProposalDetails({ children, visualAnchorPrompt }: ProposalDetailsProps) {
  const [copied, setCopied] = useState(false);

  const copyPrompt = async () => {
    if (!visualAnchorPrompt) return;
    try {
      await navigator.clipboard.writeText(visualAnchorPrompt);
      setCopied(true);
      showToast('已复制外观描述', 'success');
    } catch (error) {
      console.error('Copy proposal appearance failed:', error);
      showToast('复制失败，请重试', 'error');
    }
  };

  return (
    <details className="group text-xs text-zinc-500 dark:text-zinc-400">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 hover:text-zinc-800 dark:hover:text-zinc-200 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-3 w-3 shrink-0 transition-transform group-open:rotate-90" />
        <span className="group-open:hidden">查看设定</span>
        <span className="hidden group-open:inline">收起设定</span>
      </summary>
      <div className="space-y-2 pb-1 pt-2 leading-relaxed">
        {children}
        {visualAnchorPrompt && (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span>外观描述</span>
              <button type="button" onClick={copyPrompt} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-1 py-0.5 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? '已复制' : '复制'}
              </button>
            </div>
            <p className="select-text text-zinc-700 dark:text-zinc-300">{visualAnchorPrompt}</p>
          </div>
        )}
      </div>
    </details>
  );
}
