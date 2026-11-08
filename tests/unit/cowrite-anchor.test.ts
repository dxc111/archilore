import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { cowriteAnchor, storedRequestContext } from '../../src/shared/cowrite-anchor';
import fixture from '../fixtures/prose-offset.json';

// The same fixture is checked in Rust (archilore-agent context::sources):
// both sides must agree on where the cursor is.
describe('cowrite anchor', () => {
  const schema = getSchema([StarterKit]);
  const doc = schema.nodeFromJSON(fixture.doc);
  const full = doc.textBetween(0, doc.content.size, '\n\n', '\n');

  it('uses the same plain-text offsets as the Rust prose text', () => {
    const at = full.indexOf(fixture.cursorAfter) + fixture.cursorAfter.length;
    const context = cowriteAnchor('n1', full.slice(0, at), full.slice(at), '', false);
    expect(context.cursor).toEqual({ nodeId: 'n1', offset: fixture.expectedOffset, quoteBefore: full.slice(0, at).slice(-32) });
    expect(context.selection).toBeUndefined();
  });

  it('sends the selection only when asked and bounds the fallback window', () => {
    const before = '前'.repeat(5000);
    const context = cowriteAnchor('n1', before, '后'.repeat(2000), '选中的句子。', true);
    expect(context.selection).toEqual({ text: '选中的句子。' });
    expect(context.fallbackWindow?.before.length).toBe(4000);
    expect(context.fallbackWindow?.after.length).toBe(1000);
    expect(cowriteAnchor('n1', before, '', '   ', true).selection).toBeUndefined();
  });
});

describe('regenerating from the same place', () => {
  it('reads back the mode, selection, cursor and attached lore saved with the author message', () => {
    const metadata = JSON.stringify({
      request: {
        mode: 'rewrite',
        selection: { text: '老周微微皱眉。' },
        cursor: { nodeId: 'n1', offset: 28, quoteBefore: '林霜推门。' },
        attachedLoreIds: ['c1', 7],
      },
    });
    expect(storedRequestContext(metadata)).toEqual({
      mode: 'rewrite',
      selection: { text: '老周微微皱眉。' },
      cursor: { nodeId: 'n1', offset: 28, quoteBefore: '林霜推门。' },
      attachedLoreIds: ['c1'],
    });
  });

  it('ignores messages written before anything was recorded', () => {
    expect(storedRequestContext({})).toBeUndefined();
    expect(storedRequestContext('not json')).toBeUndefined();
    expect(storedRequestContext({ request: { mode: 'unknown' } })).toEqual({});
  });
});
