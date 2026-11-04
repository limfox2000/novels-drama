/** 关键帧生成任务：状态放在模块级，不随组件卸载消失。
 *
 *  一镜 1–3 帧要跑 1–3 分钟，用户不可能干等着不动页面。任务挂在模块级 store 上：
 *  切到别的阶段时生成继续跑、写盘照旧；回来时按 `项目:镜头` 把进度读回来，
 *  按钮仍显示转圈、进度仍是 1/3，任务结束再自动刷新缩略图。
 */
import type { KeyframeRole } from '@/services/dramaApi';

export interface KeyframeTask {
  /** `项目:镜头` */
  key: string;
  shotId: string;
  /** 当前正在生成的帧；批量时表示当前那一帧 */
  role: KeyframeRole;
  /** 已完成帧数 */
  done: number;
  total: number;
  startedAt: number;
}

const tasks = new Map<string, KeyframeTask>();
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeKeyframeTasks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 读当前任务；无任务返回 undefined（useSyncExternalStore 需要稳定引用）。 */
export function getKeyframeTask(key: string): KeyframeTask | undefined {
  return tasks.get(key);
}

export function taskKeyOf(projectKey: string | null, shotId: string): string {
  return `${projectKey ?? ''}:${shotId}`;
}

export function beginKeyframeTask(
  key: string,
  shotId: string,
  role: KeyframeRole,
  total: number,
): void {
  tasks.set(key, { key, shotId, role, done: 0, total, startedAt: Date.now() });
  emit();
}

/** 推到下一帧：role 换成正在生成的帧，done 记为已完成数。 */
export function advanceKeyframeTask(key: string, role: KeyframeRole, done: number): void {
  const task = tasks.get(key);
  if (!task) return;
  tasks.set(key, { ...task, role, done });
  emit();
}

export function endKeyframeTask(key: string): void {
  if (tasks.delete(key)) emit();
}
