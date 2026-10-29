import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';

interface EditorAcceptance {
  saves: Array<{ nodeId: string; blocks: Array<{ type: string; content: string }> }>;
  switchChapter(id: string): void;
  failNextLoad(id: string): void;
  wordCount(): number;
  insert(text: string): void;
  flush(): Promise<boolean>;
}
declare global { interface Window { editorAcceptance: EditorAcceptance } }

test('loading and switching real TipTap chapters never save placeholders or discard notes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const fixture = '/@fs/' + resolve('tests/e2e/editor-fixture.tsx');
  await page.route('http://127.0.0.1:1420/editor-acceptance', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<div id="root"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="' + fixture + '"></script>',
  }));
  await page.goto('http://127.0.0.1:1420/editor-acceptance');
  const editor = page.locator('.tiptap');
  await expect(editor).toContainText('甲章原稿，保留中文😀。');
  expect(await page.evaluate(() => window.editorAcceptance.saves)).toEqual([]);
  await page.evaluate(() => {
    window.editorAcceptance.failNextLoad('乙');
    window.editorAcceptance.switchChapter('乙');
  });
  await expect(page.getByRole('button', { name: '重试读取' })).toBeVisible();
  await expect(editor).toHaveAttribute('contenteditable', 'false');
  await page.keyboard.press('ControlOrMeta+s');
  expect(await page.evaluate(() => window.editorAcceptance.saves)).toEqual([]);
  await page.getByRole('button', { name: '重试读取' }).click();
  await expect(editor).toContainText('乙章原稿，保留中文😀。');
  expect(await page.evaluate(() => window.editorAcceptance.saves)).toEqual([]);
  await editor.fill('乙章修改，保留😀。');
  expect(await page.evaluate(() => window.editorAcceptance.flush())).toBe(true);
  const writes = await page.evaluate(() => window.editorAcceptance.saves);
  expect(writes).toHaveLength(1);
  expect(writes[0].nodeId).toBe('乙');
  expect(writes[0].blocks).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'paragraph', content: '<p>乙章修改，保留😀。</p>' }),
    expect.objectContaining({ type: 'note', content: '备注不进入正文' }),
  ]));
  expect(await page.evaluate(() => window.editorAcceptance.wordCount())).toBe(15);
  await page.evaluate(() => window.editorAcceptance.insert('第一段😀 & <灯>\n\n第二段正文。'));
  await expect(editor).toContainText('第一段😀 & <灯>');
  await expect(editor.locator('p').filter({ hasText: '第二段正文。' })).toHaveCount(1);
  expect(await page.evaluate(() => window.editorAcceptance.flush())).toBe(true);
  const inserted = await page.evaluate(() => window.editorAcceptance.saves[1].blocks[0].content);
  expect(inserted).toContain('&amp; &lt;灯&gt;');
  await page.getByRole('button', { name: '润色辅助', exact: true }).click();
  await page.getByRole('button', { name: '去套话与白描重构' }).click();
  await page.getByRole('button', { name: '插入修订', exact: true }).click();
  await expect(editor).toContainText('修订第一段😀 & <灯>');
  expect(await page.evaluate(() => window.editorAcceptance.flush())).toBe(true);
  const revision = await page.evaluate(() => window.editorAcceptance.saves[2]);
  expect(revision.nodeId).toBe('乙');
  expect(revision.blocks).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'paragraph', content: '<p>修订第一段😀 &amp; &lt;灯&gt;</p><p>修订第二段。</p>' }),
    expect.objectContaining({ type: 'note', content: '备注不进入正文' }),
  ]));
  expect(errors).toEqual([]);
});
