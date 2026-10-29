import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { DESKTOP_EVENTS, TAURI_COMMANDS } from '@shared/constants';
import { useEditorStore } from '../stores/editor.store';
import { showToast } from '../stores/toast.store';
import { isTauriRuntime } from './tauri-api';

export async function installDesktopLifecycle(): Promise<void> {
  if (!isTauriRuntime()) return;
  let closing = false;
  await listen(DESKTOP_EVENTS.BEFORE_EXIT, async () => {
    if (closing) return;
    closing = true;
    try {
      const editor = useEditorStore.getState();
      const saved = editor.flushEditor
        ? await editor.flushEditor()
        : await editor.flushPendingSaves();
      if (!saved) {
        showToast('正文尚未保存，请重试保存后再关闭', 'error');
        return;
      }
      await invoke(TAURI_COMMANDS.APP_EXIT);
    } catch (error: unknown) {
      showToast('暂时无法关闭：' + String(error), 'error');
    } finally {
      closing = false;
    }
  });
}
