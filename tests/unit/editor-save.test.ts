import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentBlock } from '../../src/shared/types';

const save = vi.fn();
beforeEach(() => {
  vi.resetModules(); save.mockReset();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  vi.stubGlobal('window', { api: { content: { saveBlocks: save, loadBlocks: vi.fn().mockResolvedValue([]) } } });
});
const block = (text: string): ContentBlock => ({ id: 'b', nodeId: 'n', type: 'paragraph', content: text, order: 0, wordCount: 1, hash: '', mentionedCharacterIds: [], createdAt: '', updatedAt: '' });

describe('editor pending writes', () => {
  it('retains failed writes across chapter changes and retries before close', async () => {
    const { useEditorStore } = await import('../../src/renderer/stores/editor.store');
    save.mockRejectedValueOnce(new Error('磁盘写入失败')).mockResolvedValue({ success: true, totalWordCount: 1 });
    expect(await useEditorStore.getState().saveBlocks('p', 'n', [block('最后一句')])).toBe(false);
    expect(await useEditorStore.getState().loadBlocks('p', 'n')).toEqual([block('最后一句')]);
    await useEditorStore.getState().loadBlocks('p', 'other');
    expect(await useEditorStore.getState().flushPendingSaves()).toBe(true);
    expect(save).toHaveBeenLastCalledWith('p', 'n', [block('最后一句')]);
    expect(useEditorStore.getState().blocks).toEqual([]);
  });
  it('serializes in-flight writes and saves the latest draft before resolving', async () => {
    const { useEditorStore } = await import('../../src/renderer/stores/editor.store');
    let finish: ((value: { success: boolean; totalWordCount: number }) => void) | undefined;
    save.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; })).mockResolvedValue({ success: true, totalWordCount: 2 });
    const first = useEditorStore.getState().saveBlocks('p', 'n', [block('甲')]);
    const last = useEditorStore.getState().saveBlocks('p', 'n', [block('甲乙')]);
    expect(save).toHaveBeenCalledTimes(1);
    finish?.({ success: true, totalWordCount: 1 });
    expect(await first).toBe(true); expect(await last).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith('p', 'n', [block('甲乙')]);
  });
  it('permanently deleting a volume removes only its failed drafts so other chapters can save', async () => {
    const { useEditorStore } = await import('../../src/renderer/stores/editor.store');
    const { useOutlineStore } = await import('../../src/renderer/stores/outline.store');
    vi.stubGlobal('window', { api: { content: { saveBlocks: save }, outline: {
      trashList: vi.fn().mockResolvedValue([{ id: 'volume', parentId: null }, { id: 'n', parentId: 'volume' }]),
      destroyNode: vi.fn().mockResolvedValue({ success: true }),
    } } });
    save.mockRejectedValue(new Error('disk full'));
    expect(await useEditorStore.getState().saveBlocks('p', 'n', [block('删除的草稿')])).toBe(false);
    await useOutlineStore.getState().destroyNode('volume');
    save.mockResolvedValue({ success: true, totalWordCount: 1 });
    expect(await useEditorStore.getState().saveBlocks('p', 'other', [block('保留正文')])).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(await useEditorStore.getState().flushPendingSaves()).toBe(true);
  });
});
