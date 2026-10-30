import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import type { WindowApi } from '../../src/renderer/types/desktop';
import type { Character, Location, OutlineNode, Project } from '../../src/shared/types';

declare global {
  interface Window {
    startAcceptance: {
      requests: Array<Parameters<WindowApi['agent']['wizard']>[0]>;
      projects: Project[];
      chapters: OutlineNode[];
      characters: Character[];
      locations: Location[];
      setRecordSaveFails(fails: boolean): void;
      finish(): void;
      finishDuplicates(): void;
      fail(): void;
    };
  }
}

test.beforeEach(async ({ page }) => {
  const fixture = '/@fs/' + resolve('tests/e2e/start-flow-fixture.tsx');
  await page.route('http://127.0.0.1:1420/start-acceptance', (route) => route.fulfill({
    contentType: 'text/html',
    body: '<div id="root"></div><script type="module">import RefreshRuntime from "/@react-refresh";RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true;</script><script type="module" src="' + fixture + '"></script>',
  }));
  await page.goto('http://127.0.0.1:1420/start-acceptance');
});

test('first launch opens a blank short story without configuring or invoking AI', async ({ page }) => {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /生成|构思/ })).toHaveCount(0);
  await page.getByRole('button', { name: '开始新作品' }).click();
  await expect(page.getByRole('textbox', { name: /作品名称/ })).toBeFocused();
  await page.getByRole('radio', { name: '短篇故事' }).check();
  await page.getByRole('button', { name: '开始写作', exact: true }).click();
  await expect(page.getByRole('main', { name: '已打开作品' })).toHaveText('未命名短篇故事');
  expect(await page.evaluate(() => window.startAcceptance.requests)).toEqual([]);
  expect(await page.evaluate(() => window.startAcceptance.chapters.map((item) => item.level))).toEqual(['chapter']);
});

test('appearance works across portalled controls and persists after reload', async ({ page }) => {
  await page.getByRole('button', { name: '外观', exact: true }).click();
  const appearance = page.getByRole('dialog', { name: '外观', exact: true });
  await appearance.getByRole('button', { name: '松石青', exact: true }).click();
  await appearance.getByRole('button', { name: '羊皮纸', exact: true }).click();
  await expect(appearance.getByRole('button', { name: '松石青', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await appearance.evaluate((node) => getComputedStyle(node).backgroundColor)).toBe('rgb(255, 252, 246)');
  await page.keyboard.press('Escape');
  await expect(appearance).toHaveCount(0);
  await expect(page.getByRole('button', { name: '外观', exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: '开始新作品' })).toHaveCSS('background-color', 'rgb(40, 125, 135)');
  await page.reload();
  await page.getByRole('button', { name: '外观', exact: true }).click();
  await expect(appearance.getByRole('button', { name: '松石青', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(appearance.getByRole('button', { name: '羊皮纸', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('radio', { name: '短篇故事', exact: true }).check();
  await page.getByRole('button', { name: '开始写作', exact: true }).click();
  await expect(page.getByRole('main', { name: '已打开作品' })).toBeVisible();
});

test('all theme combinations keep the primary action readable and layout within the window', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const paper of ['白纸', '羊皮纸', '豆沙绿', '墨砚黑']) {
    for (const [accent, color] of [
      ['鸢尾蓝', 'rgb(86, 113, 203)'], ['松石青', 'rgb(40, 125, 135)'],
      ['苔叶绿', 'rgb(77, 123, 82)'], ['麦穗金', 'rgb(149, 101, 30)'],
      ['陶土红', 'rgb(179, 91, 72)'], ['莓果紫', 'rgb(135, 96, 170)'],
    ]) {
      await page.getByRole('button', { name: '外观', exact: true }).click();
      const appearance = page.getByRole('dialog', { name: '外观', exact: true });
      await appearance.getByRole('button', { name: paper, exact: true }).click();
      await appearance.getByRole('button', { name: accent, exact: true }).click();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: '开始新作品' })).toHaveCSS('background-color', color);
      const contrast = await page.getByRole('button', { name: '开始新作品' }).evaluate((node) => {
        const luminance = (color: string) => {
          const rgb = color.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((value) => {
            const channel = value / 255;
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          });
          return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
        };
        const style = getComputedStyle(node);
        const light = luminance(style.color);
        const dark = luminance(style.backgroundColor);
        return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
      });
      expect(contrast, `${paper} / ${accent}`).toBeGreaterThanOrEqual(4.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByRole('button', { name: '开始新作品' })).toBeInViewport();
    }
  }
});

test('AI configuration keeps the chosen provider, draft and selection until explicit creation', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('textbox', { name: /作品名称/ }).fill('海边的故事');
  await page.getByRole('radio', { name: '短篇故事' }).check();
  await page.getByLabel('所属系列').selectOption('series-b');
  await page.getByRole('button', { name: '先用 AI 构思大纲' }).click();
  await expect(page.getByRole('textbox', { name: '故事想法' })).toBeFocused();
  await page.getByRole('textbox', { name: '故事想法' }).fill('守灯人收到一封来自未来的信。');
  await page.getByRole('button', { name: '更换模型' }).click();
  await page.getByLabel('服务商', { exact: true }).selectOption('zai-coding-cn');
  await expect(page.getByRole('button', { name: '生成设定与大纲', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: '配置 智谱 Coding Plan' }).click();
  const settings = page.getByRole('dialog', { name: '模型与密钥' });
  await expect(settings.getByRole('heading', { name: '智谱 Coding Plan' })).toBeVisible();
  await settings.getByLabel('密钥', { exact: true }).fill('fixture-only-not-a-secret');
  await settings.getByRole('button', { name: '保存当前服务商配置' }).click();
  await expect(settings.getByRole('button', { name: '智谱 Coding Plan 就绪' })).toBeVisible();
  await settings.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(page.getByLabel('服务商', { exact: true })).toHaveValue('zai-coding-cn');
  await page.getByLabel('模型', { exact: true }).selectOption('__custom__');
  await page.getByRole('textbox', { name: '模型名称' }).fill('author-chosen-model');
  await page.getByRole('button', { name: '生成设定与大纲', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('稍后');
  await page.getByRole('button', { name: '稍后再看' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => window.startAcceptance.projects)).toEqual([]);
  await page.evaluate(() => window.startAcceptance.finish());
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('button', { name: '继续 AI 构思' }).click();
  await expect(page.getByRole('dialog', { name: '选择要保留的内容' })).toBeVisible();
  await expect(page.getByText('月落之后，海水会带走当天的记忆。')).toBeVisible();
  await page.getByText('查看设定', { exact: true }).click();
  await expect(page.getByText('动机：寻找失去的记忆')).toBeVisible();
  const axiom = page.getByRole('checkbox', { name: /潮汐法则/ });
  await axiom.uncheck();
  await expect(axiom).toBeVisible();
  await axiom.check();
  await page.getByRole('checkbox', { name: /退潮之后/ }).uncheck();
  expect(await page.evaluate(() => window.startAcceptance.projects)).toEqual([]);
  await page.getByRole('button', { name: '用所选内容创建作品' }).click();
  await expect(page.getByRole('main', { name: '已打开作品' })).toHaveText('海边的故事');
  const requests = await page.evaluate(() => window.startAcceptance.requests);
  expect(requests).toHaveLength(2);
  expect(requests[0]).toEqual(expect.objectContaining({ provider: 'zai-coding-cn', modelId: 'author-chosen-model' }));
  expect(requests[1]).toEqual(expect.objectContaining({ workspaceId: 'series-b', template: 'short-story', selection: { axioms: true, protagonist: true, outline: true } }));
  expect(requests[1].draft?.axioms.map((item) => item.title)).toEqual(['潮汐法则']);
  expect(requests[1].draft?.outline.chapters.map((item) => item.title)).toEqual(['灯塔来信']);
  expect(errors).toEqual([]);
});

test('generation errors keep the author idea available for retry', async ({ page }) => {
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('button', { name: '先用 AI 构思大纲' }).click();
  await page.getByRole('textbox', { name: '故事想法' }).fill('雨夜来信');
  await page.getByRole('button', { name: '生成设定与大纲', exact: true }).click();
  await page.evaluate(() => window.startAcceptance.fail());
  await expect(page.getByRole('alert')).toContainText('网络暂时不可用');
  await expect(page.getByRole('textbox', { name: '故事想法' })).toHaveValue('雨夜来信');
  await page.getByRole('button', { name: '生成设定与大纲', exact: true }).click();
  await page.evaluate(() => window.startAcceptance.finish());
  await expect(page.getByRole('dialog', { name: '选择要保留的内容' })).toBeVisible();
  expect(await page.evaluate(() => window.startAcceptance.projects)).toEqual([]);
});

test('import starts at the file picker and keeps keyboard navigation inside its dialog', async ({ page }) => {
  await page.getByRole('button', { name: '导入已有书稿' }).click();
  const dialog = page.getByRole('dialog', { name: '导入书稿' });
  await expect(dialog.getByRole('button', { name: '浏览本地文件' })).toBeFocused();
  for (let count = 0; count < 6; count++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('choosing blank writing ends the AI draft and ignores its late result', async ({ page }) => {
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('textbox', { name: /作品名称/ }).fill('放下构思直接写');
  await page.getByRole('button', { name: '先用 AI 构思大纲' }).click();
  await page.getByRole('textbox', { name: '故事想法' }).fill('未完成的构思');
  await page.getByRole('button', { name: '生成设定与大纲', exact: true }).click();
  await page.getByRole('button', { name: '稍后再看' }).click();
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('button', { name: '开始写作', exact: true }).click();
  await expect(page.getByRole('main', { name: '已打开作品' })).toBeVisible();
  await page.evaluate(() => window.startAcceptance.finish());
  // The harness exposes the same new-project action as the workspace menu.
  await page.getByRole('button', { name: '开始新作品' }).click();
  await expect(page.getByRole('textbox', { name: /作品名称/ })).toHaveValue('');
  await page.getByRole('button', { name: '先用 AI 构思大纲' }).click();
  await expect(page.getByRole('textbox', { name: '故事想法' })).toHaveValue('');
  await expect(page.getByRole('dialog', { name: '选择要保留的内容' })).toHaveCount(0);
  expect(await page.evaluate(() => window.startAcceptance.projects)).toHaveLength(1);
});

test('same-named chapters and lore can be selected independently', async ({ page }) => {
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('button', { name: '先用 AI 构思大纲' }).click();
  await page.getByRole('textbox', { name: '故事想法' }).fill('重复标题的构思');
  await page.getByRole('button', { name: '生成设定与大纲', exact: true }).click();
  await page.evaluate(() => window.startAcceptance.finishDuplicates());
  await page.getByRole('checkbox', { name: /潮汐法则.*月落之后/ }).uncheck();
  await page.getByRole('checkbox', { name: /灯塔来信.*陌生人/ }).uncheck();
  await expect(page.getByRole('checkbox', { name: /潮汐法则.*清晨/ })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: /灯塔来信.*主角/ })).toBeChecked();
  await page.getByRole('button', { name: '用所选内容创建作品' }).click();
  await expect(page.getByRole('main', { name: '已打开作品' })).toBeVisible();
  const request = await page.evaluate(() => window.startAcceptance.requests[1]);
  expect(request.draft?.axioms).toEqual([{ title: '潮汐法则', content: '清晨，记忆重现。', category: 'custom' }]);
  expect(request.draft?.outline.chapters).toEqual([{ title: '灯塔来信', synopsis: '主角走入海滩。' }]);
});

test('first character and location can be saved with only a name; failed saves keep the form', async ({ page }) => {
  await page.getByRole('button', { name: '开始新作品' }).click();
  await page.getByRole('button', { name: '开始写作', exact: true }).click();
  await page.getByRole('button', { name: '新增人物', exact: true }).click();
  const person = page.getByRole('dialog', { name: '新增人物' });
  await expect(person.getByLabel('人物名字')).toBeFocused();
  await expect(person.getByLabel('人物定位')).toBeHidden();
  await person.getByLabel('人物名字').fill('林舟');
  await page.evaluate(() => window.startAcceptance.setRecordSaveFails(true));
  await person.getByRole('button', { name: '保存人物' }).click();
  await expect(page.getByText('人物未保存，请重试。填写的内容已保留。')).toBeVisible();
  await expect(person.getByLabel('人物名字')).toHaveValue('林舟');
  await page.evaluate(() => window.startAcceptance.setRecordSaveFails(false));
  await person.getByRole('button', { name: '保存人物' }).click();
  await expect(person).toHaveCount(0);
  expect(await page.evaluate(() => window.startAcceptance.characters.map(({ name, scope }) => ({ name, scope })))).toEqual([{ name: '林舟', scope: 'project' }]);

  await page.getByRole('button', { name: '新增地点', exact: true }).click();
  const place = page.getByRole('dialog', { name: '新增地点' });
  await expect(place.getByLabel('地点名字')).toBeFocused();
  await expect(place.getByLabel('地点类型')).toBeHidden();
  await place.getByLabel('地点名字').fill('旧灯塔');
  await place.getByText('更多地点信息（可选）', { exact: true }).click();
  await place.getByLabel('地点类型').selectOption('interior');
  await place.getByText('更多地点信息（可选）', { exact: true }).click();
  await page.evaluate(() => window.startAcceptance.setRecordSaveFails(true));
  await place.getByRole('button', { name: '保存地点' }).click();
  await expect(page.getByText('创建场景地点失败')).toBeVisible();
  await expect(place.getByLabel('地点名字')).toHaveValue('旧灯塔');
  await page.evaluate(() => window.startAcceptance.setRecordSaveFails(false));
  await place.getByRole('button', { name: '保存地点' }).click();
  await expect(place).toHaveCount(0);
  expect(await page.evaluate(() => window.startAcceptance.locations.map(({ name, type }) => ({ name, type })))).toEqual([{ name: '旧灯塔', type: 'interior' }]);
  expect(await page.evaluate(() => window.startAcceptance.requests)).toEqual([]);
});
