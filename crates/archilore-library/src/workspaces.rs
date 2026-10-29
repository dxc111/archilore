use crate::{parse_settings, Library, LibraryError, Result, Success, Workspace, WorkspaceInput};
use archilore_blocks::iso_now;
use rusqlite::params;
use uuid::Uuid;

impl Library {
    pub fn list_workspaces(&self) -> Result<Vec<Workspace>> {
        self.with_conn(|conn| {
            let mut stmt = conn.prepare(
                "SELECT id, name, description, color, icon, is_default, vault_path, settings, created_at, updated_at
                 FROM workspaces
                 ORDER BY is_default DESC, created_at ASC",
            )?;
            let rows = stmt
                .query_map([], |row| {
                    Ok(Workspace {
                        id: row.get(0)?,
                        name: row.get(1)?,
                        description: row.get(2)?,
                        color: row.get(3)?,
                        icon: row.get(4)?,
                        is_default: row.get::<_, i64>(5)? != 0,
                        vault_path: row.get(6)?,
                        settings: parse_settings(&row.get::<_, String>(7)?),
                        created_at: row.get(8)?,
                        updated_at: row.get(9)?,
                    })
                })?
                .collect::<std::result::Result<Vec<_>, _>>()?;
            Ok(rows)
        })
    }

    pub fn create_workspace(&self, data: WorkspaceInput) -> Result<Workspace> {
        self.with_conn(|conn| {
            let id = data.id.unwrap_or_else(|| Uuid::new_v4().to_string());
            let name = data.name.unwrap_or_else(|| "全新 IP 宇宙".into());
            let description = data.description.unwrap_or_default();
            let color = data.color.unwrap_or_else(|| "#0ea5e9".into());
            let icon = data.icon.unwrap_or_else(|| "Sparkles".into());
            let settings =
                serde_json::to_string(&data.settings.unwrap_or_else(|| serde_json::json!({})))?;
            let now = iso_now();
            conn.execute(
                "INSERT INTO workspaces (id, name, description, color, icon, is_default, vault_path, settings, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 0, '', ?6, ?7, ?7)",
                params![id, name, description, color, icon, settings, now],
            )?;
            get_workspace(conn, &id)
        })
    }

    pub fn update_workspace(&self, data: WorkspaceInput) -> Result<Workspace> {
        let id = data
            .id
            .clone()
            .ok_or_else(|| LibraryError::Message("workspace id required".into()))?;
        self.with_conn(|conn| {
            let now = iso_now();
            if let Some(name) = &data.name {
                conn.execute(
                    "UPDATE workspaces SET name = ?1, updated_at = ?2 WHERE id = ?3",
                    params![name, now, id],
                )?;
            }
            if let Some(description) = &data.description {
                conn.execute(
                    "UPDATE workspaces SET description = ?1, updated_at = ?2 WHERE id = ?3",
                    params![description, now, id],
                )?;
            }
            if let Some(color) = &data.color {
                conn.execute(
                    "UPDATE workspaces SET color = ?1, updated_at = ?2 WHERE id = ?3",
                    params![color, now, id],
                )?;
            }
            if let Some(icon) = &data.icon {
                conn.execute(
                    "UPDATE workspaces SET icon = ?1, updated_at = ?2 WHERE id = ?3",
                    params![icon, now, id],
                )?;
            }
            if let Some(vault_path) = &data.vault_path {
                conn.execute(
                    "UPDATE workspaces SET vault_path = ?1, updated_at = ?2 WHERE id = ?3",
                    params![vault_path, now, id],
                )?;
            }
            if let Some(settings) = &data.settings {
                let raw = serde_json::to_string(settings)?;
                conn.execute(
                    "UPDATE workspaces SET settings = ?1, updated_at = ?2 WHERE id = ?3",
                    params![raw, now, id],
                )?;
            }
            get_workspace(conn, &id)
        })
    }

    pub fn delete_workspace(&self, id: &str) -> Result<Success> {
        if id == "default" {
            return Err(LibraryError::Message("默认主创世宇宙不可删除".into()));
        }
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE projects SET workspace_id = 'default' WHERE workspace_id = ?1",
                [id],
            )?;
            conn.execute("DELETE FROM workspaces WHERE id = ?1", [id])?;
            Ok(Success { success: true })
        })
    }
}

fn get_workspace(conn: &rusqlite::Connection, id: &str) -> Result<Workspace> {
    conn.query_row(
        "SELECT id, name, description, color, icon, is_default, vault_path, settings, created_at, updated_at
         FROM workspaces WHERE id = ?1",
        [id],
        |row| {
            Ok(Workspace {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                color: row.get(3)?,
                icon: row.get(4)?,
                is_default: row.get::<_, i64>(5)? != 0,
                vault_path: row.get(6)?,
                settings: parse_settings(&row.get::<_, String>(7)?),
                created_at: row.get(8)?,
                updated_at: row.get(9)?,
            })
        },
    )
    .map_err(Into::into)
}
