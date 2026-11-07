//! Series: an optional group of books that share lore and writing style.
//! A book with no series stands alone; nothing is shared with it.

use crate::{parse_settings, Library, LibraryError, Project, Result, Series, SeriesInput, Success};
use archilore_blocks::iso_now;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

const SERIES_SQL: &str =
    "SELECT id, name, description, color, settings, created_at, updated_at FROM series";

impl Library {
    pub fn list_series(&self) -> Result<Vec<Series>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(&format!("{SERIES_SQL} ORDER BY created_at ASC"))?;
            let rows = stmt
                .query_map([], map_series)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    /// Create a series. Books listed in `project_ids` move into it in the same step,
    /// so "start a series from this book" never leaves an empty series behind.
    pub fn create_series(&self, data: SeriesInput, project_ids: &[String]) -> Result<Series> {
        let name = data.name.as_deref().map(str::trim).unwrap_or_default();
        if name.is_empty() {
            return Err(LibraryError::Message("系列需要一个名字".into()));
        }
        let name = name.to_string();
        self.transaction(|conn| {
            let id = data.id.clone().unwrap_or_else(|| Uuid::new_v4().to_string());
            let settings =
                serde_json::to_string(&data.settings.clone().unwrap_or_else(|| serde_json::json!({})))?;
            let now = iso_now();
            conn.execute(
                "INSERT INTO series (id, name, description, color, settings, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
                params![
                    id,
                    name,
                    data.description.clone().unwrap_or_default(),
                    data.color.clone().unwrap_or_default(),
                    settings,
                    now
                ],
            )?;
            for project_id in project_ids {
                move_project(conn, project_id, Some(&id))?;
            }
            get_series(conn, &id)
        })
    }

    pub fn update_series(&self, data: SeriesInput) -> Result<Series> {
        let id = data
            .id
            .clone()
            .ok_or_else(|| LibraryError::Message("series id required".into()))?;
        self.with_conn(|conn| {
            let now = iso_now();
            if let Some(name) = data.name.as_deref().map(str::trim) {
                if name.is_empty() {
                    return Err(LibraryError::Message("系列需要一个名字".into()));
                }
                conn.execute(
                    "UPDATE series SET name = ?1, updated_at = ?2 WHERE id = ?3",
                    params![name, now, id],
                )?;
            }
            if let Some(description) = &data.description {
                conn.execute(
                    "UPDATE series SET description = ?1, updated_at = ?2 WHERE id = ?3",
                    params![description, now, id],
                )?;
            }
            if let Some(color) = &data.color {
                conn.execute(
                    "UPDATE series SET color = ?1, updated_at = ?2 WHERE id = ?3",
                    params![color, now, id],
                )?;
            }
            if let Some(settings) = &data.settings {
                let raw = serde_json::to_string(settings)?;
                conn.execute(
                    "UPDATE series SET settings = ?1, updated_at = ?2 WHERE id = ?3",
                    params![raw, now, id],
                )?;
            }
            get_series(conn, &id)
        })
    }

    /// Dissolve a series. Its books become standalone and each keeps a copy of
    /// the series style; shared lore stays with the book that created it.
    pub fn delete_series(&self, id: &str) -> Result<Success> {
        self.transaction(|conn| {
            let members: Vec<String> = {
                let mut stmt = conn.prepare("SELECT id FROM projects WHERE series_id = ?1")?;
                let rows = stmt
                    .query_map([id], |row| row.get(0))?
                    .collect::<std::result::Result<Vec<_>, _>>()?;
                rows
            };
            for project_id in &members {
                move_project(conn, project_id, None)?;
            }
            conn.execute("DELETE FROM series WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }

    /// Put a book into a series, or take it out with `None`.
    pub fn set_project_series(&self, project_id: &str, series_id: Option<&str>) -> Result<Project> {
        self.transaction(|conn| {
            move_project(conn, project_id, series_id)?;
            crate::projects::get_project(conn, project_id)
        })
    }
}

/// Moving a book changes what it can see:
/// - leaving a series copies the series style onto the book (its own point of
///   view wins), and the lore it shared becomes its own again;
/// - joining a series switches the book to the series style; its point of
///   view stays with the book.
fn move_project(conn: &Connection, project_id: &str, series_id: Option<&str>) -> Result<()> {
    let current: Option<Option<String>> = conn
        .query_row(
            "SELECT series_id FROM projects WHERE id = ?1",
            [project_id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(current) = current else {
        return Err(LibraryError::Message("作品未找到".into()));
    };
    if current.as_deref() == series_id {
        return Ok(());
    }
    if let Some(target) = series_id {
        let exists: bool = conn.query_row(
            "SELECT EXISTS(SELECT 1 FROM series WHERE id = ?1)",
            [target],
            |row| row.get(0),
        )?;
        if !exists {
            return Err(LibraryError::Message("系列不存在".into()));
        }
    }
    if let Some(old) = current.as_deref() {
        if series_id.is_none() {
            let series_style: Option<String> = conn
                .query_row(
                    "SELECT json_extract(settings, '$.writingStyle') FROM series
                     WHERE id = ?1 AND json_valid(settings) AND json_type(settings, '$.writingStyle') = 'object'",
                    [old],
                    |row| row.get(0),
                )
                .optional()?
                .flatten();
            let project = crate::projects::get_project(conn, project_id)?;
            let mut settings = project.settings;
            let own_pov = settings
                .pointer("/writingStyle/pov")
                .cloned()
                .filter(|pov| !pov.is_null());
            let mut style = series_style
                .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
                .unwrap_or_else(|| serde_json::json!({}));
            if let (Some(pov), Some(obj)) = (own_pov, style.as_object_mut()) {
                obj.insert("pov".into(), pov);
            }
            if !settings.is_object() {
                settings = serde_json::json!({});
            }
            if let Some(obj) = settings.as_object_mut() {
                obj.insert("writingStyle".into(), style);
            }
            conn.execute(
                "UPDATE projects SET settings = ?1 WHERE id = ?2",
                params![serde_json::to_string(&settings)?, project_id],
            )?;
        }
        for table in ["axioms", "characters", "locations"] {
            conn.execute(
                &format!("UPDATE {table} SET scope = 'project' WHERE project_id = ?1 AND scope = 'series'"),
                [project_id],
            )?;
        }
    }
    conn.execute(
        "UPDATE projects SET series_id = ?1, updated_at = ?2 WHERE id = ?3",
        params![series_id, iso_now(), project_id],
    )?;
    Ok(())
}

fn map_series(row: &rusqlite::Row<'_>) -> rusqlite::Result<Series> {
    Ok(Series {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        color: row.get(3)?,
        settings: parse_settings(&row.get::<_, String>(4)?),
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

pub(crate) fn get_series(conn: &Connection, id: &str) -> Result<Series> {
    conn.query_row(&format!("{SERIES_SQL} WHERE id = ?1"), [id], map_series)
        .optional()?
        .ok_or_else(|| LibraryError::Message("系列不存在".into()))
}
