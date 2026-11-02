import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Cpu,
  Image,
  KeyRound,
  Loader2,
  PlugZap,
  Save,
  Server,
  Sparkles,
  Video,
  XCircle,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import {
  computeBudget,
  DEFAULT_MODEL_FORM,
  type ModelConfig,
  type ModelConfigPatch,
  type ModelProfile,
  type ModelProfileConfig,
  type ModelProtocol,
  type ModelTestResult,
} from '@/services/dramaApi';
import { Modal } from '../Modal';
import { HudLabel, Tag } from '../ui';

type TabId = 'text' | 'image' | 'video';

interface FormState {
  protocol: ModelProtocol;
  baseUrl: string;
  model: string;
  apiKey: string;
  contextWindow: string;
  maxOutputTokens: string;
  temperature: string;
  safetyMarginTokens: string;
  charBudgetRatio: string;
  maxCharsPerCall: string;
  timeoutSec: string;
}

interface Preset {
  id: string;
  label: string;
  detail: string;
  values: Partial<FormState>;
}

const PROFILE_META: Record<
  ModelProfile,
  { label: string; en: string; detail: string; icon: typeof Cloud }
> = {
  public: {
    label: '公共大模型',
    en: 'PUBLIC API',
    detail: 'DeepSeek / Grok / 其他 OpenAI 兼容服务',
    icon: Cloud,
  },
  private: {
    label: '私有模型',
    en: 'PRIVATE MODEL',
    detail: '本地 / 内网部署，128K 上下文起步',
    icon: Cpu,
  },
};

const PRESETS: Record<ModelProfile, Preset[]> = {
  public: [
    {
      id: 'deepseek',
      label: 'DeepSeek',
      detail: 'api.deepseek.com · 128K',
      values: {
        protocol: 'chat-completions',
        baseUrl: 'https://api.deepseek.com',
        model: 'deepseek-chat',
        contextWindow: '131072',
        maxOutputTokens: '8192',
        safetyMarginTokens: '4096',
        charBudgetRatio: '0.8',
        maxCharsPerCall: '0',
        timeoutSec: '900',
      },
    },
    {
      id: 'grok',
      label: 'Grok',
      detail: 'api.x.ai · 128K+',
      values: {
        protocol: 'chat-completions',
        baseUrl: 'https://api.x.ai',
        model: 'grok-4',
        contextWindow: '131072',
        maxOutputTokens: '8192',
        safetyMarginTokens: '4096',
        charBudgetRatio: '0.8',
        maxCharsPerCall: '0',
        timeoutSec: '900',
      },
    },
  ],
  private: [
    {
      id: 'qwen-128k',
      label: 'Qwen 3.8 27B · 128K',
      detail: '128K 上下文 / 4096 输出',
      values: {
        protocol: 'chat-completions',
        baseUrl: 'http://127.0.0.1:8080',
        model: 'Qwen3.8-27B',
        contextWindow: '131072',
        maxOutputTokens: '4096',
        safetyMarginTokens: '4096',
        charBudgetRatio: '0.8',
        maxCharsPerCall: '0',
        timeoutSec: '900',
      },
    },
  ],
};

function initialForm(config: ModelProfileConfig | null, profile: ModelProfile): FormState {
  const source = config ?? {
    ...DEFAULT_MODEL_FORM,
    baseUrl: profile === 'private' ? 'http://127.0.0.1:8080' : '',
    apiKey: '',
    keySet: false,
    configured: false,
  };
  return {
    protocol: source.protocol,
    baseUrl: source.baseUrl,
    model: source.model,
    apiKey: '',
    contextWindow: String(source.contextWindow),
    maxOutputTokens: String(source.maxOutputTokens),
    temperature: String(source.temperature),
    safetyMarginTokens: String(source.safetyMarginTokens),
    charBudgetRatio: String(source.charBudgetRatio),
    maxCharsPerCall: String(source.maxCharsPerCall),
    timeoutSec: String(source.timeoutSec),
  };
}

function numeric(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formBudget(form: FormState) {
  return computeBudget({
    contextWindow: Math.max(131072, numeric(form.contextWindow, 131072)),
    maxOutputTokens: Math.max(256, numeric(form.maxOutputTokens, 4096)),
    safetyMarginTokens: Math.max(0, numeric(form.safetyMarginTokens, 4096)),
    charBudgetRatio: Math.max(0.2, Math.min(1, numeric(form.charBudgetRatio, 0.8))),
    maxCharsPerCall: Math.max(0, numeric(form.maxCharsPerCall, 0)),
  });
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('zh-CN').format(value);
}

function estimateUnits(sourceChars: number, perCall: number): number {
  if (!sourceChars || !perCall) return 0;
  return Math.max(1, Math.ceil(sourceChars / perCall));
}

export function ModelConfigDialog({
  config,
  online,
  sourceChars,
  sourceChapters,
  onClose,
  onSave,
  onTest,
  onNotify,
}: {
  config: ModelConfig | null;
  online: boolean | null;
  sourceChars: number;
  sourceChapters: number;
  onClose: () => void;
  onSave: (patch: ModelConfigPatch) => Promise<ModelConfig>;
  onTest: (patch: ModelConfigPatch) => Promise<ModelTestResult>;
  onNotify: (message: string) => void;
}) {
  const [tab, setTab] = useState<TabId>('text');
  const [profile, setProfile] = useState<ModelProfile>(config?.activeProfile ?? 'public');
  const [forms, setForms] = useState<Record<ModelProfile, FormState>>(() => ({
    public: initialForm(
      config?.profiles?.public ?? (config?.activeProfile === 'public' ? config : null),
      'public',
    ),
    private: initialForm(
      config?.profiles?.private ?? (config?.activeProfile === 'private' ? config : null),
      'private',
    ),
  }));
  const [keyDirty, setKeyDirty] = useState(false);
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState<'save' | 'test' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const [testResult, setTestResult] = useState<ModelTestResult | null>(null);

  const form = forms[profile];
  const activeConfig =
    config?.profiles?.[profile] ?? (config?.activeProfile === profile ? config : null);
  const budget = useMemo(() => formBudget(form), [form]);
  const units = estimateUnits(sourceChars, budget.sourceCharsPerCall);
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForms((previous) => ({
      ...previous,
      [profile]: { ...previous[profile], [key]: value },
    }));
    setMessage(null);
  };

  const switchProfile = (next: ModelProfile) => {
    setProfile(next);
    setKeyDirty(false);
    setClearKey(false);
    setTestResult(null);
    setMessage(null);
  };

  const buildPatch = (): ModelConfigPatch => {
    const patch: ModelConfigPatch = {
      profile,
      activeProfile: profile,
      protocol: form.protocol,
      baseUrl: form.baseUrl.trim(),
      model: form.model.trim(),
      contextWindow: Math.max(131072, numeric(form.contextWindow, 131072)),
      maxOutputTokens: Math.max(256, numeric(form.maxOutputTokens, 4096)),
      temperature: Math.max(0, Math.min(2, numeric(form.temperature, 0.4))),
      safetyMarginTokens: Math.max(0, numeric(form.safetyMarginTokens, 4096)),
      charBudgetRatio: Math.max(0.2, Math.min(1, numeric(form.charBudgetRatio, 0.8))),
      maxCharsPerCall: Math.max(0, numeric(form.maxCharsPerCall, 0)),
      timeoutSec: Math.max(30, numeric(form.timeoutSec, 900)),
    };
    if (keyDirty && form.apiKey.trim()) patch.apiKey = form.apiKey.trim();
    if (clearKey && !form.apiKey.trim()) patch.clearApiKey = true;
    return patch;
  };

  const handleTest = async () => {
    setBusy('test');
    setMessage(null);
    setTestResult(null);
    try {
      const result = await onTest(buildPatch());
      setTestResult(result);
      if (result.ok) {
        setMessage({
          tone: 'ok',
          text: `连接成功 · ${result.latencyMs} ms · 发现 ${result.modelCount ?? 0} 个模型`,
        });
      } else {
        setMessage({ tone: 'error', text: result.error || '连接失败' });
      }
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : '连接测试失败' });
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    if (!form.baseUrl.trim()) {
      setMessage({ tone: 'error', text: '请填写模型服务地址（例如 http://127.0.0.1:8080）' });
      return;
    }
    if (!form.model.trim()) {
      setMessage({ tone: 'error', text: '请填写模型名称' });
      return;
    }
    setBusy('save');
    setMessage(null);
    try {
      const saved = await onSave(buildPatch());
      onNotify(
        saved.configured
          ? `${PROFILE_META[profile].label}已保存并启用 · ${saved.model}`
          : `${PROFILE_META[profile].label}配置已保存，但服务地址或模型名为空`,
      );
      onClose();
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : '保存失败' });
    } finally {
      setBusy(null);
    }
  };

  const applyPreset = (preset: Preset) => {
    setForms((previous) => ({
      ...previous,
      [profile]: { ...previous[profile], ...preset.values },
    }));
    setKeyDirty(false);
    setMessage({
      tone: 'info',
      text: `已套用「${preset.label}」参数到${PROFILE_META[profile].label}；模型 ID 以连接测试返回结果为准。`,
    });
  };

  return (
    <Modal
      kicker="MODEL ROUTING · TEXT"
      title="模型配置"
      description="公共大模型与私有模型分别保存、随时切换；前端读到的密钥永远是打码值。分析长文时按当前模型的上下文预算自动切段，最低按 128K 规划。"
      onClose={onClose}
      width="max-w-[920px]"
      footer={
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-[10px] leading-4 text-bone-500">
            <KeyRound className="h-3 w-3 shrink-0" strokeWidth={1.5} />
            <span className="truncate">
              {activeConfig?.keySet
                ? `${activeConfig.apiKey} 已保存在服务端；输入新值可替换。`
                : '密钥可选；本地 llama.cpp 通常无需密钥。'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wb-focus h-9 rounded-[7px] border border-bone-100/10 px-4 text-[11px] text-bone-400 transition-colors hover:border-bone-100/20 hover:text-bone-100"
          >
            取消
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={busy !== null}
            className="wb-focus inline-flex h-9 items-center gap-2 rounded-[7px] bg-ember-400 px-4 text-[11px] font-medium text-ink-950 transition-colors hover:bg-ember-300 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            保存配置
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-1 border-b border-white/[0.07] px-5 pt-3">
        {(
          [
            { id: 'text', label: '文本模型', detail: '选角 / 场景 / 编剧', icon: Cpu },
            { id: 'image', label: '生图模型', detail: '参考图', icon: Image },
            { id: 'video', label: '视频模型', detail: '视频 Take', icon: Video },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cx(
                'wb-focus relative flex items-center gap-2 rounded-t-[6px] px-3.5 py-2.5 text-left transition-colors',
                active ? 'bg-white/[0.035] text-bone-100' : 'text-bone-500 hover:text-bone-300',
              )}
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="text-[11px]">{item.label}</span>
              <span className="hidden font-mono text-[7.5px] tracking-[0.1em] text-bone-500/70 sm:inline">
                {item.detail}
              </span>
              {active && <span className="absolute inset-x-2 bottom-0 h-px bg-ember-400/80" />}
              {item.id !== 'text' && (
                <span className="rounded border border-bone-100/10 px-1 font-mono text-[7px] text-bone-500">
                  未接入
                </span>
              )}
            </button>
          );
        })}
        <span className="ml-auto hidden items-center gap-1.5 pb-2 font-mono text-[8px] tracking-[0.12em] text-bone-500/70 sm:flex">
          <span
            className={cx(
              'h-1 w-1 rounded-full',
              activeConfig?.configured ? 'bg-jade-400' : 'bg-ember-400/70',
              online === false && 'bg-rust-400',
            )}
          />
          {online === false
            ? 'BACKEND OFFLINE'
            : `${activeConfig?.configured ? 'TEXT READY' : 'TEXT UNCONFIGURED'} · ${PROFILE_META[profile].en}`}
        </span>
      </div>

      {tab === 'text' && (
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] bg-ink-950/25 px-5 py-2.5">
          <span className="mr-1 font-mono text-[8px] tracking-[0.14em] text-bone-500">ROUTE</span>
          {(['public', 'private'] as const).map((id) => {
            const meta = PROFILE_META[id];
            const Icon = meta.icon;
            const saved = config?.profiles?.[id];
            const selected = profile === id;
            const live = config?.activeProfile === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => switchProfile(id)}
                title={meta.detail}
                className={cx(
                  'wb-focus flex items-center gap-2 rounded-[6px] border px-2.5 py-1.5 text-left transition-colors',
                  selected
                    ? 'border-ember-400/35 bg-ember-400/[0.07]'
                    : 'border-bone-100/10 hover:border-bone-100/20',
                )}
              >
                <Icon
                  className={cx('h-3.5 w-3.5', selected ? 'text-ember-300' : 'text-bone-500')}
                  strokeWidth={1.5}
                />
                <span className={cx('text-[10.5px]', selected ? 'text-bone-100' : 'text-bone-400')}>
                  {meta.label}
                </span>
                <span className="max-w-[132px] truncate font-mono text-[7.5px] tracking-[0.08em] text-bone-500/80">
                  {saved?.configured ? saved.model || '已配置' : '未配置'}
                </span>
                <span
                  className={cx(
                    'h-1 w-1 rounded-full',
                    saved?.configured ? 'bg-jade-400' : 'bg-bone-500/50',
                  )}
                />
                {live && (
                  <span className="rounded border border-jade-400/25 px-1 font-mono text-[6.5px] tracking-[0.08em] text-jade-300">
                    LIVE
                  </span>
                )}
              </button>
            );
          })}
          <span className="ml-auto hidden text-[9px] text-bone-500 lg:block">
            两套配置独立保存；保存当前页即切换分析路由
          </span>
        </div>
      )}

      {tab !== 'text' ? (
        <div className="px-5 py-16">
          <div className="mx-auto max-w-[420px] text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-bone-100/15 text-bone-500">
              {tab === 'image' ? <Image className="h-5 w-5" /> : <Video className="h-5 w-5" />}
            </span>
            <div className="mt-4 font-mono text-[8.5px] tracking-[0.2em] text-bone-500">NOT WIRED YET</div>
            <h3 className="mt-2 font-display text-[18px] text-bone-100">
              {tab === 'image' ? '生图通道尚未接入' : '视频通道尚未接入'}
            </h3>
            <p className="mt-2 text-[10.5px] leading-5 text-bone-500">
              当前版本只接通文本模型与原文分析。{tab === 'image' ? '人物参考图' : '视频 Take'}会在后续步骤接入；
              这里不会展示伪造的配置或任务状态。
            </p>
          </div>
        </div>
      ) : (
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="border-b border-white/[0.06] px-5 py-5 lg:border-b-0 lg:border-r">
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <HudLabel>ENDPOINT</HudLabel>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS[profile].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="wb-focus rounded-[4px] border border-bone-100/10 px-2 py-1 font-mono text-[7.5px] tracking-[0.08em] text-bone-400 transition-colors hover:border-ember-400/30 hover:text-ember-300"
                      title={preset.detail}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 space-y-3.5">
                <TextField
                  label="服务地址"
                  hint="OpenAI 兼容根地址；末尾的 /v1 会自动去掉"
                  value={form.baseUrl}
                  onChange={(value) => update('baseUrl', value)}
                  placeholder="http://127.0.0.1:8080"
                  icon={<Server className="h-3.5 w-3.5" />}
                />
                <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_180px]">
                  <TextField
                    label="模型名称"
                    hint="必须与上游 /v1/models 返回的 id 一致"
                    value={form.model}
                    onChange={(value) => update('model', value)}
                    placeholder="Qwen3.8-27B"
                  />
                  <label className="block">
                    <span className="flex items-center justify-between font-mono text-[8px] tracking-[0.14em] text-bone-500">
                      <span>接口协议</span>
                    </span>
                    <select
                      value={form.protocol}
                      onChange={(event) => update('protocol', event.target.value as ModelProtocol)}
                      className="wb-focus mt-1.5 h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] text-bone-200 outline-none transition-colors hover:border-bone-100/20"
                    >
                      <option value="chat-completions">Chat Completions</option>
                      <option value="responses">Responses API</option>
                    </select>
                  </label>
                </div>

                <div>
                  <TextField
                    label="API Key"
                    hint={
                      activeConfig?.keySet && !clearKey
                        ? `已保存：${activeConfig.apiKey} · 留空表示不修改`
                        : '仅保存在服务端 config/model-config.json（chmod 600）'
                    }
                    value={form.apiKey}
                    onChange={(value) => {
                      update('apiKey', value);
                      setKeyDirty(true);
                      if (value) setClearKey(false);
                    }}
                    placeholder={activeConfig?.keySet ? '••••••••（已保存，输入新值替换）' : '可留空'}
                    type="password"
                    icon={<KeyRound className="h-3.5 w-3.5" />}
                  />
                  {activeConfig?.keySet && (
                    <button
                      type="button"
                      onClick={() => {
                        setClearKey((value) => !value);
                        setForms((previous) => ({
                          ...previous,
                          [profile]: { ...previous[profile], apiKey: '' },
                        }));
                        setKeyDirty(false);
                      }}
                      className={cx(
                        'mt-1.5 font-mono text-[8px] tracking-[0.08em] transition-colors',
                        clearKey ? 'text-rust-300' : 'text-bone-500 hover:text-rust-300',
                      )}
                    >
                      {clearKey ? '保存后将清除已存密钥（点此撤销）' : '清除已保存的密钥'}
                    </button>
                  )}
                </div>
              </div>
            </section>

            <section className="mt-6 border-t border-white/[0.06] pt-5">
              <div className="flex items-center justify-between">
                <HudLabel>CONTEXT BUDGET</HudLabel>
                <span className="font-mono text-[7.5px] tracking-[0.1em] text-bone-500/70">
                  输入预算 = 上下文 − 输出 − 安全余量
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <NumberField
                  label="上下文窗口"
                  hint="tokens · ≥131072"
                  value={form.contextWindow}
                  onChange={(value) => update('contextWindow', value)}
                />
                <NumberField label="最大输出" hint="tokens" value={form.maxOutputTokens} onChange={(value) => update('maxOutputTokens', value)} />
                <NumberField label="安全余量" hint="tokens" value={form.safetyMarginTokens} onChange={(value) => update('safetyMarginTokens', value)} />
                <NumberField
                  label="字符/Token 系数"
                  hint="0.2 – 1.0"
                  value={form.charBudgetRatio}
                  step="0.05"
                  onChange={(value) => update('charBudgetRatio', value)}
                />
                <NumberField
                  label="单次字符硬上限"
                  hint="0 = 自动"
                  value={form.maxCharsPerCall}
                  onChange={(value) => update('maxCharsPerCall', value)}
                />
                <NumberField label="请求超时" hint="秒" value={form.timeoutSec} onChange={(value) => update('timeoutSec', value)} />
                <NumberField label="温度" hint="0 – 2" value={form.temperature} step="0.05" onChange={(value) => update('temperature', value)} />
                <div className="rounded-[6px] border border-bone-100/[0.08] bg-white/[0.015] px-2.5 py-2">
                  <div className="font-mono text-[7.5px] tracking-[0.1em] text-bone-500">切段数（当前原文）</div>
                  <div className="mt-1 font-mono text-[13px] text-bone-200">
                    {sourceChars ? `≥ ${units}` : '—'}
                    <span className="ml-1 text-[8px] text-bone-500">{sourceChars ? `段 · ${sourceChapters} 章` : '尚未导入'}</span>
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-[9px] leading-4 text-bone-500/80">
                本项目只按 128K 及以上上下文规划；低于 131072 的值会在保存时提升到 131072。
                私有模型（如 Qwen 3.8 27B）也按这一下限处理。
              </p>
            </section>

            <section className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-white/[0.06] pt-4">
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={busy !== null}
                className="wb-focus inline-flex h-8 items-center gap-2 rounded-[6px] border border-jade-400/25 bg-jade-400/[0.055] px-3 text-[10.5px] text-jade-200 transition-colors hover:bg-jade-400/[0.1] disabled:opacity-50"
              >
                {busy === 'test' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PlugZap className="h-3.5 w-3.5" />}
                测试连接
              </button>
              <span className="text-[9px] leading-4 text-bone-500">
                只请求 /v1/models，不产生生成调用。
              </span>
              {testResult?.ok && (testResult.models?.length ?? 0) > 0 && (
                <div className="flex w-full flex-wrap items-center gap-1.5 pt-1">
                  <span className="font-mono text-[7.5px] tracking-[0.12em] text-bone-500">选择模型</span>
                  {testResult.models!.slice(0, 12).map((model) => (
                    <button
                      key={model}
                      type="button"
                      onClick={() => {
                        update('model', model);
                        setMessage({ tone: 'info', text: `已填入模型 ${model}` });
                      }}
                      className={cx(
                        'wb-focus rounded-[4px] border px-1.5 py-0.5 font-mono text-[8px] transition-colors',
                        model === form.model
                          ? 'border-ember-400/40 bg-ember-400/[0.08] text-ember-300'
                          : 'border-bone-100/10 text-bone-400 hover:border-bone-100/25 hover:text-bone-200',
                      )}
                    >
                      {model}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {message && (
              <div
                className={cx(
                  'mt-3 flex items-start gap-2 rounded-[6px] border px-3 py-2 text-[10px] leading-4',
                  message.tone === 'ok' && 'border-jade-400/20 bg-jade-400/[0.045] text-jade-200',
                  message.tone === 'error' && 'border-rust-400/25 bg-rust-400/[0.05] text-rust-300',
                  message.tone === 'info' && 'border-bone-100/10 bg-white/[0.02] text-bone-400',
                )}
              >
                {message.tone === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : message.tone === 'error' ? (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span className="min-w-0 break-words">{message.text}</span>
              </div>
            )}
          </div>

          <aside className="bg-ink-950/35 px-5 py-5">
            <HudLabel>DERIVED BUDGET</HudLabel>
            <div className="mt-3 space-y-2.5">
              <BudgetStat label="提示词 Token 预算" value={formatNumber(budget.promptTokenBudget)} unit="tokens" />
              <BudgetStat label="单次请求字符预算" value={formatNumber(budget.callCharBudget)} unit="字" />
              <BudgetStat label="其中原文上限" value={formatNumber(budget.sourceCharsPerCall)} unit="字 / 段" accent />
              <BudgetStat
                label="当前原文预计分段"
                value={sourceChars ? `${units}` : '—'}
                unit={sourceChars ? `段 / ${formatNumber(sourceChars)} 字` : '等待导入'}
              />
            </div>

            <div className="mt-4 rounded-[7px] border border-bone-100/[0.08] bg-white/[0.018] p-3">
              <div className="flex items-center gap-1.5">
                <span className="h-1 w-1 rounded-full bg-ember-400" />
                <span className="font-mono text-[7.5px] tracking-[0.14em] text-bone-400">HOW IT SPLITS</span>
              </div>
              <p className="mt-2 text-[9.5px] leading-4.5 text-bone-500">
                先按章节切分；单章超过原文上限时，在句号、问号、感叹号等句子边界继续切。
                每一段都单独调用一次模型，不会把整本小说一次性塞进上下文。
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-bone-100/[0.06] pt-3 text-center">
                <MiniStep index="MAP" label="逐段采证" />
                <MiniStep index="MERGE" label="别名归并" />
                <MiniStep index="CAST" label="形象定稿" />
              </div>
            </div>

            {budget.warnings.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {budget.warnings.map((warning) => (
                  <div
                    key={warning}
                    className="flex items-start gap-1.5 rounded-[5px] border border-ember-400/20 bg-ember-400/[0.04] px-2.5 py-2 text-[9px] leading-4 text-ember-200/90"
                  >
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{warning}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 border-t border-bone-100/[0.06] pt-3">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[7.5px] tracking-[0.12em] text-bone-500">
                <Tag tone={activeConfig?.configured ? 'jade' : 'muted'}>
                  {activeConfig?.configured ? 'CONFIGURED' : 'UNCONFIGURED'}
                </Tag>
                <span className="truncate">
                  {PROFILE_META[profile].label} · {activeConfig?.model || '无模型'}
                </span>
              </div>
              <p className="mt-2 text-[9px] leading-4 text-bone-500/80">
                密钥不会出现在 GET 响应、浏览器日志或页面源码中；分析服务只代理这里配置的地址。
              </p>
            </div>
          </aside>
        </div>
      )}
    </Modal>
  );
}

function TextField({
  label,
  hint,
  value,
  onChange,
  placeholder,
  type = 'text',
  icon,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: 'text' | 'password';
  icon?: ReactNode;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between font-mono text-[8px] tracking-[0.14em] text-bone-500">
        <span>{label}</span>
      </span>
      <span className="relative mt-1.5 flex items-center">
        {icon && <span className="pointer-events-none absolute left-2.5 text-bone-500">{icon}</span>}
        <input
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          spellCheck={false}
          autoComplete="off"
          className={cx(
            'wb-focus h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 pr-2.5 text-[11px] text-bone-100 outline-none transition-colors placeholder:text-bone-500/50 hover:border-bone-100/20 focus:border-ember-400/35',
            icon ? 'pl-8' : 'pl-2.5',
          )}
        />
      </span>
      {hint && <span className="mt-1 block font-mono text-[7.5px] leading-3.5 text-bone-500/80">{hint}</span>}
    </label>
  );
}

function NumberField({
  label,
  hint,
  value,
  onChange,
  step,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  step?: string;
}) {
  return (
    <label className="rounded-[6px] border border-bone-100/[0.08] bg-white/[0.015] px-2.5 py-2">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[9px] text-bone-400">{label}</span>
        <span className="font-mono text-[7px] tracking-[0.08em] text-bone-500/70">{hint}</span>
      </span>
      <input
        type="number"
        inputMode="numeric"
        step={step ?? '1'}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="wb-focus mt-1 w-full bg-transparent font-mono text-[12px] text-bone-100 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
    </label>
  );
}

function BudgetStat({
  label,
  value,
  unit,
  accent,
}: {
  label: string;
  value: string;
  unit: string;
  accent?: boolean;
}) {
  return (
    <div
      className={cx(
        'rounded-[7px] border px-3 py-2.5',
        accent
          ? 'border-ember-400/25 bg-ember-400/[0.045]'
          : 'border-bone-100/[0.08] bg-white/[0.018]',
      )}
    >
      <div className="font-mono text-[7.5px] tracking-[0.12em] text-bone-500">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className={cx('font-mono text-[18px] leading-none', accent ? 'text-ember-200' : 'text-bone-100')}>
          {value}
        </span>
        <span className="font-mono text-[7.5px] text-bone-500">{unit}</span>
      </div>
    </div>
  );
}

function MiniStep({ index, label }: { index: string; label: string }) {
  return (
    <div>
      <div className="font-mono text-[7px] tracking-[0.1em] text-ember-400/70">{index}</div>
      <div className="mt-1 text-[9px] text-bone-400">{label}</div>
    </div>
  );
}
