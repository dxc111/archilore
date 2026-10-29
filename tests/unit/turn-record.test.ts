import { describe, expect, it } from 'vitest';
import type { AgentEvent, AgentMessage } from '@earendil-works/pi-agent-core';
import {
  applyAgentEvent,
  emptyTurnDraft,
  joinContinuation,
  planToolRows,
  proposalFromToolResult,
  resetTurnDraftForRetry,
  sanitizeTurnError,
  shouldRetryForContext,
  stripPausedMarker,
} from '../../src/main/agent/turn-record.js';

describe('伴写回合记录', () => {
  it('正文增量进入草稿，并带上回合号', () => {
    const draft = emptyTurnDraft();
    const events = applyAgentEvent(
      draft,
      {
        type: 'message_update',
        assistantMessageEvent: { type: 'text_delta', delta: '他放下碗。' },
      } as AgentEvent,
      {
        turnId: 'turn-1',
        sessionId: 'cs-1',
        startedAt: Date.now(),
        labelFor: (name) => name,
      }
    );
    expect(draft.text).toBe('他放下碗。');
    expect(draft.ttftMs).not.toBeNull();
    expect(events[0]).toMatchObject({ type: 'text', turnId: 'turn-1', delta: '他放下碗。' });
  });

  it('角色工具结果变成提议事件，不把参数写进摘要以外的地方', () => {
    const draft = emptyTurnDraft();
    const result = {
      content: [{ type: 'text', text: '已为新角色【店主】生成草案' }],
      details: { action: 'open_proposal_modal', proposal: { proposal: { name: '店主' } } },
    };
    expect(proposalFromToolResult(result)?.type).toBe('proposal');
    const events = applyAgentEvent(
      draft,
      {
        type: 'tool_execution_end',
        toolCallId: 'call-1',
        toolName: 'propose_character',
        result,
        isError: false,
      },
      {
        turnId: 'turn-1',
        sessionId: 'cs-1',
        startedAt: Date.now() - 20,
        labelFor: () => '角色卡提议',
      }
    );
    expect(events.map((event) => event.type)).toEqual(['tool', 'proposal']);
    expect(draft.proposals).toEqual([{ name: '店主' }]);
    expect(draft.tools[0]?.summary).toContain('店主');
    expect(draft.tools[0]?.summary).not.toContain('sk-');
  });

  it('已经吐过字的上下文超限会重试，暂停不会', () => {
    expect(shouldRetryForContext('error', 'maximum context length exceeded', false)).toBe(true);
    expect(shouldRetryForContext('error', 'maximum context length exceeded', true)).toBe(false);
    expect(shouldRetryForContext('aborted', 'maximum context length exceeded', false)).toBe(false);
  });

  it('日志里的密钥片段会被抹掉', () => {
    expect(sanitizeTurnError('failed sk-abcdefghijklmnop')).toBe('failed [redacted]');
    expect(sanitizeTurnError('authorization: Bearer secret-token')).not.toContain('secret-token');
  });

  it('工具链落成隐藏行，最终正文不重复占一行', () => {
    const rows = planToolRows([
      { role: 'user', content: '继续', timestamp: 1 },
      {
        role: 'assistant',
        content: [
          { type: 'toolCall', id: 'c1', name: 'get_outline', arguments: {} },
        ],
        timestamp: 2,
      },
      {
        role: 'toolResult',
        toolCallId: 'c1',
        toolName: 'get_outline',
        content: [{ type: 'text', text: '一卷三章' }],
        isError: false,
        timestamp: 3,
      },
      {
        role: 'assistant',
        content: [{ type: 'text', text: '正文' }],
        timestamp: 4,
      },
    ] as AgentMessage[]);
    expect(rows.map((row) => row.kind)).toEqual(['tool_turn', 'tool_result']);
    expect(rows[1]?.content).toBe('一卷三章');
  });

  it('续写接在同一段后面，并去掉旧的暂停尾巴', () => {
    expect(stripPausedMarker('他放下碗。\n\n（创作者已暂停推演）')).toBe('他放下碗。');
    expect(joinContinuation('他放下碗。', '灯灭了。')).toBe('他放下碗。\n\n灯灭了。');
    const draft = emptyTurnDraft();
    draft.text = '半句';
    draft.proposals = [{ name: '店主' } as never];
    resetTurnDraftForRetry(draft);
    expect(draft.text).toBe('');
    expect(draft.proposals).toEqual([]);
  });
});
