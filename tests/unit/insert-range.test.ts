import { describe, expect, it } from 'vitest';
import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { insertRange } from '../../src/renderer/components/editor/insert-range';

const schema = new Schema({
  nodes: {
    doc: { content: 'paragraph+' },
    paragraph: { content: 'text*', toDOM: () => ['p', 0] },
    text: {},
  },
});

const para = (text: string) => schema.node('paragraph', null, text ? schema.text(text) : undefined);
const doc = schema.node('doc', null, [para('林霜推门。'), para('老周皱眉。'), para('她坐下。')]);

function replaceWithDraft(from: number, to: number) {
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
  const range = insertRange(state.selection);
  const next = state.tr.replaceWith(range.from, range.to, para('老周装作没听见。')).doc;
  const texts: string[] = [];
  next.forEach((node) => texts.push(node.textContent));
  return texts;
}

describe('inserting a co-writer draft over a selection', () => {
  // 第二段内容的起止位置：段首在 1 + 6 + 1，段尾再加 5 个字
  const start = doc.child(0).nodeSize + 1;
  const end = start + doc.child(1).content.size;

  it('replaces a whole selected paragraph without leaving an empty one', () => {
    // 真机：三击选中一段，改写后插回，原位置多出一个空段
    expect(replaceWithDraft(start, end)).toEqual(['林霜推门。', '老周装作没听见。', '她坐下。']);
  });

  it('keeps a partial selection as a plain text range', () => {
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, start + 1, end - 1) });
    expect(insertRange(state.selection)).toEqual({ from: start + 1, to: end - 1 });
  });

  it('inserts at the caret when nothing is selected', () => {
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, start + 2) });
    expect(insertRange(state.selection)).toEqual({ from: start + 2, to: start + 2 });
  });
});
