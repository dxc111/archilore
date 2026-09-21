import { describe, it, expect } from 'vitest';
import { writeFileSync, unlinkSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  detectAndDecode,
  countWords,
  formatLinesToTipTapHtml,
  parseTxtContent,
  analyzeTxtFile,
  VOLUME_REGEX,
  CHAPTER_REGEX,
} from '../../src/main/importers/txt-parser.js';

describe('TXT 小说与纯文本智能解析引擎 (TXT Novel Parser)', () => {
  describe('编码自适应探测与解码 (detectAndDecode)', () => {
    it('正确解码标准 UTF-8 文本', () => {
      const original = '第一章 剑起苍穹\n少年手握长剑，立于青石之上。';
      const buf = Buffer.from(original, 'utf-8');
      const { text, encoding } = detectAndDecode(buf);
      expect(text).toBe(original);
      expect(encoding).toBe('UTF-8');
    });

    it('正确探测并移除 UTF-8 BOM 头', () => {
      const original = '序章 命运之轮\n夜幕低垂，星图流转。';
      const buf = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(original, 'utf-8')]);
      const { text, encoding } = detectAndDecode(buf);
      expect(text).toBe(original);
      expect(encoding).toBe('UTF-8 (BOM)');
    });

    it('正确解码 GBK / GB18030 中文字节流，杜绝锟斤拷乱码', () => {
      // "你好世界" 的 GBK 编码: 0xC4 0xE3 0xBA 0xC3 0xCA 0xC0 0xBD 0xE7
      const gbkBytes = Buffer.from([0xc4, 0xe3, 0xba, 0xc3, 0xca, 0xc0, 0xbd, 0xe7]);
      const { text, encoding } = detectAndDecode(gbkBytes);
      expect(text).toBe('你好世界');
      expect(encoding).toBe('GBK / GB18030');
    });
  });

  describe('字数统计与排版转换 (Word Count & HTML Formatting)', () => {
    it('精确统计中文字数与英文单词', () => {
      expect(countWords('筑界 Archilore AI 引擎')).toBe(6); // 4 中文字 + 2 英文单词 (Archilore, AI)
      expect(countWords('')).toBe(0);
      expect(countWords('天地不仁以万物为刍狗')).toBe(10);
    });

    it('将纯文本行数组正确转换为 TipTap 段落 HTML 并转义特殊字符', () => {
      const lines = [
        '第一段文本 <主角出场>',
        '',
        '第二段文本 "剑意如龙" & 浩瀚乾坤',
      ];
      const html = formatLinesToTipTapHtml(lines);
      expect(html).toContain('<p>第一段文本 &lt;主角出场&gt;</p>');
      expect(html).toContain('<p>第二段文本 &quot;剑意如龙&quot; &amp; 浩瀚乾坤</p>');
      expect(html).not.toContain('<p></p>'); // 空行自动过滤
    });
  });

  describe('正则匹配模式验证 (VOLUME_REGEX & CHAPTER_REGEX)', () => {
    it('正确匹配各类中文与英文卷标', () => {
      expect(VOLUME_REGEX.test('第一卷 少年出山')).toBe(true);
      expect(VOLUME_REGEX.test('第2卷：风起云涌')).toBe(true);
      expect(VOLUME_REGEX.test('Volume 3 The Awakening')).toBe(true);
      expect(VOLUME_REGEX.test('卷四·万界争锋')).toBe(true);
      expect(VOLUME_REGEX.test('卷首语')).toBe(false);
    });

    it('正确匹配各类章节与特殊章节', () => {
      expect(CHAPTER_REGEX.test('第一章 初试啼声')).toBe(true);
      expect(CHAPTER_REGEX.test('第123章 巅峰决战')).toBe(true);
      expect(CHAPTER_REGEX.test('第十回 智取生辰纲')).toBe(true);
      expect(CHAPTER_REGEX.test('Chapter 1 The Beginning')).toBe(true);
      expect(CHAPTER_REGEX.test('楔子')).toBe(true);
      expect(CHAPTER_REGEX.test('序章 诸神黄昏')).toBe(true);
      expect(CHAPTER_REGEX.test('尾声')).toBe(true);
      expect(CHAPTER_REGEX.test('番外一 故人长绝')).toBe(true);
    });
  });

  describe('智能分卷分章逻辑 (parseTxtContent)', () => {
    it('正确解析包含分卷、分章及前言的长篇小说', () => {
      const sampleNovel = `
【书名】太初剑祖
【作者】佚名
【简介】这是一部讲述少年在苍茫修真界崛起的玄幻长篇。

第一卷 雏鹰展翅
第一章 青石练剑
晨光微露，少年在后山挥汗如雨。剑光如虹，破空呼啸。

第2章 族中大比
演武场上人声鼎沸，年轻一辈齐聚一堂。

第二卷 风起云涌
第3章 宗门来客
天际划过一道紫色遁光，云海宗使者驾临。
      `.trim();

      const result = parseTxtContent(sampleNovel);

      // 前言提取检查
      expect(result.preamble).toContain('【书名】太初剑祖');
      expect(result.preamble).toContain('【简介】这是一部讲述少年在苍茫修真界崛起的玄幻长篇。');

      // 分卷与分章结构检查
      expect(result.volumes).toHaveLength(2);
      expect(result.totalChapters).toBe(3);

      // 第一卷
      const vol1 = result.volumes[0];
      expect(vol1.title).toBe('第一卷 雏鹰展翅');
      expect(vol1.chapters).toHaveLength(2);
      expect(vol1.chapters[0].title).toBe('第一章 青石练剑');
      expect(vol1.chapters[0].content).toContain('晨光微露，少年在后山挥汗如雨。');
      expect(vol1.chapters[1].title).toBe('第2章 族中大比');

      // 第二卷
      const vol2 = result.volumes[1];
      expect(vol2.title).toBe('第二卷 风起云涌');
      expect(vol2.chapters).toHaveLength(1);
      expect(vol2.chapters[0].title).toBe('第3章 宗门来客');

      expect(result.totalWordCount).toBeGreaterThan(0);
    });

    it('对无分卷小说自动装配默认卷并保持章节顺序', () => {
      const sampleWithoutVolumes = `
第1章 惊雷乍响
暴雨倾盆而下。

第2章 绝处逢生
黑衣人逼近悬崖。
      `.trim();

      const result = parseTxtContent(sampleWithoutVolumes, '正文卷');
      expect(result.volumes).toHaveLength(1);
      expect(result.volumes[0].title).toBe('正文卷');
      expect(result.volumes[0].chapters).toHaveLength(2);
      expect(result.volumes[0].chapters[0].title).toBe('第1章 惊雷乍响');
      expect(result.volumes[0].chapters[1].title).toBe('第2章 绝处逢生');
    });

    it('超长正文行即便包含“第X章”也不误判为章节标题', () => {
      const falsePositiveSample = `
第1章 真正的章节
正文开始。

第1章如果发生意外，那么根据修真界第三公理，万物皆会陷入混沌之中，因此我们需要格外小心谨慎对待眼前的这片深渊与古迹。
这是正文后续。
      `.trim();

      const result = parseTxtContent(falsePositiveSample);
      expect(result.totalChapters).toBe(1);
      expect(result.volumes[0].chapters[0].title).toBe('第1章 真正的章节');
      expect(result.volumes[0].chapters[0].content).toContain('根据修真界第三公理');
    });

    it('对纯无章节散文保底生成单个正文章节', () => {
      const essay = `
这是一篇随笔。
天朗气清，惠风和畅。
仰观宇宙之大，俯察品类之盛。
      `.trim();

      const result = parseTxtContent(essay);
      expect(result.totalChapters).toBe(1);
      expect(result.volumes[0].chapters[0].title).toBe('正文 · 开篇');
      expect(result.volumes[0].chapters[0].content).toContain('这是一篇随笔');
    });
  });

  describe('完整文件分析 (analyzeTxtFile)', () => {
    it('正确解析磁盘中的 TXT 文件并提取文件名与元数据', () => {
      const testDir = join(tmpdir(), 'archilore-test-import');
      if (!existsSync(testDir)) {
        mkdirSync(testDir, { recursive: true });
      }
      const testFile = join(testDir, '星海纪元.txt');
      const content = `
作品前言：探索无垠深空。

第一章 星舰启航
引擎轰鸣，曲率引擎进入自检程序。
      `.trim();

      writeFileSync(testFile, content, 'utf-8');

      try {
        const analysis = analyzeTxtFile(testFile);
        expect(analysis.suggestedTitle).toBe('星海纪元');
        expect(analysis.detectedEncoding).toBe('UTF-8');
        expect(analysis.totalChapters).toBe(1);
        expect(analysis.volumes[0].chapters[0].title).toBe('第一章 星舰启航');
        expect(analysis.preamble).toContain('作品前言：探索无垠深空');
      } finally {
        unlinkSync(testFile);
      }
    });
  });
});
