//! Confirmed chapter export: EPUB 3 and plain text.

use crate::{Library, LibraryError, OutlineNode, Result};
use serde_json::{json, Value};
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

pub fn export_manuscript(
    library: &Library,
    project_id: &str,
    format: &str,
    output_path: &str,
    author: &str,
) -> Result<Value> {
    let opened = library
        .open_project(project_id)?
        .ok_or_else(|| LibraryError::Message("作品未找到".into()))?;
    let tree = library.load_outline(project_id)?;
    let mut chapters = Vec::new();
    collect_chapters(&tree.roots, &mut chapters);
    let mut pages = Vec::new();
    let mut total_words = 0i64;
    for chapter in chapters {
        let blocks = library.load_blocks(project_id, &chapter.id)?;
        let prose = blocks
            .iter()
            .filter(|block| block.block_type != "note")
            .map(|block| prose_text(&block.content))
            .filter(|text| !text.trim().is_empty())
            .collect::<Vec<_>>()
            .join("\n\n");
        if prose.is_empty() {
            continue;
        }
        total_words += archilore_blocks::count_words(&prose);
        let body = if format == "epub" {
            blocks
                .iter()
                .filter(|b| b.block_type != "note" && !prose_text(&b.content).trim().is_empty())
                .map(|b| epub_body(&b.content))
                .collect::<Vec<_>>()
                .join("\n")
        } else {
            prose
        };
        pages.push((chapter.title, body));
    }
    let path = Path::new(output_path);
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent)?;
        }
    }
    match format {
        "txt" => write_txt(path, &opened.project.name, author, &pages)?,
        "epub" => write_epub(
            path,
            &opened.project.id,
            &opened.project.name,
            &opened.project.description,
            author,
            &pages,
        )?,
        _ => return Err(LibraryError::Message("不支持的导出格式".into())),
    }
    Ok(json!({
        "success": true,
        "outputPath": output_path,
        "totalWords": total_words,
    }))
}

/// Every node that can carry prose (chapters, sections, scenes), in
/// reading order. Volumes and parts only group them.
fn collect_chapters(nodes: &[OutlineNode], out: &mut Vec<OutlineNode>) {
    for node in nodes {
        if !matches!(node.level.as_str(), "volume" | "part") {
            out.push(node.clone());
        }
        collect_chapters(&node.children, out);
    }
}

pub use archilore_blocks::prose_text;

fn write_txt(path: &Path, title: &str, author: &str, pages: &[(String, String)]) -> Result<()> {
    let mut file = File::create(path)?;
    writeln!(file, "{title}")?;
    writeln!(file, "作者：{author}")?;
    writeln!(file)?;
    for (chapter_title, prose) in pages {
        writeln!(file, "{chapter_title}")?;
        writeln!(file)?;
        writeln!(file, "{prose}")?;
        writeln!(file)?;
    }
    Ok(())
}

fn write_epub(
    path: &Path,
    project_id: &str,
    title: &str,
    description: &str,
    author: &str,
    pages: &[(String, String)],
) -> Result<()> {
    let file = File::create(path)?;
    let mut zip = ZipWriter::new(file);
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    zip.start_file("mimetype", stored)
        .map_err(|err| LibraryError::Message(err.to_string()))?;
    zip.write_all(b"application/epub+zip")?;
    let deflated = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let mut write = |name: &str, body: &str| -> Result<()> {
        zip.start_file(name, deflated)
            .map_err(|err| LibraryError::Message(err.to_string()))?;
        zip.write_all(body.as_bytes())?;
        Ok(())
    };
    write(
        "META-INF/container.xml",
        r#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
"#,
    )?;
    write(
        "OEBPS/stylesheet.css",
        "body { font-family: serif; line-height: 1.7; } h1 { text-align: center; } p { text-indent: 2em; }",
    )?;
    let desc = if description.trim().is_empty() {
        String::new()
    } else {
        format!(
            "<div class=\"book-desc\"><p>{}</p></div>",
            xml_escape(description)
        )
    };
    write(
        "OEBPS/titlepage.xhtml",
        &format!(
            r#"<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="zh-CN">
<head><title>{title}</title><link rel="stylesheet" type="text/css" href="stylesheet.css"/></head>
<body><h1>{title}</h1><p>作者：{author}</p>{desc}</body></html>"#,
            title = xml_escape(title),
            author = xml_escape(author),
        ),
    )?;
    let mut manifest = String::from(
        r#"<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="stylesheet.css" media-type="text/css"/>
<item id="titlepage" href="titlepage.xhtml" media-type="application/xhtml+xml"/>
"#,
    );
    let mut spine = String::from("<itemref idref=\"titlepage\"/>\n");
    let mut nav_items = String::from("<li><a href=\"titlepage.xhtml\">扉页</a></li>\n");
    for (index, (chapter_title, body)) in pages.iter().enumerate() {
        let href = format!("chapter_{index}.xhtml");
        let id = format!("c{index}");
        write(
            &format!("OEBPS/{href}"),
            &format!(
                r#"<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="zh-CN">
<head><title>{title}</title><link rel="stylesheet" type="text/css" href="stylesheet.css"/></head>
<body><h1>{title}</h1>{body}</body></html>"#,
                title = xml_escape(chapter_title),
            ),
        )?;
        manifest.push_str(&format!(
            "<item id=\"{id}\" href=\"{href}\" media-type=\"application/xhtml+xml\"/>\n"
        ));
        spine.push_str(&format!("<itemref idref=\"{id}\"/>\n"));
        nav_items.push_str(&format!(
            "<li><a href=\"{href}\">{}</a></li>\n",
            xml_escape(chapter_title)
        ));
    }
    write(
        "OEBPS/nav.xhtml",
        &format!(
            r#"<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN">
<head><title>目录</title></head>
<body><nav epub:type="toc"><ol>{nav_items}</ol></nav></body></html>"#
        ),
    )?;
    write(
        "OEBPS/content.opf",
        &format!(
            r#"<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:{project_id}</dc:identifier>
    <dc:title>{title}</dc:title>
    <dc:creator>{author}</dc:creator>
    <dc:language>zh-CN</dc:language>
    <meta property="dcterms:modified">{modified}</meta>
  </metadata>
  <manifest>
    {manifest}
  </manifest>
  <spine>
    {spine}
  </spine>
</package>"#,
            title = xml_escape(title),
            author = xml_escape(author),
            project_id = xml_escape(project_id),
            modified = time::OffsetDateTime::now_utc()
                .replace_nanosecond(0)
                .expect("valid time")
                .format(&time::format_description::well_known::Rfc3339)
                .map_err(|e| LibraryError::Message(e.to_string()))?,
        ),
    )?;
    zip.finish()
        .map_err(|err| LibraryError::Message(err.to_string()))?;
    Ok(())
}

fn xml_escape(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn epub_body(content: &Value) -> String {
    if let Some(raw) = content.as_str() {
        let unsafe_elements =
            regex::Regex::new(r"(?is)<(?:script|style)\b[^>]*>.*?</(?:script|style)\s*>")
                .expect("valid pattern");
        let safe = unsafe_elements.replace_all(raw, "");
        let tags = regex::Regex::new(r"(?is)</?([a-z][a-z0-9]*)\b[^>]*>").expect("valid pattern");
        let mut output = String::new();
        let mut stack: Vec<String> = Vec::new();
        let mut end = 0;
        for tag in tags.captures_iter(&safe) {
            let matched = tag.get(0).expect("tag");
            output.push_str(&xml_escape(&archilore_blocks::decode_html_entities(
                &safe[end..matched.start()],
            )));
            end = matched.end();
            let name = tag[1].to_lowercase();
            let name = match name.as_str() {
                "b" => "strong",
                "i" => "em",
                "div" => "p",
                other => other,
            };
            if name == "br" || name == "hr" {
                output.push_str(&format!("<{name}/>"));
                continue;
            }
            if ![
                "p",
                "h1",
                "h2",
                "h3",
                "h4",
                "h5",
                "h6",
                "strong",
                "em",
                "u",
                "s",
                "blockquote",
                "ul",
                "ol",
                "li",
                "pre",
                "code",
            ]
            .contains(&name)
            {
                continue;
            }
            if matched.as_str().starts_with("</") {
                if let Some(index) = stack.iter().rposition(|t| t == name) {
                    for closing in stack.drain(index..).rev() {
                        output.push_str(&format!("</{closing}>"));
                    }
                }
            } else {
                output.push_str(&format!("<{name}>"));
                stack.push(name.to_string());
            }
        }
        output.push_str(&xml_escape(&archilore_blocks::decode_html_entities(
            &safe[end..],
        )));
        for name in stack.into_iter().rev() {
            output.push_str(&format!("</{name}>"));
        }
        if !tags.is_match(&safe) {
            return output
                .split("\n\n")
                .filter(|p| !p.trim().is_empty())
                .map(|p| format!("<p>{}</p>", p.replace('\n', "<br/>")))
                .collect::<Vec<_>>()
                .join("\n");
        }
        return output;
    }
    let children = content["content"]
        .as_array()
        .map(|items| items.iter().map(epub_body).collect::<String>())
        .unwrap_or_default();
    let kind = content["type"].as_str().unwrap_or("");
    let tag = match kind {
        "paragraph" => "p",
        "blockquote" => "blockquote",
        "bulletList" => "ul",
        "orderedList" => "ol",
        "listItem" => "li",
        "codeBlock" => "pre",
        "heading" => match content["attrs"]["level"].as_u64().unwrap_or(2) {
            1 => "h1",
            2 => "h2",
            3 => "h3",
            4 => "h4",
            5 => "h5",
            _ => "h6",
        },
        _ => "",
    };
    if !tag.is_empty() {
        return format!("<{tag}>{children}</{tag}>");
    }
    if kind == "hardBreak" {
        return "<br/>".into();
    }
    if kind == "horizontalRule" {
        return "<hr/>".into();
    }
    if kind == "text" {
        let mut text = xml_escape(content["text"].as_str().unwrap_or(""));
        for mark in content["marks"].as_array().into_iter().flatten() {
            let tag = match mark["type"].as_str().unwrap_or("") {
                "bold" => "strong",
                "italic" => "em",
                "underline" => "u",
                "strike" => "s",
                "code" => "code",
                _ => continue,
            };
            text = format!("<{tag}>{text}</{tag}>");
        }
        return text;
    }
    if kind == "mention" {
        return xml_escape(content["attrs"]["label"].as_str().unwrap_or(""));
    }
    children
}
