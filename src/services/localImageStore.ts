/** 项目本地落盘：File System Access API。
 *  创建/导入项目时选择一个本地文件夹（句柄按项目存 IndexedDB，跨会话复用），
 *  之后该项目的产出（原文副本、分析报告、人物参考图）自动写入此文件夹；
 *  服务器只作计算中转，不保留这些产出。不支持的浏览器降级为浏览器下载。 */

const DB_NAME = 'novels-drama-fs';
const STORE = 'handles';

export type ProjectDirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 打开失败'));
  });
}

async function idbGet(key: string): Promise<ProjectDirHandle | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const request = tx.objectStore(STORE).get(key);
    request.onsuccess = () => resolve((request.result as ProjectDirHandle | undefined) ?? null);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB 读取失败'));
  });
}

async function idbSet(key: string, value: ProjectDirHandle): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 写入失败'));
  });
}

/** 浏览器是否支持直接写本地文件夹（Chrome / Edge 支持，Firefox / Safari 不支持）。 */
export function fsSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

/** 取项目绑定的本地文件夹句柄；未绑定返回 null。 */
export async function getProjectDir(projectId: string): Promise<ProjectDirHandle | null> {
  if (!fsSupported()) return null;
  try {
    return await idbGet(`project:${projectId}`);
  } catch {
    return null;
  }
}

/** 解除项目与本地文件夹的绑定。 */
export async function forgetProjectDir(projectId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(`project:${projectId}`);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB 删除失败'));
    });
  } catch {
    /* ignore */
  }
}

/** 弹出系统文件夹选择器（必须在用户点击手势内调用），返回句柄（由调用方绑定到项目）。 */
export async function pickProjectDir(): Promise<ProjectDirHandle> {
  const picker = (window as Window & {
    showDirectoryPicker?: (options?: { id?: string; mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;
  if (!picker) throw new Error('当前浏览器不支持选择本地文件夹');
  return (await picker({ id: 'novels-drama-project', mode: 'readwrite' })) as ProjectDirHandle;
}

export async function bindProjectDir(projectId: string, handle: ProjectDirHandle): Promise<void> {
  await idbSet(`project:${projectId}`, handle);
}

/** 检查句柄权限；request=true 时向用户申请（同样需要用户手势）。 */
export async function ensureDirPermission(handle: ProjectDirHandle, request = false): Promise<boolean> {
  if (!handle.queryPermission) return true;
  const state = await handle.queryPermission({ mode: 'readwrite' });
  if (state === 'granted') return true;
  if (!request || !handle.requestPermission) return false;
  return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
}

/** 项目文件夹内的统一目录布局。 */
export const PROJECT_FOLDER_LAYOUT = {
  meta: (): string[] => ['project.json'],
  source: (): string[] => ['canon', 'source.txt'],
  chapters: (): string[] => ['canon', 'chapters.json'],
  report: (): string[] => ['analysis', 'report.json'],
  screenplay: (): string[] => ['screenplay', 'screenplay.json'],
  characterImage: (characterId: string): string[] => ['images', `${characterId}.png`],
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

/** 尽力写：句柄存在且权限已授予才写，否则静默跳过（不能在无手势时弹权限框）。 */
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
