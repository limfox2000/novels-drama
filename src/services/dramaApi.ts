/** 数据访问边界。当前默认 mock；切到 server 后调用 server.py 的同名接口。
 *  组件只依赖这个接口，不直接 fetch。 */
import { MOCK_PROJECTS, makeNewProject } from '@/data/mock';
import type { DramaProject, NewProjectInput } from '@/types/drama';
import { API_MODE, apiJson } from './apiBase';

export interface DramaApi {
  listProjects(): Promise<DramaProject[]>;
  getProject(id: string): Promise<DramaProject | null>;
  createProject(input: NewProjectInput): Promise<DramaProject>;
  saveProject(project: DramaProject): Promise<{ revision: number; updatedAt: number }>;
  health(): Promise<{ ok: boolean; mode: string }>;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const mockApi: DramaApi = {
  async listProjects() {
    await wait(160);
    return clone(MOCK_PROJECTS);
  },
  async getProject(id) {
    await wait(120);
    const project = MOCK_PROJECTS.find((p) => p.id === id);
    return project ? clone(project) : null;
  },
  async createProject(input) {
    await wait(200);
    return makeNewProject(input);
  },
  async saveProject(project) {
    await wait(220);
    return { revision: project.revision, updatedAt: Date.now() };
  },
  async health() {
    await wait(80);
    return { ok: true, mode: 'mock' };
  },
};

const serverApi: DramaApi = {
  listProjects: () => apiJson<DramaProject[]>('/api/drama/projects'),
  getProject: (id) => apiJson<DramaProject | null>(`/api/drama/projects/${encodeURIComponent(id)}`),
  createProject: (input) =>
    apiJson<DramaProject>('/api/drama/projects', { method: 'POST', body: JSON.stringify(input) }),
  saveProject: (project) =>
    apiJson<{ revision: number; updatedAt: number }>(
      `/api/drama/projects/${encodeURIComponent(project.id)}`,
      { method: 'PUT', body: JSON.stringify(project) },
    ),
  health: () => apiJson<{ ok: boolean; mode: string }>('/api/drama/health'),
};

export const dramaApi: DramaApi = API_MODE === 'server' ? serverApi : mockApi;
