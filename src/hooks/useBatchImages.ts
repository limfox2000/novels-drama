/** 批量生图：串行执行、可取消、默认跳过本地已存在的图（避免重复计费）。 */
import { useCallback, useRef, useState } from 'react';
import { readFileFromDir, saveFileToDir, type ProjectDirHandle } from '@/services/localImageStore';

export interface BatchTarget {
  id: string;
  /** 进度与失败提示里显示的可读名（人物名 / 第 N 场） */
  label: string;
}

export interface BatchFailure {
  label: string;
  message: string;
}

export interface BatchState {
  running: boolean;
  total: number;
  done: number;
  skipped: number;
  failed: number;
  /** 正在生成的目标名；两批之间为空 */
  current: string | null;
  failures: BatchFailure[];
  cancelled: boolean;
  finishedAt: number | null;
}

export interface BatchResult {
  done: number;
  skipped: number;
  failed: number;
  cancelled: boolean;
  failures: BatchFailure[];
}

export const IDLE_BATCH: BatchState = {
  running: false,
  total: 0,
  done: 0,
  skipped: 0,
  failed: 0,
  current: null,
  failures: [],
  cancelled: false,
  finishedAt: null,
};

export function useBatchImages({
  onRequestFolder,
  generateImage,
  segmentsFor,
}: {
  onRequestFolder: () => Promise<ProjectDirHandle>;
  generateImage: (id: string) => Promise<{ blob: Blob; latencyMs: number }>;
  /** 本地相对路径；由调用方决定人物图或场景图的目录 */
  segmentsFor: (id: string) => string[];
}) {
  const [state, setState] = useState<BatchState>(IDLE_BATCH);
  const cancelRef = useRef(false);
  const runningRef = useRef(false);

  const cancel = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const reset = useCallback(() => {
    if (runningRef.current) return;
    setState(IDLE_BATCH);
  }, []);

  const start = useCallback(
    async (
      targets: BatchTarget[],
      options?: { skipExisting?: boolean },
    ): Promise<BatchResult> => {
      if (runningRef.current) {
        return { done: 0, skipped: 0, failed: 0, cancelled: true, failures: [] };
      }
      cancelRef.current = false;
      runningRef.current = true;
      const skipExisting = options?.skipExisting ?? true;
      const failures: BatchFailure[] = [];
      let done = 0;
      let skipped = 0;
      const total = targets.length;
      setState({ ...IDLE_BATCH, running: true, total });

      let dir: ProjectDirHandle;
      try {
        // 文件夹权限必须在按钮点击的手势内申请；失败时整批中止，不静默跳过。
        dir = await onRequestFolder();
      } catch (error) {
        runningRef.current = false;
        setState({ ...IDLE_BATCH, finishedAt: Date.now() });
        throw error;
      }

      for (const target of targets) {
        if (cancelRef.current) break;
        setState((previous) => ({ ...previous, current: target.label }));
        try {
          if (skipExisting) {
            const existing = await readFileFromDir(dir, segmentsFor(target.id));
            if (existing) {
              skipped += 1;
              setState({
                running: true,
                total,
                done,
                skipped,
                failed: failures.length,
                current: null,
                failures: [...failures],
                cancelled: cancelRef.current,
                finishedAt: null,
              });
              continue;
            }
          }
          const result = await generateImage(target.id);
          await saveFileToDir(dir, segmentsFor(target.id), result.blob);
          done += 1;
        } catch (error) {
          failures.push({
            label: target.label,
            message: error instanceof Error ? error.message : String(error),
          });
        }
        setState({
          running: true,
          total,
          done,
          skipped,
          failed: failures.length,
          current: null,
          failures: [...failures],
          cancelled: cancelRef.current,
          finishedAt: null,
        });
      }

      runningRef.current = false;
      setState({
        running: false,
        total,
        done,
        skipped,
        failed: failures.length,
        current: null,
        failures,
        cancelled: cancelRef.current,
        finishedAt: Date.now(),
      });
      return { done, skipped, failed: failures.length, cancelled: cancelRef.current, failures };
    },
    [generateImage, onRequestFolder, segmentsFor],
  );

  return { state, start, cancel, reset };
}
