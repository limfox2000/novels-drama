/** 从项目绑定的本地文件夹读取场景空镜图；生成后由调用方直接替换 URL 或递增 version 触发刷新。 */
import { useEffect, useState } from 'react';
import {
  ensureDirPermission,
  getProjectDir,
  PROJECT_FOLDER_LAYOUT,
  readFileFromDir,
} from '@/services/localImageStore';

export function useSceneImage(
  projectId: string | undefined,
  sceneId: string,
  version: number,
): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!projectId) return;
      const dir = await getProjectDir(projectId);
      if (!dir || !(await ensureDirPermission(dir))) return;
      const blob = await readFileFromDir(dir, PROJECT_FOLDER_LAYOUT.sceneImage(sceneId));
      if (cancelled) return;
      setUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return blob ? URL.createObjectURL(blob) : null;
      });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, sceneId, version]);

  return url;
}
