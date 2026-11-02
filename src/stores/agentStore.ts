/** 创作助手的会话状态（框架阶段为本地模拟）。
 *  send() 的回复只用于演示交互形态；接入后端后替换为流式对话与工具调用。 */
import { create } from 'zustand';
import { STAGE_META } from '@/types/drama';
import { useDramaStore } from './useDramaStore';
import { uid } from '@/utils/id';

export interface AgentMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  at: number;
}

interface AgentState {
  messages: AgentMessage[];
  thinking: boolean;
  send: (text: string) => void;
  reset: () => void;
}

const GREETING: AgentMessage = {
  id: 'agent-hello',
  role: 'agent',
  text: '我是这个项目的创作助手。可以帮你检查拆解引用、梳理人物一致性、压缩分集节奏，或解释某个阶段的产出。',
  at: Date.now() - 60_000,
};

function replyFor(input: string): string {
  const project = useDramaStore.getState().projects.find((p) => p.id === useDramaStore.getState().activeProjectId);
  const stage = STAGE_META[useDramaStore.getState().activeStage];
  const text = input.toLowerCase();

  if (/拆解|场景|结构/.test(text)) {
    const scenes = project?.scenes.length ?? 0;
    return project
      ? `《${project.title}》目前拆出 ${scenes} 场，每条都带原文引用。sc-3「死亡证明」的引用覆盖不足，建议补一句李刚看到姓名时的动作描写。`
      : '先导入小说，我再帮你检查拆解质量。';
  }
  if (/人物|角色|一致/.test(text)) {
    const chars = project?.characters ?? [];
    const approved = chars.filter((c) => c.status === 'approved').length;
    const first = chars[0];
    return first
      ? `已锁定 ${approved}/${chars.length} 个人物。${first.name} 的锚点是「${first.anchors.join('、')}」，跨镜头的提示词里应逐条保留，尤其是左眉旧疤。`
      : '当前项目还没有人物设计。';
  }
  if (/分镜|镜头|storyboard/i.test(text)) {
    const shots = project?.shots ?? [];
    const done = shots.filter((s) => s.status === 'video_done' || s.status === 'approved').length;
    return `共 ${shots.length} 个镜头，已出片 ${done} 个，失败 ${shots.filter((s) => s.status === 'failed').length} 个。E01 的平均镜长是 4.5 秒，节奏偏快，可以给 sc-2 的睁眼镜头多留 1 秒。`;
  }
  if (/节奏|时长|慢|快/.test(text)) {
    return 'E01 当前 90 秒、12 个镜头。若想留出钩子，可以砍掉 sc-1 的两个过渡镜头，把结尾的心电监护特写延长到 4 秒。需要我生成一版调整后的镜头表吗？';
  }
  if (/渲染|任务|失败/.test(text)) {
    const jobs = project?.jobs ?? [];
    const failed = jobs.filter((j) => j.status === 'failed').length;
    return failed
      ? `有 ${failed} 个任务失败，通常是参考图与提示词冲突。打开渲染页的失败任务，重试前建议先检查锚点是否完整。`
      : '渲染队列目前正常。关键帧批次完成后才能提交对应的视频批次。';
  }
  return `我们正在「${stage.label}」阶段。这个阶段的目标是：${stage.description} 你可以直接选中左侧的对象，我会基于当前上下文给建议。`;
}

let replyTimer: ReturnType<typeof setTimeout> | null = null;

export const useAgentStore = create<AgentState>((set, get) => ({
  messages: [GREETING],
  thinking: false,

  send: (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const userMsg: AgentMessage = { id: uid('msg'), role: 'user', text: trimmed, at: Date.now() };
    set({ messages: [...get().messages, userMsg], thinking: true });
    if (replyTimer) clearTimeout(replyTimer);
    replyTimer = setTimeout(() => {
      replyTimer = null;
      const reply: AgentMessage = { id: uid('msg'), role: 'agent', text: replyFor(trimmed), at: Date.now() };
      set({ messages: [...get().messages, reply], thinking: false });
    }, 850);
  },

  reset: () => {
    if (replyTimer) {
      clearTimeout(replyTimer);
      replyTimer = null;
    }
    set({ messages: [GREETING], thinking: false });
  },
}));
