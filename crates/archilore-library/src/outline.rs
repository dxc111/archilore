use crate::{
    Library, LibraryError, OutlineDestroyResult, OutlineLoadResult, OutlineNode, OutlineNodeInput,
    OutlineRestoreResult, Result, Success, SuccessCount, TrashedOutlineNode,
};
use archilore_blocks::{
    delete_node_blocks, iso_now, load_blocks, save_blocks, ContentBlock, SaveBlocksResult,
};
use rusqlite::{params, OptionalExtension};
use serde_json::Value;
use std::collections::HashMap;
use uuid::Uuid;

impl Library {
    pub fn load_outline(&self, project_id: &str) -> Result<OutlineLoadResult> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, project_id, parent_id, title, level, sort_order, status, synopsis,
                        synopsis_origin, ending, handoff_note, word_count, location, timeline, tags, notes,
                        deleted_at, created_at, updated_at,
                        pov_character_id, goal, conflict, outcome, target_words
                 FROM outline_nodes
                 WHERE project_id = ?1 AND deleted_at IS NULL
                 ORDER BY sort_order ASC",
            )?;
            let mut flat: Vec<OutlineNode> = stmt
                .query_map([project_id], map_outline_row)?
                .collect::<std::result::Result<Vec<_>, _>>()?;

            for node in &mut flat {
                fill_node_links(conn, node)?;
            }
            let roots = build_tree(flat);
            Ok(OutlineLoadResult {
                roots,
                project_id: project_id.to_string(),
            })
        })
    }

    pub fn create_outline_node(&self, data: OutlineNodeInput) -> Result<OutlineNode> {
        self.transaction(|conn| insert_outline_node(conn, data))
    }

    pub fn create_outline_batch(&self, data: Vec<OutlineNodeInput>) -> Result<Vec<OutlineNode>> {
        self.transaction(|conn| {
            data.into_iter()
                .map(|input| insert_outline_node(conn, input))
                .collect()
        })
    }

    pub fn update_outline_node(&self, data: OutlineNodeInput) -> Result<OutlineNode> {
        let id = data
            .id
            .clone()
            .ok_or_else(|| LibraryError::Message("outline id required".into()))?;
        self.transaction(|conn| {
            let current = get_outline_node(conn, &id)?;
            if let Some(parent) = &data.parent_id {
                validate_parent(conn, &current.project_id, &id, parent.as_deref())?;
            }
            if current.level == "volume"
                && data.level.as_deref().is_some_and(|level| level != "volume")
            {
                conn.execute(
                    "UPDATE outline_nodes SET parent_id = ?1, updated_at = ?2 WHERE parent_id = ?3",
                    params![current.parent_id, iso_now(), id],
                )?;
            }
            update_node_fields(conn, &id, &data)?;
            get_outline_node(conn, &id)
        })
    }

    pub fn trash_outline_node(&self, node_id: &str) -> Result<Success> {
        self.transaction(|conn| {
            let now = iso_now();
            trash_subtree(conn, node_id, &now)?;
            Ok(Success { success: true })
        })
    }

    pub fn delete_outline_node(&self, node_id: &str) -> Result<Success> {
        self.trash_outline_node(node_id)
    }

    pub fn list_trashed_outline(
        &self,
        project_id: Option<&str>,
    ) -> Result<Vec<TrashedOutlineNode>> {
        self.with_conn(|conn| {
            let sql = if project_id.is_some() {
                "SELECT id FROM outline_nodes WHERE deleted_at IS NOT NULL AND project_id = ?1 ORDER BY deleted_at DESC"
            } else {
                "SELECT id FROM outline_nodes WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC"
            };
            let mut stmt = conn.prepare(sql)?;
            let ids: Vec<String> = if let Some(project_id) = project_id {
                stmt.query_map([project_id], |row| row.get(0))?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            } else {
                stmt.query_map([], |row| row.get(0))?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            };
            let mut items = Vec::with_capacity(ids.len());
            for id in ids {
                let node = get_outline_node(conn, &id)?;
                let project_name = project_name(conn, &node.project_id);
                let parent_title = node
                    .parent_id
                    .as_deref()
                    .and_then(|parent_id| parent_title(conn, parent_id));
                items.push(TrashedOutlineNode {
                    node,
                    project_name,
                    parent_title,
                });
            }
            Ok(items)
        })
    }

    pub fn restore_outline_node(&self, node_id: &str) -> Result<OutlineRestoreResult> {
        self.transaction(|conn| {
            let target = get_outline_node(conn, node_id)?;
            let mut ids = collect_descendants(conn, &target.project_id, node_id)?;
            if let Some(parent_id) = target.parent_id.as_deref() {
                if let Ok(parent) = get_outline_node(conn, parent_id) {
                    if parent.deleted_at.is_some() {
                        ids.push(parent.id);
                    }
                }
            }
            let now = iso_now();
            for id in &ids {
                conn.execute(
                    "UPDATE outline_nodes SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
                    params![now, id],
                )?;
            }
            Ok(OutlineRestoreResult {
                success: true,
                restored_count: ids.len(),
            })
        })
    }

    pub fn destroy_outline_node(&self, node_id: &str) -> Result<OutlineDestroyResult> {
        let (project_id, ids) = self.with_conn(|conn| {
            let target = get_outline_node(conn, node_id)?;
            if target.deleted_at.is_none() {
                return Err(LibraryError::Message("请先将章节移入回收站".into()));
            }
            let ids = collect_descendants(conn, &target.project_id, node_id)?;
            Ok((target.project_id, ids))
        })?;
        if ids.is_empty() {
            return Ok(OutlineDestroyResult {
                success: true,
                destroyed_count: 0,
            });
        }
        for id in &ids {
            delete_node_blocks(self.data_root(), &project_id, id)?;
        }
        self.with_conn(|conn| {
            for id in &ids {
                conn.execute("DELETE FROM outline_nodes WHERE id = ?1", [id])?;
            }
            Ok(OutlineDestroyResult {
                success: true,
                destroyed_count: ids.len(),
            })
        })
    }

    pub fn clear_outline_trash(&self, project_id: Option<&str>) -> Result<SuccessCount> {
        let rows = self.with_conn(|conn| {
            let sql = if project_id.is_some() {
                "SELECT id, project_id FROM outline_nodes WHERE deleted_at IS NOT NULL AND project_id = ?1"
            } else {
                "SELECT id, project_id FROM outline_nodes WHERE deleted_at IS NOT NULL"
            };
            let mut stmt = conn.prepare(sql)?;
            let mapped = |row: &rusqlite::Row<'_>| -> rusqlite::Result<(String, String)> {
                Ok((row.get(0)?, row.get(1)?))
            };
            let rows = if let Some(project_id) = project_id {
                stmt.query_map([project_id], mapped)?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            } else {
                stmt.query_map([], mapped)?
                    .collect::<std::result::Result<Vec<_>, _>>()?
            };
            Ok(rows)
        })?;
        for (id, project_id) in &rows {
            delete_node_blocks(self.data_root(), project_id, id)?;
        }
        self.with_conn(|conn| {
            for (id, _) in &rows {
                conn.execute("DELETE FROM outline_nodes WHERE id = ?1", [id])?;
            }
            Ok(SuccessCount {
                success: true,
                count: rows.len(),
            })
        })
    }

    /// Every live node in reading order: depth first, siblings by `sort_order`.
    /// Children are left empty; use `parent_id` for the tree.
    pub fn reading_order(&self, project_id: &str) -> Result<Vec<OutlineNode>> {
        fn walk(nodes: Vec<OutlineNode>, out: &mut Vec<OutlineNode>) {
            for mut node in nodes {
                let children = std::mem::take(&mut node.children);
                out.push(node);
                walk(children, out);
            }
        }
        let mut out = Vec::new();
        walk(self.load_outline(project_id)?.roots, &mut out);
        Ok(out)
    }

    /// The chapter's prose as plain text, notes excluded. Paragraphs are
    /// separated by a blank line, the same text the editor offsets refer to.
    pub fn chapter_prose(&self, project_id: &str, node_id: &str) -> Result<String> {
        Ok(self
            .load_blocks(project_id, node_id)?
            .iter()
            .filter(|b| b.block_type != "note")
            .map(|b| crate::prose_text(&b.content))
            .filter(|text| !text.is_empty())
            .collect::<Vec<_>>()
            .join("\n\n"))
    }

    pub fn load_blocks(&self, project_id: &str, node_id: &str) -> Result<Vec<ContentBlock>> {
        self.require_node(project_id, node_id)?;
        Ok(load_blocks(self.data_root(), project_id, node_id)?)
    }

    pub fn save_blocks(
        &self,
        project_id: &str,
        node_id: &str,
        blocks: Vec<ContentBlock>,
    ) -> Result<SaveBlocksResult> {
        let node = self.require_stored_node(project_id, node_id)?;
        let character_ids: Vec<String> = blocks
            .iter()
            .flat_map(|b| b.mentioned_character_ids.iter().cloned())
            .collect();
        let prose = blocks
            .iter()
            .filter(|b| b.block_type != "note")
            .map(|b| crate::prose_text(&b.content))
            .collect::<Vec<_>>()
            .join("\n");
        let indexed = blocks
            .iter()
            .filter(|b| b.block_type != "note")
            .map(|b| crate::prose_text(&b.content))
            .filter(|text| !text.is_empty())
            .collect::<Vec<_>>()
            .join("\n\n");
        let res = save_blocks(self.data_root(), project_id, node_id, blocks)?;
        if res.success {
            let now = iso_now();
            self.with_conn(|conn| {
                conn.execute(
                    "UPDATE outline_nodes SET word_count = ?1, updated_at = ?2 WHERE id = ?3",
                    params![res.total_word_count, now, node_id],
                )?;
                for id in &character_ids {
                    conn.execute(&format!("INSERT OR IGNORE INTO node_characters (node_id, character_id) SELECT ?1, id FROM characters WHERE id = ?2 AND {}", crate::lore::VISIBLE_TO_PROJECT.replace("?1", "?3")), params![node_id, id, project_id])?;
                }
                Ok(())
            })?;
            if node.deleted_at.is_none() {
                self.index_prose(project_id, node_id, &indexed)?;
            }
            for candidate in crate::txt::extract_candidates(&prose)
                .into_iter()
                .filter(|c| node.deleted_at.is_none() && c["kind"] == "character")
            {
                self.note_mention(&serde_json::json!({"projectId":project_id,"nodeId":node_id,"name":candidate["name"],"note":"这一章里顺手写出的称呼"}))?;
            }
        }
        Ok(res)
    }

    pub fn destroy_outline_node_blocks(&self, project_id: &str, node_id: &str) -> Result<()> {
        delete_node_blocks(self.data_root(), project_id, node_id)?;
        Ok(())
    }

    /// Move a node to a target parent (or root) at `target_index` in one atomic
    /// transaction, re-indexing sibling `sort_order` cleanly.
    pub fn reorder_outline(
        &self,
        project_id: &str,
        node_id: &str,
        target_parent_id: Option<&str>,
        target_index: usize,
    ) -> Result<OutlineLoadResult> {
        self.transaction(|conn| {
            let current = get_outline_node(conn, node_id)?;
            if current.project_id != project_id || current.deleted_at.is_some() {
                return Err(LibraryError::Message("章节不属于当前作品或已删除".into()));
            }
            if current.level == "volume" && target_parent_id.is_some() {
                return Err(LibraryError::Message("分卷不能放进其他目录".into()));
            }
            validate_parent(conn, project_id, node_id, target_parent_id)?;
            let old_parent = current.parent_id.clone();

            let mut target_siblings: Vec<String> = match target_parent_id {
                Some(pid) => {
                    let mut stmt = conn.prepare(
                        "SELECT id FROM outline_nodes
                         WHERE project_id = ?1 AND parent_id = ?2 AND deleted_at IS NULL AND id != ?3
                         ORDER BY sort_order ASC, created_at ASC",
                    )?;
                    let rows = stmt
                        .query_map(params![project_id, pid, node_id], |r| r.get(0))?
                        .collect::<std::result::Result<Vec<_>, _>>()?;
                    rows
                }
                None => {
                    let mut stmt = conn.prepare(
                        "SELECT id FROM outline_nodes
                         WHERE project_id = ?1 AND parent_id IS NULL AND deleted_at IS NULL AND id != ?2
                         ORDER BY sort_order ASC, created_at ASC",
                    )?;
                    let rows = stmt
                        .query_map(params![project_id, node_id], |r| r.get(0))?
                        .collect::<std::result::Result<Vec<_>, _>>()?;
                    rows
                }
            };

            let insert_at = target_index.min(target_siblings.len());
            target_siblings.insert(insert_at, node_id.to_string());
            let now = iso_now();
            conn.execute(
                "UPDATE outline_nodes SET parent_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![target_parent_id, now, node_id],
            )?;
            for (idx, sib_id) in target_siblings.iter().enumerate() {
                conn.execute(
                    "UPDATE outline_nodes SET sort_order = ?1, updated_at = ?2 WHERE id = ?3",
                    params![idx as i64, now, sib_id],
                )?;
            }

            if old_parent.as_deref() != target_parent_id {
                let old_siblings: Vec<String> = match old_parent.as_deref() {
                    Some(pid) => {
                        let mut stmt = conn.prepare(
                            "SELECT id FROM outline_nodes
                             WHERE project_id = ?1 AND parent_id = ?2 AND deleted_at IS NULL
                             ORDER BY sort_order ASC, created_at ASC",
                        )?;
                        let rows = stmt
                            .query_map(params![project_id, pid], |r| r.get(0))?
                            .collect::<std::result::Result<Vec<_>, _>>()?;
                        rows
                    }
                    None => {
                        let mut stmt = conn.prepare(
                            "SELECT id FROM outline_nodes
                             WHERE project_id = ?1 AND parent_id IS NULL AND deleted_at IS NULL
                             ORDER BY sort_order ASC, created_at ASC",
                        )?;
                        let rows = stmt
                            .query_map([project_id], |r| r.get(0))?
                            .collect::<std::result::Result<Vec<_>, _>>()?;
                        rows
                    }
                };
                for (idx, sib_id) in old_siblings.iter().enumerate() {
                    conn.execute(
                        "UPDATE outline_nodes SET sort_order = ?1 WHERE id = ?2",
                        params![idx as i64, sib_id],
                    )?;
                }
            }
            Ok(())
        })?;
        self.load_outline(project_id)
    }
}

fn build_tree(flat: Vec<OutlineNode>) -> Vec<OutlineNode> {
    let mut by_id: HashMap<String, OutlineNode> = HashMap::new();
    let order: Vec<String> = flat.iter().map(|n| n.id.clone()).collect();
    for n in flat {
        by_id.insert(n.id.clone(), n);
    }

    let mut root_ids = Vec::new();
    let mut child_map: HashMap<String, Vec<String>> = HashMap::new();

    for id in &order {
        let parent_id = by_id.get(id).and_then(|n| n.parent_id.clone());
        match parent_id {
            Some(pid) if by_id.contains_key(&pid) => {
                child_map.entry(pid).or_default().push(id.clone());
            }
            _ => root_ids.push(id.clone()),
        }
    }

    fn attach(
        id: &str,
        by_id: &HashMap<String, OutlineNode>,
        child_map: &HashMap<String, Vec<String>>,
    ) -> OutlineNode {
        let mut node = by_id.get(id).cloned().expect("node");
        let children = child_map.get(id).cloned().unwrap_or_default();
        node.child_ids = children.clone();
        node.children = children
            .iter()
            .map(|cid| attach(cid, by_id, child_map))
            .collect();
        node
    }

    root_ids
        .iter()
        .map(|id| attach(id, &by_id, &child_map))
        .collect()
}

fn collect_descendants(
    conn: &rusqlite::Connection,
    project_id: &str,
    root_id: &str,
) -> Result<Vec<String>> {
    let nodes: Vec<(String, Option<String>)> = conn
        .prepare("SELECT id, parent_id FROM outline_nodes WHERE project_id = ?1")
        .and_then(|mut stmt| {
            stmt.query_map([project_id], |row| Ok((row.get(0)?, row.get(1)?)))?
                .collect()
        })?;
    let mut ids = Vec::new();
    fn walk(pid: &str, nodes: &[(String, Option<String>)], ids: &mut Vec<String>) {
        ids.push(pid.to_string());
        for (id, parent_id) in nodes {
            if parent_id.as_deref() == Some(pid) {
                walk(id, nodes, ids);
            }
        }
    }
    walk(root_id, &nodes, &mut ids);
    Ok(ids)
}

fn project_name(conn: &rusqlite::Connection, project_id: &str) -> String {
    conn.query_row(
        "SELECT name FROM projects WHERE id = ?1",
        [project_id],
        |row| row.get(0),
    )
    .unwrap_or_else(|_| "未知作品".into())
}

fn parent_title(conn: &rusqlite::Connection, parent_id: &str) -> Option<String> {
    conn.query_row(
        "SELECT title FROM outline_nodes WHERE id = ?1",
        [parent_id],
        |row| row.get(0),
    )
    .ok()
}

fn trash_subtree(conn: &rusqlite::Connection, node_id: &str, now: &str) -> Result<()> {
    let children: Vec<String> = {
        let mut stmt = conn
            .prepare("SELECT id FROM outline_nodes WHERE parent_id = ?1 AND deleted_at IS NULL")?;
        let rows = stmt
            .query_map([node_id], |r| r.get(0))?
            .collect::<std::result::Result<Vec<_>, _>>()?;
        rows
    };
    for child in children {
        trash_subtree(conn, &child, now)?;
    }
    conn.execute(
        "UPDATE outline_nodes SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![now, node_id],
    )?;
    Ok(())
}

fn map_outline_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<OutlineNode> {
    let tags_raw: String = row.get(14)?;
    let tags: Vec<Value> = serde_json::from_str(&tags_raw).unwrap_or_default();
    Ok(OutlineNode {
        id: row.get(0)?,
        project_id: row.get(1)?,
        parent_id: row.get(2)?,
        title: row.get(3)?,
        level: row.get(4)?,
        order: row.get(5)?,
        status: row.get(6)?,
        synopsis: row.get(7)?,
        synopsis_origin: row.get(8)?,
        ending: row.get(9)?,
        handoff_note: row.get(10)?,
        content_block_ids: Vec::new(),
        word_count: row.get(11)?,
        character_ids: Vec::new(),
        location: row.get::<_, Option<String>>(12)?.unwrap_or_default(),
        timeline: row.get::<_, Option<String>>(13)?.unwrap_or_default(),
        foreshadowing: Vec::new(),
        tags,
        notes: row.get(15)?,
        deleted_at: row.get(16)?,
        created_at: row.get(17)?,
        updated_at: row.get(18)?,
        pov_character_id: row.get(19)?,
        goal: row.get(20)?,
        conflict: row.get(21)?,
        outcome: row.get(22)?,
        target_words: row.get(23)?,
        child_ids: Vec::new(),
        children: Vec::new(),
    })
}

fn get_outline_node(conn: &rusqlite::Connection, id: &str) -> Result<OutlineNode> {
    let mut node = conn
        .query_row(
            "SELECT id, project_id, parent_id, title, level, sort_order, status, synopsis,
                synopsis_origin, ending, handoff_note, word_count, location, timeline, tags, notes,
                deleted_at, created_at, updated_at,
                pov_character_id, goal, conflict, outcome, target_words
         FROM outline_nodes WHERE id = ?1",
            [id],
            map_outline_row,
        )
        .optional()?
        .ok_or_else(|| LibraryError::Message(format!("outline node not found: {id}")))?;
    fill_node_links(conn, &mut node)?;
    Ok(node)
}

impl Library {
    pub fn require_stored_node(&self, project_id: &str, node_id: &str) -> Result<OutlineNode> {
        self.with_conn(|conn| {
            let node = get_outline_node(conn, node_id)?;
            if node.project_id != project_id {
                return Err(LibraryError::Message("章节不属于当前作品".into()));
            }
            Ok(node)
        })
    }

    pub fn require_node(&self, project_id: &str, node_id: &str) -> Result<OutlineNode> {
        let node = self.require_stored_node(project_id, node_id)?;
        if node.deleted_at.is_some() {
            return Err(LibraryError::Message("章节已移入回收站".into()));
        }
        Ok(node)
    }
}

fn validate_parent(
    conn: &rusqlite::Connection,
    project_id: &str,
    id: &str,
    parent: Option<&str>,
) -> Result<()> {
    let mut cursor = parent.map(str::to_string);
    let mut seen = std::collections::HashSet::new();
    while let Some(parent) = cursor {
        if parent == id || !seen.insert(parent.clone()) {
            return Err(LibraryError::Message("章节不能移入自身或子章节".into()));
        }
        let node = get_outline_node(conn, &parent)?;
        if node.project_id != project_id || node.deleted_at.is_some() {
            return Err(LibraryError::Message("目标目录不属于当前作品".into()));
        }
        cursor = node.parent_id;
    }
    Ok(())
}

fn update_node_fields(
    conn: &rusqlite::Connection,
    id: &str,
    data: &OutlineNodeInput,
) -> Result<()> {
    for (column, value) in [
        ("title", &data.title),
        ("ending", &data.ending),
        ("handoff_note", &data.handoff_note),
        ("status", &data.status),
        ("location", &data.location),
        ("level", &data.level),
        ("notes", &data.notes),
        ("timeline", &data.timeline),
        ("goal", &data.goal),
        ("conflict", &data.conflict),
        ("outcome", &data.outcome),
    ] {
        if let Some(value) = value {
            conn.execute(
                &format!("UPDATE outline_nodes SET {column} = ?1, updated_at = ?2 WHERE id = ?3"),
                params![value, iso_now(), id],
            )?;
        }
    }
    if let Some(synopsis) = &data.synopsis {
        let origin = crate::plan::normalize_origin(data.synopsis_origin.as_deref());
        conn.execute(
            "UPDATE outline_nodes SET synopsis = ?1, synopsis_origin = ?2, updated_at = ?3 WHERE id = ?4",
            params![synopsis, origin, iso_now(), id],
        )?;
    } else if let Some(origin) = &data.synopsis_origin {
        let origin = crate::plan::normalize_origin(Some(origin));
        conn.execute(
            "UPDATE outline_nodes SET synopsis_origin = ?1, updated_at = ?2 WHERE id = ?3",
            params![origin, iso_now(), id],
        )?;
    }
    if let Some(parent) = &data.parent_id {
        conn.execute(
            "UPDATE outline_nodes SET parent_id = ?1 WHERE id = ?2",
            params![parent, id],
        )?;
    }
    if let Some(order) = data.order {
        conn.execute(
            "UPDATE outline_nodes SET sort_order = ?1 WHERE id = ?2",
            params![order, id],
        )?;
    }
    if let Some(words) = data.target_words {
        conn.execute(
            "UPDATE outline_nodes SET target_words = ?1 WHERE id = ?2",
            params![words.max(0), id],
        )?;
    }
    if let Some(pov) = &data.pov_character_id {
        if let Some(person) = pov {
            let project: String = conn.query_row(
                "SELECT project_id FROM outline_nodes WHERE id = ?1",
                [id],
                |r| r.get(0),
            )?;
            let visible = conn
                .query_row(
                    &format!(
                        "SELECT 1 FROM characters WHERE id = ?2 AND {}",
                        crate::lore::VISIBLE_TO_PROJECT
                    ),
                    params![project, person],
                    |_| Ok(()),
                )
                .optional()?
                .is_some();
            if !visible {
                return Err(LibraryError::Message("视角人物不属于当前作品".into()));
            }
        }
        conn.execute(
            "UPDATE outline_nodes SET pov_character_id = ?1 WHERE id = ?2",
            params![pov, id],
        )?;
    }
    if let Some(tags) = &data.tags {
        conn.execute(
            "UPDATE outline_nodes SET tags = ?1 WHERE id = ?2",
            params![serde_json::to_string(tags)?, id],
        )?;
    }
    if let Some(ids) = &data.character_ids {
        conn.execute("DELETE FROM node_characters WHERE node_id = ?1", [id])?;
        for person in ids {
            let count = conn.execute("INSERT OR IGNORE INTO node_characters (node_id, character_id) SELECT ?1, c.id FROM characters c JOIN outline_nodes n ON n.id = ?1 JOIN projects p ON p.id = n.project_id WHERE c.id = ?2 AND (c.project_id = p.id OR (c.scope = 'series' AND p.series_id IS NOT NULL AND c.project_id IN (SELECT o.id FROM projects o WHERE o.series_id = p.series_id)))", params![id, person])?;
            if count == 0 {
                return Err(LibraryError::Message("人物不属于当前作品或重复关联".into()));
            }
        }
    }
    Ok(())
}

fn fill_node_links(conn: &rusqlite::Connection, node: &mut OutlineNode) -> Result<()> {
    node.character_ids = conn
        .prepare("SELECT character_id FROM node_characters WHERE node_id = ?1")?
        .query_map([&node.id], |r| r.get(0))?
        .collect::<std::result::Result<Vec<_>, _>>()?;
    node.foreshadowing = crate::lore::foreshadowing_rows(conn, &node.project_id, Some(&node.id))?;
    Ok(())
}

fn insert_outline_node(conn: &rusqlite::Connection, data: OutlineNodeInput) -> Result<OutlineNode> {
    let project_id = data
        .project_id
        .clone()
        .ok_or_else(|| LibraryError::Message("projectId required".into()))?;
    let id = data
        .id
        .clone()
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let parent_id = data.parent_id.clone().flatten();
    let title = data.title.clone().unwrap_or_else(|| "新章节".into());
    let level = data.level.clone().unwrap_or_else(|| {
        if parent_id.is_some() {
            "chapter".into()
        } else {
            "volume".into()
        }
    });
    let order = if let Some(o) = data.order {
        o
    } else {
        let max: i64 = match &parent_id {
            Some(pid) => conn.query_row(
                "SELECT COALESCE(MAX(sort_order), -1) FROM outline_nodes
                         WHERE project_id = ?1 AND parent_id = ?2 AND deleted_at IS NULL",
                params![project_id, pid],
                |r| r.get(0),
            )?,
            None => conn.query_row(
                "SELECT COALESCE(MAX(sort_order), -1) FROM outline_nodes
                         WHERE project_id = ?1 AND parent_id IS NULL AND deleted_at IS NULL",
                params![project_id],
                |r| r.get(0),
            )?,
        };
        max + 1
    };
    validate_parent(conn, &project_id, &id, parent_id.as_deref())?;
    let now = iso_now();
    conn.execute(
        "INSERT INTO outline_nodes
                 (id, project_id, parent_id, title, level, sort_order, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7)",
        params![id, project_id, parent_id, title, level, order, now],
    )?;
    update_node_fields(conn, &id, &data)?;
    get_outline_node(conn, &id)
}
