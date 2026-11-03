/** 从项目绑定的本地文件夹读取人物参考图；生成/重新生成后通过 version 触发刷新。 */
import { useEffect, useState } from 'react';
import {
  ensureDirPermission,
  getProjectDir,
  PROJECT_FOLDER_LAYOUT,
  readFileFromDir,
} from '@/services/localImageStore';

export function useCharacterImage(
  projectId: string | undefined,
  characterId: string,
  version: number,
): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!projectId) return;
      const dir = await getProjectDir(projectId);
      if (!dir || !(await ensureDirPermission(dir))) return;
      const blob = await readFileFromDir(dir, PROJECT_FOLDER_LAYOUT.characterImage(characterId));
      if (cancelled) return;
      setUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return blob ? URL.createObjectURL(blob) : null;
      });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [projectId, characterId, version]);

  return url;
}
