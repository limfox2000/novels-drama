/** 拍摄（逐镜装配）任务：状态放模块级，切阶段卸载后批量继续跑。
 *
 *  和关键帧同理：批量装配要逐条读参考帧再请求，用户不可能守在那一页。
 *  任务、进度与「中止」请求都放在 store 上，重新挂载时接着显示，中止也仍然有效。
 */
export interface ShootTask {
  projectId: string;
  /** 单镜装配时为该镜 id；批量时为 null */
  shotId: string | null;
  running: boolean;
  done: number;
  total: number;
  startedAt: number;
  cancelRequested: boolean;
}

const tasks = new Map<string, ShootTask>();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeShootTasks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getShootTask(projectId: string): ShootTask | undefined {
  return tasks.get(projectId);
}

export function beginShootTask(projectId: string, shotId: string | null, total: number): void {
  tasks.set(projectId, {
    projectId,
    shotId,
    running: true,
    done: 0,
    total,
    startedAt: Date.now(),
    cancelRequested: false,
  });
  emit();
}

export function advanceShootTask(projectId: string, done: number, total?: number): void {
  const task = tasks.get(projectId);
  if (!task) return;
  tasks.set(projectId, { ...task, done, total: total ?? task.total });
  emit();
}

export function requestShootCancel(projectId: string): void {
  const task = tasks.get(projectId);
  if (!task || task.cancelRequested) return;
  tasks.set(projectId, { ...task, cancelRequested: true });
  emit();
}

export function finishShootTask(projectId: string): void {
  if (tasks.delete(projectId)) emit();
}
