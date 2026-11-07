import { describe, expect, it } from 'vitest';
import { getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { cowriteAnchor } from '../../src/shared/cowrite-anchor';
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
