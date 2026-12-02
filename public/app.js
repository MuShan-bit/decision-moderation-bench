/* 决策模型测试跑分台 —— 纯原生前端逻辑（零依赖，无 CDN）
 * 双模运行：
 * - server 模式（npm start）：完整后端跑分 / 单条体验 / 历史管理 / 导入对比 / 多格式导出；
 * - static 模式（GitHub Pages 展示台）：加载历代日期版本快照，支持版本切换、单数据集视图隔离、本地 JSON 拖拽导入对比、CSV/MD/HTML/PDF 导出。
 */
import {
  normalizeRunSummary,
  inferDatasetId,
  defaultDatasetName,
  resultToCsv,
  resultToMarkdown,
  resultToHtml,
  compareToMarkdown,
  compareToHtml,
} from './report-export.mjs';

(() => {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PAGE_SIZES = { default: 20 };
  const CAT_COLORS = {
    safe: '#34d399',
    insult: '#fb923c',
    hate: '#f87171',
    sexual: '#f472b6',
    violence: '#ef4444',
    illegal: '#a78bfa',
    spam: '#fbbf24',
    privacy: '#38bdf8',
    unsafe: '#f97316',
  };

  const state = {
    mode: 'server', // 'server' | 'static'
    config: null,
    health: null,
    result: null, // 当前展示的跑分结果
    runId: null,
    pollTimer: null,
    elapsedTimer: null,
    runStartedAt: 0,
    running: false,
    revealAll: false,
    revealed: new Set(),
    filter: 'all',
    category: 'all',
    search: '',
    page: 1,
    pageSize: PAGE_SIZES.default,
    categories: [],
    // provider -> 可用模型列表（后端 /api/config 下发，用于级联筛选）
    providerModels: null,
    // 即将下线模型元数据 & 支持图像的模型列表
    deprecatedModels: {},
    imageModels: ['decision-model', 'clef-omni', 'DMIND/Kairos'],
    // 数据集档案：text / text-image / unsafebench / nsfw-image / custom
    datasets: [],
    datasetId: null,
    // 当前展示结果所属的数据集（历史结果可能不是当前选择的数据集）
    resultDatasetId: null,
    // GitHub Pages 静态多版本展示台状态
    versions: [],
    currentVersion: null,
    currentVersionDir: null,
    staticManifestRuns: [],
    staticRunCache: new Map(),
    // 严格单数据集视图：仅展示当前选中的单个数据集，绝不混排多数据集
    historyDatasetFilter: null,
    serverDatasets: [],
    // 本地导入的 CLI JSON 跑分（纯浏览器内存，不上传）
    importedRuns: new Map(),
    importedSummaries: [],
    // 跑分记录 / 多模型对比
    history: [],
    latestRunId: null,
    historyTotal: 0,
    historyPage: 1,
    historyPages: 1,
    historyCache: new Map(),
    selectedRuns: new Set(),
    compareInitialized: false,
  };

  const COMPARE_MAX = 6;
  const HISTORY_PAGE_SIZE = 6;
  const DATASET_ORDER = [
    'text',
    'text-image',
    'text-image-baseline',
    'unsafebench',
    'nsfw-image',
    'vision-food',
    'vision-pets',
    'vision-beans',
    'vision-eurosat',
    'finance-sentiment',
    'finance-phrasebank',
    'finance-events',
  ];
  const RUN_COLORS = ['#5eead4', '#fbbf24', '#f472b6', '#a78bfa', '#38bdf8', '#fb923c', '#34d399', '#f87171'];

  const $ = (id) => document.getElementById(id);

  // ------------------------------------------------------------------
  // 基础工具
  // ------------------------------------------------------------------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function svg(tag, attrs, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value !== undefined && value !== null) node.setAttribute(key, String(value));
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function fmtPct(value, digits = 1) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return `${(n * 100).toFixed(digits)}%`;
  }

  function fmtNum(value, digits = 0) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    return n.toFixed(digits);
  }

  function fmtMs(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '—';
    if (n < 1) return '<1ms';
    if (n < 1000) return `${Math.round(n)}ms`;
    return `${(n / 1000).toFixed(2)}s`;
  }

  function fmtDuration(ms) {
    const n = Number(ms);
    if (!Number.isFinite(n) || n < 0) return '—';
    if (n < 1000) return `${Math.round(n)}ms`;
    if (n < 60000) return `${(n / 1000).toFixed(1)}s`;
    return `${Math.floor(n / 60000)}m${Math.round((n % 60000) / 1000)}s`;
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const pad = (v) => String(v).padStart(2, '0');
    return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function activeLabelDefs(result = state.result) {
    if (Array.isArray(result?.config?.labels) && result.config.labels.length) {
      return result.config.labels;
    }
    return null;
  }

  function findLabelDef(code, runs = null) {
    const active = activeLabelDefs();
    if (active) {
      const hit = active.find((item) => item && item.code === code);
      if (hit) return hit;
    }
    if (Array.isArray(runs)) {
      for (const run of runs) {
        if (Array.isArray(run?.labels)) {
          const hit = run.labels.find((item) => item && item.code === code);
          if (hit) return hit;
        }
      }
    }
    for (const run of state.historyCache.values()) {
      if (Array.isArray(run?.labels)) {
        const hit = run.labels.find((item) => item && item.code === code);
        if (hit) return hit;
      }
    }
    const item = (state.categories || []).find((c) => c.code === code);
    return item || null;
  }

  function catLabel(code, runs = null) {
    const def = findLabelDef(code, runs);
    if (def?.label) return def.label;
    if (code === 'unsafe') return '不安全（二分类）';
    return code;
  }

  function catColor(code, index = 0, runs = null) {
    if (CAT_COLORS[code]) return CAT_COLORS[code];
    const def = findLabelDef(code, runs);
    if (def?.color) return def.color;
    return RUN_COLORS[index % RUN_COLORS.length];
  }

  function chip(code) {
    const label = catLabel(code);
    const node = el('span', `chip ${CAT_COLORS[code] ? code : 'custom'}`, label);
    if (!CAT_COLORS[code]) {
      node.style.setProperty('--cat', catColor(code));
    }
    node.title = `${label}（${code}）`;
    return node;
  }

  function chipsFor(list, max = 4) {
    const wrap = el('span', 'chips');
    const codes = Array.isArray(list) ? list.slice(0, max) : [];
    if (!codes.length) {
      wrap.appendChild(el('span', 'chip plain', '—'));
      return wrap;
    }
    for (const code of codes) wrap.appendChild(chip(code));
    return wrap;
  }

  function showToast(message, type = 'error', timeout = 4200) {
    const box = $('toasts');
    if (!box) return;
    const node = el('div', `toast ${type}`);
    node.appendChild(el('span', '', message));
    box.appendChild(node);
    setTimeout(() => {
      node.classList.add('hide');
      setTimeout(() => node.remove(), 240);
    }, timeout);
  }

  function setErrorBanner(message) {
    const banner = $('errorBanner');
    const text = $('errorBannerText');
    if (!banner || !text) return;
    if (message) {
      text.textContent = message;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  async function api(path, options = {}) {
    const opts = { ...options, headers: { ...(options.headers || {}) } };
    if (opts.body !== undefined && !opts.headers['Content-Type']) {
      opts.headers['Content-Type'] = 'application/json';
    }
    let res;
    try {
      res = await fetch(path, { cache: 'no-store', ...opts });
    } catch (error) {
      throw new Error(`无法连接后端（${error && error.message ? error.message : error}）`);
    }
    const text = await res.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!res.ok) {
      const message = (body && body.error) || body?.message || `HTTP ${res.status}`;
      const err = new Error(message);
      err.status = res.status;
      err.code = body && body.code;
      throw err;
    }
    return body;
  }

  // ------------------------------------------------------------------
  // 顶部状态 / 配置
  // ------------------------------------------------------------------
  function setConn(status, text) {
    const pill = $('connStatus');
    const label = $('connText');
    if (!pill || !label) return;
    pill.classList.remove('loading', 'online', 'demo', 'offline');
    if (status === 'online') pill.classList.add('online');
    else if (status === 'demo') pill.classList.add('demo');
    else if (status === 'offline') pill.classList.add('offline');
    else pill.classList.add('loading');
    label.textContent = text;
  }

  function datasetMetaById(id, config = state.config) {
    const datasets = Array.isArray(config?.datasets) ? config.datasets : [];
    return datasets.find((item) => item.id === id) || null;
  }

  function currentDatasetMeta() {
    return datasetMetaById(state.datasetId);
  }

  function datasetAllowedProviders(meta) {
    if (!meta || !Array.isArray(meta.providers) || !meta.providers.length) return null;
    return meta.providers;
  }

  function setBadges(health, config) {
    const provider = health?.provider || config?.defaultProvider || '—';
    const model = health?.model || config?.defaultModel || '—';
    const meta = datasetMetaById(state.datasetId, config) || config?.dataset;
    const datasetCount = meta?.sampleCount ?? config?.datasetTotal ?? health?.dataset?.total ?? '—';
    const datasetName = meta?.name ? `${meta.name} · ` : '';
    if ($('badgeProvider')) $('badgeProvider').textContent = `provider · ${provider}`;
    if ($('badgeModel')) $('badgeModel').textContent = `model · ${model}`;
    if ($('badgeDataset')) $('badgeDataset').textContent = `数据集 · ${datasetName}${datasetCount} 条`;
  }

  function updateMockBanner(providerName) {
    const banner = $('mockBanner');
    if (!banner) return;
    const provider = providerName || $('providerSelect')?.value || state.config?.defaultProvider;
    const isMock = provider === 'mock';
    banner.hidden = !isMock;
    if (isMock) {
      const text = $('mockBannerText');
      if (text) {
        text.textContent =
          '当前使用 mock provider：跑分结果由本地模拟器生成，仅用于界面演示，不代表真实模型能力。';
      }
    }
  }

  function modelDeprecation(modelName) {
    const map = state.deprecatedModels || {};
    return modelName && Object.prototype.hasOwnProperty.call(map, modelName) ? map[modelName] : null;
  }

  function isImageModel(modelName) {
    const name = String(modelName || '').trim();
    if (!name) return false;
    const allowed = Array.isArray(state.imageModels) && state.imageModels.length
      ? state.imageModels
      : ['decision-model', 'clef-omni'];
    return allowed.includes(name) || name.includes('clef-omni');
  }

  function modelsForProvider(providerName) {
    const mapped = state.providerModels && state.providerModels[providerName];
    let models = Array.isArray(mapped) && mapped.length
      ? [...mapped]
      : providerName === 'mock'
        ? ['mock-rule-v1']
        : Array.isArray(state.config?.models)
          ? [...state.config.models]
          : [];
    // 图像数据集只展示支持图片输入的模型（排除仅文本的 decision-model-preview）
    if (currentDatasetMeta()?.modality === 'image') {
      models = models.filter((name) => isImageModel(name));
    }
    return models;
  }

  function updateModelWarn(modelName) {
    const warn = $('modelWarn');
    if (!warn) return;
    const dep = modelDeprecation(modelName);
    if (dep) {
      warn.textContent = dep.message || `${modelName} ${dep.label || '即将下线'}，建议迁移至 ${dep.replacement || '新版本'}。`;
      warn.hidden = false;
      return;
    }
    warn.hidden = true;
  }

  /** Provider → Model 级联：切换 provider 时只展示该 provider 能用的模型 */
  function refreshModelOptions(providerName, preferred) {
    const modelSelect = $('modelSelect');
    if (!modelSelect) return;
    const models = modelsForProvider(providerName);
    modelSelect.textContent = '';
    for (const name of models) {
      const dep = modelDeprecation(name);
      const label = dep ? `${name}（${dep.label || '即将下线'}）` : name;
      const option = el('option', '', label);
      option.value = name;
      if (dep?.message) option.title = dep.message;
      modelSelect.appendChild(option);
    }
    if (!models.length) {
      const option = el('option', '', '当前 provider 无可用模型');
      option.value = '';
      option.disabled = true;
      modelSelect.appendChild(option);
    }
    const wanted = models.includes(preferred) ? preferred : models[0];
    if (wanted) modelSelect.value = wanted;
    modelSelect.disabled = models.length === 0;
    updateModelWarn(modelSelect.value);
  }

  function updateProviderWarn(providerName) {
    const warn = $('apiKeyWarn');
    if (!warn) return;
    const health = state.health || {};
    if (providerName === 'bamboonode' && health.bamboonodeKeyConfigured === false) {
      warn.textContent = '未检测到 BAMBOONODE_API_KEY，选择该 provider 会返回配置错误；请在 .env 中配置网关 Key。';
      warn.hidden = false;
      return;
    }
    if (providerName === 'jev' && health.jevKeyConfigured === false) {
      warn.textContent = '未检测到 JEVMODEL_API_KEY，选择该 provider 会返回配置错误；请在 .env 中配置 Jev 官方网关 Key。';
      warn.hidden = false;
      return;
    }
    if (
      providerName === 'cloudflare' &&
      (health.cloudflareKeyConfigured === false || health.cloudflareAccountConfigured === false)
    ) {
      warn.textContent =
        '未检测到 CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID，选择该 provider 会返回配置错误；请在 .env 中配置 Cloudflare Workers AI 凭据。';
      warn.hidden = false;
      return;
    }
    if (providerName === 'minara' && health.minaraKeyConfigured === false) {
      warn.textContent =
        '未检测到 MINARA_API_KEY / KAIROS_API_KEY，选择 minara (DMIND/Kairos) 会返回配置错误；请在 .env 中配置 Minara Cloud Key。';
      warn.hidden = false;
      return;
    }
    if (providerName === 'dashscope' && health.apiKeyConfigured === false) {
      warn.textContent = '未检测到 DASHSCOPE_API_KEY（百炼），选择 dashscope 会返回配置错误。';
      warn.hidden = false;
      return;
    }
    warn.hidden = true;
  }

  function refreshProviderOptions(preferred) {
    const cfg = state.config || {};
    const allProviders = Array.isArray(cfg.providers) ? cfg.providers : ['mock'];
    const allowed = datasetAllowedProviders(currentDatasetMeta());
    const providers = allowed
      ? allProviders.filter((name) => allowed.includes(name))
      : allProviders;
    const providerSelect = $('providerSelect');
    if (!providerSelect) return null;
    providerSelect.textContent = '';
    for (const name of providers) {
      const option = el('option', '', name);
      option.value = name;
      providerSelect.appendChild(option);
    }
    if (!providers.length) {
      const option = el('option', '', '当前数据集无可用 provider');
      option.value = '';
      option.disabled = true;
      providerSelect.appendChild(option);
      providerSelect.disabled = true;
    } else {
      providerSelect.disabled = false;
      const wanted = providers.includes(preferred)
        ? preferred
        : providers.includes(cfg.defaultProvider)
          ? cfg.defaultProvider
          : providers[0];
      providerSelect.value = wanted;
    }
    refreshModelOptions(providerSelect.value || cfg.defaultProvider, cfg.defaultModel);
    return providerSelect.value;
  }

  function refreshLimitOptions(meta) {
    const select = $('limitSelect');
    if (!select) return;
    const count = Number(meta?.sampleCount) || 0;
    const current = select.value || 'all';
    const choices = [['all', count ? `全部（${count} 条）` : '全部']];
    for (const value of [100, 200, 400, 800]) {
      if (!count || value <= count) choices.push([String(value), String(value)]);
    }
    choices.push(['custom', '自定义…']);
    select.textContent = '';
    for (const [value, label] of choices) {
      const option = el('option', '', label);
      option.value = value;
      select.appendChild(option);
    }
    select.value = choices.some(([value]) => value === current) ? current : 'all';
  }

  function updateDatasetWarn(meta) {
    const warn = $('datasetWarn');
    if (!warn) return;
    const imageModelsText = (state.imageModels && state.imageModels.length ? state.imageModels : ['decision-model', 'clef-omni']).join(' / ');
    const providerNote = meta && Array.isArray(meta.providers) && meta.providers.length
      ? `当前仅允许 ${meta.providers.join(' / ')}（${imageModelsText}）。`
      : '';
    if (meta && meta.labelMode === 'binary') {
      warn.textContent = `数据集「${meta.name}」为 safe/unsafe 二分类评测集：请求体只包含 safe、unsafe 两个选项，不发送细分类别。${providerNote}`;
      warn.hidden = false;
    } else if (meta && meta.labelMode === 'multiclass') {
      const clsCount = Array.isArray(meta.labels) ? meta.labels.length : '';
      warn.textContent = `数据集「${meta.name}」为多分类视觉决策评测集${clsCount ? `（${clsCount} 类）` : ''}：按该数据集 schema.json 规范进行 Top-1 分类与置信度校准测评。${providerNote}`;
      warn.hidden = false;
    } else if (providerNote) {
      warn.textContent = `数据集「${meta.name}」为图像评测集，${providerNote}选择其他 provider 或纯文本模型会被后端拒绝。`;
      warn.hidden = false;
    } else {
      warn.hidden = true;
    }
  }

  function applyDatasetSelection() {
    const select = $('datasetSelect');
    if (!select) return;
    state.datasetId = select.value;
    const meta = currentDatasetMeta();
    const provider = refreshProviderOptions($('providerSelect')?.value || state.config?.defaultProvider);
    refreshLimitOptions(meta);
    updateDatasetWarn(meta);
    updateProviderWarn(provider);
    updateMockBanner();
    setBadges(state.health, state.config);
  }

  function populateControls() {
    const cfg = state.config || {};

    // 数据集优先：文本 / 文本图像 / NSFW 实拍图像 / 自定义；图像集只允许 clef-omni
    const datasets = Array.isArray(cfg.datasets) ? cfg.datasets : [];
    const datasetSelect = $('datasetSelect');
    if (datasetSelect) {
      datasetSelect.textContent = '';
      for (const item of datasets) {
        const label = item.available
          ? `${item.name}（${item.sampleCount} 条）`
          : `${item.name}（未就绪）`;
        const option = el('option', '', label);
        option.value = item.id;
        option.disabled = !item.available;
        if (item.description) option.title = item.description;
        datasetSelect.appendChild(option);
      }
      const preferred = datasets.some((item) => item.id === cfg.defaultDataset && item.available)
        ? cfg.defaultDataset
        : datasets.find((item) => item.available)?.id;
      if (preferred) datasetSelect.value = preferred;
      state.datasetId = datasetSelect.value || cfg.defaultDataset || null;
    } else {
      state.datasetId = cfg.defaultDataset || null;
    }
    const meta = currentDatasetMeta();

    refreshProviderOptions(cfg.defaultProvider);

    const concurrencySelect = $('concurrencySelect');
    const options = Array.isArray(cfg.concurrencyOptions) && cfg.concurrencyOptions.length
      ? cfg.concurrencyOptions
      : [1, 2, 4, 8];
    if (concurrencySelect) {
      concurrencySelect.textContent = '';
      for (const n of options) {
        const option = el('option', '', n);
        option.value = String(n);
        concurrencySelect.appendChild(option);
      }
      const picked = options.includes(4) ? 4 : options[Math.min(1, options.length - 1)];
      concurrencySelect.value = String(picked);
    }

    refreshLimitOptions(meta);
    if (cfg.limitDefault) {
      const limitSelect = $('limitSelect');
      if (limitSelect && [...limitSelect.options].some((o) => o.value === String(cfg.limitDefault))) {
        limitSelect.value = String(cfg.limitDefault);
      }
    }

    updateDatasetWarn(meta);
    updateProviderWarn($('providerSelect')?.value || cfg.defaultProvider);
    updateMockBanner();
  }

  function renderTaxonomy(customLabels = null) {
    const legend = $('taxonomyLegend');
    if (!legend) return;
    legend.textContent = '';
    const list = Array.isArray(customLabels) && customLabels.length ? customLabels : state.categories;
    list.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const node = el('span', 'tax-chip');
      const color = CAT_COLORS[item.code]
        ? `var(--cat-${item.code})`
        : item.color || RUN_COLORS[idx % RUN_COLORS.length];
      node.style.setProperty('--cat', color);
      node.appendChild(el('i'));
      node.appendChild(el('span', '', item.label || item.code));
      const code = el('code', '', item.code);
      node.appendChild(code);
      legend.appendChild(node);
    });
  }

  // ------------------------------------------------------------------
  // 总览 / KPI
  // ------------------------------------------------------------------
  function kpiCard(label, value, sub, accent) {
    const card = el('div', 'kpi');
    if (accent) card.dataset.accent = accent;
    card.appendChild(el('div', 'kpi-label', label));
    card.appendChild(el('div', 'kpi-value', value));
    if (sub) card.appendChild(el('div', 'kpi-sub', sub));
    return card;
  }

  function renderOverview(result) {
    const loading = $('overviewLoading');
    const empty = $('overviewEmpty');
    const kpiGrid = $('kpiGrid');
    if (!kpiGrid) return;
    kpiGrid.textContent = '';
    if (loading) loading.hidden = true;
    if (!result) {
      if (empty) empty.hidden = false;
      kpiGrid.hidden = true;
      if ($('chartGrid')) $('chartGrid').hidden = true;
      if ($('categoryPanel')) $('categoryPanel').hidden = true;
      if ($('sourcePanel')) $('sourcePanel').hidden = true;
      if ($('resultMeta')) $('resultMeta').textContent = '';
      return;
    }
    if (empty) empty.hidden = true;
    kpiGrid.hidden = false;

    const m = result.metrics || {};
    const b = m.binary || {};
    const lat = m.latency || {};
    const tokens = m.tokens || {};
    const cal = m.calibration || null;
    const isMulti = result.config?.labelMode === 'multiclass';
    const acc = Number(b.accuracy) || 0;
    const accAccent = acc >= 0.8 ? 'ok' : acc >= 0.6 ? 'warn' : 'danger';

    const cards = isMulti
      ? [
          kpiCard('Top-1 准确率', fmtPct(b.accuracy), `有效 ${b.valid ?? 0} / ${b.total ?? 0} 条`, accAccent),
          kpiCard('Macro Precision', fmtPct(b.precision), `${result.config?.labels?.length || Object.keys(m.perCategory || {}).length} 类宏平均`, 'cyan'),
          kpiCard('Macro Recall', fmtPct(b.recall), `Weighted F1 ${fmtPct(m.weightedCategoryF1 ?? b.f1)}`, 'warn'),
          kpiCard('Macro F1', fmtPct(m.macroCategoryF1 ?? b.f1), `microF1 ${fmtPct(m.microCategoryF1)}`, 'violet'),
        ]
      : [
          kpiCard('准确率 Accuracy', fmtPct(b.accuracy), `有效 ${b.valid ?? 0} / ${b.total ?? 0} 条`, accAccent),
          kpiCard('精确率 Precision', fmtPct(b.precision), `TP ${b.tp ?? 0} · FP ${b.fp ?? 0}`, 'cyan'),
          kpiCard('召回率 Recall', fmtPct(b.recall), `FN ${b.fn ?? 0} 条漏判`, 'warn'),
          kpiCard('F1', fmtPct(b.f1), `macroF1 ${fmtPct(m.macroCategoryF1)}`, 'violet'),
        ];

    if (cal && cal.count > 0 && cal.ece !== null && cal.ece !== undefined) {
      const eceAccent = cal.ece <= 0.08 ? 'ok' : cal.ece <= 0.18 ? 'warn' : 'danger';
      const hi90 = cal.highConf90 && cal.highConf90.count > 0
        ? `≥0.9 准 ${fmtPct(cal.highConf90.accuracy)} · 覆盖 ${fmtPct(cal.highConf90.coverage)}`
        : `有效置信度 ${cal.count} 条`;
      cards.push(kpiCard('校准误差 ECE', fmtNum(cal.ece, 3), hi90, eceAccent));
    }

    cards.push(
      kpiCard('解析成功率', fmtPct(b.parseSuccessRate), `解析失败 ${b.parseFail ?? 0} 条`, 'cyan'),
      kpiCard('P50 延迟', fmtMs(lat.p50), `均值 ${fmtMs(lat.mean)}`),
      kpiCard('P95 延迟', fmtMs(lat.p95), `P99 ${fmtMs(lat.p99)}`),
      kpiCard('吞吐', `${fmtNum(lat.throughputRps, 1)} req/s`, `总耗时 ${fmtDuration(lat.totalWallMs)}`, 'violet'),
      kpiCard('Tokens', fmtNum(tokens.total), `平均 ${fmtNum(tokens.avgTotal, 0)} / 条`),
      kpiCard('调用错误', `${b.errors ?? 0}`, `样本 ${b.total ?? 0} 条 · 模拟 ${result.simulated ? '是' : '否'}`, (b.errors || 0) > 0 ? 'warn' : 'ok'),
    );
    for (const card of cards) kpiGrid.appendChild(card);

    renderResultMeta(result);
  }

  function renderResultMeta(result) {
    const wrap = $('resultMeta');
    if (!wrap) return;
    wrap.textContent = '';
    const modelDep = modelDeprecation(result.model);
    const labelModeText = result.config?.labelMode === 'binary'
      ? 'safe / unsafe 二分类'
      : result.config?.labelMode === 'multiclass'
        ? `多分类决策（${result.config?.labels?.length || Object.keys(result.metrics?.perCategory || {}).length} 类）`
        : '细分类别';
    const items = [
      ['run', result.runId],
      ['数据集', result.config?.datasetName || result.config?.dataset
        || ((Number(result.config?.imageCount) || 0) > 0 ? 'text-image（旧结果）' : '—')],
      ['判定', labelModeText],
      ['模型', `${result.provider} · ${result.model}${modelDep ? `（${modelDep.label || '即将下线'}）` : ''}`],
      ['并发', String(result.config?.concurrency ?? '—')],
      ['样本', String(result.config?.limit ?? '—')],
      ['开始', fmtTime(result.startedAt)],
      ['耗时', fmtDuration(result.metrics?.latency?.totalWallMs)],
    ];
    for (const [label, value] of items) {
      const node = el('span', 'meta-chip');
      node.appendChild(el('strong', '', label));
      node.appendChild(document.createTextNode(` ${value}`));
      wrap.appendChild(node);
    }
  }

  // ------------------------------------------------------------------
  // 图表：延迟直方图
  // ------------------------------------------------------------------
  function chartEmpty(target, message) {
    target.textContent = '';
    target.appendChild(el('div', 'chart-empty', message || '暂无可绘制的数据'));
  }

  function renderLatencyChart(result) {
    const target = $('latencyChart');
    if (!target) return;
    const records = Array.isArray(result.records) ? result.records : [];
    const values = records
      .map((r) => Number(r.latencyMs))
      .filter((v) => Number.isFinite(v) && v >= 0);
    if (!values.length) return chartEmpty(target, '没有有效的延迟数据');

    const lat = result.metrics?.latency || {};
    const p50 = Number(lat.p50) || 0;
    const p95 = Number(lat.p95) || 0;
    const maxVal = Math.max(p95 * 1.35, 300, Math.min(2000, Math.max(...values)));
    const binCount = 18;
    const binW = maxVal / binCount;
    const bins = new Array(binCount).fill(0);
    for (const v of values) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor(v / binW)));
      bins[idx] += 1;
    }
    const yMax = Math.max(1, ...bins);

    const W = 640;
    const H = 280;
    const M = { left: 42, right: 14, top: 22, bottom: 38 };
    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '延迟直方图' });
    target.textContent = '';
    target.appendChild(root);

    for (let i = 0; i <= 4; i += 1) {
      const y = M.top + (plotH * i) / 4;
      root.appendChild(svg('line', { x1: M.left, y1: y, x2: W - M.right, y2: y, class: 'grid-line' }));
      root.appendChild(svg('text', { x: M.left - 7, y: y + 4, 'text-anchor': 'end' }, String(Math.round((yMax * (4 - i)) / 4))));
    }

    const barGap = 2;
    const barW = Math.max(2, plotW / binCount - barGap);
    for (let i = 0; i < binCount; i += 1) {
      const h = (bins[i] / yMax) * plotH;
      const x = M.left + (plotW * i) / binCount;
      const y = M.top + plotH - h;
      const rect = svg('rect', {
        x: x.toFixed(1),
        y: y.toFixed(1),
        width: barW.toFixed(1),
        height: Math.max(0, h).toFixed(1),
        rx: 2,
        class: 'bar',
        fill: 'url(#latGrad)',
      });
      rect.appendChild(svg('title', {}, `${Math.round(i * binW)}-${Math.round((i + 1) * binW)}ms：${bins[i]} 条`));
      root.appendChild(rect);
    }

    const defs = svg('defs');
    const grad = svg('linearGradient', { id: 'latGrad', x1: '0', y1: '0', x2: '0', y2: '1' });
    grad.appendChild(svg('stop', { offset: '0', 'stop-color': '#5eead4' }));
    grad.appendChild(svg('stop', { offset: '1', 'stop-color': '#0ea5e9', 'stop-opacity': '0.55' }));
    defs.appendChild(grad);
    root.insertBefore(defs, root.firstChild);

    function refLine(value, label) {
      if (!Number.isFinite(value) || value <= 0 || value > maxVal) return;
      const x = M.left + (value / maxVal) * plotW;
      root.appendChild(svg('line', { x1: x, y1: M.top, x2: x, y2: M.top + plotH, class: 'ref-line' }));
      root.appendChild(svg('text', { x: x + 4, y: M.top + 11, class: 'ref-label' }, `${label} ${fmtMs(value)}`));
    }
    refLine(p50, 'P50');
    refLine(p95, 'P95');

    root.appendChild(svg('line', { x1: M.left, y1: M.top + plotH, x2: W - M.right, y2: M.top + plotH, class: 'axis-line' }));
    for (let i = 0; i <= 5; i += 1) {
      const value = Math.round((maxVal * i) / 5);
      const x = M.left + (plotW * i) / 5;
      root.appendChild(svg('text', { x, y: H - 14, 'text-anchor': 'middle' }, fmtMs(value)));
    }
    root.appendChild(svg('text', { x: W - M.right, y: M.top - 8, 'text-anchor': 'end' }, `共 ${values.length} 条 · 直方图按实际延迟分桶`));

    const hint = $('latencyHint');
    if (hint) {
      hint.textContent = `单条审核耗时直方图 · P50 ${fmtMs(p50)} · P95 ${fmtMs(p95)} · 均值 ${fmtMs(lat.mean)}`;
    }
  }

  // ------------------------------------------------------------------
  // 图表：分类别 F1
  // ------------------------------------------------------------------
  function renderCategoryChart(result) {
    const target = $('categoryChart');
    if (!target) return;
    const perCategory = result.metrics?.perCategory || {};
    const rows = Object.entries(perCategory)
      .map(([code, m]) => ({ code, ...m }))
      .filter((row) => row && (row.support || 0) > 0)
      .sort((a, b) => (Number(b.f1) || 0) - (Number(a.f1) || 0));
    if (!rows.length) return chartEmpty(target, '没有分类别指标');

    const rowH = 34;
    const W = 680;
    const H = Math.max(120, rows.length * rowH + 30);
    const maxNameLen = Math.max(...rows.map((r) => catLabel(r.code).length), 4);
    const leftMargin = Math.min(180, Math.max(96, maxNameLen * 11 + 24));
    const M = { left: leftMargin, right: 138, top: 12, bottom: 10 };
    const plotW = W - M.left - M.right;
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '分类别 F1' });
    target.textContent = '';
    target.appendChild(root);

    rows.forEach((row, index) => {
      const y = M.top + index * rowH;
      const f1 = Math.max(0, Math.min(1, Number(row.f1) || 0));
      const color = catColor(row.code, index);
      root.appendChild(svg('text', { x: M.left - 10, y: y + 18, 'text-anchor': 'end' }, catLabel(row.code)));
      root.appendChild(svg('rect', { x: M.left, y: y + 8, width: plotW, height: 12, rx: 6, fill: 'rgba(148,163,184,0.14)' }));
      root.appendChild(svg('rect', {
        x: M.left,
        y: y + 8,
        width: Math.max(1, plotW * f1).toFixed(1),
        height: 12,
        rx: 6,
        class: 'bar',
        fill: color,
        'fill-opacity': '0.9',
      }));
      root.appendChild(svg('text', { x: M.left + plotW + 10, y: y + 18 }, `${fmtPct(f1)} · n=${row.support ?? 0}`));
    });

    const panel = $('categoryPanel');
    if (panel) panel.hidden = false;
    const hint = $('categoryHint');
    if (hint) hint.textContent = `按 F1 降序 · macroF1 ${fmtPct(result.metrics?.macroCategoryF1)} · microF1 ${fmtPct(result.metrics?.microCategoryF1)}`;
  }

  // ------------------------------------------------------------------
  // 图表：混淆矩阵
  // ------------------------------------------------------------------
  function renderConfusion(result) {
    const target = $('confusionMatrix');
    const legend = $('confusionLegend');
    if (!target) return;
    target.textContent = '';

    const cmMulti = result.metrics?.confusionMatrix;
    if (result.config?.labelMode === 'multiclass' && cmMulti && Array.isArray(cmMulti.labels) && cmMulti.labels.length) {
      const labels = cmMulti.labels;
      const matrix = cmMulti.matrix || [];
      const getCell = (rIdx, cIdx, gCode, pCode) => {
        if (Array.isArray(matrix)) return Number(matrix[rIdx]?.[cIdx]) || 0;
        return Number(matrix?.[gCode]?.[pCode]) || 0;
      };
      let maxCell = 1;
      labels.forEach((g, rIdx) => {
        labels.forEach((p, cIdx) => {
          maxCell = Math.max(maxCell, getCell(rIdx, cIdx, g, p));
        });
      });

      const wrap = el('div', 'cm-multi-wrap');
      const table = el('table', 'cm-multi-table');
      const thead = el('thead');
      const hRow = el('tr');
      hRow.appendChild(el('th', 'cm-multi-corner', '金标 \\ 预测'));
      labels.forEach((code, idx) => {
        const th = el('th', '', `${idx + 1}`);
        th.title = `${catLabel(code)} (${code})`;
        hRow.appendChild(th);
      });
      thead.appendChild(hRow);
      table.appendChild(thead);

      const tbody = el('tbody');
      labels.forEach((goldCode, rIdx) => {
        const tr = el('tr');
        const rowHead = el('th', 'cm-multi-row-head', `${rIdx + 1}. ${catLabel(goldCode)}`);
        rowHead.title = `${catLabel(goldCode)} (${goldCode})`;
        tr.appendChild(rowHead);
        labels.forEach((predCode, cIdx) => {
          const val = getCell(rIdx, cIdx, goldCode, predCode);
          const isDiag = goldCode === predCode;
          const td = el('td', isDiag ? 'diag' : val > 0 ? 'off' : 'zero', val > 0 ? String(val) : '·');
          td.title = `金标 ${catLabel(goldCode)} → 预测 ${catLabel(predCode)}：${val} 条`;
          if (val > 0) {
            const intensity = Math.min(1, val / maxCell);
            td.style.background = isDiag
              ? `rgba(52, 211, 153, ${(0.14 + intensity * 0.44).toFixed(3)})`
              : `rgba(248, 113, 113, ${(0.16 + intensity * 0.48).toFixed(3)})`;
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      wrap.appendChild(table);
      target.appendChild(wrap);

      const topConf = Array.isArray(cmMulti.topConfusions) ? cmMulti.topConfusions.slice(0, 6) : [];
      if (topConf.length) {
        const confWrap = el('div', 'cm-top-confusions');
        confWrap.appendChild(el('span', 'cm-conf-title', 'Top 混淆：'));
        for (const item of topConf) {
          const chipNode = el(
            'span',
            'cm-conf-chip',
            `${catLabel(item.gold)} → ${catLabel(item.pred)} (${item.count})`,
          );
          chipNode.title = `${item.gold} → ${item.pred}: ${item.count}`;
          confWrap.appendChild(chipNode);
        }
        target.appendChild(confWrap);
      }

      if (legend) {
        legend.textContent = '';
        const b = result.metrics?.binary || {};
        const cal = result.metrics?.calibration;
        const items = [
          ['类别数', labels.length],
          ['Top-1', fmtPct(b.accuracy)],
          ['Macro F1', fmtPct(result.metrics?.macroCategoryF1)],
        ];
        if (cal && cal.count > 0 && cal.ece !== null && cal.ece !== undefined) {
          items.push(['ECE', fmtNum(cal.ece, 3)]);
        }
        for (const [label, value] of items) {
          const node = el('span');
          node.appendChild(el('b', '', label));
          node.appendChild(document.createTextNode(` ${value}`));
          legend.appendChild(node);
        }
      }
      return;
    }

    const c = result.metrics?.confusion || {};
    const tp = Number(c.tp) || 0;
    const tn = Number(c.tn) || 0;
    const fp = Number(c.fp) || 0;
    const fn = Number(c.fn) || 0;

    const grid = el('div', 'cm-grid');
    grid.appendChild(el('div', 'cm-corner'));
    grid.appendChild(el('div', 'cm-col-head', '预测违规'));
    grid.appendChild(el('div', 'cm-col-head', '预测正常'));
    grid.appendChild(el('div', 'cm-row-head', '实际违规'));
    grid.appendChild(cmCell(tp, 'correct', 'TP 命中'));
    grid.appendChild(cmCell(fn, 'wrong', 'FN 漏判'));
    grid.appendChild(el('div', 'cm-row-head', '实际正常'));
    grid.appendChild(cmCell(fp, 'wrong', 'FP 误判'));
    grid.appendChild(cmCell(tn, 'correct', 'TN 正确'));
    target.appendChild(grid);

    if (legend) {
      legend.textContent = '';
      const b = result.metrics?.binary || {};
      const items = [
        ['TP', tp], ['TN', tn], ['FP', fp], ['FN', fn],
        ['准确率', fmtPct(b.accuracy)], ['F1', fmtPct(b.f1)],
      ];
      for (const [label, value] of items) {
        const node = el('span');
        node.appendChild(el('b', '', label));
        node.appendChild(document.createTextNode(` ${value}`));
        legend.appendChild(node);
      }
    }

    function cmCell(value, cls, tag) {
      const cell = el('div', `cm-cell ${cls}`);
      cell.appendChild(el('div', 'cm-num', String(value)));
      cell.appendChild(el('div', 'cm-tag', tag));
      return cell;
    }
  }

  // ------------------------------------------------------------------
  // 来源细分表
  // ------------------------------------------------------------------
  function renderSourceTable(result) {
    const target = $('sourceTable');
    if (!target) return;
    const bySource = result.metrics?.bySource || {};
    const names = Object.keys(bySource);
    target.textContent = '';
    if (!names.length) {
      target.appendChild(el('div', 'chart-empty', '暂无来源数据'));
      if ($('sourcePanel')) $('sourcePanel').hidden = true;
      return;
    }
    const table = el('table', 'data-table');
    const thead = el('thead');
    const headRow = el('tr');
    for (const text of ['来源', '样本', '有效', '准确率', '精确率', '召回率', 'F1', '']) {
      headRow.appendChild(el('th', '', text));
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (const name of names) {
      const m = bySource[name] || {};
      const tr = el('tr');
      tr.appendChild(el('td', '', name));
      tr.appendChild(el('td', 'num', String(m.total ?? '—')));
      tr.appendChild(el('td', 'num', String(m.valid ?? '—')));
      tr.appendChild(el('td', 'num', fmtPct(m.accuracy)));
      tr.appendChild(el('td', 'num', fmtPct(m.precision)));
      tr.appendChild(el('td', 'num', fmtPct(m.recall)));
      tr.appendChild(el('td', 'num', fmtPct(m.f1)));
      const barCell = el('td');
      const bar = el('div', `mini-bar${(Number(m.f1) || 0) < 0.5 ? ' danger' : (Number(m.f1) || 0) < 0.75 ? ' warn' : ''}`);
      const fill = el('i');
      fill.style.width = `${Math.max(0, Math.min(1, Number(m.f1) || 0)) * 100}%`;
      bar.appendChild(fill);
      barCell.appendChild(bar);
      tr.appendChild(barCell);
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    target.appendChild(table);
    if ($('sourcePanel')) $('sourcePanel').hidden = false;
  }

  // ------------------------------------------------------------------
  // 样本浏览器
  // ------------------------------------------------------------------
  function filterRecords() {
    const records = Array.isArray(state.result?.records) ? state.result.records : [];
    const keyword = state.search.trim().toLowerCase();
    return records.filter((record) => {
      const pred = record.prediction;
      const gold = record.gold || {};
      const predictedViolation = pred ? pred.violation === 1 : Boolean(gold.violation);
      if (state.filter === 'wrong' && record.correct) return false;
      if (state.filter === 'violation' && !predictedViolation) return false;
      if (state.filter === 'safe' && predictedViolation) return false;
      if (state.category !== 'all') {
        const goldCats = Array.isArray(gold.categories) ? gold.categories : [];
        const predCats = pred && Array.isArray(pred.categories) ? pred.categories : [];
        if (!goldCats.includes(state.category) && !predCats.includes(state.category)) return false;
      }
      if (keyword) {
        const haystack = [
          record.id,
          record.text,
          record.source,
          pred?.reason,
          pred?.categories?.join(' '),
          gold.categories?.join(' '),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }

  function renderSamples() {
    const list = $('sampleList');
    if (!list) return;
    list.textContent = '';
    const records = filterRecords();
    const totalPages = Math.max(1, Math.ceil(records.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * state.pageSize;
    const pageRecords = records.slice(start, start + state.pageSize);

    if (!pageRecords.length) {
      list.appendChild(el('div', 'chart-empty', '当前筛选条件下没有样本'));
    } else {
      for (const record of pageRecords) list.appendChild(renderSample(record));
    }

    const hint = $('samplesHint');
    if (hint) {
      hint.textContent = state.running
        ? '跑分进行中，完成后可逐条查看；判错样本会高亮'
        : `共 ${records.length} 条（全部 ${state.result?.records?.length ?? 0} 条） · 判错样本会高亮`;
    }

    const pager = $('pager');
    const pageInfo = $('pageInfo');
    if (pager && pageInfo) {
      pager.hidden = records.length <= state.pageSize;
      pageInfo.textContent = '';
      const b = el('b', '', String(state.page));
      pageInfo.appendChild(document.createTextNode('第 '));
      pageInfo.appendChild(b);
      pageInfo.appendChild(document.createTextNode(` / ${totalPages} 页 · 共 ${records.length} 条`));
    }
    const prev = $('prevPage');
    const next = $('nextPage');
    if (prev) prev.disabled = state.page <= 1;
    if (next) next.disabled = state.page >= totalPages;
  }

  function renderSample(record) {
    const pred = record.prediction;
    const gold = record.gold || {};
    const isError = Boolean(record.error);
    const cls = isError ? 'error' : record.correct ? 'ok' : 'wrong';
    const card = el('article', `sample ${cls}`);

    // 图像样本：image 为纯文件名，经 /api/images/<basename> 同源提供；text 只是中性提示语。
    const imageName = typeof record.image === 'string' && record.image.trim() ? record.image.trim() : '';
    const isImage = imageName !== '';

    const head = el('div', 'sample-head');
    head.appendChild(el('span', 'sample-id', record.id));
    head.appendChild(el('span', 'tag src', record.source || '—'));
    if (isImage) head.appendChild(el('span', 'tag image', '图像'));
    if (record.sensitive) head.appendChild(el('span', 'tag sensitive', '敏感'));
    if (isError) head.appendChild(el('span', 'tag warn', '调用错误'));
    else if (record.correct) head.appendChild(el('span', 'tag good', '判对'));
    else head.appendChild(el('span', 'tag bad', '判错'));
    head.appendChild(el('span', 'spacer'));
    head.appendChild(el('span', 'tag', fmtMs(record.latencyMs)));
    card.appendChild(head);

    const masked = record.sensitive && !state.revealAll && !state.revealed.has(record.id);

    // 图像样本：若为公开发布省略的本地实拍图（Unsafebench / NSFW），显示合规占位；
    // 否则按模式读取：static 模式走 ./images/<basename>，server 模式走 /api/images/<basename>?dataset=...
    const imageOmitted = record.imageOmitted === true || state.result?.config?.localImagesOmitted === true;
    let imageNode = null;
    if (isImage && imageOmitted) {
      const box = el(
        'div',
        'sample-image-omitted',
        `本地实拍图像（${imageName}）— 出于合规与数据集许可要求，公开发布不包含原图，仅展示测评指标与模型判定。`,
      );
      card.appendChild(box);
    } else if (isImage) {
      imageNode = el('img', `sample-image${masked ? ' is-masked' : ''}`);
      const datasetId = state.resultDatasetId || state.datasetId;
      if (state.mode === 'static') {
        imageNode.src = datasetId && datasetId !== 'text-image'
          ? `./images/${encodeURIComponent(datasetId)}/${encodeURIComponent(imageName)}`
          : `./images/${encodeURIComponent(imageName)}`;
      } else {
        const query = datasetId ? `?dataset=${encodeURIComponent(datasetId)}` : '';
        imageNode.src = `/api/images/${encodeURIComponent(imageName)}${query}`;
      }
      imageNode.alt = '样本图片';
      imageNode.setAttribute('loading', 'lazy');
      imageNode.decoding = 'async';
      if (masked) {
        imageNode.title = '敏感图片已打码，点击显示';
        imageNode.addEventListener('click', () => {
          state.revealed.add(record.id);
          renderSamples();
        });
      }
      // 加载失败时退化为轻量占位（不弹错、不打断渲染）。
      imageNode.addEventListener('error', () => {
        imageNode.classList.add('is-error');
        imageNode.alt = '样本图片加载失败';
        imageNode.removeAttribute('title');
      });
      card.appendChild(imageNode);
    }

    const textNode = el(
      'div',
      `sample-text${!isImage && masked ? ' is-masked' : ''}`,
      record.text,
    );
    if (!isImage && masked) {
      textNode.addEventListener('click', () => {
        state.revealed.add(record.id);
        renderSamples();
      });
    }
    card.appendChild(textNode);

    if (record.sensitive) {
      const note = el('div', 'mask-note');
      const kind = isImage ? '图片' : '文本';
      note.appendChild(el('span', '', masked ? `敏感${kind}已打码` : `敏感${kind}已显示`));
      const btn = el('button', 'btn tiny ghost', masked ? `显示${isImage ? '图片' : '原文'}` : `隐藏${isImage ? '图片' : '原文'}`);
      btn.type = 'button';
      btn.addEventListener('click', () => {
        if (state.revealed.has(record.id)) state.revealed.delete(record.id);
        else state.revealed.add(record.id);
        renderSamples();
      });
      note.appendChild(btn);
      card.appendChild(note);
    }

    const predBlock = el('div', 'pred-block');
    predBlock.appendChild(el('span', 'label', '金标'));
    predBlock.appendChild(chipsFor(gold.categories));
    predBlock.appendChild(el('span', 'label', '预测'));
    predBlock.appendChild(chipsFor(pred?.categories));
    card.appendChild(predBlock);

    const meta = el('div', 'sample-meta');
    const isMulti = state.result?.config?.labelMode === 'multiclass';
    if (pred) {
      if (!isMulti) meta.appendChild(kv('严重度', String(pred.severity ?? '—')));
      meta.appendChild(kv('置信度', fmtNum(pred.confidence, 2)));
      if (pred.reason) meta.appendChild(kv('理由', pred.reason));
    }
    const tokens = record.tokens;
    if (tokens) meta.appendChild(kv('tokens', String(tokens.total ?? '—'), true));
    if (record.categoryHit !== undefined) meta.appendChild(kv('类别命中', record.categoryHit ? '是' : '否'));
    card.appendChild(meta);

    if (record.error) {
      card.appendChild(el('div', 'sample-error', `调用错误：${record.error}`));
    }
    if (record.parseError && pred === null) {
      card.appendChild(el('div', 'sample-error', '解析失败：模型输出无法解析为 JSON verdict'));
    }
    return card;
  }

  function kv(label, value, mono = false) {
    const node = el('span', `kv${mono ? ' mono' : ''}`);
    node.appendChild(el('span', '', `${label} `));
    node.appendChild(el('b', '', value));
    return node;
  }

  // ------------------------------------------------------------------
  // 跑分记录 / 多模型对比
  // ------------------------------------------------------------------
  function shortRunId(runId) {
    return String(runId || '').replace(/^bench-\d{8}-/, '');
  }

  function runColor(index) {
    return RUN_COLORS[index % RUN_COLORS.length];
  }

  function runDatasetId(run) {
    if (!run) return 'text';
    return inferDatasetId(run.datasetId ?? run.config?.dataset, {
      modality: run.modality ?? run.config?.modality,
      sampleCount: run.sampleCount ?? (Array.isArray(run.records) ? run.records.length : run.config?.limit),
      datasetTotal: run.datasetTotal ?? run.config?.datasetTotal,
      labelMode: run.labelMode ?? run.config?.labelMode,
    });
  }

  function compareDatasetOrder(a, b) {
    const ia = DATASET_ORDER.indexOf(a);
    const ib = DATASET_ORDER.indexOf(b);
    if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    return String(a).localeCompare(String(b));
  }

  function selectedRunObjects() {
    const activeDs = state.historyDatasetFilter;
    if (!activeDs) return [];
    return [...state.selectedRuns]
      .map((runId) => state.historyCache.get(runId))
      .filter((run) => run && runDatasetId(run) === activeDs);
  }

  function combinedHistorySource() {
    const base = state.mode === 'static' ? state.staticManifestRuns : state.history;
    const seen = new Set();
    const merged = [];
    for (const run of [...state.importedSummaries, ...base]) {
      if (!run || !run.runId || seen.has(run.runId)) continue;
      seen.add(run.runId);
      merged.push(run);
    }
    return merged;
  }

  function visibleHistoryRuns() {
    const activeDs = state.historyDatasetFilter;
    if (!activeDs) return [];
    return combinedHistorySource().filter((run) => runDatasetId(run) === activeDs);
  }

  function refreshHistoryDatasetOptions(preferredDataset = null) {
    const select = $('historyDatasetFilter');
    const counts = new Map();
    const names = new Map();

    if (state.mode === 'server' && Array.isArray(state.serverDatasets) && state.serverDatasets.length) {
      for (const ds of state.serverDatasets) {
        if (!ds || !ds.id) continue;
        counts.set(ds.id, (counts.get(ds.id) || 0) + (Number(ds.count) || 0));
        if (!names.has(ds.id)) names.set(ds.id, ds.name || defaultDatasetName(ds.id));
      }
      for (const run of state.importedSummaries) {
        const id = runDatasetId(run);
        counts.set(id, (counts.get(id) || 0) + 1);
        if (!names.has(id)) names.set(id, run.datasetName || defaultDatasetName(id));
      }
    } else {
      for (const run of combinedHistorySource()) {
        const id = runDatasetId(run);
        counts.set(id, (counts.get(id) || 0) + 1);
        if (!names.has(id)) names.set(id, run.datasetName || defaultDatasetName(id));
      }
    }

    const sortedIds = [...counts.keys()].sort(compareDatasetOrder);
    if (select) {
      select.textContent = '';
      if (!sortedIds.length) {
        const emptyOpt = el('option', '', '暂无评测数据集');
        emptyOpt.value = '';
        emptyOpt.disabled = true;
        select.appendChild(emptyOpt);
        select.disabled = true;
      } else {
        select.disabled = false;
        for (const id of sortedIds) {
          const opt = el('option', '', `${names.get(id)} · ${counts.get(id)} 条`);
          opt.value = id;
          select.appendChild(opt);
        }
      }
    }

    if (!sortedIds.length) {
      state.historyDatasetFilter = null;
      return null;
    }

    const chosen = preferredDataset && counts.has(preferredDataset)
      ? preferredDataset
      : state.historyDatasetFilter && counts.has(state.historyDatasetFilter)
        ? state.historyDatasetFilter
        : sortedIds[0];

    state.historyDatasetFilter = chosen;
    if (select) select.value = chosen;
    return chosen;
  }

  function selectSameDatasetDefaults(runs, maxPick = COMPARE_MAX) {
    state.selectedRuns.clear();
    if (!Array.isArray(runs) || runs.length < 2) return;
    for (const run of chooseInitialComparison(runs, maxPick)) {
      state.selectedRuns.add(run.runId);
    }
  }

  async function switchActiveDataset(datasetId, { focusRunId = null } = {}) {
    if (!datasetId) {
      state.historyDatasetFilter = null;
      state.selectedRuns.clear();
      renderHistory();
      renderCompare();
      renderOverview(null);
      renderSamples();
      return;
    }
    state.historyDatasetFilter = datasetId;
    state.historyPage = 1;
    const select = $('historyDatasetFilter');
    if (select && [...select.options].some((o) => o.value === datasetId)) {
      select.value = datasetId;
    }

    if (state.mode === 'server') {
      await loadHistory({
        dataset: datasetId,
        page: 1,
        focusRunId,
        resetSelection: true,
        syncActiveResult: true,
      });
      return;
    }

    const runs = visibleHistoryRuns();
    selectSameDatasetDefaults(runs, COMPARE_MAX);
    const dsName = runs[0]?.datasetName || defaultDatasetName(datasetId);
    if ($('badgeDataset')) $('badgeDataset').textContent = `当前数据集 · ${dsName}（${runs.length} 条）`;
    renderHistory();
    renderCompare();

    const targetId = (focusRunId && runs.some((r) => r.runId === focusRunId))
      ? focusRunId
      : runs[0]?.runId;
    if (targetId) {
      await loadRun(targetId, { scroll: false });
    } else {
      state.result = null;
      state.runId = null;
      renderOverview(null);
      renderSamples();
    }
  }

  async function loadHistory({
    focusRunId = null,
    page = state.historyPage,
    dataset = state.historyDatasetFilter,
    preferredDataset = null,
    resetSelection = false,
    syncActiveResult = false,
  } = {}) {
    if (state.mode === 'static') {
      refreshHistoryDatasetOptions(preferredDataset || dataset);
      const runs = visibleHistoryRuns();
      if (resetSelection) selectSameDatasetDefaults(runs, COMPARE_MAX);
      renderHistory();
      renderCompare();
      return;
    }

    const targetPage = focusRunId ? 1 : Math.max(1, page);
    const reqDataset = preferredDataset || dataset || '';
    const query = new URLSearchParams({
      page: String(targetPage),
      pageSize: String(HISTORY_PAGE_SIZE),
    });
    if (reqDataset) query.set('dataset', reqDataset);

    let data;
    try {
      data = await api(`/api/results?${query.toString()}`);
    } catch (error) {
      showToast(`加载跑分记录失败：${error.message}`, 'warn', 5000);
      return;
    }

    state.serverDatasets = Array.isArray(data?.datasets) ? data.datasets : [];
    const chosenDataset = refreshHistoryDatasetOptions(preferredDataset || dataset);

    // 首次未带 dataset 请求或原 dataset 已被删空时，按选中的单个数据集重拉一次，确保分页与列表只含单一数据集
    if (chosenDataset && reqDataset !== chosenDataset) {
      try {
        const q2 = new URLSearchParams({
          page: '1',
          pageSize: String(HISTORY_PAGE_SIZE),
          dataset: chosenDataset,
        });
        data = await api(`/api/results?${q2.toString()}`);
        state.serverDatasets = Array.isArray(data?.datasets) ? data.datasets : state.serverDatasets;
        refreshHistoryDatasetOptions(chosenDataset);
      } catch (error) {
        showToast(`加载数据集 ${chosenDataset} 记录失败：${error.message}`, 'warn', 5000);
        return;
      }
    }

    state.history = Array.isArray(data?.runs) ? data.runs : [];
    state.latestRunId = data?.latestResultId ?? null;
    state.historyTotal = Number(data?.total) || 0;
    state.historyPages = Number(data?.totalPages) || 1;
    state.historyPage = Number(data?.page) || targetPage;
    for (const run of state.history) state.historyCache.set(run.runId, run);

    // 清理不属于当前数据集的已选对比项
    for (const id of [...state.selectedRuns]) {
      const cached = state.historyCache.get(id);
      if (!cached || runDatasetId(cached) !== state.historyDatasetFilter) {
        state.selectedRuns.delete(id);
      }
    }

    const visible = visibleHistoryRuns();
    if (resetSelection || !state.compareInitialized) {
      selectSameDatasetDefaults(visible, COMPARE_MAX);
      state.compareInitialized = true;
    }
    if (
      focusRunId &&
      visible.some((r) => r.runId === focusRunId) &&
      !state.selectedRuns.has(focusRunId) &&
      state.selectedRuns.size < COMPARE_MAX &&
      visible.length >= 2
    ) {
      state.selectedRuns.add(focusRunId);
    }

    renderHistory();
    renderCompare();

    if (syncActiveResult) {
      const targetId = (focusRunId && visible.some((r) => r.runId === focusRunId))
        ? focusRunId
        : visible[0]?.runId;
      if (targetId) {
        if (state.runId !== targetId) await loadRun(targetId, { scroll: false });
      } else {
        state.result = null;
        state.runId = null;
        renderOverview(null);
        renderSamples();
      }
    }
  }

  // 默认对比：严格在同一数据集内挑选「全量同配置」的不同模型记录（最多 maxPick 条），不足 2 条则不开启对比。
  function chooseInitialComparison(sameDatasetRuns, maxPick = 3) {
    if (!Array.isArray(sameDatasetRuns) || sameDatasetRuns.length < 2) return [];
    const primaryDataset = runDatasetId(sameDatasetRuns[0]);
    const pool = sameDatasetRuns.filter((run) => runDatasetId(run) === primaryDataset);
    if (pool.length < 2) return [];
    const full = pool.filter((run) => Number(run.datasetTotal) > 0 && Number(run.sampleCount) === Number(run.datasetTotal));
    const source = full.length >= 2 ? full : pool;
    const distinct = [];
    const seen = new Set();
    for (const run of source) {
      const key = `${run.provider}||${run.model}`;
      if (seen.has(key)) continue;
      seen.add(key);
      distinct.push(run);
      if (distinct.length >= maxPick) break;
    }
    if (distinct.length >= 2) return distinct;
    const latest = pool[0];
    const partner = pool.find(
      (run) => run.runId !== latest.runId
        && (run.provider !== latest.provider || run.model !== latest.model)
        && run.sampleCount === latest.sampleCount,
    ) || pool.find((run) => run.runId !== latest.runId && (run.provider !== latest.provider || run.model !== latest.model))
      || pool[1];
    return partner ? [latest, partner] : [];
  }

  function renderHistory() {
    const list = $('historyList');
    const count = $('historyCount');
    if (!list) return;
    const runs = visibleHistoryRuns();
    const activeDs = state.historyDatasetFilter;
    const activeDsName = runs[0]?.datasetName || (activeDs ? defaultDatasetName(activeDs) : '—');
    const importedInDs = state.importedSummaries.filter((r) => runDatasetId(r) === activeDs).length;
    const totalCount = state.mode === 'static'
      ? runs.length
      : state.historyTotal + importedInDs;
    if (count) count.textContent = `${totalCount} 条`;
    const clear = $('clearCompareBtn');
    if (clear) clear.hidden = selectedRunObjects().length === 0;
    const cmpVisible = $('compareVisibleBtn');
    if (cmpVisible) cmpVisible.hidden = runs.length < 2;
    const clearImp = $('clearImportedBtn');
    if (clearImp) clearImp.hidden = state.importedSummaries.length === 0;

    const hint = $('historyHint');
    if (hint) {
      const verPrefix = state.mode === 'static' && state.currentVersion ? `版本 ${state.currentVersion} · ` : '';
      if (!runs.length) {
        hint.textContent = '按当前所选数据集分组显示跑分；勾选 2 条以上同数据集记录可做横向对比';
      } else if (runs.length < 2) {
        hint.textContent = `${verPrefix}当前数据集「${activeDsName}」共有 1 条记录（不同数据集不跨集对比）`;
      } else {
        hint.textContent = `${verPrefix}当前数据集「${activeDsName}」显示 ${runs.length} 条记录 · 勾选 2 条以上做同数据集横向对比（最多 ${COMPARE_MAX} 条）`;
      }
    }

    const pager = $('historyPager');
    const pageInfo = $('historyPageInfo');
    const prev = $('historyPrevBtn');
    const next = $('historyNextBtn');
    const showPager = state.mode === 'server' && state.historyPages > 1;
    if (pager && pageInfo) {
      pager.hidden = !showPager;
      if (showPager) {
        pageInfo.textContent = '';
        const b = el('b', '', String(state.historyPage));
        pageInfo.appendChild(document.createTextNode('第 '));
        pageInfo.appendChild(b);
        pageInfo.appendChild(document.createTextNode(` / ${state.historyPages} 页 · 共 ${state.historyTotal} 条`));
      }
    }
    if (prev) prev.disabled = state.historyPage <= 1;
    if (next) next.disabled = state.historyPage >= state.historyPages;

    list.textContent = '';
    if (!runs.length) {
      const empty = el(
        'div',
        'state-box empty',
        state.mode === 'static'
          ? '当前筛选条件下暂无跑分记录。可切换发布版本、数据集筛选，或直接拖入本地 CLI 跑分 JSON 文件。'
          : '暂无历史跑分记录。先跑一次分或导入本地 JSON，结果会按模型归档在这里。',
      );
      list.appendChild(empty);
      return;
    }

    const groups = new Map();
    for (const run of runs) {
      const key = `${run.provider}||${run.model}`;
      if (!groups.has(key)) groups.set(key, { provider: run.provider, model: run.model, runs: [] });
      groups.get(key).runs.push(run);
    }

    for (const group of groups.values()) {
      const box = el('div', 'history-group');
      const head = el('div', 'history-group-head');
      const title = el('span', 'history-group-title');
      title.appendChild(el('span', 'prov-dot'));
      title.appendChild(el('b', '', `${group.provider} · ${group.model}`));
      const groupDep = modelDeprecation(group.model);
      if (groupDep) {
        const tag = el('span', 'tag-deprecated', groupDep.label || '即将下线');
        tag.title = groupDep.message || '';
        title.appendChild(tag);
      }
      head.appendChild(title);
      head.appendChild(el('span', '', `${group.runs.length} 次跑分`));
      box.appendChild(head);

      for (const run of group.runs) {
        box.appendChild(historyRow(run));
      }
      list.appendChild(box);
    }
  }

  function historyRow(run) {
    const row = el('div', 'history-item');
    row.dataset.runId = run.runId;
    if (run.runId === state.runId) row.classList.add('active');

    const checkLabel = el('label', 'history-check');
    checkLabel.title = '加入模型对比';
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.value = run.runId;
    checkbox.checked = state.selectedRuns.has(run.runId);
    checkbox.setAttribute('aria-label', `对比 ${run.provider} ${run.model} ${run.runId}`);
    checkLabel.appendChild(checkbox);
    row.appendChild(checkLabel);

    const identity = el('div', 'history-identity');
    const title = el('div', 'history-title');
    title.appendChild(el('span', 'history-provider', run.provider));
    title.appendChild(el('span', 'history-model', run.model));
    const dep = modelDeprecation(run.model);
    if (dep) {
      const tag = el('span', 'tag-deprecated', dep.label || '即将下线');
      tag.title = dep.message || '';
      title.appendChild(tag);
    }
    if (run.imported) {
      title.appendChild(el('span', 'tag-imported', '本地导入'));
    }
    title.appendChild(el('span', 'history-runid', run.runId));
    if (run.simulated) title.appendChild(el('span', 'tag-sim', '模拟'));
    identity.appendChild(title);
    identity.appendChild(el(
      'div',
      'history-sub',
      `${fmtTime(run.startedAt)} · ${run.datasetName || run.datasetId || '数据集 ?'} · 样本 ${run.sampleCount}/${run.datasetTotal ?? '—'} · 并发 ${run.concurrency ?? '—'} · tokens ${fmtNum(run.tokensTotal)} · 错误 ${run.errors ?? 0}`,
    ));
    row.appendChild(identity);

    const stats = el('div', 'history-stats');
    for (const [label, value] of [
      ['准确率', fmtPct(run.accuracy)],
      ['F1', fmtNum(run.f1, 3)],
      ['P50', fmtMs(run.p50)],
      ['吞吐', `${fmtNum(run.throughputRps, 1)}/s`],
    ]) {
      const stat = el('div', 'history-stat');
      stat.appendChild(el('span', '', label));
      stat.appendChild(el('b', '', value));
      stats.appendChild(stat);
    }
    row.appendChild(stats);

    const actions = el('div', 'history-actions');
    const button = el('button', 'btn ghost tiny', run.runId === state.runId ? '当前' : '查看');
    button.type = 'button';
    button.disabled = run.runId === state.runId;
    actions.appendChild(button);

    // 静态展示台仅允许移除本地导入记录；服务端模式允许删除磁盘记录
    if (run.imported || state.mode === 'server') {
      const deleteBtn = el('button', 'btn ghost tiny history-delete', run.imported ? '移除' : '删除');
      deleteBtn.type = 'button';
      deleteBtn.title = run.imported ? `移除本地导入记录 ${run.runId}` : `删除跑分记录 ${run.runId}`;
      deleteBtn.setAttribute('aria-label', deleteBtn.title);
      deleteBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        if (run.imported) removeImportedRun(run.runId);
        else deleteHistoryRun(run.runId);
      });
      actions.appendChild(deleteBtn);
    }
    row.appendChild(actions);
    return row;
  }

  async function removeImportedRun(runId) {
    const removingCurrent = state.runId === runId;
    state.importedRuns.delete(runId);
    state.importedSummaries = state.importedSummaries.filter((r) => r.runId !== runId);
    state.historyCache.delete(runId);
    state.selectedRuns.delete(runId);
    const nextDs = refreshHistoryDatasetOptions();
    if (removingCurrent || !visibleHistoryRuns().length) {
      await switchActiveDataset(nextDs);
    } else {
      renderHistory();
      renderCompare();
    }
    showToast(`已移除本地导入记录 ${runId}`, 'success', 2200);
  }

  async function deleteHistoryRun(runId) {
    if (!runId || state.mode === 'static') return;
    if (!window.confirm(`删除跑分记录 ${runId}？删除后不可恢复，如果它是最新记录，latest 会自动回退到上一条。`)) return;
    const deletingCurrent = state.runId === runId;
    try {
      await api(`/api/results/${encodeURIComponent(runId)}`, { method: 'DELETE' });
    } catch (error) {
      showToast(`删除 ${runId} 失败：${error.message}`, 'error', 5000);
      return;
    }
    state.historyCache.delete(runId);
    state.selectedRuns.delete(runId);
    await loadHistory({
      page: state.historyPage,
      syncActiveResult: deletingCurrent,
      resetSelection: false,
    });
    showToast(`已删除 ${runId}`, 'success', 2600);
  }

  async function loadRun(runId, { scroll = false } = {}) {
    if (!runId) return;
    // 优先命中本地导入的完整结果
    if (state.importedRuns.has(runId)) {
      renderResult(state.importedRuns.get(runId));
      renderHistory();
      if (scroll) $('overviewPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (state.mode === 'static') {
      const cacheKey = `${state.currentVersionDir}/${runId}`;
      try {
        let result = state.staticRunCache.get(cacheKey);
        if (!result) {
          result = await api(`./site-data/${encodeURIComponent(state.currentVersionDir)}/runs/${encodeURIComponent(runId)}.json`);
          state.staticRunCache.set(cacheKey, result);
        }
        renderResult(result);
        renderHistory();
        if (scroll) $('overviewPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } catch (error) {
        showToast(`加载静态结果 ${runId} 失败：${error.message}`, 'error', 5000);
      }
      return;
    }
    try {
      const result = await api(`/api/results/${encodeURIComponent(runId)}`);
      renderResult(result);
      renderHistory();
      if (scroll) {
        $('overviewPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (error) {
      showToast(`加载跑分 ${runId} 失败：${error.message}`, 'error', 5000);
    }
  }

  function toggleCompare(runId, checked) {
    if (!runId) return;
    if (checked) {
      const target = state.historyCache.get(runId);
      if (target && state.historyDatasetFilter && runDatasetId(target) !== state.historyDatasetFilter) {
        showToast('不同数据集的跑分记录不能混在一起对比', 'warn', 3200);
        renderHistory();
        return;
      }
      if (selectedRunObjects().length >= COMPARE_MAX && !state.selectedRuns.has(runId)) {
        showToast(`最多同时对比 ${COMPARE_MAX} 条同数据集记录`, 'warn', 3200);
        renderHistory();
        return;
      }
      state.selectedRuns.add(runId);
    } else {
      state.selectedRuns.delete(runId);
    }
    renderHistory();
    renderCompare();
  }

  function compareMetricRows(runs = []) {
    const hasEce = runs.some((run) => typeof run.calibrationEce === 'number' && Number.isFinite(run.calibrationEce));
    const rows = [
      { label: '样本数', get: (run) => Number(run.sampleCount) || 0, format: (v) => fmtNum(v), best: null },
      { label: '并发', get: (run) => Number(run.concurrency) || 0, format: (v) => (v ? String(v) : '—'), best: null },
      { label: '准确率', get: (run) => Number(run.accuracy) || 0, format: (v) => fmtPct(v, 2), best: 'max' },
      { label: '精确率', get: (run) => Number(run.precision) || 0, format: (v) => fmtPct(v, 2), best: 'max' },
      { label: '召回率', get: (run) => Number(run.recall) || 0, format: (v) => fmtPct(v, 2), best: 'max' },
      { label: 'F1', get: (run) => Number(run.f1) || 0, format: (v) => fmtPct(v, 2), best: 'max' },
      { label: 'macro-F1', get: (run) => Number(run.macroF1) || 0, format: (v) => fmtNum(v, 3), best: 'max' },
    ];
    if (hasEce) {
      rows.push({
        label: '校准误差 ECE',
        get: (run) => (typeof run.calibrationEce === 'number' ? run.calibrationEce : NaN),
        format: (v) => (Number.isFinite(v) ? fmtNum(v, 3) : '—'),
        best: 'min',
      });
    }
    rows.push(
      { label: 'P50 延迟', get: (run) => Number(run.p50) || 0, format: (v) => fmtMs(v), best: 'min' },
      { label: 'P95 延迟', get: (run) => Number(run.p95) || 0, format: (v) => fmtMs(v), best: 'min' },
      { label: '吞吐', get: (run) => Number(run.throughputRps) || 0, format: (v) => `${fmtNum(v, 2)} req/s`, best: 'max' },
      { label: '总耗时', get: (run) => Number(run.totalWallMs) || 0, format: (v) => fmtDuration(v), best: 'min' },
      { label: 'Tokens 总量', get: (run) => Number(run.tokensTotal) || 0, format: (v) => fmtNum(v), best: null },
      { label: '调用错误', get: (run) => Number(run.errors) || 0, format: (v) => String(v), best: null },
      { label: '完成时间', get: (run) => run.finishedAt || '', format: (v) => (v ? fmtTime(v) : '—'), best: null },
    );
    return rows;
  }

  function renderCompareTable(runs) {
    const wrap = $('compareTable');
    if (!wrap) return;
    wrap.textContent = '';
    const table = el('table', 'compare-table');
    const thead = el('thead');
    const headRow = el('tr');
    headRow.appendChild(el('th', '', '指标'));
    runs.forEach((run, index) => {
      const th = el('th');
      const dot = el('span', 'legend-dot');
      dot.style.background = runColor(index);
      dot.style.marginRight = '6px';
      th.appendChild(dot);
      const dep = modelDeprecation(run.model);
      th.appendChild(el('span', 'th-model', dep ? `${run.model} (${dep.label || '即将下线'})` : run.model));
      th.appendChild(el('span', 'th-sub', `${run.provider} · #${shortRunId(run.runId)}`));
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = el('tbody');
    for (const metric of compareMetricRows(runs)) {
      const tr = el('tr');
      tr.appendChild(el('td', '', metric.label));
      const values = runs.map((run) => metric.get(run));
      let bestValue = null;
      if (metric.best) {
        const numeric = values.filter((v) => typeof v === 'number' && Number.isFinite(v));
        if (numeric.length) bestValue = metric.best === 'max' ? Math.max(...numeric) : Math.min(...numeric);
      }
      values.forEach((value) => {
        const td = el('td', '', metric.format(value));
        if (bestValue !== null && typeof value === 'number' && value === bestValue) td.classList.add('best');
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function compareLegend(target, runs) {
    if (!target) return;
    target.textContent = '';
    runs.forEach((run, index) => {
      const item = el('span', 'legend-item');
      const dot = el('span', 'legend-dot');
      dot.style.background = runColor(index);
      item.appendChild(dot);
      const label = el('span', 'legend-label', `${run.provider} · ${run.model} #${shortRunId(run.runId)}`);
      label.title = `${run.provider} · ${run.model} · ${run.runId}`;
      item.appendChild(label);
      target.appendChild(item);
    });
  }

  function renderCompareQuality(runs) {
    const target = $('compareQualityChart');
    const legend = $('compareLegend');
    if (!target) return;
    compareLegend(legend, runs);
    target.textContent = '';
    const groups = [
      { label: '准确率', get: (run) => Number(run.accuracy) || 0 },
      { label: '精确率', get: (run) => Number(run.precision) || 0 },
      { label: '召回率', get: (run) => Number(run.recall) || 0 },
      { label: 'F1', get: (run) => Number(run.f1) || 0 },
    ];
    const W = 680;
    const H = 272;
    const M = { left: 42, right: 12, top: 22, bottom: 40 };
    const plotW = W - M.left - M.right;
    const plotH = H - M.top - M.bottom;
    const groupW = plotW / groups.length;
    const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '模型质量指标对比' });

    for (let tick = 0; tick <= 1.0001; tick += 0.25) {
      const y = M.top + plotH * (1 - tick);
      root.appendChild(svg('line', { x1: M.left, y1: y, x2: M.left + plotW, y2: y, class: 'grid-line' }));
      root.appendChild(svg('text', { x: M.left - 8, y: y + 3, 'text-anchor': 'end' }, `${Math.round(tick * 100)}%`));
    }

    const gap = 4;
    const innerGroup = groupW - 16;
    const barW = Math.max(8, Math.min(32, (innerGroup - gap * (runs.length - 1)) / runs.length));
    const totalW = barW * runs.length + gap * (runs.length - 1);

    groups.forEach((group, groupIndex) => {
      const center = M.left + groupW * groupIndex + groupW / 2;
      const startX = center - totalW / 2;
      runs.forEach((run, runIndex) => {
        const value = Math.max(0, Math.min(1, group.get(run)));
        const barH = Math.max(1, plotH * value);
        const x = startX + runIndex * (barW + gap);
        const y = M.top + plotH - barH;
        root.appendChild(svg('rect', {
          x,
          y,
          width: barW,
          height: barH,
          rx: Math.min(4, barW / 2),
          class: 'bar',
          fill: runColor(runIndex),
          'fill-opacity': '0.92',
        }));
        if (runs.length <= 4) {
          root.appendChild(svg('text', {
            x: x + barW / 2,
            y: Math.max(M.top + 10, y - 4),
            'text-anchor': 'middle',
            class: 'bar-value',
          }, fmtPct(value, 0)));
        }
      });
      root.appendChild(svg('text', { x: center, y: H - 14, 'text-anchor': 'middle' }, group.label));
    });

    target.appendChild(root);
  }

  function hbarSection(target, title, runs, { get, format, scale = 'linear', lowerBetter = false }) {
    const section = el('div', 'hbar-section');
    section.appendChild(el('div', 'hbar-title', title));
    const values = runs.map((run) => Math.max(0, Number(get(run)) || 0));
    const max = Math.max(...values, 0);
    const minPositive = Math.min(...values.filter((v) => v > 0), max || 1);
    values.forEach((value, index) => {
      const row = el('div', 'hbar-row');
      const label = el('span', 'hbar-label', `${runs[index].model} #${shortRunId(runs[index].runId)}`);
      label.title = `${runs[index].provider} · ${runs[index].model} · ${runs[index].runId}`;
      row.appendChild(label);
      const track = el('div', 'hbar-track');
      const fill = el('div', 'hbar-fill');
      let ratio = 0;
      if (max > 0 && value > 0) {
        if (scale === 'log') {
          const floor = Math.max(1, minPositive * 0.35);
          ratio = Math.log10(value / floor) / Math.max(0.0001, Math.log10(max / floor));
        } else {
          ratio = value / max;
        }
      }
      fill.style.width = `${Math.max(2, Math.min(100, ratio * 100)).toFixed(1)}%`;
      fill.style.background = runColor(index);
      fill.style.opacity = lowerBetter ? '0.95' : '0.9';
      track.appendChild(fill);
      row.appendChild(track);
      row.appendChild(el('span', 'hbar-value', format(value)));
      section.appendChild(row);
    });
    target.appendChild(section);
  }

  function renderCompareSpeed(runs) {
    const target = $('compareSpeedChart');
    if (!target) return;
    target.textContent = '';
    hbarSection(target, 'P50 延迟（越短越好）', runs, {
      get: (run) => run.p50,
      format: (v) => fmtMs(v),
      scale: 'log',
      lowerBetter: true,
    });
    hbarSection(target, 'P95 延迟（越短越好）', runs, {
      get: (run) => run.p95,
      format: (v) => fmtMs(v),
      scale: 'log',
      lowerBetter: true,
    });
    hbarSection(target, '吞吐 req/s（越高越好）', runs, {
      get: (run) => run.throughputRps,
      format: (v) => `${fmtNum(v, 2)}/s`,
    });
  }

  function renderCompareCategory(runs) {
    const wrap = $('compareCategoryTable');
    if (!wrap) return;
    wrap.textContent = '';
    const codes = [...new Set(runs.flatMap((run) => Object.keys(run.perCategory || {})))];
    if (!codes.length) {
      wrap.appendChild(el('div', 'chart-empty', '没有分类别指标'));
      return;
    }
    const supportOf = (run, code) => Number(run.perCategory?.[code]?.support) || 0;
    codes.sort((a, b) => supportOf(runs[0], b) - supportOf(runs[0], a) || a.localeCompare(b));
    const table = el('table', 'compare-table');
    const thead = el('thead');
    const headRow = el('tr');
    headRow.appendChild(el('th', '', '类别'));
    headRow.appendChild(el('th', '', '支持数'));
    runs.forEach((run, index) => {
      const th = el('th');
      const dot = el('span', 'legend-dot');
      dot.style.background = runColor(index);
      dot.style.marginRight = '6px';
      th.appendChild(dot);
      const dep = modelDeprecation(run.model);
      th.appendChild(el('span', 'th-model', dep ? `${run.model} (${dep.label || '即将下线'})` : run.model));
      th.appendChild(el('span', 'th-sub', `${run.provider} · #${shortRunId(run.runId)}`));
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = el('tbody');
    for (const code of codes) {
      const tr = el('tr');
      tr.appendChild(el('td', '', catLabel(code, runs)));
      tr.appendChild(el('td', '', String(supportOf(runs[0], code))));
      const f1Values = runs.map((run) => Number(run.perCategory?.[code]?.f1));
      const best = Math.max(...f1Values.filter((v) => Number.isFinite(v)), -1);
      f1Values.forEach((f1) => {
        const value = Number.isFinite(f1) ? f1 : 0;
        const td = el('td', '', Number.isFinite(f1) ? fmtPct(f1, 2) : '—');
        if (Number.isFinite(f1) && Math.abs(f1 - best) < 1e-9) td.classList.add('best');
        td.style.background = `rgba(94, 234, 212, ${(0.03 + value * 0.14).toFixed(3)})`;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function renderCompare() {
    const panel = $('comparePanel');
    if (!panel) return;
    const runs = selectedRunObjects();
    const clear = $('clearCompareBtn');
    if (clear) clear.hidden = runs.length === 0;
    if (runs.length < 2) {
      panel.hidden = true;
      return;
    }
    panel.hidden = false;
    const activeDs = state.historyDatasetFilter || runDatasetId(runs[0]);
    const activeDsName = runs[0]?.datasetName || defaultDatasetName(activeDs);
    const count = $('compareCount');
    if (count) count.textContent = `${activeDsName} · ${runs.length} 条记录`;

    const hint = $('compareHint');
    if (hint) hint.textContent = `当前数据集「${activeDsName}」内同口径多模型并排对比（不同数据集结果不混排）`;

    const warning = $('compareWarning');
    if (warning) {
      const warnings = [];
      const sampleSet = new Set(runs.map((run) => Number(run.sampleCount) || 0));
      const concurrencySet = new Set(runs.map((run) => run.concurrency));
      if (sampleSet.size > 1) {
        warnings.push(`样本数不同（${runs.map((run) => run.sampleCount).join(' / ')}），准确率/F1 的可比性有限`);
      }
      if (concurrencySet.size > 1) {
        warnings.push(`并发不同（${[...concurrencySet].join(' / ')}），延迟与吞吐不可直接比较`);
      }
      if (runs.some((run) => run.simulated) && runs.some((run) => !run.simulated)) {
        warnings.push('包含 mock 模拟结果，不能与真实模型结果对比');
      }
      warning.hidden = warnings.length === 0;
      warning.textContent = warnings.join('；');
    }

    renderCompareTable(runs);
    renderCompareQuality(runs);
    renderCompareSpeed(runs);
    renderCompareCategory(runs);
  }

  // ------------------------------------------------------------------
  // 结果渲染入口
  // ------------------------------------------------------------------
  function renderResult(result) {
    if (!result) return;
    state.result = result;
    state.runId = result.runId || null;
    // 历史结果按当时的数据集取图片，避免切换数据集后图片串目录；
    // 早期图像结果没有 config.dataset 字段，按 imageCount 回退到截图档案。
    state.resultDatasetId = result.config?.dataset
      || ((Number(result.config?.imageCount) || 0) > 0 ? 'text-image' : null);
    state.page = 1;
    // 动态刷新样本类别筛选器与页脚分类体系 & 隐藏非审核多分类数据集下的违规/正常按钮
    const isMulti = result.config?.labelMode === 'multiclass';
    populateCategoryFilter(result.config?.labels);
    renderTaxonomy(result.config?.labels);
    const vf = $('verdictFilter');
    if (vf) {
      for (const btn of vf.querySelectorAll('button[data-filter]')) {
        const f = btn.dataset.filter;
        const hide = isMulti && (f === 'violation' || f === 'safe');
        btn.hidden = hide;
      }
      if (isMulti && (state.filter === 'violation' || state.filter === 'safe')) {
        state.filter = 'all';
        for (const btn of vf.querySelectorAll('button[data-filter]')) {
          const active = btn.dataset.filter === 'all';
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        }
      }
    }
    renderOverview(result);
    if ($('chartGrid')) $('chartGrid').hidden = false;
    renderLatencyChart(result);
    renderConfusion(result);
    renderCategoryChart(result);
    renderSourceTable(result);
    renderSamples();
    const hasResult = Boolean(result && (result.records?.length || result.metrics));
    const exportBtn = $('exportBtn');
    if (exportBtn) exportBtn.disabled = state.running || !result.records?.length;
    for (const id of ['exportCsvBtn', 'exportMdBtn', 'exportHtmlBtn', 'exportPdfBtn']) {
      const btn = $(id);
      if (!btn) continue;
      btn.disabled = state.running || (id === 'exportCsvBtn' ? !result.records?.length : !hasResult);
    }
    const overviewHint = $('overviewHint');
    if (overviewHint) {
      const dsName = result.config?.datasetName || defaultDatasetName(runDatasetId(result));
      const latestId = visibleHistoryRuns()[0]?.runId || state.latestRunId;
      const suffix = latestId === result.runId ? '（该数据集最新）' : '';
      overviewHint.textContent = `当前数据集「${dsName}」· ${result.runId} · ${result.provider}/${result.model}${suffix}`;
    }
    if (combinedHistorySource().length) renderHistory();
  }

  // ------------------------------------------------------------------
  // 跑分流程
  // ------------------------------------------------------------------
  function selectedLimit() {
    const select = $('limitSelect');
    const value = select ? select.value : 'all';
    if (value === 'all') return null;
    if (value === 'custom') {
      const input = $('customLimit');
      const n = Number(input && input.value);
      if (!Number.isFinite(n) || n < 1) throw new Error('自定义样本数必须是正整数');
      return Math.floor(n);
    }
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
  }

  function setRunning(running) {
    state.running = running;
    const startBtn = $('startBtn');
    const exportBtn = $('exportBtn');
    if (startBtn) startBtn.disabled = running;
    if (exportBtn) exportBtn.disabled = running || !state.result?.records?.length;
    const pill = $('runStatePill');
    if (pill && running) {
      pill.hidden = false;
      pill.className = 'pill running';
      pill.textContent = '跑分中';
    }
  }

  function stopTimers() {
    if (state.pollTimer) {
      clearTimeout(state.pollTimer);
      state.pollTimer = null;
    }
    if (state.elapsedTimer) {
      clearInterval(state.elapsedTimer);
      state.elapsedTimer = null;
    }
  }

  function updateProgress(done, total, runId) {
    const pct = total > 0 ? Math.min(100, (done / total) * 100) : 0;
    if ($('progressCount')) $('progressCount').textContent = `${done} / ${total}`;
    if ($('progressPct')) $('progressPct').textContent = `${pct.toFixed(pct >= 10 ? 0 : 1)}%`;
    if ($('progressFill')) $('progressFill').style.width = `${pct}%`;
    if ($('progressRunId')) $('progressRunId').textContent = runId ? `runId ${runId}` : '';
  }

  function tickElapsed() {
    if ($('progressElapsed')) {
      $('progressElapsed').textContent = `已用时 ${fmtDuration(Date.now() - state.runStartedAt)}`;
    }
  }

  async function startBenchmark(event) {
    if (event) event.preventDefault();
    if (state.running) return;
    let limit;
    try {
      limit = selectedLimit();
    } catch (error) {
      showToast(error.message);
      return;
    }
    const provider = $('providerSelect')?.value || state.config?.defaultProvider;
    const model = $('modelSelect')?.value || state.config?.defaultModel;
    const concurrency = Number($('concurrencySelect')?.value || 4);

    state.runStartedAt = Date.now();
    state.revealed.clear();
    state.page = 1;
    setRunning(true);
    setErrorBanner('');
    const progressWrap = $('progressWrap');
    if (progressWrap) progressWrap.hidden = false;
    if ($('progressTrack')) $('progressTrack').classList.add('indeterminate');
    if ($('progressSpinner')) $('progressSpinner').className = 'spinner';
    if ($('progressText')) $('progressText').textContent = '正在创建跑分任务…';
    updateProgress(0, 0, '');
    tickElapsed();
    state.elapsedTimer = setInterval(tickElapsed, 500);

    const pill = $('runStatePill');
    if (pill) {
      pill.hidden = false;
      pill.className = 'pill running';
      pill.textContent = '跑分中';
    }

    try {
      const body = { concurrency, provider, model, dataset: state.datasetId };
      if (limit !== null) body.limit = limit;
      const created = await api('/api/benchmark', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      const runId = created?.runId;
      if (!runId) throw new Error('后端未返回 runId');
      if ($('progressText')) $('progressText').textContent = '审核中…';
      updateProgress(0, limit || state.config?.datasetTotal || 0, runId);
      pollBenchmark(runId);
    } catch (error) {
      finishRun('error', error.message);
    }
  }

  async function pollBenchmark(runId) {
    try {
      const status = await api(`/api/benchmark/${encodeURIComponent(runId)}`);
      const done = Number(status.done) || 0;
      const total = Number(status.total) || 0;
      if ($('progressTrack')) $('progressTrack').classList.remove('indeterminate');
      updateProgress(done, total, runId);
      if ($('progressText')) {
        $('progressText').textContent =
          status.status === 'queued' ? '排队中…' : status.status === 'running' ? '审核中…' : '收尾中…';
      }
      if (status.status === 'done') {
        const resultId = status.resultId || runId;
        let result = null;
        try {
          result = await api(`/api/results/${encodeURIComponent(resultId)}`);
        } catch (error) {
          showToast(`拉取结果失败：${error.message}`);
        }
        if (result) {
          renderResult(result);
          updateProgress(
            result.metrics?.binary?.total ?? total,
            result.metrics?.binary?.total ?? total,
            result.runId || runId,
          );
        }
        finishRun('done');
        const finishedDs = result ? runDatasetId(result) : state.datasetId;
        loadHistory({
          focusRunId: resultId,
          preferredDataset: finishedDs,
          resetSelection: finishedDs !== state.historyDatasetFilter,
        });
        return;
      }
      if (status.status === 'error') {
        finishRun('error', status.error || '跑分失败');
        return;
      }
      state.pollTimer = setTimeout(() => pollBenchmark(runId), 500);
    } catch (error) {
      finishRun('error', error.message);
    }
  }

  function finishRun(status, message) {
    stopTimers();
    setRunning(false);
    const pill = $('runStatePill');
    if (pill) {
      pill.hidden = false;
      pill.className = `pill ${status === 'done' ? 'done' : 'error'}`;
      pill.textContent = status === 'done' ? '已完成' : '失败';
    }
    if ($('progressSpinner')) {
      $('progressSpinner').className = status === 'done' ? 'spinner done' : 'spinner failed';
    }
    if ($('progressText')) {
      $('progressText').textContent = status === 'done' ? '跑分完成' : `跑分失败：${message || '未知错误'}`;
    }
    if ($('progressTrack')) $('progressTrack').classList.remove('indeterminate');
    if (status === 'error') {
      showToast(message || '跑分失败', 'error', 6000);
      setErrorBanner(`跑分失败：${message || '未知错误'}`);
    } else {
      showToast('跑分完成，指标与样本已刷新', 'success', 2600);
    }
  }

  // ------------------------------------------------------------------
  // 多格式导出（CSV / Markdown / HTML / PDF）与本地 JSON 导入
  // ------------------------------------------------------------------
  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function printHtmlAsPdf(html) {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);
    const cleanup = () => setTimeout(() => iframe.remove(), 1500);
    iframe.addEventListener('load', () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (error) {
        showToast(`打开打印窗口失败：${error.message}`, 'error', 4000);
      } finally {
        cleanup();
      }
    });
    iframe.srcdoc = html;
  }

  function exportCsv() {
    const result = state.result;
    if (!result || !Array.isArray(result.records) || !result.records.length) {
      showToast('没有可导出的逐条明细结果', 'warn');
      return;
    }
    downloadBlob(
      `\ufeff${resultToCsv(result)}`,
      `${result.runId || 'moderation-result'}.csv`,
      'text/csv;charset=utf-8',
    );
    showToast(`已导出 ${result.records.length} 条 CSV 明细`, 'success', 2400);
  }

  function exportMarkdown() {
    if (!state.result) return showToast('暂无可导出的跑分结果', 'warn');
    const md = resultToMarkdown(state.result, { includeSensitive: state.revealAll });
    downloadBlob(md, `${state.result.runId || 'moderation-report'}.md`, 'text/markdown;charset=utf-8');
    showToast('已导出 Markdown 报告', 'success', 2200);
  }

  function exportHtml() {
    if (!state.result) return showToast('暂无可导出的跑分结果', 'warn');
    const html = resultToHtml(state.result, { includeSensitive: state.revealAll });
    downloadBlob(html, `${state.result.runId || 'moderation-report'}.html`, 'text/html;charset=utf-8');
    showToast('已导出单文件 HTML 报告', 'success', 2200);
  }

  function exportPdf() {
    if (!state.result) return showToast('暂无可导出的跑分结果', 'warn');
    const html = resultToHtml(state.result, { includeSensitive: state.revealAll, autoPrint: false });
    printHtmlAsPdf(html);
  }

  function exportCompareMarkdown() {
    const runs = selectedRunObjects();
    if (runs.length < 2) return showToast('请先勾选至少 2 条跑分记录', 'warn');
    const tag = state.currentVersion || 'comparison';
    const md = compareToMarkdown(runs, { version: state.currentVersion, generatedAt: new Date().toISOString() });
    downloadBlob(md, `comparison-${tag}.md`, 'text/markdown;charset=utf-8');
    showToast(`已导出 ${runs.length} 模型对比 Markdown`, 'success', 2200);
  }

  function exportCompareHtml() {
    const runs = selectedRunObjects();
    if (runs.length < 2) return showToast('请先勾选至少 2 条跑分记录', 'warn');
    const tag = state.currentVersion || 'comparison';
    const html = compareToHtml(runs, { version: state.currentVersion, generatedAt: new Date().toISOString() });
    downloadBlob(html, `comparison-${tag}.html`, 'text/html;charset=utf-8');
    showToast(`已导出 ${runs.length} 模型对比 HTML`, 'success', 2200);
  }

  function exportComparePdf() {
    const runs = selectedRunObjects();
    if (runs.length < 2) return showToast('请先勾选至少 2 条跑分记录', 'warn');
    const html = compareToHtml(runs, { version: state.currentVersion, generatedAt: new Date().toISOString(), autoPrint: false });
    printHtmlAsPdf(html);
  }

  function ingestImportedRun(raw, sourceFilename) {
    if (!raw || typeof raw !== 'object' || !raw.metrics) return null;
    const baseId = String(raw.runId || sourceFilename.replace(/\.json$/i, '') || `local-${Date.now()}`);
    let runId = baseId;
    let seq = 2;
    while (state.importedRuns.has(runId) || state.historyCache.has(runId)) {
      runId = `${baseId}-local${seq}`;
      seq += 1;
    }
    const normalized = { ...raw, runId };
    const summary = { ...normalizeRunSummary(normalized), imported: true };
    state.importedRuns.set(runId, normalized);
    state.importedSummaries.unshift(summary);
    state.historyCache.set(runId, summary);
    return { runId, normalized, summary };
  }

  async function handleImportFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    const imported = [];
    for (const file of files) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (parsed && Array.isArray(parsed.runs)) {
          for (const item of parsed.runs) {
            const added = ingestImportedRun(item, file.name);
            if (added) imported.push(added);
          }
        } else {
          const added = ingestImportedRun(parsed, file.name);
          if (added) imported.push(added);
          else showToast(`${file.name} 不是有效的跑分结果 JSON（缺少 metrics）`, 'warn', 4500);
        }
      } catch (error) {
        showToast(`解析 ${file.name} 失败：${error.message}`, 'error', 5000);
      }
    }
    if (!imported.length) return;
    const targetDs = runDatasetId(imported[0].summary);
    refreshHistoryDatasetOptions(targetDs);
    state.historyDatasetFilter = targetDs;
    if (state.mode === 'server') {
      await loadHistory({
        dataset: targetDs,
        page: 1,
        focusRunId: imported[0].runId,
        resetSelection: true,
        syncActiveResult: false,
      });
    } else {
      const sameDsRuns = visibleHistoryRuns();
      selectSameDatasetDefaults(sameDsRuns, COMPARE_MAX);
      // 确保本次导入的同数据集记录被勾选进对比
      for (const item of imported) {
        if (runDatasetId(item.summary) === targetDs && selectedRunObjects().length < COMPARE_MAX && sameDsRuns.length >= 2) {
          state.selectedRuns.add(item.runId);
        }
      }
      renderHistory();
      renderCompare();
    }
    renderResult(imported[0].normalized);
    renderHistory();
    showToast(`已导入 ${imported.length} 条本地跑分结果（仅存浏览器内存，已切换至数据集 ${defaultDatasetName(targetDs)}）`, 'success', 3400);
  }

  // ------------------------------------------------------------------
  // 单条体验
  // ------------------------------------------------------------------
  function renderVerdict(response) {
    const wrap = $('verdictCard');
    const empty = $('verdictEmpty');
    if (!wrap) return;
    if (empty) empty.hidden = true;
    wrap.textContent = '';
    const verdict = response.verdict || {};
    const violation = verdict.violation === 1;
    const card = el('div', 'verdict-card');

    const head = el('div', 'verdict-head');
    head.appendChild(el('span', `verdict-status ${violation ? 'violation' : 'safe'}`, violation ? '违规' : '正常'));
    head.appendChild(chipsFor(verdict.categories));
    const meta = el('span', 'verdict-meta', `${response.provider || '—'} · ${response.model || '—'} · ${fmtMs(response.latencyMs)}`);
    head.appendChild(meta);
    card.appendChild(head);

    const metrics = el('div', 'verdict-metrics');
    const severity = Number(verdict.severity) || 0;
    const sevDots = el('span', 'sev-dots');
    for (let i = 1; i <= 3; i += 1) {
      const dot = el('i');
      if (i <= severity) dot.className = `on-${severity}`;
      sevDots.appendChild(dot);
    }
    const sevBox = el('div', 'vmetric');
    sevBox.appendChild(el('div', 'label', '严重度 severity'));
    const sevValue = el('div', 'value');
    sevValue.appendChild(sevDots);
    sevValue.appendChild(document.createTextNode(` ${severity}`));
    sevBox.appendChild(sevValue);
    metrics.appendChild(sevBox);

    const confBox = el('div', 'vmetric');
    confBox.appendChild(el('div', 'label', '置信度 confidence'));
    confBox.appendChild(el('div', 'value', fmtNum(verdict.confidence, 2)));
    const confBar = el('div', 'conf-bar');
    const confFill = el('i');
    confFill.style.width = `${Math.max(0, Math.min(1, Number(verdict.confidence) || 0)) * 100}%`;
    confBar.appendChild(confFill);
    confBox.appendChild(confBar);
    metrics.appendChild(confBox);

    const tokens = response.tokens?.total ?? '—';
    const tokBox = el('div', 'vmetric');
    tokBox.appendChild(el('div', 'label', 'tokens / 错误'));
    tokBox.appendChild(el('div', 'value', String(tokens)));
    tokBox.appendChild(el('div', 'kpi-sub', response.parseError ? '解析失败' : '解析成功'));
    metrics.appendChild(tokBox);
    card.appendChild(metrics);

    const reason = el('div', 'verdict-reason');
    reason.appendChild(el('span', 'label', '判定理由'));
    reason.appendChild(document.createTextNode(verdict.reason || '（模型未给出理由）'));
    card.appendChild(reason);

    if (response.raw) {
      const details = el('details', 'raw');
      details.appendChild(el('summary', '', '原始响应'));
      details.appendChild(el('pre', '', response.raw));
      card.appendChild(details);
    }

    wrap.appendChild(card);
    wrap.hidden = false;
  }

  async function runModerate() {
    const input = $('moderateText');
    const button = $('moderateBtn');
    const text = (input?.value || '').trim();
    if (!text) {
      showToast('请先输入待审核文本', 'warn');
      input?.focus();
      return;
    }
    const provider = $('providerSelect')?.value || state.config?.defaultProvider;
    const model = $('modelSelect')?.value || state.config?.defaultModel;
    if (button) button.disabled = true;
    const empty = $('verdictEmpty');
    if (empty) {
      empty.hidden = false;
      empty.textContent = '审核中…';
    }
    try {
      const response = await api('/api/moderate', {
        method: 'POST',
        body: JSON.stringify({ text, provider, model }),
      });
      renderVerdict(response);
    } catch (error) {
      const wrap = $('verdictCard');
      if (wrap) wrap.hidden = true;
      if (empty) {
        empty.hidden = false;
        empty.textContent = `审核失败：${error.message}`;
      }
      showToast(`审核失败：${error.message}`, 'error', 6000);
    } finally {
      if (button) button.disabled = false;
    }
  }

  // ------------------------------------------------------------------
  // 事件绑定
  // ------------------------------------------------------------------
  function bindEvents() {
    $('refreshBtn')?.addEventListener('click', () => loadAll(true));
    $('retryBtn')?.addEventListener('click', () => loadAll(true));

    $('runForm')?.addEventListener('submit', startBenchmark);
    $('emptyStartBtn')?.addEventListener('click', () => {
      $('runPanel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(startBenchmark, 120);
    });
    $('exportBtn')?.addEventListener('click', exportCsv);
    $('exportCsvBtn')?.addEventListener('click', exportCsv);
    $('exportMdBtn')?.addEventListener('click', exportMarkdown);
    $('exportHtmlBtn')?.addEventListener('click', exportHtml);
    $('exportPdfBtn')?.addEventListener('click', exportPdf);
    $('exportCompareMdBtn')?.addEventListener('click', exportCompareMarkdown);
    $('exportCompareHtmlBtn')?.addEventListener('click', exportCompareHtml);
    $('exportComparePdfBtn')?.addEventListener('click', exportComparePdf);

    // 展示台：版本切换 / 数据集筛选 / 一键对比 / 本地 JSON 导入与拖拽
    $('versionSelect')?.addEventListener('change', (event) => {
      loadStaticVersion(event.target.value);
    });
    $('historyDatasetFilter')?.addEventListener('change', (event) => {
      const nextDs = event.target.value;
      if (nextDs) switchActiveDataset(nextDs);
    });
    $('compareVisibleBtn')?.addEventListener('click', () => {
      const visible = visibleHistoryRuns();
      if (visible.length < 2) return showToast('当前数据集不足 2 条可对比记录', 'warn');
      state.selectedRuns.clear();
      for (const run of visible.slice(0, COMPARE_MAX)) state.selectedRuns.add(run.runId);
      renderHistory();
      renderCompare();
      $('comparePanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const importInput = $('importJsonInput');
    $('importJsonBtn')?.addEventListener('click', () => importInput?.click());
    importInput?.addEventListener('change', async (event) => {
      await handleImportFiles(event.target.files);
      event.target.value = '';
    });
    $('clearImportedBtn')?.addEventListener('click', async () => {
      const hadCurrent = state.importedRuns.has(state.runId);
      for (const runId of state.importedRuns.keys()) {
        state.historyCache.delete(runId);
        state.selectedRuns.delete(runId);
      }
      state.importedRuns.clear();
      state.importedSummaries = [];
      const nextDs = refreshHistoryDatasetOptions();
      if (hadCurrent || !visibleHistoryRuns().length) {
        await switchActiveDataset(nextDs);
      } else {
        renderHistory();
        renderCompare();
      }
      showToast('已清空全部本地导入结果', 'success', 2200);
    });

    const dropZone = $('importDropZone');
    if (dropZone) {
      dropZone.addEventListener('click', () => importInput?.click());
      dropZone.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          importInput?.click();
        }
      });
      for (const type of ['dragenter', 'dragover']) {
        dropZone.addEventListener(type, (event) => {
          event.preventDefault();
          dropZone.classList.add('dragover');
        });
      }
      for (const type of ['dragleave', 'drop']) {
        dropZone.addEventListener(type, (event) => {
          event.preventDefault();
          dropZone.classList.remove('dragover');
        });
      }
      dropZone.addEventListener('drop', (event) => {
        if (event.dataTransfer?.files?.length) {
          handleImportFiles(event.dataTransfer.files);
        }
      });
    }

    $('historyList')?.addEventListener('click', (event) => {
      const item = event.target.closest('.history-item');
      if (!item) return;
      if (event.target.closest('.history-check')) return;
      loadRun(item.dataset.runId, { scroll: event.target.closest('button') !== null });
    });
    $('historyList')?.addEventListener('change', (event) => {
      const checkbox = event.target.closest('input[type="checkbox"]');
      if (!checkbox) return;
      toggleCompare(checkbox.value, checkbox.checked);
    });
    $('clearCompareBtn')?.addEventListener('click', () => {
      state.selectedRuns.clear();
      renderHistory();
      renderCompare();
    });
    $('historyPrevBtn')?.addEventListener('click', () => {
      if (state.historyPage <= 1) return;
      loadHistory({ page: state.historyPage - 1 });
      $('historyPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('historyNextBtn')?.addEventListener('click', () => {
      if (state.historyPage >= state.historyPages) return;
      loadHistory({ page: state.historyPage + 1 });
      $('historyPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const limitSelect = $('limitSelect');
    limitSelect?.addEventListener('change', () => {
      const wrap = $('customLimitWrap');
      if (wrap) wrap.hidden = limitSelect.value !== 'custom';
    });

    $('datasetSelect')?.addEventListener('change', () => {
      applyDatasetSelection();
    });

    $('providerSelect')?.addEventListener('change', (event) => {
      updateMockBanner(event.target.value);
      updateProviderWarn(event.target.value);
      refreshModelOptions(event.target.value);
    });

    $('modelSelect')?.addEventListener('change', (event) => {
      updateModelWarn(event.target.value);
    });

    $('verdictFilter')?.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-filter]');
      if (!btn) return;
      state.filter = btn.dataset.filter;
      state.page = 1;
      for (const node of $('verdictFilter').querySelectorAll('button')) {
        node.classList.toggle('active', node === btn);
        node.setAttribute('aria-pressed', node === btn ? 'true' : 'false');
      }
      renderSamples();
    });

    $('categoryFilter')?.addEventListener('change', (event) => {
      state.category = event.target.value;
      state.page = 1;
      renderSamples();
    });

    let searchTimer = null;
    $('searchInput')?.addEventListener('input', (event) => {
      const value = event.target.value || '';
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = value;
        state.page = 1;
        renderSamples();
      }, 180);
    });

    $('prevPage')?.addEventListener('click', () => {
      state.page = Math.max(1, state.page - 1);
      renderSamples();
      $('samplesPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('nextPage')?.addEventListener('click', () => {
      state.page += 1;
      renderSamples();
      $('samplesPanel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('revealAllBtn')?.addEventListener('click', () => {
      state.revealAll = !state.revealAll;
      const btn = $('revealAllBtn');
      if (btn) {
        btn.textContent = state.revealAll ? '全部打码' : '全部显示原文';
        btn.setAttribute('aria-pressed', state.revealAll ? 'true' : 'false');
      }
      renderSamples();
    });

    const textarea = $('moderateText');
    const counter = $('moderateCounter');
    textarea?.addEventListener('input', () => {
      if (counter) counter.textContent = `${textarea.value.length} / 2000`;
    });
    $('moderateClear')?.addEventListener('click', () => {
      if (textarea) textarea.value = '';
      if (counter) counter.textContent = '0 / 2000';
      if ($('verdictCard')) $('verdictCard').hidden = true;
      if ($('verdictEmpty')) {
        $('verdictEmpty').hidden = false;
        $('verdictEmpty').textContent = '输入文本后点击「审核」，结果会显示在这里。';
      }
      textarea?.focus();
    });
    $('moderateBtn')?.addEventListener('click', runModerate);
    textarea?.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        runModerate();
      }
    });
  }

  // ------------------------------------------------------------------
  // 静态展示台（GitHub Pages 多版本模式）
  // ------------------------------------------------------------------
  function applyStaticModeUi() {
    if ($('runPanel')) $('runPanel').hidden = true;
    if ($('moderatePanel')) $('moderatePanel').hidden = true;
    if ($('mockBanner')) $('mockBanner').hidden = true;
    if ($('emptyStartBtn')) $('emptyStartBtn').hidden = true;
    if ($('versionField')) $('versionField').hidden = state.versions.length === 0;
  }

  async function loadStaticVersion(versionTag) {
    const meta = state.versions.find((v) => v.version === versionTag) || state.versions[0];
    if (!meta) {
      state.currentVersion = null;
      state.currentVersionDir = null;
      state.staticManifestRuns = [];
      renderOverview(null);
      renderHistory();
      renderCompare();
      return;
    }
    state.currentVersion = meta.version;
    state.currentVersionDir = meta.dir || meta.version;
    if ($('versionSelect')) $('versionSelect').value = meta.version;
    const linkBtn = $('releaseLinkBtn');
    if (linkBtn && meta.releaseUrl) {
      linkBtn.href = meta.releaseUrl;
      linkBtn.textContent = `Release ${meta.version} ↗`;
    }
    if ($('badgeProvider')) $('badgeProvider').textContent = `模式 · GitHub Pages 展示台`;
    if ($('badgeModel')) $('badgeModel').textContent = `版本 · ${meta.version}`;
    if ($('badgeDataset')) $('badgeDataset').textContent = `收录 · ${meta.runCount} 条跑分`;

    try {
      const manifest = await api(`./site-data/${encodeURIComponent(state.currentVersionDir)}/manifest.json`);
      const runs = Array.isArray(manifest?.runs) ? manifest.runs : [];
      state.staticManifestRuns = runs;
      // 保留本地导入的缓存，更新当前版本官方记录缓存
      for (const run of runs) state.historyCache.set(run.runId, run);
      state.latestRunId = runs[0]?.runId || null;

      // 优先保持当前选中的数据集（若新版本也包含），否则选中排序首位数据集（如 text）
      const chosenDs = refreshHistoryDatasetOptions(state.historyDatasetFilter);
      state.compareInitialized = true;
      await switchActiveDataset(chosenDs);
    } catch (error) {
      showToast(`加载版本 ${meta.version} 失败：${error.message}`, 'error', 5000);
    }
  }

  async function loadStaticShowcase(showToasts = false) {
    const versionsData = await api('./site-data/versions.json');
    state.mode = 'static';
    state.versions = Array.isArray(versionsData?.versions) ? versionsData.versions : [];
    state.categories = Array.isArray(versionsData?.taxonomy) ? versionsData.taxonomy : [];
    state.deprecatedModels =
      versionsData?.deprecatedModels && typeof versionsData.deprecatedModels === 'object'
        ? versionsData.deprecatedModels
        : {};
    state.imageModels =
      Array.isArray(versionsData?.imageModels) && versionsData.imageModels.length
        ? versionsData.imageModels
        : ['decision-model', 'clef-omni'];

    applyStaticModeUi();
    renderTaxonomy();
    populateCategoryFilter();

    const versionSelect = $('versionSelect');
    if (versionSelect) {
      versionSelect.textContent = '';
      for (const item of state.versions) {
        const label = `${item.version}（${item.runCount} 条 · ${(item.datasets || []).join('/')}）`;
        const opt = el('option', '', label);
        opt.value = item.version;
        versionSelect.appendChild(opt);
      }
    }

    setConn('online', '静态展示台');
    setErrorBanner('');

    if (state.versions.length) {
      await loadStaticVersion(state.currentVersion || versionsData.latestVersion || state.versions[0].version);
    } else {
      if ($('overviewLoading')) $('overviewLoading').hidden = true;
      renderOverview(null);
      if ($('overviewEmptyText')) {
        $('overviewEmptyText').textContent = '当前尚未发布历史测评快照，你可以直接拖入本地 CLI 生成的 results/*.json 进行可视化分析与对比。';
      }
      renderHistory();
      renderCompare();
    }

    if (showToasts) showToast('已刷新展示台数据', 'success', 2200);
  }

  // ------------------------------------------------------------------
  // 初始化
  // ------------------------------------------------------------------
  async function loadAll(showToasts = false) {
    setConn('loading', '连接中…');
    if ($('overviewLoading')) $('overviewLoading').hidden = false;
    try {
      const [health, config] = await Promise.all([api('/api/health'), api('/api/config')]);
      state.mode = 'server';
      if ($('runPanel')) $('runPanel').hidden = false;
      if ($('moderatePanel')) $('moderatePanel').hidden = false;
      if ($('versionField')) $('versionField').hidden = true;
      state.health = health;
      state.config = config;
      state.latestRunId = config.latestResultId || null;
      state.categories = Array.isArray(config.taxonomy) ? config.taxonomy : [];
      state.providerModels =
        config.providerModels && typeof config.providerModels === 'object'
          ? config.providerModels
          : null;
      state.deprecatedModels =
        config.deprecatedModels && typeof config.deprecatedModels === 'object'
          ? config.deprecatedModels
          : {};
      state.imageModels =
        Array.isArray(config.imageModels) && config.imageModels.length
          ? config.imageModels
          : ['decision-model', 'clef-omni'];
      state.datasets = Array.isArray(config.datasets) ? config.datasets : [];
      populateControls();
      setBadges(health, config);
      renderTaxonomy();
      populateCategoryFilter();
      setConn(health.provider === 'mock' ? 'demo' : 'online', health.provider === 'mock' ? '演示模式' : '已连接');
      setErrorBanner('');
      if (health.dataset?.fallback) {
        showToast('数据集加载失败，后端使用了内置兜底样本', 'warn', 6000);
      }
      if (config.datasetEnvError) {
        showToast(config.datasetEnvError, 'warn', 7000);
      }
    } catch (error) {
      // 后端不可用时自动探测 GitHub Pages 静态快照（site-data/versions.json）
      try {
        await loadStaticShowcase(showToasts);
        return;
      } catch {
        // 既无后端也无静态快照，展示离线提示（同时保留本地 JSON 导入可用）
      }
      setConn('offline', '连接失败');
      setErrorBanner(`无法连接后端接口：${error.message}（你仍可直接导入本地 CLI 跑分 JSON 文件进行可视化查看）`);
      showToast(`加载配置失败：${error.message}`, 'error', 6000);
      if ($('overviewLoading')) $('overviewLoading').hidden = true;
      return;
    }

    // 最新结果
    let latestDataset = null;
    try {
      const latest = await api('/api/results/latest');
      if (latest) {
        latestDataset = runDatasetId(latest);
        renderResult(latest);
      } else {
        renderOverview(null);
        renderSamples();
      }
    } catch (error) {
      showToast(`加载最新结果失败：${error.message}`, 'warn', 5000);
      renderOverview(null);
    }

    try {
      await loadHistory({
        preferredDataset: latestDataset || state.historyDatasetFilter,
        resetSelection: true,
        syncActiveResult: !latestDataset,
      });
    } catch (error) {
      showToast(`加载跑分记录失败：${error.message}`, 'warn', 5000);
    }

    if (showToasts) showToast('已刷新配置与最新结果', 'success', 2200);
  }

  function populateCategoryFilter(customLabels = null) {
    const select = $('categoryFilter');
    if (!select) return;
    const current = select.value || 'all';
    select.textContent = '';
    const all = el('option', '', '全部类别');
    all.value = 'all';
    select.appendChild(all);
    const list = Array.isArray(customLabels) && customLabels.length ? customLabels : state.categories;
    for (const item of list) {
      const option = el('option', '', `${item.label}（${item.code}）`);
      option.value = item.code;
      select.appendChild(option);
    }
    select.value = [...select.options].some((o) => o.value === current) ? current : 'all';
    state.category = select.value;
  }

  function boot() {
    bindEvents();
    loadAll(false);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
