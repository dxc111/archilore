// ============================================================================
// Archilore — 资源缓存与多模态资产管理器
// 管理立绘图片、音频和导出缓存
// ============================================================================

import { app } from 'electron';
import { join } from 'path';
import { existsSync, mkdirSync, writeFileSync, readdirSync } from 'fs';

export type AssetType = 'portraits' | 'audio' | 'covers' | 'exports';

export function getProjectAssetDir(projectId: string, type: AssetType): string {
  const userDataPath = app.getPath('userData');
  const dir = join(userDataPath, 'projects', projectId, 'assets', type);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/**
 * 保存二进制资产到项目目录
 */
export function saveProjectAsset(
  projectId: string,
  type: AssetType,
  filename: string,
  data: Buffer | Uint8Array
): string {
  const dir = getProjectAssetDir(projectId, type);
  const targetPath = join(dir, filename);
  writeFileSync(targetPath, data);
  return targetPath;
}

/**
 * 获取资产绝对路径
 */
export function getProjectAssetPath(
  projectId: string,
  type: AssetType,
  filename: string
): string | null {
  const targetPath = join(getProjectAssetDir(projectId, type), filename);
  return existsSync(targetPath) ? targetPath : null;
}

/**
 * 列出项目指定分类下的全部资产文件名
 */
export function listProjectAssets(projectId: string, type: AssetType): string[] {
  const dir = getProjectAssetDir(projectId, type);
  return readdirSync(dir);
}
