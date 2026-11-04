import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Cpu,
  Image,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  Server,
  Sparkles,
  Video,
  Workflow,
  XCircle,
} from 'lucide-react';
import { cx } from '@/components/ui/utils';
import {
  computeBudget,
  DEFAULT_MODEL_FORM,
  type ImageChannel,
  type ImageChannelConfig,
  type ImageConfig,
  type ImageConfigPatch,
  type ImageTestResult,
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
  disableThinking: boolean;
}

interface ProbeState {
  models: string[];
  contextWindow: number | null;
  contextSource: string | null;
  probedBaseUrl: string;
}

const EMPTY_PROBE: ProbeState = {
  models: [],
  contextWindow: null,
  contextSource: null,
  probedBaseUrl: '',
};

const PROFILE_META: Record<
  ModelProfile,
  { label: string; en: string; detail: string; icon: typeof Cloud }
> = {
  public: {
    label: '公共大模型',
    en: 'PUBLIC API',
    detail: 'OpenAI 兼容服务 · 地址 + Key 拉取模型列表',
    icon: Cloud,
  },
  private: {
    label: '私有模型',
    en: 'PRIVATE MODEL',
    detail: 'llama.cpp 等本地服务 · 无需密钥',
    icon: Cpu,
  },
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
    disableThinking: Boolean(source.disableThinking),
  };
}

function numeric(value: string, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function formBudget(form: FormState) {
  return computeBudget({
    contextWindow: Math.max(2048, numeric(form.contextWindow, 131072)),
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
  onSaveImage,
  onTestImage,
  onNotify,
}: {
  config: ModelConfig | null;
  online: boolean | null;
  sourceChars: number;
  sourceChapters: number;
  onClose: () => void;
  onSave: (patch: ModelConfigPatch) => Promise<ModelConfig>;
  onTest: (patch: ModelConfigPatch) => Promise<ModelTestResult>;
  onSaveImage: (patch: ImageConfigPatch) => Promise<ModelConfig>;
  onTestImage: (patch: ImageConfigPatch) => Promise<ImageTestResult>;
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
  const [busy, setBusy] = useState<'save' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const [probes, setProbes] = useState<Record<ModelProfile, ProbeState>>({
    public: EMPTY_PROBE,
    private: EMPTY_PROBE,
  });
  const [manualModel, setManualModel] = useState<Record<ModelProfile, boolean>>({
    public: false,
    private: false,
  });
  const [probing, setProbing] = useState(false);

  const form = forms[profile];
  const activeConfig =
    config?.profiles?.[profile] ?? (config?.activeProfile === profile ? config : null);
  const probe = probes[profile];
  const budget = useMemo(() => formBudget(form), [form]);
  const units = estimateUnits(sourceChars, budget.sourceCharsPerCall);
  const updateFor = <K extends keyof FormState>(target: ModelProfile, key: K, value: FormState[K]) => {
    setForms((previous) => ({
      ...previous,
      [target]: { ...previous[target], [key]: value },
    }));
    setMessage(null);
  };
  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => updateFor(profile, key, value);

  const switchProfile = (next: ModelProfile) => {
    setProfile(next);
    setKeyDirty(false);
    setClearKey(false);
    setMessage(null);
  };

  const buildPatch = (target: ModelProfile): ModelConfigPatch => {
    const targetForm = forms[target];
    const patch: ModelConfigPatch = {
      profile: target,
      activeProfile: target,
      protocol: targetForm.protocol,
      baseUrl: targetForm.baseUrl.trim(),
      model: targetForm.model.trim(),
      contextWindow: Math.max(2048, numeric(targetForm.contextWindow, 131072)),
      maxOutputTokens: Math.max(256, numeric(targetForm.maxOutputTokens, 4096)),
      temperature: Math.max(0, Math.min(2, numeric(targetForm.temperature, 0.4))),
      safetyMarginTokens: Math.max(0, numeric(targetForm.safetyMarginTokens, 4096)),
      charBudgetRatio: Math.max(0.2, Math.min(1, numeric(targetForm.charBudgetRatio, 0.8))),
      maxCharsPerCall: Math.max(0, numeric(targetForm.maxCharsPerCall, 0)),
      timeoutSec: Math.max(30, numeric(targetForm.timeoutSec, 900)),
      disableThinking: targetForm.disableThinking,
    };
    if (keyDirty && targetForm.apiKey.trim()) patch.apiKey = targetForm.apiKey.trim();
    if (clearKey && !targetForm.apiKey.trim()) patch.clearApiKey = true;
    return patch;
  };

  /** 从上游地址拉取模型列表与真实上下文长度（只请求 /v1/models 与 /props，无生成费用）。 */
  const probeModels = async (target: ModelProfile) => {
    const targetForm = forms[target];
    if (!targetForm.baseUrl.trim()) {
      setMessage({ tone: 'error', text: '请先填写模型服务地址' });
      return;
    }
    setProbing(true);
    setMessage(null);
    try {
      const patch: ModelConfigPatch = {
        profile: target,
        baseUrl: targetForm.baseUrl.trim(),
        protocol: targetForm.protocol,
      };
      if (target === 'public' && keyDirty && targetForm.apiKey.trim()) {
        patch.apiKey = targetForm.apiKey.trim();
      }
      const result = await onTest(patch);
      if (result.ok) {
        const models = result.models ?? [];
        const upstreamContext = result.contextWindow ?? null;
        setProbes((previous) => ({
          ...previous,
          [target]: {
            models,
            contextWindow: upstreamContext,
            contextSource: result.contextSource ?? null,
            probedBaseUrl: targetForm.baseUrl.trim(),
          },
        }));
        if (upstreamContext && upstreamContext !== numeric(targetForm.contextWindow, 0)) {
          updateFor(target, 'contextWindow', String(upstreamContext));
        }
        if (models.length === 1 && targetForm.model !== models[0]) {
          updateFor(target, 'model', models[0]);
        }
        setMessage({
          tone: 'ok',
          text:
            `拉取到 ${models.length} 个模型` +
            (upstreamContext
              ? ` · 上游上下文 ${new Intl.NumberFormat('zh-CN').format(upstreamContext)} tokens，已填入`
              : ' · 上游未报告上下文长度，需手动填写'),
        });
      } else {
        setMessage({ tone: 'error', text: result.error || '拉取模型列表失败' });
      }
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : '拉取模型列表失败' });
    } finally {
      setProbing(false);
    }
  };

  /* 打开弹窗或切换 profile 时，若已填地址则自动探测一次（800ms 防抖）。 */
  const autoProbeTarget = profile;
  const autoProbeBase = forms[profile].baseUrl.trim();
  const autoProbeDone = probes[profile].probedBaseUrl === autoProbeBase && autoProbeBase !== '';
  useEffect(() => {
    if (autoProbeDone || !autoProbeBase) return;
    const timer = window.setTimeout(() => void probeModels(autoProbeTarget), 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoProbeTarget, autoProbeBase, autoProbeDone]);

  const handleSave = async () => {
    if (!form.baseUrl.trim()) {
      setMessage({ tone: 'error', text: '请填写模型服务地址（例如 http://127.0.0.1:8080）' });
      return;
    }
    if (!form.model.trim()) {
      setMessage({ tone: 'error', text: '请先拉取模型列表并选择模型，或手动输入模型 ID' });
      return;
    }
    setBusy('save');
    setMessage(null);
    try {
      const saved = await onSave(buildPatch(profile));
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

  return (
    <Modal
      kicker="MODEL ROUTING · TEXT"
      title="模型配置"
      description="公共大模型与私有模型分别保存、随时切换；密钥只存服务端，前端读到的永远是打码值。模型与上下文长度均从上游地址实时拉取。"
      onClose={onClose}
      width="max-w-[920px]"
      footer={
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-[10px] leading-4 text-bone-500">
            {tab === 'text' ? (
              <>
                <KeyRound className="h-3 w-3 shrink-0" strokeWidth={1.5} />
                <span className="truncate">
                  {profile === 'private'
                    ? '私有模型（llama.cpp 等）不需要 API Key。'
                    : activeConfig?.keySet
                      ? `${activeConfig.apiKey} 已保存在服务端；输入新值可替换。`
                      : '填写服务地址与 API Key 后，即可拉取模型列表并选择。'}
                </span>
              </>
            ) : (
              <span className="truncate">生图渠道用于人物参考图生成；配置只保存在服务端，密钥不回传。</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="wb-focus h-9 rounded-[7px] border border-bone-100/10 px-4 text-[11px] text-bone-400 transition-colors hover:border-bone-100/20 hover:text-bone-100"
          >
            取消
          </button>
          {tab === 'text' && (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={busy !== null}
              className="wb-focus inline-flex h-9 items-center gap-2 rounded-[7px] bg-ember-400 px-4 text-[11px] font-medium text-ink-950 transition-colors hover:bg-ember-300 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              保存配置
            </button>
          )}
        </div>
      }
    >
      <div className="flex items-center gap-1 border-b border-white/[0.07] px-5 pt-3">
        {(
          [
            { id: 'text', label: '文本模型', detail: '角色 / 场景 / 编剧', icon: Cpu },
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
              {item.id === 'video' && (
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

      {tab === 'image' && (
        <ImageConfigPanel
          config={config?.image ?? null}
          onSave={onSaveImage}
          onTest={onTestImage}
          onNotify={onNotify}
          onClose={onClose}
        />
      )}

      {tab === 'video' && (
        <div className="px-5 py-16">
          <div className="mx-auto max-w-[420px] text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-dashed border-bone-100/15 text-bone-500">
              <Video className="h-5 w-5" />
            </span>
            <div className="mt-4 font-mono text-[8.5px] tracking-[0.2em] text-bone-500">NOT WIRED YET</div>
            <h3 className="mt-2 font-display text-[18px] text-bone-100">视频通道尚未接入</h3>
            <p className="mt-2 text-[10.5px] leading-5 text-bone-500">
              当前版本只接通文本模型与生图配置。视频 Take 会在后续步骤接入；
              这里不会展示伪造的配置或任务状态。
            </p>
          </div>
        </div>
      )}

      {tab === 'text' && (
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="border-b border-white/[0.06] px-5 py-5 lg:border-b-0 lg:border-r">
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <HudLabel>ENDPOINT</HudLabel>
                <button
                  type="button"
                  onClick={() => void probeModels(profile)}
                  disabled={probing || busy !== null || !form.baseUrl.trim()}
                  className="wb-focus inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-jade-400/25 bg-jade-400/[0.055] px-2.5 font-mono text-[8px] tracking-[0.1em] text-jade-200 transition-colors hover:bg-jade-400/[0.1] disabled:cursor-not-allowed disabled:opacity-50"
                  title="从服务地址拉取可用模型列表与上下文长度"
                >
                  {probing ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                  )}
                  拉取模型
                </button>
              </div>

              <div className="mt-3 space-y-3.5">
                <TextField
                  label="服务地址"
                  hint="OpenAI 兼容根地址；末尾的 /v1 会自动去掉"
                  value={form.baseUrl}
                  onChange={(value) => update('baseUrl', value)}
                  placeholder={
                    profile === 'private' ? 'http://127.0.0.1:8080' : 'https://your-openai-compatible-host'
                  }
                  icon={<Server className="h-3.5 w-3.5" />}
                />
                <div className="grid gap-3.5 sm:grid-cols-[minmax(0,1fr)_180px]">
                  <div>
                    <span className="flex items-center justify-between font-mono text-[8px] tracking-[0.14em] text-bone-500">
                      <span>模型</span>
                      {probe.models.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setManualModel((previous) => ({
                              ...previous,
                              [profile]: !previous[profile],
                            }))
                          }
                          className="wb-focus font-mono text-[7.5px] tracking-[0.08em] text-bone-500 transition-colors hover:text-ember-300"
                        >
                          {manualModel[profile] ? '← 返回列表选择' : '手动输入 ID'}
                        </button>
                      )}
                    </span>
                    {probe.models.length > 0 && !manualModel[profile] ? (
                      <select
                        value={form.model}
                        onChange={(event) => update('model', event.target.value)}
                        className={cx(
                          'wb-focus mt-1.5 h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] outline-none transition-colors hover:border-bone-100/20 focus:border-ember-400/35',
                          form.model ? 'text-bone-100' : 'text-bone-500',
                        )}
                      >
                        <option value="">— 从 {probe.models.length} 个模型中选择 —</option>
                        {probe.models.map((model) => (
                          <option key={model} value={model}>
                            {model}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        value={form.model}
                        onChange={(event) => update('model', event.target.value)}
                        placeholder="先拉取模型，或直接输入模型 ID"
                        spellCheck={false}
                        autoComplete="off"
                        className="wb-focus mt-1.5 h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] text-bone-100 outline-none transition-colors placeholder:text-bone-500/50 hover:border-bone-100/20 focus:border-ember-400/35"
                      />
                    )}
                    <span className="mt-1 block font-mono text-[7.5px] leading-3.5 text-bone-500/80">
                      {probe.contextWindow
                        ? `上游上下文 ${new Intl.NumberFormat('zh-CN').format(probe.contextWindow)} tokens${
                            probe.contextSource === 'props' ? ' · llama.cpp /props' : ''
                          }`
                        : '拉取后从列表选择；上下文长度会自动读取'}
                    </span>
                  </div>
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
                    <span className="mt-1 block font-mono text-[7.5px] leading-3.5 text-bone-500/80">
                      部分中转的模型只支持其中一种；报 protocol_not_supported 时切换
                    </span>
                  </label>
                </div>

                {profile === 'public' ? (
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
                      placeholder={activeConfig?.keySet ? '••••••••（已保存，输入新值替换）' : '服务端要求鉴权时填写'}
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
                ) : (
                  <div className="rounded-[6px] border border-bone-100/[0.08] bg-white/[0.015] px-3 py-2.5 text-[9.5px] leading-4 text-bone-500">
                    私有模型直连 llama.cpp 等本地推理服务，<span className="text-bone-300">不需要 API Key</span>
                    ；拉取模型列表与调用分析都只依赖服务地址。
                  </div>
                )}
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
                  hint="tokens · 拉取后自动填入"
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
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-[6px] border border-bone-100/[0.08] bg-white/[0.015] px-3 py-2.5 transition-colors hover:border-bone-100/20">
                <input
                  type="checkbox"
                  checked={form.disableThinking}
                  onChange={(event) => update('disableThinking', event.target.checked)}
                  className="wb-focus mt-0.5 h-3.5 w-3.5 shrink-0 accent-ember-400"
                />
                <span>
                  <span className="block text-[10.5px] text-bone-200">关闭思考模式</span>
                  <span className="mt-0.5 block text-[9px] leading-4 text-bone-500/80">
                    思考型模型的推理会吃光输出预算、正文为空时开启。后端会按模型自动选择可用的关闭方式
                    （Qwen / llama.cpp 用 chat_template_kwargs，OpenAI 用 reasoning_effort，
                    DeepSeek 用 thinking），被服务商忽略时自动换写法重试
                  </span>
                </span>
              </label>
              <p className="mt-2.5 text-[9px] leading-4 text-bone-500/80">
                拉取模型时会读取上游真实上下文长度（llama.cpp 走 /props，其余服务读取模型元数据）并自动填入；
                上游未报告时可手动填写。低于 128K 也能保存，切段预算会按实际值收紧并给出警告。
              </p>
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

/* ───────────────────────── 生图配置面板 ───────────────────────── */

const IMAGE_CHANNEL_META: Record<
  ImageChannel,
  { label: string; en: string; detail: string; icon: typeof Cloud }
> = {
  public: {
    label: '公共生图 API',
    en: 'PUBLIC IMAGE API',
    detail: 'OpenAI 兼容生图服务 · 地址 + Key 拉取模型',
    icon: Cloud,
  },
  workflow: {
    label: '工作流 API',
    en: 'WORKFLOW API',
    detail: 'ComfyUI 控制面板 /api/workflow · 生图与修图是两个 workflow，需分别指定',
    icon: Workflow,
  },
};

type ImageFormState = {
  baseUrl: string;
  apiKey: string;
  model: string;
  editModel: string;
  steps: string;
  editSteps: string;
  megapixels: string;
  editImageField: string;
  editImageMode: string;
};

type ImageProbeState = {
  models: string[];
  workflows: { id: string; name: string }[];
  probedBaseUrl: string;
};

const EMPTY_IMAGE_PROBE: ImageProbeState = {
  models: [],
  workflows: [],
  probedBaseUrl: '',
};

const IMAGE_MODE_OPTIONS = [
  { value: 'auto', label: '自动（先上传，失败回退 base64）' },
  { value: 'upload', label: '上传到 /upload/image 再传文件名' },
  { value: 'base64', label: '直接传 base64 data URL' },
];

function imageInitialForm(config: ImageChannelConfig | undefined, channel: ImageChannel): ImageFormState {
  const source = config ?? {
    baseUrl: '',
    apiKey: '',
    keySet: false,
    configured: false,
    model: '',
    editModel: '',
    timeoutSec: 600,
    steps: 20,
    editSteps: 20,
    megapixels: 1,
  };
  return {
    baseUrl: source.baseUrl,
    apiKey: '',
    model: source.model,
    editModel: source.editModel ?? '',
    steps: String(source.steps ?? 20),
    editSteps: String(source.editSteps ?? 20),
    megapixels: String(source.megapixels ?? 1),
    editImageField: source.editImageField ?? '',
    editImageMode: source.editImageMode ?? 'auto',
  };
}

function ImageConfigPanel({
  config,
  onSave,
  onTest,
  onNotify,
  onClose,
}: {
  config: ImageConfig | null;
  onSave: (patch: ImageConfigPatch) => Promise<ModelConfig>;
  onTest: (patch: ImageConfigPatch) => Promise<ImageTestResult>;
  onNotify: (message: string) => void;
  onClose: () => void;
}) {
  const [channel, setChannel] = useState<ImageChannel>(config?.activeChannel ?? 'public');
  const [forms, setForms] = useState<Record<ImageChannel, ImageFormState>>(() => ({
    public: imageInitialForm(config?.channels?.public, 'public'),
    workflow: imageInitialForm(config?.channels?.workflow, 'workflow'),
  }));
  const [probes, setProbes] = useState<Record<ImageChannel, ImageProbeState>>({
    public: EMPTY_IMAGE_PROBE,
    workflow: EMPTY_IMAGE_PROBE,
  });
  const [keyDirty, setKeyDirty] = useState(false);
  const [clearKey, setClearKey] = useState(false);
  const [busy, setBusy] = useState<'save' | 'probe' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);

  const form = forms[channel];
  const saved = config?.channels?.[channel];
  const probe = probes[channel];

  const update = (key: keyof ImageFormState, value: string) => {
    setForms((previous) => ({
      ...previous,
      [channel]: { ...previous[channel], [key]: value },
    }));
    setMessage(null);
  };

  const probeNow = async (target: ImageChannel) => {
    const targetForm = forms[target];
    if (!targetForm.baseUrl.trim()) {
      setMessage({ tone: 'error', text: '请先填写服务地址' });
      return;
    }
    setBusy('probe');
    setMessage(null);
    try {
      const patch: ImageConfigPatch = { channel: target, baseUrl: targetForm.baseUrl.trim() };
      if (target === 'public' && keyDirty && targetForm.apiKey.trim()) {
        patch.apiKey = targetForm.apiKey.trim();
      }
      const result = await onTest(patch);
      if (result.ok) {
        setProbes((previous) => ({
          ...previous,
          [target]: {
            models: result.models ?? [],
            workflows: target === 'workflow' ? (result.workflows ?? []) : [],
            probedBaseUrl: targetForm.baseUrl.trim(),
          },
        }));
        if (target === 'public') {
          const models = result.models ?? [];
          if (models.length === 1 && targetForm.model !== models[0]) {
            update('model', models[0]);
          }
          setMessage({ tone: 'ok', text: `拉取到 ${models.length} 个生图模型` });
        } else {
          const workflows = result.workflows ?? [];
          if (workflows.length === 1 && targetForm.model !== workflows[0].id) {
            update('model', workflows[0].id);
          }
          setMessage({ tone: 'ok', text: `拉取到 ${workflows.length} 个工作流` });
        }
      } else {
        setMessage({ tone: 'error', text: result.error || '探测失败' });
      }
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : '探测失败' });
    } finally {
      setBusy(null);
    }
  };

  const probeTarget = channel;
  const probeBase = forms[channel].baseUrl.trim();
  const probeDone = probes[channel].probedBaseUrl === probeBase && probeBase !== '';
  useEffect(() => {
    if (probeDone || !probeBase) return;
    const timer = window.setTimeout(() => void probeNow(probeTarget), 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probeTarget, probeBase, probeDone]);

  const save = async () => {
    if (!form.baseUrl.trim()) {
      setMessage({ tone: 'error', text: '请填写服务地址' });
      return;
    }
    if (channel === 'public' && !form.model.trim()) {
      setMessage({ tone: 'error', text: '请先拉取模型列表并选择，或手动输入模型 ID' });
      return;
    }
    if (channel === 'workflow' && !form.model.trim()) {
      setMessage({ tone: 'error', text: '请先拉取工作流列表并选择，或手动输入 workflow_id' });
      return;
    }
    setBusy('save');
    setMessage(null);
    try {
      const patch: ImageConfigPatch = {
        channel,
        baseUrl: form.baseUrl.trim(),
        model: form.model.trim(),
        // 公共渠道留空 = 复用生图模型；工作流渠道留空 = 该渠道不支持修图。
        editModel: form.editModel.trim(),
      };
      if (channel === 'public') {
        if (keyDirty && form.apiKey.trim()) patch.apiKey = form.apiKey.trim();
        if (clearKey && !form.apiKey.trim()) patch.clearApiKey = true;
        // 留空就写空串：服务端据此走「自动试探」。
        patch.editImageField = form.editImageField.trim();
      }
      if (channel === 'workflow') {
        const steps = Number(form.steps);
        const editSteps = Number(form.editSteps);
        const megapixels = Number(form.megapixels);
        if (!Number.isFinite(steps) || steps < 1 || steps > 100) {
          setMessage({ tone: 'error', text: '生图采样步数需在 1–100 之间' });
          setBusy(null);
          return;
        }
        if (!Number.isFinite(editSteps) || editSteps < 1 || editSteps > 100) {
          setMessage({ tone: 'error', text: '修图采样步数需在 1–100 之间' });
          setBusy(null);
          return;
        }
        if (!Number.isFinite(megapixels) || megapixels < 0.1 || megapixels > 16) {
          setMessage({ tone: 'error', text: '像素量需在 0.1–16 之间' });
          setBusy(null);
          return;
        }
        patch.steps = Math.round(steps);
        patch.editSteps = Math.round(editSteps);
        patch.megapixels = megapixels;
        patch.editImageField = form.editImageField.trim() || 'image';
        patch.editImageMode =
          form.editImageMode === 'upload' || form.editImageMode === 'base64'
            ? form.editImageMode
            : 'auto';
      }
      await onSave(patch);
      onNotify(
        channel === 'public'
          ? `公共生图 API 已保存 · 生图 ${form.model.trim()}${
              form.editModel.trim() ? ` / 修图 ${form.editModel.trim()}` : '（修图复用同一模型）'
            }`
          : `工作流 API 已保存 · 生图 ${form.model.trim()}${
              form.editModel.trim() ? ` / 修图 ${form.editModel.trim()}` : ' · 未配置修图'
            }`,
      );
      onClose();
    } catch (error) {
      setMessage({ tone: 'error', text: error instanceof Error ? error.message : '保存失败' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="px-5 py-5">
      <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] pb-3">
        <span className="mr-1 font-mono text-[8px] tracking-[0.14em] text-bone-500">CHANNEL</span>
        {(['public', 'workflow'] as const).map((id) => {
          const meta = IMAGE_CHANNEL_META[id];
          const Icon = meta.icon;
          const channelSaved = config?.channels?.[id];
          const selected = channel === id;
          const live = config?.activeChannel === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setChannel(id);
                setKeyDirty(false);
                setClearKey(false);
                setMessage(null);
              }}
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
              <span
                className="flex items-center gap-1"
                title={`生图 ${channelSaved?.capabilities?.generate ? '可用' : '未配置'} · 修图 ${
                  channelSaved?.capabilities?.edit ? '可用' : '未配置'
                }`}
              >
                <span
                  className={cx(
                    'h-1 w-1 rounded-full',
                    channelSaved?.capabilities?.generate ? 'bg-jade-400' : 'bg-bone-500/40',
                  )}
                />
                <span
                  className={cx(
                    'h-1 w-1 rounded-full',
                    channelSaved?.capabilities?.edit ? 'bg-ember-400' : 'bg-bone-500/40',
                  )}
                />
              </span>
              {live && (
                <span className="rounded border border-jade-400/25 px-1 font-mono text-[6.5px] tracking-[0.08em] text-jade-300">
                  LIVE
                </span>
              )}
            </button>
          );
        })}
        <span className="ml-auto hidden text-[9px] text-bone-500 lg:block">
          两套渠道独立保存；保存当前渠道即切换生图路由
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[8.5px] text-bone-500">
        <span className="flex items-center gap-1">
          <span
            className={cx('h-1 w-1 rounded-full', saved?.capabilities?.generate ? 'bg-jade-400' : 'bg-bone-500/40')}
          />
          生图 {saved?.model || '未配置'}
        </span>
        <span className="flex items-center gap-1">
          <span
            className={cx('h-1 w-1 rounded-full', saved?.capabilities?.edit ? 'bg-ember-400' : 'bg-bone-500/40')}
          />
          修图 {saved?.resolvedEditModel || '未配置'}
        </span>
        {channel === 'public' && saved?.editModelInherited && (
          <span className="text-bone-500/70">修图复用生图模型（公共模型自带修图能力）</span>
        )}
        {channel === 'workflow' && saved && !saved.editModel && (
          <span className="text-ember-400/80">未配置修图工作流 · 修图不可用</span>
        )}
      </div>

      <div className="mt-4 max-w-[720px]">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <HudLabel>ENDPOINT</HudLabel>
            <button
              type="button"
              onClick={() => void probeNow(channel)}
              disabled={busy !== null || !form.baseUrl.trim()}
              className="wb-focus inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-jade-400/25 bg-jade-400/[0.055] px-2.5 font-mono text-[8px] tracking-[0.1em] text-jade-200 transition-colors hover:bg-jade-400/[0.1] disabled:cursor-not-allowed disabled:opacity-50"
              title={
                channel === 'public'
                  ? '拉取可用生图模型列表'
                  : '连接工作流 API 并列出可用工作流'
              }
            >
              {busy === 'probe' ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
              )}
              {channel === 'public' ? '拉取模型' : '拉取工作流'}
            </button>
          </div>

          <div className="mt-3 space-y-3.5">
            <TextField
              label="服务地址"
              hint={
                channel === 'public'
                  ? 'OpenAI 兼容生图根地址；末尾的 /v1 会自动去掉'
                  : '工作流 API 根地址（自动读取 /api/workflow/list）'
              }
              value={form.baseUrl}
              onChange={(value) => update('baseUrl', value)}
              placeholder={
                channel === 'workflow'
                  ? 'https://your-workflow-host:8443'
                  : 'https://your-image-api-host'
              }
              icon={<Server className="h-3.5 w-3.5" />}
            />

            {channel === 'public' ? (
              <>
                <TextField
                  label="生图模型"
                  hint="从上游 /v1/models 拉取后选择；生图调用使用该模型"
                  value={form.model}
                  onChange={(value) => update('model', value)}
                  placeholder="先拉取模型，或直接输入模型 ID"
                />
                {probe.models.length > 0 && (
                  <select
                    value={form.model}
                    onChange={(event) => update('model', event.target.value)}
                    className={cx(
                      'wb-focus h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] outline-none transition-colors hover:border-bone-100/20 focus:border-ember-400/35',
                      form.model ? 'text-bone-100' : 'text-bone-500',
                    )}
                  >
                    <option value="">— 从 {probe.models.length} 个模型中选择 —</option>
                    {probe.models.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                )}
                <TextField
                  label="修图模型（可选）"
                  hint="公共模型通常自带修图能力；留空即复用上面的生图模型。个别服务把修图拆成独立模型时在此填写。"
                  value={form.editModel}
                  onChange={(value) => update('editModel', value)}
                  placeholder={form.model ? `留空 = 复用 ${form.model}` : '留空即复用生图模型'}
                />
                {probe.models.length > 0 && (
                  <select
                    value={form.editModel}
                    onChange={(event) => update('editModel', event.target.value)}
                    className={cx(
                      'wb-focus h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] outline-none transition-colors hover:border-bone-100/20 focus:border-ember-400/35',
                      form.editModel ? 'text-bone-100' : 'text-bone-500',
                    )}
                  >
                    <option value="">— 修图复用生图模型（推荐）—</option>
                    {probe.models.map((model) => (
                      <option key={model} value={model}>
                        {model}
                      </option>
                    ))}
                  </select>
                )}
                <TextField
                  label="多图字段名（可选）"
                  hint="参考图多于一张时，发给上游的图片字段名。留空自动依次试 image → image[] → images → image1/image2；上游有怪癖时在此指定。"
                  value={form.editImageField}
                  onChange={(value) => update('editImageField', value)}
                  placeholder="留空 = 自动试探"
                />
                <div>
                  <TextField
                    label="API Key"
                    hint={
                      saved?.keySet && !clearKey
                        ? `已保存：${saved.apiKey} · 留空表示不修改`
                        : '仅保存在服务端 config/model-config.json（chmod 600）'
                    }
                    value={form.apiKey}
                    onChange={(value) => {
                      update('apiKey', value);
                      setKeyDirty(true);
                      if (value) setClearKey(false);
                    }}
                    placeholder={saved?.keySet ? '••••••••（已保存，输入新值替换）' : '服务端要求鉴权时填写'}
                    type="password"
                    icon={<KeyRound className="h-3.5 w-3.5" />}
                  />
                  {saved?.keySet && (
                    <button
                      type="button"
                      onClick={() => {
                        setClearKey((value) => !value);
                        setForms((previous) => ({
                          ...previous,
                          [channel]: { ...previous[channel], apiKey: '' },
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
              </>
            ) : (
              <>
                <TextField
                  label="生图工作流"
                  hint="从 /api/workflow/list 拉取后选择；提交时作为 workflow_id（空图起稿用）"
                  value={form.model}
                  onChange={(value) => update('model', value)}
                  placeholder="先拉取工作流，或直接输入 workflow_id"
                />
                {probe.workflows.length > 0 && (
                  <select
                    value={form.model}
                    onChange={(event) => update('model', event.target.value)}
                    className={cx(
                      'wb-focus h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] outline-none transition-colors hover:border-bone-100/20 focus:border-ember-400/35',
                      form.model ? 'text-bone-100' : 'text-bone-500',
                    )}
                  >
                    <option value="">— 从 {probe.workflows.length} 个工作流中选择 —</option>
                    {probe.workflows.map((workflow) => (
                      <option key={workflow.id} value={workflow.id}>
                        {workflow.name && workflow.name !== workflow.id
                          ? `${workflow.name}（${workflow.id}）`
                          : workflow.id}
                      </option>
                    ))}
                  </select>
                )}
                <div className="rounded-[6px] border border-ember-400/20 bg-ember-400/[0.03] p-3">
                  <TextField
                    label="修图工作流"
                    hint="独立于生图的第二个 workflow（如 Qwen-Image-Edit）。留空 = 该渠道不支持修图，不会拿生图工作流顶替。"
                    value={form.editModel}
                    onChange={(value) => update('editModel', value)}
                    placeholder="留空表示不启用修图"
                  />
                  {probe.workflows.length > 0 && (
                    <select
                      value={form.editModel}
                      onChange={(event) => update('editModel', event.target.value)}
                      className={cx(
                        'wb-focus mt-2 h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[11px] outline-none transition-colors hover:border-bone-100/20 focus:border-ember-400/35',
                        form.editModel ? 'text-bone-100' : 'text-bone-500',
                      )}
                    >
                      <option value="">— 不启用修图 —</option>
                      {probe.workflows.map((workflow) => (
                        <option key={workflow.id} value={workflow.id}>
                          {workflow.name && workflow.name !== workflow.id
                            ? `${workflow.name}（${workflow.id}）`
                            : workflow.id}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    <TextField
                      label="图片输入字段"
                      hint="修图工作流里接收原图的变量名"
                      value={form.editImageField}
                      onChange={(value) => update('editImageField', value)}
                      placeholder="image"
                    />
                    <label className="block">
                      <span className="font-mono text-[8px] tracking-[0.12em] text-bone-500">图片传入方式</span>
                      <select
                        value={form.editImageMode}
                        onChange={(event) => update('editImageMode', event.target.value)}
                        className="wb-focus mt-1 h-9 w-full rounded-[6px] border border-bone-100/12 bg-ink-950/55 px-2.5 text-[10.5px] text-bone-100 outline-none transition-colors hover:border-bone-100/20 focus:border-ember-400/35"
                      >
                        {IMAGE_MODE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <TextField
                    label="生图步数"
                    hint="steps，1–100"
                    value={form.steps}
                    onChange={(value) => update('steps', value)}
                    placeholder="20"
                  />
                  <TextField
                    label="修图步数"
                    hint="editSteps，1–100"
                    value={form.editSteps}
                    onChange={(value) => update('editSteps', value)}
                    placeholder="20"
                  />
                  <TextField
                    label="像素量（百万）"
                    hint="megapixels，仅生图"
                    value={form.megapixels}
                    onChange={(value) => update('megapixels', value)}
                    placeholder="1"
                  />
                </div>
                <div className="rounded-[6px] border border-bone-100/[0.08] bg-white/[0.015] px-3 py-2.5 text-[10px] leading-5 text-bone-500">
                  生图走 <span className="font-mono text-bone-300">/api/workflow/generate</span>（提示词 + 画幅 +
                  步数）；修图走同一个提交端点，但换成<b className="text-bone-300">修图工作流</b>并把原图按上面的字段
                  传进去——两者的 workflow_id、输入参数、步数都是分开的。
                </div>
              </>
            )}
          </div>
        </section>

        {channel === 'workflow' && probe.workflows.length > 0 && (
          <section className="mt-4 rounded-[7px] border border-jade-400/20 bg-jade-400/[0.03] p-3.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-bone-300">
              <span className="font-mono text-[9px] tracking-[0.12em] text-jade-300">WORKFLOW API</span>
              <span className="text-bone-500">{probe.workflows.length} 个可用工作流 · 点击设为生图工作流</span>
            </div>
            <div className="mt-2 flex max-h-[120px] flex-wrap gap-1 overflow-y-auto">
              {probe.workflows.slice(0, 40).map((workflow) => (
                <button
                  key={workflow.id}
                  type="button"
                  onClick={() => update('model', workflow.id)}
                  className={cx(
                    'wb-focus rounded-[3px] border px-1.5 py-0.5 font-mono text-[8.5px] transition-colors',
                    form.model === workflow.id
                      ? 'border-ember-400/35 bg-ember-400/[0.07] text-bone-100'
                      : 'border-bone-100/[0.08] text-bone-400 hover:border-bone-100/20',
                  )}
                  title={workflow.name}
                >
                  {workflow.id}
                </button>
              ))}
            </div>
          </section>
        )}

        {message && (
          <div
            className={cx(
              'mt-3 flex items-start gap-2 rounded-[6px] border px-3 py-2 text-[10.5px] leading-4',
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

        <section className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-white/[0.06] pt-4">
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy !== null}
            className="wb-focus inline-flex h-9 items-center gap-2 rounded-[7px] bg-ember-400 px-4 text-[11px] font-medium text-ink-950 transition-colors hover:bg-ember-300 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {busy === 'save' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            保存生图配置
          </button>
          <span className="text-[9px] leading-4 text-bone-500">
            保存当前渠道即切换图像路由；生图与修图分别按上面的模型/工作流走，互不顶替。
          </span>
        </section>
      </div>
    </div>
  );
}
