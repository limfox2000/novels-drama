let seq = 0;

/** 短 id：时间戳 + 进程内序号，足够本地文档使用。 */
export function uid(prefix = 'id'): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq.toString(36)}`;
}
