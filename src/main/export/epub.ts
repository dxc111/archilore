// ============================================================================
// Archilore — EPUB 电子书导出引擎 (EPUB 3.0 标准规范)
// ============================================================================

import JSZip from 'jszip';
import { writeFileSync } from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { eq, asc, and, isNull } from 'drizzle-orm';
import { getDrizzleDb, schema } from '../storage/database.js';
import { loadBlocks } from '../storage/block-store.js';
import { proseText } from '../../shared/manuscript-rules.js';

export interface EpubExportOptions {
  projectId: string;
  outputPath: string;
  author?: string;
}

export async function exportToEpub(
  options: EpubExportOptions
): Promise<{ success: boolean; totalWords: number }> {
  const drizzleDb = getDrizzleDb();
  const { projectId, outputPath, author = '佚名' } = options;

  const project = await drizzleDb.query.projects.findFirst({
    where: and(eq(schema.projects.id, projectId), isNull(schema.projects.deletedAt)),
    columns: { name: true, description: true },
  });

  if (!project) throw new Error(`Project not found: ${projectId}`);

  const nodes = await drizzleDb.query.outlineNodes.findMany({
    where: and(eq(schema.outlineNodes.projectId, projectId), isNull(schema.outlineNodes.deletedAt)),
    orderBy: [asc(schema.outlineNodes.sortOrder)],
  });

  const zip = new JSZip();

  // 1. mimetype 文件必须未压缩且置于首位
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  zip.folder('META-INF')!.file(
    'container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  const oebps = zip.folder('OEBPS')!;

  // 3. 样式表 OEBPS/stylesheet.css
  const css = `
body {
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  line-height: 1.85;
  margin: 4%;
  color: #262626;
}
h1, h2, h3 {
  text-align: center;
  margin-top: 1.5em;
  margin-bottom: 0.8em;
  font-weight: bold;
}
p {
  text-indent: 2em;
  margin-top: 0;
  margin-bottom: 1em;
  text-align: justify;
}
.book-title {
  font-size: 2.2em;
  margin-top: 25%;
}
.book-author {
  font-size: 1.2em;
  color: #666;
  margin-top: 1em;
}
.book-desc {
  font-size: 0.95em;
  color: #555;
  margin-top: 2em;
  padding: 1.5em;
  background-color: #f9f9f9;
  border-radius: 8px;
}
`;
  oebps.file('stylesheet.css', css);

  // 4. 封面与扉页 titlepage.xhtml
  const titlePageHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>${escapeXml(project.name)}</title>
  <link rel="stylesheet" type="text/css" href="stylesheet.css" />
</head>
<body>
  <div style="text-align: center;">
    <h1 class="book-title">${escapeXml(project.name)}</h1>
    <div class="book-author">作者：${escapeXml(author)}</div>
    ${
      project.description
        ? `<div class="book-desc"><p>${escapeXml(project.description)}</p></div>`
        : ''
    }
  </div>
</body>
</html>`;
  oebps.file('titlepage.xhtml', titlePageHtml);

  // 5. 遍历章节并生成 chapter_*.xhtml
  const chapterManifest: Array<{ id: string; href: string; title: string }> = [
    { id: 'titlepage', href: 'titlepage.xhtml', title: '扉页' },
  ];

  let totalWords = 0;
  let chapIndex = 1;

  for (const node of nodes) {
    if (node.level !== 'chapter') continue;
    const blocks = loadBlocks(projectId, node.id);
    let bodyHtml = '';
    let plain = '';
    let chapterWords = 0;

    for (const block of blocks) {
      const rawContent =
        typeof block.content === 'string'
          ? block.content
          : JSON.stringify(block.content);

      plain += ` ${proseText(rawContent)}`;
      if (rawContent.includes('<p>') || rawContent.includes('<h1>') || rawContent.includes('<h2>')) {
        bodyHtml += rawContent;
      } else {
        bodyHtml += `<p>${escapeXml(rawContent.replace(/<[^>]+>/g, ''))}</p>`;
      }
      chapterWords += block.wordCount || 0;
    }

    if (!proseText(plain)) continue;
    totalWords += chapterWords;

    const chapId = `chapter_${chapIndex++}`;
    const chapFileName = `${chapId}.xhtml`;

    const chapHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>${escapeXml(node.title)}</title>
  <link rel="stylesheet" type="text/css" href="stylesheet.css" />
</head>
<body>
  <h2>${escapeXml(node.title)}</h2>
  ${bodyHtml || '<p>（本节暂无正文）</p>'}
</body>
</html>`;

    oebps.file(chapFileName, chapHtml);
    chapterManifest.push({ id: chapId, href: chapFileName, title: node.title });
  }

  // 6. EPUB 3 目录 nav.xhtml
  const navHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head>
  <title>目录</title>
  <link rel="stylesheet" type="text/css" href="stylesheet.css" />
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h2>目录</h2>
    <ol>
      ${chapterManifest
        .map((ch) => `<li><a href="${ch.href}">${escapeXml(ch.title)}</a></li>`)
        .join('\n      ')}
    </ol>
  </nav>
</body>
</html>`;
  oebps.file('nav.xhtml', navHtml);

  // 7. NCX 目录 toc.ncx (用于兼顾老式电子阅读器与 Kindle)
  const bookUuid = uuidv4();
  const ncx = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="urn:uuid:${bookUuid}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${escapeXml(project.name)}</text></docTitle>
  <navMap>
    ${chapterManifest
      .map(
        (ch, i) => `
    <navPoint id="navPoint-${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${escapeXml(ch.title)}</text></navLabel>
      <content src="${ch.href}"/>
    </navPoint>`
      )
      .join('')}
  </navMap>
</ncx>`;
  oebps.file('toc.ncx', ncx);

  // 8. 打包核心索引 OEBPS/content.opf
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">urn:uuid:${bookUuid}</dc:identifier>
    <dc:title>${escapeXml(project.name)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:language>zh-CN</dc:language>
    <dc:date>${new Date().toISOString()}</dc:date>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  </metadata>
  <manifest>
    <item id="style" href="stylesheet.css" media-type="text/css"/>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    ${chapterManifest
      .map(
        (ch) =>
          `<item id="${ch.id}" href="${ch.href}" media-type="application/xhtml+xml"/>`
      )
      .join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${chapterManifest.map((ch) => `<itemref idref="${ch.id}"/>`).join('\n    ')}
  </spine>
</package>`;
  oebps.file('content.opf', opf);

  // 9. 编译并写入磁盘
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });

  writeFileSync(outputPath, buffer);
  return { success: true, totalWords };
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
