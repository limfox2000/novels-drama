/** 项目本地存储：File System Access API + IndexedDB 索引。
 *
 *  本地项目文件夹是唯一真源；IndexedDB 只保存文件夹句柄与书架索引，
 *  不保存原文、报告或剧本内容。服务器仅在任务运行期间使用临时目录。 */

const DB_NAME = 'novels-drama-fs';
const DB_VERSION = 2;
const HANDLES = 'handles';
const PROJECTS = 'projects';

export type ProjectDirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

const dbPromiseRef: { current: Promise<IDBDatabase> | null } = { current: null };

function openDb(): Promise<IDBDatabase> {
  if (dbPromiseRef.current) return dbPromiseRef.current;
  dbPromiseRef.current = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(HANDLES)) db.createObjectStore(HANDLES);
      if (!db.objectStoreNames.contains(PROJECTS)) {
        const store = db.createObjectStore(PROJECTS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    request.onblocked = () => {
      dbPromiseRef.current = null;
      reject(new Error('本地索引正在被其他标签页占用，请关闭旧标签页后重试'));
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromiseRef.current = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromiseRef.current = null;
      reject(request.error ?? new Error('IndexedDB 打开失败'));
    };
  });
  return dbPromiseRef.current;
}

export async function idbGetValue<T>(store: string, key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 读取失败'));
  });
}

export async function idbPutValue(store: string, value: unknown, key?: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    if (key === undefined) tx.objectStore(store).put(value);
    else tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 写入失败'));
  });
}

export async function idbDeleteValue(store: string, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 删除失败'));
  });
}

export async function idbGetAllValues<T>(store: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).getAll();
    request.onsuccess = () => resolve((request.result as T[]) ?? []);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 读取失败'));
  });
}

export const IDB_STORES = { handles: HANDLES, projects: PROJECTS } as const;

/** 浏览器是否支持直接写本地文件夹（Chrome / Edge 支持）。 */
export function fsSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

/** 取项目绑定的本地文件夹句柄；未绑定返回 null。 */
export async function getProjectDir(projectId: string): Promise<ProjectDirHandle | null> {
  if (!fsSupported()) return null;
  try {
    return await idbGetValue<ProjectDirHandle>(HANDLES, `project:${projectId}`);
  } catch {
    return null;
  }
}

/** 解除项目与本地文件夹的绑定（不删除用户文件夹内容）。 */
export async function forgetProjectDir(projectId: string): Promise<void> {
  try {
    await idbDeleteValue(HANDLES, `project:${projectId}`);
  } catch {
    /* ignore */
  }
}

/** 弹出系统文件夹选择器（必须在用户点击手势内调用），返回句柄（由调用方绑定到项目）。 */
export async function pickProjectDir(): Promise<ProjectDirHandle> {
  const picker = (window as Window & {
    showDirectoryPicker?: (options?: { id?: string; mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;
  if (!picker) throw new Error('当前浏览器不支持选择本地文件夹，请使用 Chrome 或 Edge');
  return (await picker({ id: 'novels-drama-project', mode: 'readwrite' })) as ProjectDirHandle;
}

export async function bindProjectDir(projectId: string, handle: ProjectDirHandle): Promise<void> {
  await idbPutValue(HANDLES, handle, `project:${projectId}`);
}

/** 检查句柄权限；request=true 时向用户申请（同样需要用户手势）。 */
export async function ensureDirPermission(handle: ProjectDirHandle, request = false): Promise<boolean> {
  if (!handle.queryPermission) return true;
  const state = await handle.queryPermission({ mode: 'readwrite' });
  if (state === 'granted') return true;
  if (!request || !handle.requestPermission) return false;
  return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
}

/** 严格权限检查：没有权限就直接报错，避免静默丢失写入。 */
export async function requireDirPermission(handle: ProjectDirHandle): Promise<void> {
  if (await ensureDirPermission(handle)) return;
  throw new Error('本地项目文件夹权限已失效，请重新授权后重试');
}

/** 项目文件夹内的统一目录布局。 */
export const PROJECT_FOLDER_LAYOUT = {
  meta: (): string[] => ['project.json'],
  source: (): string[] => ['canon', 'source.txt'],
  chapters: (): string[] => ['canon', 'chapters.json'],
  analysisDir: (): string[] => ['analysis'],
  report: (): string[] => ['analysis', 'report.json'],
  screenplayDir: (): string[] => ['screenplay'],
  screenplay: (): string[] => ['screenplay', 'screenplay.json'],
  storyboardDir: (): string[] => ['storyboard'],
  storyboard: (): string[] => ['storyboard', 'storyboard.json'],
  /** 关键帧：一镜 1–3 帧，文件名带镜头与角色，便于人工在资源管理器里认。 */
  keyframeFramesDir: (): string[] => ['storyboard', 'frames'],
  keyframe: (shotId: string, role: string): string[] => ['storyboard', 'frames', `${shotId}-${role}.png`],
  shootDir: (): string[] => ['shoot'],
  /** 逐镜拍摄记录：视频契约定下来之后，这里再加视频文件路径。 */
  shoot: (): string[] => ['shoot', 'takes.json'],
  imagesDir: (): string[] => ['images'],
  characterImage: (characterId: string): string[] => ['images', `${characterId}.png`],
  /** 场景空镜与人物图分开存放，避免 scene-001 与人物 id 撞名。 */
  sceneImage: (sceneId: string): string[] => ['images', 'scenes', `${sceneId}.png`],
};

async function getDirHandle(root: ProjectDirHandle, segments: string[], create: boolean) {
  let current = root;
  for (const segment of segments) {
    current = (await current.getDirectoryHandle(segment, { create })) as unknown as ProjectDirHandle;
  }
  return current;
}

/** 在项目文件夹内写文件（segments 为相对路径，自动创建子目录，同名覆盖）。 */
export async function saveFileToDir(
  handle: ProjectDirHandle,
  segments: string[],
  content: Blob | string,
): Promise<void> {
  const dirSegments = segments.slice(0, -1);
  const fileName = segments[segments.length - 1];
  const dir = await getDirHandle(handle, dirSegments, true);
  const fileHandle = await dir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(typeof content === 'string' ? new Blob([content], { type: 'text/plain' }) : content);
  } finally {
    await writable.close();
  }
}

/** 从项目文件夹读文件；不存在返回 null。 */
export async function readFileFromDir(
  handle: ProjectDirHandle,
  segments: string[],
): Promise<Blob | null> {
  try {
    const dirSegments = segments.slice(0, -1);
    const fileName = segments[segments.length - 1];
    const dir = await getDirHandle(handle, dirSegments, false);
    const fileHandle = await dir.getFileHandle(fileName);
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}

/** 读文本；不存在返回 null，其他读取错误向上抛出。 */
export async function readTextFromDir(
  handle: ProjectDirHandle,
  segments: string[],
): Promise<string | null> {
  let dir: ProjectDirHandle;
  try {
    dir = await getDirHandle(handle, segments.slice(0, -1), false);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return null;
    throw error;
  }
  try {
    const fileHandle = await dir.getFileHandle(segments[segments.length - 1]);
    return await (await fileHandle.getFile()).text();
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return null;
    throw error;
  }
}

export async function readJsonFromDir<T>(
  handle: ProjectDirHandle,
  segments: string[],
): Promise<T | null> {
  const text = await readTextFromDir(handle, segments);
  if (text === null) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`本地文件损坏：${segments.join('/')}`);
  }
}

export async function fileExistsInDir(
  handle: ProjectDirHandle,
  segments: string[],
): Promise<boolean> {
  return (await readFileFromDir(handle, segments)) !== null;
}

export async function dirExists(handle: ProjectDirHandle, segments: string[]): Promise<boolean> {
  try {
    await getDirHandle(handle, segments, false);
    return true;
  } catch {
    return false;
  }
}

/** 删除文件夹内的文件或目录；不存在视为成功。 */
export async function removeEntryFromDir(
  handle: ProjectDirHandle,
  segments: string[],
  recursive = true,
): Promise<void> {
  if (segments.length === 0) return;
  let dir: ProjectDirHandle;
  try {
    dir = await getDirHandle(handle, segments.slice(0, -1), false);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return;
    throw error;
  }
  try {
    await dir.removeEntry(segments[segments.length - 1], { recursive });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return;
    throw error;
  }
}

/** 尽力写：句柄存在且权限已授予才写，否则静默跳过（可用于非关键图片）。 */
export async function trySaveToProjectDir(
  projectId: string,
  segments: string[],
  content: Blob | string,
): Promise<boolean> {
  const handle = await getProjectDir(projectId);
  if (!handle || !(await ensureDirPermission(handle))) return false;
  try {
    await saveFileToDir(handle, segments, content);
    return true;
  } catch {
    return false;
  }
}

/** 降级路径：触发浏览器下载（落到浏览器下载目录）。 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
