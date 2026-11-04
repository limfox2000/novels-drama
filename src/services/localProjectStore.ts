/** 本地项目书架：文件夹是唯一真源，IndexedDB 只存句柄与索引。 */
import {
  bindProjectDir,
  ensureDirPermission,
  fileExistsInDir,
  forgetProjectDir,
  fsSupported,
  getProjectDir,
  IDB_STORES,
  idbDeleteValue,
  idbGetAllValues,
  idbPutValue,
  pickProjectDir,
  PROJECT_FOLDER_LAYOUT,
  readFileFromDir,
  readJsonFromDir,
  readTextFromDir,
  removeEntryFromDir,
  requireDirPermission,
  saveFileToDir,
  type ProjectDirHandle,
} from '@/services/localImageStore';
import type {
  CastingReport,
  DramaProject,
  KeyframeRole,
  ScreenplayData,
  ScreenplayRunStatus,
  ShootData,
  SourceMeta,
  StoryboardData,
  StoryboardShot,
} from '@/services/dramaApi';
import { KEYFRAME_ROLES } from '@/services/dramaApi';

export type LocalStoreErrorCode =
  | 'unsupported'
  | 'permission'
  | 'not-found'
  | 'invalid-project'
  | 'indexeddb'
  | 'io'
  | 'source-mismatch';

export class LocalStoreError extends Error {
  code: LocalStoreErrorCode;

  constructor(code: LocalStoreErrorCode, message: string) {
    super(message);
    this.name = 'LocalStoreError';
    this.code = code;
  }
}

export interface LocalProjectIndex extends DramaProject {
  folderName: string;
  hasReport: boolean;
  hasScreenplay: boolean;
  folderAvailable?: boolean;
  permission?: 'granted' | 'prompt' | 'denied' | 'unknown';
}

export interface LocalProjectSnapshot {
  project: DramaProject;
  text: string;
  chapters: Array<{
    id: string;
    index: number;
    title: string;
    start: number;
    end: number;
    charCount: number;
    preview: string;
  }>;
  report: CastingReport | null;
  screenplay: ScreenplayData | null;
}

export interface FolderInspection {
  kind: 'empty' | 'project' | 'invalid';
  project?: DramaProject;
  error?: string;
}

const PROJECT_PREFIX = 'project:';

export function requireFsa(): void {
  if (!fsSupported()) {
    throw new LocalStoreError(
      'unsupported',
      '当前浏览器不支持本地文件夹访问。请使用 Chrome 或 Edge 打开本项目，项目文件只会保存在你选择的本地文件夹。',
    );
  }
}

export function normalizeSourceText(raw: string): string {
  return raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/﻿/g, '').trim();
}

export async function hashText(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function newProjectId(): string {
  return `proj-${randomHex(12)}`;
}

export function newJobId(): string {
  return `job-${randomHex(12)}`;
}

function randomHex(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(Math.ceil(length / 2)));
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, length);
}

export async function pickLocalProjectFolder(): Promise<ProjectDirHandle> {
  requireFsa();
  return pickProjectDir();
}

export async function getLocalProjectHandle(projectId: string): Promise<ProjectDirHandle | null> {
  return getProjectDir(projectId);
}

export async function getLocalFolderPermission(
  handle: ProjectDirHandle,
): Promise<'granted' | 'prompt' | 'denied' | 'unknown'> {
  if (!handle.queryPermission) return 'granted';
  try {
    return await handle.queryPermission({ mode: 'readwrite' });
  } catch {
    return 'unknown';
  }
}

/** 在用户点击手势中申请权限。 */
export async function requestLocalFolderPermission(handle: ProjectDirHandle): Promise<boolean> {
  return ensureDirPermission(handle, true);
}

function normalizeProject(raw: unknown): DramaProject {
  if (!raw || typeof raw !== 'object') {
    throw new LocalStoreError('invalid-project', 'project.json 不是有效的项目对象');
  }
  const source = raw as Partial<DramaProject>;
  if (!source.id || typeof source.id !== 'string') {
    throw new LocalStoreError('invalid-project', 'project.json 缺少项目 id');
  }
  const now = Date.now();
  return {
    ...source,
    id: source.id,
    title: typeof source.title === 'string' && source.title.trim() ? source.title : '未命名改编',
    imageStyle: typeof source.imageStyle === 'string' ? source.imageStyle : '',
    overallSetting: typeof source.overallSetting === 'string' ? source.overallSetting : '',
    createdAt: Number(source.createdAt) || now,
    updatedAt: Number(source.updatedAt) || now,
    revision: Number(source.revision) || 1,
    source: source.source ?? null,
    analysis: source.analysis ?? { status: 'none' },
    screenplay: source.screenplay ?? { status: 'none' },
  };
}

function toIndex(
  project: DramaProject,
  handle: ProjectDirHandle,
  extras: { hasReport?: boolean; hasScreenplay?: boolean; permission?: LocalProjectIndex['permission'] } = {},
): LocalProjectIndex {
  return {
    ...project,
    folderName: handle.name,
    hasReport: extras.hasReport ?? false,
    hasScreenplay: extras.hasScreenplay ?? false,
    folderAvailable: true,
    permission: extras.permission ?? 'unknown',
  };
}

export async function listLocalProjects(): Promise<LocalProjectIndex[]> {
  try {
    const rows = await idbGetAllValues<LocalProjectIndex>(IDB_STORES.projects);
    return rows
      .filter((row) => row && typeof row.id === 'string')
      .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  } catch {
    return [];
  }
}

export async function upsertLocalProject(
  project: DramaProject,
  handle: ProjectDirHandle,
  extras: { hasReport?: boolean; hasScreenplay?: boolean; permission?: LocalProjectIndex['permission'] } = {},
): Promise<LocalProjectIndex> {
  const previous = await idbGetValueSafe<LocalProjectIndex>(project.id);
  const record = toIndex(project, handle, {
    hasReport: extras.hasReport ?? previous?.hasReport ?? false,
    hasScreenplay: extras.hasScreenplay ?? previous?.hasScreenplay ?? false,
    permission: extras.permission ?? previous?.permission ?? 'unknown',
  });
  try {
    await bindProjectDir(project.id, handle);
    await idbPutValue(IDB_STORES.projects, record);
  } catch (error) {
    throw new LocalStoreError(
      'indexeddb',
      `本地项目索引写入失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return record;
}

async function idbGetValueSafe<T>(key: string): Promise<T | null> {
  try {
    const rows = await idbGetAllValues<T>(IDB_STORES.projects);
    return rows.find((row) => (row as { id?: string }).id === key) ?? null;
  } catch {
    return null;
  }
}

/** 从书架移除：只删索引与句柄，用户文件夹内容原样保留。 */
export async function removeLocalProjectFromShelf(projectId: string): Promise<void> {
  await forgetProjectDir(projectId);
  try {
    await idbDeleteValue(IDB_STORES.projects, projectId);
  } catch {
    /* 索引不存在也算成功 */
  }
}

export async function inspectFolder(handle: ProjectDirHandle): Promise<FolderInspection> {
  await requireDirPermissionForInspect(handle);
  let raw: unknown;
  try {
    raw = await readJsonFromDir<unknown>(handle, PROJECT_FOLDER_LAYOUT.meta());
  } catch (error) {
    return { kind: 'invalid', error: error instanceof Error ? error.message : '无法读取 project.json' };
  }
  if (raw === null) return { kind: 'empty' };
  try {
    return { kind: 'project', project: normalizeProject(raw) };
  } catch (error) {
    return { kind: 'invalid', error: error instanceof Error ? error.message : 'project.json 无效' };
  }
}

async function requireDirPermissionForInspect(handle: ProjectDirHandle): Promise<void> {
  const permission = await getLocalFolderPermission(handle);
  if (permission === 'granted') return;
  throw new LocalStoreError('permission', `请先授权访问文件夹「${handle.name}」`);
}

/** 打开已有文件夹：校验 project.json，绑定并重建书架索引。 */
export async function openLocalFolder(handle: ProjectDirHandle): Promise<LocalProjectIndex | null> {
  requireFsa();
  await requireDirPermission(handle);
  const inspected = await inspectFolder(handle);
  if (inspected.kind === 'empty') return null;
  if (inspected.kind === 'invalid' || !inspected.project) {
    throw new LocalStoreError('invalid-project', inspected.error ?? '该文件夹不是有效的 novels-drama 项目');
  }
  const project = inspected.project;
  const [hasReport, hasScreenplay] = await Promise.all([
    fileExistsInDir(handle, PROJECT_FOLDER_LAYOUT.report()),
    fileExistsInDir(handle, PROJECT_FOLDER_LAYOUT.screenplay()),
  ]);
  return upsertLocalProject(project, handle, {
    hasReport,
    hasScreenplay,
    permission: 'granted',
  });
}

export async function readLocalProjectMeta(projectId: string): Promise<DramaProject> {
  const handle = await requireHandle(projectId);
  const raw = await readJsonFromDir<unknown>(handle, PROJECT_FOLDER_LAYOUT.meta());
  if (raw === null) throw new LocalStoreError('invalid-project', '文件夹里没有 project.json');
  return normalizeProject(raw);
}

export async function readLocalProjectSnapshot(projectId: string): Promise<{
  handle: ProjectDirHandle;
  snapshot: LocalProjectSnapshot;
}> {
  const handle = await getLocalProjectHandle(projectId);
  if (!handle) throw new LocalStoreError('not-found', '本地项目文件夹未绑定，请重新打开文件夹');
  const permission = await getLocalFolderPermission(handle);
  if (permission !== 'granted') {
    throw new LocalStoreError('permission', `需要重新授权文件夹「${handle.name}」`);
  }
  let project: DramaProject;
  try {
    const raw = await readJsonFromDir<unknown>(handle, PROJECT_FOLDER_LAYOUT.meta());
    if (raw === null) throw new LocalStoreError('invalid-project', '文件夹里没有 project.json');
    project = normalizeProject(raw);
  } catch (error) {
    if (error instanceof LocalStoreError) throw error;
    throw new LocalStoreError('io', error instanceof Error ? error.message : '读取 project.json 失败');
  }
  const text = (await readTextFromDir(handle, PROJECT_FOLDER_LAYOUT.source())) ?? '';
  const chapters =
    (await readJsonFromDir<LocalProjectSnapshot['chapters']>(handle, PROJECT_FOLDER_LAYOUT.chapters())) ?? [];
  let report: CastingReport | null = null;
  let screenplay: ScreenplayData | null = null;
  if (project.source?.hash) {
    const loadedReport = await readJsonFromDir<CastingReport>(handle, PROJECT_FOLDER_LAYOUT.report());
    if (loadedReport && (!loadedReport.sourceHash || loadedReport.sourceHash === project.source.hash)) {
      report = loadedReport;
    }
    const loadedScreenplay = await readJsonFromDir<ScreenplayData>(handle, PROJECT_FOLDER_LAYOUT.screenplay());
    if (loadedScreenplay && (!loadedScreenplay.sourceHash || loadedScreenplay.sourceHash === project.source.hash)) {
      screenplay = loadedScreenplay;
    }
  }
  return { handle, snapshot: { project, text, chapters, report, screenplay } };
}

export async function writeLocalProjectMeta(project: DramaProject): Promise<void> {
  const handle = await requireHandle(project.id);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.meta(), JSON.stringify(project));
  await refreshIndex(project, handle);
}

export async function writeLocalSource(
  projectId: string,
  text: string,
  chapters: LocalProjectSnapshot['chapters'],
): Promise<void> {
  const handle = await requireHandle(projectId);
  // 先写章节索引，再写正文；project.json 最后写入，作为一次导入的提交标记。
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.chapters(), JSON.stringify(chapters));
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.source(), text);
}

export async function saveLocalReport(projectId: string, report: CastingReport): Promise<void> {
  const handle = await requireHandle(projectId);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.report(), JSON.stringify(report));
  await markIndexFlags(projectId, { hasReport: true });
}

export async function saveLocalScreenplay(projectId: string, screenplay: ScreenplayData): Promise<void> {
  const handle = await requireHandle(projectId);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.screenplay(), JSON.stringify(screenplay));
  await markIndexFlags(projectId, { hasScreenplay: true });
}

/** 读取当前剧本文件（不读全文），用于单场重写时合并最新批准状态。 */
export async function readLocalScreenplay(projectId: string): Promise<ScreenplayData | null> {
  const handle = await requireHandle(projectId);
  return readJsonFromDir<ScreenplayData>(handle, PROJECT_FOLDER_LAYOUT.screenplay());
}

export async function saveLocalStoryboard(projectId: string, storyboard: StoryboardData): Promise<void> {
  const handle = await requireHandle(projectId);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.storyboard(), JSON.stringify(storyboard));
}

/** 读取已生成的分镜，用于逐场续跑时跳过与合并。 */
export async function readLocalStoryboard(projectId: string): Promise<StoryboardData | null> {
  const handle = await requireHandle(projectId);
  const data = await readJsonFromDir<StoryboardData>(handle, PROJECT_FOLDER_LAYOUT.storyboard());
  return data ? normalizeStoryboardShots(data) : null;
}

/**
 * 老分镜（storyboard-v1 之前）没有关键帧计划：按「一帧」补上。
 * 直接当三帧要求，会逼用户为每条老镜头补两张用不上的图。
 */
function normalizeStoryboardShots(data: StoryboardData): StoryboardData {
  let changed = false;
  const shots: StoryboardShot[] = (data.shots ?? []).map((shot) => {
    if (shot.keyframeRoles?.length) return shot;
    changed = true;
    return {
      ...shot,
      keyframeCount: 1,
      keyframeRoles: ['first'] as KeyframeRole[],
      keyframeReason: shot.keyframeReason || '旧分镜没有关键帧计划，按一帧处理',
    };
  });
  return changed ? { ...data, shots } : data;
}

export async function saveLocalCharacterImage(projectId: string, characterId: string, blob: Blob): Promise<void> {
  const handle = await requireHandle(projectId);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.characterImage(characterId), blob);
}

export async function saveLocalSceneImage(projectId: string, sceneId: string, blob: Blob): Promise<void> {
  const handle = await requireHandle(projectId);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.sceneImage(sceneId), blob);
}

/** 读人物设定图；没有返回 null（关键帧拿它当人物参考）。 */
export async function readLocalCharacterImage(
  projectId: string,
  characterId: string,
): Promise<Blob | null> {
  const handle = await requireHandle(projectId);
  return readFileFromDir(handle, PROJECT_FOLDER_LAYOUT.characterImage(characterId));
}

/** 读场景空镜；没有返回 null（关键帧拿它定屋子、材质和光）。 */
export async function readLocalSceneImage(projectId: string, sceneId: string): Promise<Blob | null> {
  const handle = await requireHandle(projectId);
  return readFileFromDir(handle, PROJECT_FOLDER_LAYOUT.sceneImage(sceneId));
}

/** 只判断人物设定图在不在（不读几百 KB 的图）：关键帧要不要放行全看这个。 */
export async function localCharacterImageExists(
  projectId: string,
  characterId: string,
): Promise<boolean> {
  const handle = await getLocalProjectHandle(projectId);
  if (!handle || !(await ensureDirPermission(handle))) return false;
  return fileExistsInDir(handle, PROJECT_FOLDER_LAYOUT.characterImage(characterId));
}

/** 只判断场景空镜在不在。 */
export async function localSceneImageExists(projectId: string, sceneId: string): Promise<boolean> {
  const handle = await getLocalProjectHandle(projectId);
  if (!handle || !(await ensureDirPermission(handle))) return false;
  return fileExistsInDir(handle, PROJECT_FOLDER_LAYOUT.sceneImage(sceneId));
}

/** 关键帧：一镜的每一帧分别落盘，重跑单帧不会动到其他帧。 */
export async function saveLocalKeyframe(
  projectId: string,
  shotId: string,
  role: string,
  blob: Blob,
): Promise<void> {
  const handle = await requireHandle(projectId);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.keyframe(shotId, role), blob);
}

/** 读某一帧关键帧；没有就返回 null（供装配视频任务时取参考帧）。 */
export async function readLocalKeyframe(
  projectId: string,
  shotId: string,
  role: string,
): Promise<Blob | null> {
  const handle = await requireHandle(projectId);
  return readFileFromDir(handle, PROJECT_FOLDER_LAYOUT.keyframe(shotId, role));
}

export async function saveLocalShoot(projectId: string, shoot: ShootData): Promise<void> {
  const handle = await requireHandle(projectId);
  await saveFileToDir(handle, PROJECT_FOLDER_LAYOUT.shoot(), JSON.stringify(shoot));
}

/** 读取逐镜拍摄记录；没有时返回 null（首次进入拍摄阶段）。 */
export async function readLocalShoot(projectId: string): Promise<ShootData | null> {
  const handle = await requireHandle(projectId);
  return readJsonFromDir<ShootData>(handle, PROJECT_FOLDER_LAYOUT.shoot());
}

/** 本地已有的关键帧角色清单：只判存在，不读内容，用于界面显示「哪几帧已生成」。 */
export async function listLocalKeyframeRoles(projectId: string, shotId: string): Promise<string[]> {
  const handle = await requireHandle(projectId);
  const roles: string[] = [];
  for (const role of KEYFRAME_ROLES) {
    if (await fileExistsInDir(handle, PROJECT_FOLDER_LAYOUT.keyframe(shotId, role))) roles.push(role);
  }
  return roles;
}

/** 替换原文前清除旧派生产物（报告、剧本、人物图片）。 */
export async function clearLocalDerived(projectId: string): Promise<void> {
  const handle = await requireHandle(projectId);
  await removeEntryFromDir(handle, PROJECT_FOLDER_LAYOUT.analysisDir());
  await removeEntryFromDir(handle, PROJECT_FOLDER_LAYOUT.screenplayDir());
  // 分镜、关键帧与拍摄记录都从剧本派生：换原文后旧产物必须一起清掉。
  await removeEntryFromDir(handle, PROJECT_FOLDER_LAYOUT.storyboardDir());
  await removeEntryFromDir(handle, PROJECT_FOLDER_LAYOUT.shootDir());
  await removeEntryFromDir(handle, PROJECT_FOLDER_LAYOUT.imagesDir());
  await markIndexFlags(projectId, { hasReport: false, hasScreenplay: false });
}

export async function requireHandle(projectId: string): Promise<ProjectDirHandle> {
  const handle = await getLocalProjectHandle(projectId);
  if (!handle) throw new LocalStoreError('not-found', '本地项目文件夹未绑定，请重新打开文件夹');
  await requireDirPermission(handle);
  return handle;
}

export async function refreshIndex(
  project: DramaProject,
  handle?: ProjectDirHandle | null,
): Promise<LocalProjectIndex | null> {
  const target = handle ?? (await getLocalProjectHandle(project.id));
  if (!target) return null;
  const permission = await getLocalFolderPermission(target);
  const [hasReport, hasScreenplay] = await Promise.all([
    fileExistsInDir(target, PROJECT_FOLDER_LAYOUT.report()),
    fileExistsInDir(target, PROJECT_FOLDER_LAYOUT.screenplay()),
  ]);
  const record = toIndex(project, target, { hasReport, hasScreenplay, permission });
  try {
    await idbPutValue(IDB_STORES.projects, record);
  } catch {
    return record;
  }
  return record;
}

export async function markIndexFlags(
  projectId: string,
  flags: { hasReport?: boolean; hasScreenplay?: boolean },
): Promise<void> {
  const rows = await idbGetAllValues<LocalProjectIndex>(IDB_STORES.projects);
  const record = rows.find((row) => row.id === projectId);
  if (!record) return;
  try {
    await idbPutValue(IDB_STORES.projects, { ...record, ...flags });
  } catch {
    /* 索引只是加速；文件夹仍是真源 */
  }
}

/** 单场重写结果合并：只替换目标场，保留其他场的批准状态。 */
export function mergeRegeneratedScene(
  current: ScreenplayData,
  incoming: ScreenplayData,
  sceneId: string,
): ScreenplayData {
  const replacement = incoming.scenes.find((scene) => scene.id === sceneId);
  if (!replacement) return current;
  const scenes = current.scenes.map((scene) => (scene.id === sceneId ? replacement : scene));
  const approvedScenes = scenes.filter((scene) => scene.status === 'approved').length;
  return {
    ...incoming,
    scenes,
    stats: { ...incoming.stats, approvedScenes },
    updatedAt: Date.now(),
  };
}

export function indexFromSnapshot(
  snapshot: LocalProjectSnapshot,
  handle: ProjectDirHandle,
  permission: LocalProjectIndex['permission'] = 'granted',
): LocalProjectIndex {
  return toIndex(snapshot.project, handle, {
    hasReport: Boolean(snapshot.report),
    hasScreenplay: Boolean(snapshot.screenplay),
    permission,
  });
}

export function emptySourceMeta(title: string, text: string, chapters: number, hash: string): SourceMeta {
  return {
    title,
    hash,
    charCount: text.replace(/\s/g, '').length,
    chapterCount: chapters,
    importedAt: Date.now(),
    sizeBytes: new TextEncoder().encode(text).length,
  };
}

export type { ScreenplayRunStatus };
export { PROJECT_PREFIX };
