use crate::{
    parse_settings, Axiom, Library, Project, ProjectInput, ProjectOpenResult, Result, Success,
    SuccessCount,
};
use archilore_blocks::{delete_project_blocks, iso_now};
use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

impl Library {
    /// Every book on the shelf, newest first. Grouping by series is the caller's job.
    pub fn list_projects(&self) -> Result<Vec<Project>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, series_id, name, description, premise, premise_origin, template, settings, deleted_at, created_at, updated_at
                 FROM projects WHERE deleted_at IS NULL ORDER BY updated_at DESC",
            )?;
            let rows = stmt
                .query_map([], map_project)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    /// Books of one series, including the asking book.
    pub fn series_projects(&self, series_id: &str) -> Result<Vec<Project>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, series_id, name, description, premise, premise_origin, template, settings, deleted_at, created_at, updated_at
                 FROM projects WHERE deleted_at IS NULL AND series_id = ?1 ORDER BY created_at ASC",
            )?;
            let rows = stmt
                .query_map([series_id], map_project)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn create_project(&self, data: ProjectInput) -> Result<Project> {
        self.with_conn(|conn| {
            let id = data.id.unwrap_or_else(|| Uuid::new_v4().to_string());
            let series_id = data.series_id.filter(|id| !id.trim().is_empty());
            if let Some(series) = series_id.as_deref() {
                crate::series::get_series(conn, series)?;
            }
            let name = data.name.unwrap_or_else(|| "未命名作品".into());
            let description = data.description.unwrap_or_default();
            let premise = data.premise.unwrap_or_default();
            let premise_origin = crate::plan::normalize_origin(data.premise_origin.as_deref());
            let template = data.template.unwrap_or_else(|| "novel".into());
            let settings =
                serde_json::to_string(&data.settings.unwrap_or_else(|| serde_json::json!({})))?;
            let now = iso_now();
            conn.execute(
                "INSERT INTO projects (id, series_id, name, description, premise, premise_origin, template, settings, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)",
                params![id, series_id, name, description, premise, premise_origin, template, settings, now],
            )?;
            get_project(conn, &id)
        })
    }

    pub fn open_project(&self, project_id: &str) -> Result<Option<ProjectOpenResult>> {
        self.with_conn(|conn| {
            let project = match get_project_optional(conn, project_id)? {
                Some(p) if p.deleted_at.is_none() => p,
                _ => return Ok(None),
            };
            let mut stmt = conn.prepare(&format!(
                "SELECT id, project_id, scope, title, content, category, enabled, sort_order, created_at, context_mode
                 FROM axioms
                 WHERE {}
                 ORDER BY CASE WHEN scope = 'series' THEN 0 ELSE 1 END, sort_order ASC",
                crate::lore::VISIBLE_TO_PROJECT
            ))?;
            let axioms = stmt
                .query_map(params![project_id], |row| {
                    Ok(Axiom {
                        id: row.get(0)?,
                        project_id: row.get(1)?,
                        scope: row.get(2)?,
                        title: row.get(3)?,
                        content: row.get(4)?,
                        category: row.get(5)?,
                        enabled: row.get::<_, i64>(6)? != 0,
                        sort_order: row.get(7)?,
                        created_at: row.get(8)?,
                        context_mode: row.get(9)?,
                    })
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(Some(ProjectOpenResult { project, axioms }))
        })
    }

    pub fn save_project(&self, data: ProjectInput) -> Result<Project> {
        let id = data
            .id
            .clone()
            .ok_or_else(|| crate::LibraryError::Message("project id required".into()))?;
        self.with_conn(|conn| {
            let now = iso_now();
            if let Some(name) = &data.name {
                conn.execute(
                    "UPDATE projects SET name = ?1, updated_at = ?2 WHERE id = ?3",
                    params![name, now, id],
                )?;
            }
            if let Some(description) = &data.description {
                conn.execute(
                    "UPDATE projects SET description = ?1, updated_at = ?2 WHERE id = ?3",
                    params![description, now, id],
                )?;
            }
            if let Some(premise) = &data.premise {
                let origin = crate::plan::normalize_origin(data.premise_origin.as_deref());
                conn.execute(
                    "UPDATE projects SET premise = ?1, premise_origin = ?2, updated_at = ?3 WHERE id = ?4",
                    params![premise, origin, now, id],
                )?;
            } else if let Some(origin) = &data.premise_origin {
                let origin = crate::plan::normalize_origin(Some(origin));
                conn.execute(
                    "UPDATE projects SET premise_origin = ?1, updated_at = ?2 WHERE id = ?3",
                    params![origin, now, id],
                )?;
            }
            if let Some(template) = &data.template {
                conn.execute(
                    "UPDATE projects SET template = ?1, updated_at = ?2 WHERE id = ?3",
                    params![template, now, id],
                )?;
            }
            if let Some(settings) = &data.settings {
                let raw = serde_json::to_string(settings)?;
                conn.execute(
                    "UPDATE projects SET settings = ?1, updated_at = ?2 WHERE id = ?3",
                    params![raw, now, id],
                )?;
            }
            get_project(conn, &id)
        })
    }

    pub fn trash_project(&self, project_id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            let now = iso_now();
            conn.execute(
                "UPDATE projects SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
                params![now, project_id],
            )?;
            Ok(Success { success: true })
        })
    }

    pub fn trash_list(&self) -> Result<Vec<Project>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, series_id, name, description, premise, premise_origin, template, settings, deleted_at, created_at, updated_at
                 FROM projects WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC",
            )?;
            let rows = stmt
                .query_map([], map_project)?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn restore_project(&self, project_id: &str) -> Result<Success> {
        self.with_conn(|conn| {
            let now = iso_now();
            conn.execute(
                "UPDATE projects SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
                params![now, project_id],
            )?;
            Ok(Success { success: true })
        })
    }

    pub fn destroy_project(&self, project_id: &str) -> Result<Success> {
        delete_project_blocks(self.data_root(), project_id)?;
        self.with_conn(|conn| {
            conn.execute("DELETE FROM projects WHERE id = ?1", [project_id])?;
            Ok(Success { success: true })
        })
    }

    pub fn clear_trash(&self) -> Result<SuccessCount> {
        let trashed = self.trash_list()?;
        for p in &trashed {
            delete_project_blocks(self.data_root(), &p.id)?;
        }
        self.with_conn(|conn| {
            let count = conn.execute("DELETE FROM projects WHERE deleted_at IS NOT NULL", [])?;
            Ok(SuccessCount {
                success: true,
                count,
            })
        })
    }
}

fn map_project(row: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        series_id: row.get(1)?,
        name: row.get(2)?,
        description: row.get(3)?,
        premise: row.get(4)?,
        premise_origin: row.get(5)?,
        template: row.get(6)?,
        settings: parse_settings(&row.get::<_, String>(7)?),
        deleted_at: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

pub(crate) fn get_project(conn: &rusqlite::Connection, id: &str) -> Result<Project> {
    get_project_optional(conn, id)?
        .ok_or_else(|| crate::LibraryError::Message(format!("project not found: {id}")))
}

fn get_project_optional(conn: &rusqlite::Connection, id: &str) -> Result<Option<Project>> {
    conn.query_row(
        "SELECT id, series_id, name, description, premise, premise_origin, template, settings, deleted_at, created_at, updated_at
         FROM projects WHERE id = ?1",
        [id],
        map_project,
    )
    .optional()
    .map_err(Into::into)
}
