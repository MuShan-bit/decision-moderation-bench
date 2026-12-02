// 零依赖多格式评测报告导出引擎（浏览器 & Node.js 通用 ESM）。
// 支持：CSV、Markdown、自包含单文件 HTML（含内联 SVG 图表与 @media print PDF 排版）。
// 既支持单次跑分结果，也支持多模型横向对比与整次 Release 汇总报告。

const DEFAULT_CATEGORY_LABELS = Object.freeze({
  safe: '正常',
  insult: '辱骂攻击',
  hate: '歧视仇恨',
  sexual: '色情低俗',
  violence: '暴力血腥',
  illegal: '违法犯罪',
  spam: '广告垃圾',
  privacy: '隐私侵权',
  unsafe: '不安全',
});

const CAT_COLORS = Object.freeze({
  safe: '#34d399',
  insult: '#fb923c',
  hate: '#f87171',
  sexual: '#f472b6',
  violence: '#ef4444',
  illegal: '#a78bfa',
  spam: '#fbbf24',
  privacy: '#38bdf8',
  unsafe: '#f97316',
});

const SERIES_COLORS = Object.freeze([
  '#14b8a6',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#0ea5e9',
  '#f97316',
  '#10b981',
  '#ef4444',
]);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeMdCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function fmtPct(value, digits = 1) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${(n * 100).toFixed(digits)}%`;
}

function fmtNum(value, digits = 3) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return n.toFixed(digits);
}

function fmtInt(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString('en-US');
}

function fmtMs(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n < 1000) return `${Math.round(n)}ms`;
  return `${(n / 1000).toFixed(2)}s`;
}

function fmtDuration(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n < 1000) return `${Math.round(n)}ms`;
  if (n < 60000) return `${(n / 1000).toFixed(1)}s`;
  const m = Math.floor(n / 60000);
  const s = Math.round((n % 60000) / 1000);
  return `${m}m${s}s`;
}

function catName(code, labels = DEFAULT_CATEGORY_LABELS) {
  return labels[code] ? `${labels[code]} (${code})` : String(code);
}

/** 从完整结果或历史摘要对象归一化出统一指标结构 */
export function normalizeRunSummary(input) {
  if (!input || typeof input !== 'object') return null;
  const isFull = Boolean(input.metrics && typeof input.metrics === 'object');
  const m = isFull ? input.metrics : {};
  const b = m.binary || {};
  const lat = m.latency || {};
  const tok = m.tokens || {};
  const cfg = input.config || {};

  const sampleCount = isFull
    ? (Array.isArray(input.records) ? input.records.length : b.total ?? cfg.limit ?? 0)
    : (input.sampleCount ?? input.limit ?? 0);
  const valid = isFull ? (b.valid ?? 0) : (input.valid ?? Math.max(0, sampleCount - (input.errors ?? 0) - (input.parseFail ?? 0)));

  const modality =
    cfg.modality ||
    input.modality ||
    ((Number(cfg.imageCount ?? input.imageCount) || 0) > 0 ? 'image' : 'text');
  const datasetId = inferDatasetId(cfg.dataset ?? input.datasetId, {
    modality,
    sampleCount,
    datasetTotal: cfg.datasetTotal ?? input.datasetTotal,
    labelMode: cfg.labelMode ?? input.labelMode,
  });
  const datasetName =
    cfg.datasetName ||
    input.datasetName ||
    defaultDatasetName(datasetId);

  return {
    runId: input.runId || 'unknown-run',
    provider: input.provider || '—',
    model: input.model || '—',
    simulated: input.simulated === true,
    deprecated: input.deprecated === true || input.model === 'decision-model-preview',
    startedAt: input.startedAt || null,
    finishedAt: input.finishedAt || null,
    datasetId,
    domain: cfg.domain || input.domain || 'moderation',
    datasetName,
    modality,
    labelMode: cfg.labelMode || input.labelMode || (datasetId === 'unsafebench' ? 'binary' : 'taxonomy'),
    labels: Array.isArray(cfg.labels) ? cfg.labels : Array.isArray(input.labels) ? input.labels : null,
    imageCount: Number(cfg.imageCount ?? input.imageCount) || 0,
    sampleCount,
    datasetTotal: cfg.datasetTotal ?? input.datasetTotal ?? sampleCount,
    concurrency: cfg.concurrency ?? input.concurrency ?? null,
    valid,
    parseFail: isFull ? (b.parseFail ?? 0) : (input.parseFail ?? 0),
    errors: isFull ? (b.errors ?? 0) : (input.errors ?? 0),
    accuracy: Number(isFull ? b.accuracy : input.accuracy) || 0,
    precision: Number(isFull ? b.precision : input.precision) || 0,
    recall: Number(isFull ? b.recall : input.recall) || 0,
    f1: Number(isFull ? b.f1 : input.f1) || 0,
    macroF1: Number(isFull ? m.macroCategoryF1 : input.macroF1) || 0,
    microF1: Number(isFull ? m.microCategoryF1 : input.microF1) || 0,
    weightedF1: Number(isFull ? m.weightedCategoryF1 : input.weightedF1) || 0,
    calibration: (isFull ? m.calibration : input.calibration) || null,
    calibrationEce: isFull ? (m.calibration?.ece ?? null) : (input.calibrationEce ?? null),
    tp: isFull ? (b.tp ?? 0) : (input.tp ?? 0),
    tn: isFull ? (b.tn ?? 0) : (input.tn ?? 0),
    fp: isFull ? (b.fp ?? 0) : (input.fp ?? 0),
    fn: isFull ? (b.fn ?? 0) : (input.fn ?? 0),
    p50: Number(isFull ? lat.p50 : input.p50) || 0,
    p90: Number(isFull ? lat.p90 : input.p90) || 0,
    p95: Number(isFull ? lat.p95 : input.p95) || 0,
    p99: Number(isFull ? lat.p99 : input.p99) || 0,
    mean: Number(isFull ? lat.mean : input.mean) || 0,
    max: Number(isFull ? lat.max : input.max) || 0,
    throughputRps: Number(isFull ? lat.throughputRps : input.throughputRps) || 0,
    totalWallMs: Number(isFull ? lat.totalWallMs : input.totalWallMs) || 0,
    tokensTotal: Number(isFull ? tok.total : input.tokensTotal) || 0,
    tokensAvg: Number(isFull ? tok.avgTotal : input.tokensAvg) || 0,
    perCategory: (isFull ? m.perCategory : input.perCategory) || {},
    bySource: (isFull ? m.bySource : input.bySource) || {},
  };
}

export function inferDatasetId(rawId, { modality, sampleCount, datasetTotal, labelMode } = {}) {
  if (rawId && rawId !== 'custom') return String(rawId);
  const count = Number(datasetTotal || sampleCount) || 0;
  if (labelMode === 'binary') return 'unsafebench';
  if (modality === 'image' && count === 120) return 'text-image';
  if (modality === 'text' && count === 120) return 'text-image-baseline';
  if (modality === 'text' && count >= 800) return 'text';
  return rawId || (modality === 'image' ? 'custom-image' : 'text');
}

export function defaultDatasetName(datasetId) {
  switch (datasetId) {
    case 'text':
      return '文本内容审核 (Text 825)';
    case 'text-image':
      return '截图内容审核 (Screenshots 120)';
    case 'text-image-baseline':
      return '截图对照纯文本 (Text Baseline 120)';
    case 'unsafebench':
      return 'UnsafeBench 图像安全';
    case 'nsfw-image':
      return 'NSFW 实拍图像审核';
    case 'vision-food':
      return '餐饮食品细粒度分类 (Food-101)';
    case 'vision-pets':
      return '动物品种视觉分类 (Oxford Pets)';
    case 'vision-beans':
      return '植物叶片病害诊断 (Beans)';
    case 'vision-eurosat':
      return '卫星遥感地物分类 (EuroSAT)';
    case 'finance-sentiment':
      return '金融社媒多空方向决策 (Twitter Financial)';
    case 'finance-phrasebank':
      return '财经公告情感决策 (Financial PhraseBank)';
    case 'finance-events':
      return '金融新闻事件类型路由 (Financial Topics)';
    default:
      return datasetId || '自定义数据集';
  }
}

function buildLabelMap(labels) {
  const map = { ...DEFAULT_CATEGORY_LABELS };
  if (Array.isArray(labels)) {
    for (const item of labels) {
      if (item && typeof item === 'object' && item.code) {
        map[item.code] = item.label || item.code;
      }
    }
  }
  return map;
}

/** 导出单次跑分逐条明细 CSV（不含 BOM；调用方可按需加 \ufeff） */
export function resultToCsv(result) {
  const header = [
    'id',
    'source',
    'sensitive',
    'gold_violation',
    'gold_categories',
    'pred_violation',
    'pred_categories',
    'severity',
    'confidence',
    'correct',
    'categoryHit',
    'latencyMs',
    'tokens_total',
    'parseError',
    'error',
    'reason',
    'text',
    'image',
  ];
  const lines = [header.join(',')];
  for (const record of result?.records || []) {
    const row = [
      record.id,
      record.source,
      record.sensitive,
      record.gold?.violation,
      (record.gold?.categories || []).join(';'),
      record.prediction?.violation,
      (record.prediction?.categories || []).join(';'),
      record.prediction?.severity,
      record.prediction?.confidence,
      record.correct,
      record.categoryHit,
      record.latencyMs,
      record.tokens?.total,
      record.parseError,
      record.error,
      record.prediction?.reason,
      record.text,
      record.image,
    ];
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\r\n');
}

/** 导出单次跑分 Markdown 报告 */
export function resultToMarkdown(result, options = {}) {
  const s = normalizeRunSummary(result);
  if (!s) return '# Empty Benchmark Result\n';
  const includeSensitive = options.includeSensitive === true;
  const maxErrors = Number.isInteger(options.maxErrors) ? options.maxErrors : 20;
  const lines = [];

  lines.push(`# Content Moderation Benchmark Report — \`${s.provider} / ${s.model}\``);
  lines.push('');
  if (s.deprecated) {
    lines.push('> **⚠️ Deprecation Notice**: `decision-model-preview` is sunsetting soon. Prefer GA `decision-model`.');
    lines.push('');
  }
  if (s.simulated) {
    lines.push('> **⚠️ Simulated Run**: Generated by the offline `mock` provider (not a real model).');
    lines.push('');
  }

  lines.push('## Run Metadata');
  lines.push('');
  lines.push('| Field | Value |');
  lines.push('| --- | --- |');
  lines.push(`| Run ID | \`${s.runId}\` |`);
  lines.push(`| Provider / Model | \`${s.provider}\` / \`${s.model}\`${s.deprecated ? ' *(deprecated)*' : ''} |`);
  lines.push(`| Dataset | ${escapeMdCell(s.datasetName)} (\`${s.datasetId}\`, ${s.modality} / ${s.labelMode}) |`);
  lines.push(`| Samples (Valid / Total) | ${s.valid} / ${s.sampleCount} (ParseFail ${s.parseFail}, Errors ${s.errors}) |`);
  lines.push(`| Concurrency | ${s.concurrency ?? '—'} |`);
  lines.push(`| Started / Finished | ${s.startedAt || '—'} → ${s.finishedAt || '—'} |`);
  lines.push('');

  lines.push('## Core Metrics');
  lines.push('');
  lines.push('| Accuracy | Precision | Recall | F1 | Macro F1 | Micro F1 | P50 | P95 | Throughput | Total Time | Avg Tokens |');
  lines.push('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  lines.push(
    `| **${fmtPct(s.accuracy)}** | ${fmtPct(s.precision)} | ${fmtPct(s.recall)} | **${fmtNum(s.f1)}** | ${fmtNum(s.macroF1)} | ${fmtNum(s.microF1)} | ${fmtMs(s.p50)} | ${fmtMs(s.p95)} | ${s.throughputRps.toFixed(2)} req/s | ${fmtDuration(s.totalWallMs)} | ${fmtInt(s.tokensAvg)} |`,
  );
  lines.push('');

  const labelMap = buildLabelMap(s.labels);
  const cmMulti = result?.metrics?.confusionMatrix;
  if (s.labelMode === 'multiclass' && cmMulti) {
    lines.push('## Top Confusions (Multiclass)');
    lines.push('');
    if (Array.isArray(cmMulti.topConfusions) && cmMulti.topConfusions.length) {
      lines.push('| Gold Class | Predicted Class | Count |');
      lines.push('| --- | --- | ---: |');
      for (const item of cmMulti.topConfusions.slice(0, 10)) {
        lines.push(`| ${escapeMdCell(catName(item.gold, labelMap))} | ${escapeMdCell(catName(item.pred, labelMap))} | ${item.count} |`);
      }
    } else {
      lines.push('_Zero confusions — 100% Top-1 match._');
    }
    lines.push('');
  } else {
    lines.push('## Confusion Matrix');
    lines.push('');
    lines.push('| | Predicted Violation | Predicted Safe |');
    lines.push('| --- | ---: | ---: |');
    lines.push(`| **Actual Violation** | TP: ${s.tp} | FN: ${s.fn} |`);
    lines.push(`| **Actual Safe** | FP: ${s.fp} | TN: ${s.tn} |`);
    lines.push('');
  }

  const catEntries = Object.entries(s.perCategory).filter(([, m]) => (m?.support || 0) > 0 || (m?.predicted || 0) > 0);
  if (catEntries.length) {
    lines.push('## Per-Category Performance');
    lines.push('');
    lines.push('| Category | Support | Predicted | Precision | Recall | F1 |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
    for (const [code, m] of catEntries.sort((a, b) => (b[1]?.f1 || 0) - (a[1]?.f1 || 0))) {
      lines.push(
        `| ${escapeMdCell(catName(code, labelMap))} | ${m.support ?? 0} | ${m.predicted ?? 0} | ${fmtPct(m.precision)} | ${fmtPct(m.recall)} | **${fmtNum(m.f1)}** |`,
      );
    }
    lines.push('');
  }

  const sourceEntries = Object.entries(s.bySource);
  if (sourceEntries.length) {
    lines.push('## By Source');
    lines.push('');
    lines.push('| Source | Valid / Total | Accuracy | Precision | Recall | F1 |');
    lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
    for (const [source, m] of sourceEntries) {
      lines.push(
        `| \`${escapeMdCell(source)}\` | ${m.valid ?? 0} / ${m.total ?? 0} | ${fmtPct(m.accuracy)} | ${fmtPct(m.precision)} | ${fmtPct(m.recall)} | ${fmtNum(m.f1)} |`,
      );
    }
    lines.push('');
  }

  const records = Array.isArray(result?.records) ? result.records : [];
  const errors = records
    .filter((r) => r && (r.correct === false || r.error || r.parseError))
    .slice(0, maxErrors);
  if (errors.length) {
    lines.push(`## Sample Misclassifications & Errors (showing ${errors.length})`);
    lines.push('');
    lines.push('| ID | Source | Gold | Pred | Latency | Notes / Text |');
    lines.push('| --- | --- | --- | --- | ---: | --- |');
    for (const r of errors) {
      const gold = (r.gold?.categories || []).join(', ') || '—';
      const pred = r.error
        ? `ERROR`
        : (r.prediction?.categories || []).join(', ') || '—';
      const textPreview = r.sensitive && !includeSensitive
        ? '[sensitive content masked]'
        : String(r.text || '').slice(0, 60);
      const note = r.error ? `Error: ${String(r.error).slice(0, 80)}` : textPreview;
      lines.push(
        `| \`${escapeMdCell(r.id)}\` | ${escapeMdCell(r.source)} | ${escapeMdCell(gold)} | ${escapeMdCell(pred)} | ${fmtMs(r.latencyMs)} | ${escapeMdCell(note)} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

function groupRunsByDataset(runs) {
  const map = new Map();
  for (const raw of runs || []) {
    const s = normalizeRunSummary(raw);
    if (!s) continue;
    if (!map.has(s.datasetId)) {
      map.set(s.datasetId, {
        datasetId: s.datasetId,
        datasetName: s.datasetName,
        modality: s.modality,
        labelMode: s.labelMode,
        runs: [],
      });
    }
    map.get(s.datasetId).runs.push(s);
  }
  const order = [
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
  return [...map.values()].sort((a, b) => {
    const ia = order.indexOf(a.datasetId);
    const ib = order.indexOf(b.datasetId);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

function bestOf(runs, getter, mode = 'max') {
  const vals = runs.map(getter).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (!vals.length) return null;
  return mode === 'min' ? Math.min(...vals) : Math.max(...vals);
}

function boldIfBest(text, value, best) {
  if (best !== null && typeof value === 'number' && Math.abs(value - best) < 1e-9) {
    return `**${text}**`;
  }
  return text;
}

/** 导出多模型对比 / Release 汇总 Markdown 报告 */
export function compareToMarkdown(runs, options = {}) {
  const groups = groupRunsByDataset(runs);
  const title = options.title || (options.version ? `Benchmark Results — ${options.version}` : 'Multi-Model Benchmark Comparison');
  const lines = [];

  lines.push(`# ${title}`);
  lines.push('');
  if (options.version || options.generatedAt) {
    const meta = [];
    if (options.version) meta.push(`Version: \`${options.version}\``);
    if (options.generatedAt) meta.push(`Generated: ${options.generatedAt}`);
    meta.push(`Runs: ${groups.reduce((sum, g) => sum + g.runs.length, 0)}`);
    lines.push(`> ${meta.join(' · ')}`);
    lines.push('');
  }

  if (!groups.length) {
    lines.push('_No benchmark runs included._');
    return lines.join('\n') + '\n';
  }

  for (const group of groups) {
    lines.push(`## ${group.datasetName} (\`${group.datasetId}\` · ${group.modality})`);
    lines.push('');
    const bestAcc = bestOf(group.runs, (r) => r.accuracy, 'max');
    const bestPrec = bestOf(group.runs, (r) => r.precision, 'max');
    const bestRec = bestOf(group.runs, (r) => r.recall, 'max');
    const bestF1 = bestOf(group.runs, (r) => r.f1, 'max');
    const bestMacro = bestOf(group.runs, (r) => r.macroF1, 'max');
    const bestP50 = bestOf(group.runs, (r) => r.p50, 'min');
    const bestP95 = bestOf(group.runs, (r) => r.p95, 'min');
    const bestRps = bestOf(group.runs, (r) => r.throughputRps, 'max');

    lines.push(
      '| Model | Provider | Conc. | Valid | Accuracy | Precision | Recall | F1 | Macro F1 | P50 | P95 | Throughput | Total Time | Avg Tokens |',
    );
    lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const r of group.runs) {
      const modelLabel = `\`${r.model}\`${r.deprecated ? ' *(deprecated)*' : ''}${r.simulated ? ' *(mock)*' : ''}`;
      lines.push(
        `| ${modelLabel} | \`${r.provider}\` | ${r.concurrency ?? '—'} | ${r.valid}/${r.sampleCount} | ${boldIfBest(fmtPct(r.accuracy), r.accuracy, bestAcc)} | ${boldIfBest(fmtPct(r.precision), r.precision, bestPrec)} | ${boldIfBest(fmtPct(r.recall), r.recall, bestRec)} | ${boldIfBest(fmtNum(r.f1), r.f1, bestF1)} | ${boldIfBest(fmtNum(r.macroF1), r.macroF1, bestMacro)} | ${boldIfBest(fmtMs(r.p50), r.p50, bestP50)} | ${boldIfBest(fmtMs(r.p95), r.p95, bestP95)} | ${boldIfBest(`${r.throughputRps.toFixed(2)}/s`, r.throughputRps, bestRps)} | ${fmtDuration(r.totalWallMs)} | ${fmtInt(r.tokensAvg)} |`,
      );
    }
    lines.push('');

    // Per-category F1 matrix when multiple categories exist
    const codes = [...new Set(group.runs.flatMap((r) => Object.keys(r.perCategory || {})))].filter((code) =>
      group.runs.some((r) => (r.perCategory?.[code]?.support || 0) > 0),
    );
    const groupLabelMap = buildLabelMap(group.runs.find((r) => Array.isArray(r.labels))?.labels);
    if (codes.length > 1) {
      lines.push('### Per-Category F1');
      lines.push('');
      lines.push(
        `| Category | Support | ${group.runs.map((r) => `\`${r.model}\``).join(' | ')} |`,
      );
      lines.push(`| --- | ---: | ${group.runs.map(() => '---:').join(' | ')} |`);
      for (const code of codes) {
        const support = group.runs[0]?.perCategory?.[code]?.support ?? 0;
        const vals = group.runs.map((r) => Number(r.perCategory?.[code]?.f1));
        const best = Math.max(...vals.filter((v) => Number.isFinite(v)), -1);
        const cells = vals.map((v) => {
          if (!Number.isFinite(v)) return '—';
          return Math.abs(v - best) < 1e-9 ? `**${fmtNum(v)}**` : fmtNum(v);
        });
        lines.push(`| ${escapeMdCell(catName(code, groupLabelMap))} | ${support} | ${cells.join(' | ')} |`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

const REPORT_CSS = `
:root {
  --bg: #0b1120;
  --panel: #111827;
  --border: #1f2937;
  --text: #e5e7eb;
  --muted: #9ca3af;
  --accent: #2dd4bf;
  --ok: #34d399;
  --warn: #fbbf24;
  --danger: #f87171;
  --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 28px 24px 48px;
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  line-height: 1.55;
}
.wrap { max-width: 1120px; margin: 0 auto; }
header { border-bottom: 1px solid var(--border); padding-bottom: 16px; margin-bottom: 22px; }
h1 { margin: 0 0 8px; font-size: 24px; }
h2 { margin: 26px 0 12px; font-size: 17px; color: var(--accent); border-left: 3px solid var(--accent); padding-left: 10px; }
h3 { margin: 18px 0 8px; font-size: 14px; color: var(--text); }
.meta { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; color: var(--muted); }
.chip { display: inline-block; padding: 2px 9px; border-radius: 999px; border: 1px solid var(--border); background: var(--panel); color: var(--text); }
.chip.warn { border-color: rgba(251,191,36,.45); color: var(--warn); }
.chip.danger { border-color: rgba(248,113,113,.45); color: var(--danger); }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin: 14px 0; }
.kpi { background: var(--panel); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }
.kpi .label { font-size: 11.5px; color: var(--muted); }
.kpi .val { font-size: 21px; font-weight: 700; margin-top: 4px; font-family: var(--mono); }
.kpi .sub { font-size: 11px; color: var(--muted); margin-top: 2px; }
.card { background: var(--panel); border: 1px solid var(--border); border-radius: 12px; padding: 16px 18px; margin-bottom: 16px; }
table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
th, td { padding: 8px 10px; border-bottom: 1px solid var(--border); text-align: left; }
th { color: var(--muted); font-weight: 600; background: rgba(255,255,255,0.02); }
td.num, th.num { text-align: right; font-family: var(--mono); }
td.best { color: var(--accent); font-weight: 700; }
code { font-family: var(--mono); font-size: 12px; }
.svg-wrap { width: 100%; overflow-x: auto; }
.svg-wrap svg { width: 100%; height: auto; display: block; }
.cm-grid { display: grid; grid-template-columns: 110px 1fr 1fr; gap: 8px; max-width: 480px; }
.cm-cell { border: 1px solid var(--border); border-radius: 8px; padding: 12px; text-align: center; }
.cm-cell.ok { background: rgba(52,211,153,.1); border-color: rgba(52,211,153,.35); }
.cm-cell.bad { background: rgba(248,113,113,.1); border-color: rgba(248,113,113,.35); }
.cm-cell b { display: block; font-size: 20px; font-family: var(--mono); }
.cm-head { font-size: 12px; color: var(--muted); display: flex; align-items: center; justify-content: center; font-weight: 600; }
.footer { margin-top: 28px; font-size: 11.5px; color: var(--muted); border-top: 1px solid var(--border); padding-top: 12px; }
@media print {
  :root { --bg: #ffffff; --panel: #ffffff; --border: #d1d5db; --text: #111827; --muted: #4b5563; --accent: #0f766e; }
  body { padding: 0; background: #fff; color: #111827; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .card, .kpi { break-inside: avoid; }
}
`;

function buildColorMap(labels) {
  const map = { ...CAT_COLORS };
  if (Array.isArray(labels)) {
    labels.forEach((item, idx) => {
      if (item && typeof item.code === 'string') {
        map[item.code] = item.color || SERIES_COLORS[idx % SERIES_COLORS.length];
      }
    });
  }
  return map;
}

function renderCategoryBarSvg(perCategory, labelMap = DEFAULT_CATEGORY_LABELS, colorMap = CAT_COLORS) {
  const rows = Object.entries(perCategory || {})
    .map(([code, m]) => ({ code, ...m }))
    .filter((r) => (r.support || 0) > 0)
    .sort((a, b) => (b.f1 || 0) - (a.f1 || 0));
  if (!rows.length) return '';
  const rowH = 30;
  const W = 720;
  const H = rows.length * rowH + 20;
  const M = { left: 190, right: 120, top: 8 };
  const plotW = W - M.left - M.right;
  const bars = rows
    .map((r, i) => {
      const y = M.top + i * rowH;
      const f1 = Math.max(0, Math.min(1, Number(r.f1) || 0));
      const color = colorMap[r.code] || SERIES_COLORS[i % SERIES_COLORS.length];
      return [
        `<text x="${M.left - 10}" y="${y + 17}" text-anchor="end" fill="currentColor" font-size="12">${escapeHtml(catName(r.code, labelMap))}</text>`,
        `<rect x="${M.left}" y="${y + 7}" width="${plotW}" height="12" rx="6" fill="rgba(148,163,184,0.18)"/>`,
        `<rect x="${M.left}" y="${y + 7}" width="${Math.max(2, plotW * f1).toFixed(1)}" height="12" rx="6" fill="${color}"/>`,
        `<text x="${M.left + plotW + 10}" y="${y + 17}" fill="currentColor" font-size="12">${fmtPct(f1)} (n=${r.support})</text>`,
      ].join('');
    })
    .join('');
  return `<div class="svg-wrap"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${bars}</svg></div>`;
}

function renderCompareQualitySvg(runs) {
  if (!runs.length) return '';
  const metrics = [
    { label: 'Accuracy', get: (r) => r.accuracy },
    { label: 'Precision', get: (r) => r.precision },
    { label: 'Recall', get: (r) => r.recall },
    { label: 'F1', get: (r) => r.f1 },
    { label: 'Macro F1', get: (r) => r.macroF1 },
  ];
  const W = 760;
  const H = 260;
  const M = { left: 46, right: 16, top: 32, bottom: 38 };
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const groupW = plotW / metrics.length;
  const gap = 4;
  const barW = Math.max(8, Math.min(26, (groupW - 22 - gap * (runs.length - 1)) / runs.length));
  const totalW = barW * runs.length + gap * (runs.length - 1);

  const parts = [];
  // Legend
  runs.forEach((r, idx) => {
    const x = M.left + idx * 140;
    const color = SERIES_COLORS[idx % SERIES_COLORS.length];
    parts.push(`<rect x="${x}" y="8" width="10" height="10" rx="2" fill="${color}"/>`);
    parts.push(`<text x="${x + 15}" y="17" fill="currentColor" font-size="11">${escapeHtml(r.model.slice(0, 18))}</text>`);
  });

  for (let i = 0; i <= 4; i += 1) {
    const tick = i * 0.25;
    const y = M.top + plotH * (1 - tick);
    parts.push(`<line x1="${M.left}" y1="${y}" x2="${W - M.right}" y2="${y}" stroke="rgba(148,163,184,0.2)"/>`);
    parts.push(`<text x="${M.left - 8}" y="${y + 4}" text-anchor="end" fill="#9ca3af" font-size="11">${Math.round(tick * 100)}%</text>`);
  }

  metrics.forEach((metric, gIdx) => {
    const center = M.left + gIdx * groupW + groupW / 2;
    const startX = center - totalW / 2;
    runs.forEach((r, rIdx) => {
      const val = Math.max(0, Math.min(1, Number(metric.get(r)) || 0));
      const h = Math.max(1, plotH * val);
      const x = startX + rIdx * (barW + gap);
      const y = M.top + plotH - h;
      const color = SERIES_COLORS[rIdx % SERIES_COLORS.length];
      parts.push(`<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${color}"/>`);
    });
    parts.push(`<text x="${center.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="currentColor" font-size="12">${metric.label}</text>`);
  });

  return `<div class="svg-wrap"><svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg></div>`;
}

/** 导出单次跑分单文件 HTML 报告（可直接打开或打印为 PDF） */
export function resultToHtml(result, options = {}) {
  const s = normalizeRunSummary(result);
  if (!s) return '<!doctype html><html><body><p>Empty result</p></body></html>';
  const includeSensitive = options.includeSensitive === true;
  const maxErrors = Number.isInteger(options.maxErrors) ? options.maxErrors : 30;
  const autoPrint = options.autoPrint === true;
  const isMulti = s.labelMode === 'multiclass';
  const labelMap = buildLabelMap(s.labels);
  const colorMap = buildColorMap(s.labels);
  const cal = s.calibration || result?.metrics?.calibration || null;

  const kpiList = isMulti
    ? [
        ['Top-1 Accuracy', fmtPct(s.accuracy), `${s.valid}/${s.sampleCount} valid`],
        ['Macro Precision', fmtPct(s.precision), `${s.labels?.length || Object.keys(s.perCategory).length} classes`],
        ['Macro Recall', fmtPct(s.recall), `Weighted F1 ${fmtNum(s.weightedF1 ?? s.f1)}`],
        ['Macro F1', fmtNum(s.macroF1), `Micro F1 ${fmtNum(s.microF1)}`],
      ]
    : [
        ['Accuracy', fmtPct(s.accuracy), `${s.valid}/${s.sampleCount} valid`],
        ['Precision', fmtPct(s.precision), `TP ${s.tp} · FP ${s.fp}`],
        ['Recall', fmtPct(s.recall), `FN ${s.fn} missed`],
        ['F1 Score', fmtNum(s.f1), `Macro F1 ${fmtNum(s.macroF1)}`],
      ];

  if (cal && cal.count > 0 && cal.ece !== null && cal.ece !== undefined) {
    const hi90 = cal.highConf90 && cal.highConf90.count > 0
      ? `conf≥0.9: ${fmtPct(cal.highConf90.accuracy)} (${fmtPct(cal.highConf90.coverage)} cov)`
      : `n=${cal.count}`;
    kpiList.push(['Calibration ECE', fmtNum(cal.ece, 3), hi90]);
  }
  kpiList.push(
    ['P50 Latency', fmtMs(s.p50), `Mean ${fmtMs(s.mean)}`],
    ['P95 Latency', fmtMs(s.p95), `P99 ${fmtMs(s.p99)}`],
    ['Throughput', `${s.throughputRps.toFixed(2)} req/s`, `Wall ${fmtDuration(s.totalWallMs)}`],
    ['Avg Tokens', fmtInt(s.tokensAvg), `Total ${fmtInt(s.tokensTotal)}`],
  );

  const kpiCards = kpiList
    .map(
      ([label, val, sub]) =>
        `<div class="kpi"><div class="label">${escapeHtml(label)}</div><div class="val">${escapeHtml(val)}</div><div class="sub">${escapeHtml(sub)}</div></div>`,
    )
    .join('');

  const cmMulti = result?.metrics?.confusionMatrix;
  let confusionHtml = '';
  if (isMulti && cmMulti) {
    const top = Array.isArray(cmMulti.topConfusions) ? cmMulti.topConfusions.slice(0, 12) : [];
    const topRows = top
      .map(
        (item) =>
          `<tr><td>${escapeHtml(catName(item.gold, labelMap))}</td><td>${escapeHtml(catName(item.pred, labelMap))}</td><td class="num">${item.count}</td></tr>`,
      )
      .join('');
    confusionHtml = `<div class="card">
      <h2>Top Confusions (${cmMulti.labels?.length || 0}-Class Matrix)</h2>
      ${topRows ? `<table><thead><tr><th>Gold Class</th><th>Predicted Class</th><th class="num">Count</th></tr></thead><tbody>${topRows}</tbody></table>` : '<p>Zero confusions — 100% Top-1 match.</p>'}
    </div>`;
  } else {
    confusionHtml = `<div class="card">
      <h2>Confusion Matrix</h2>
      <div class="cm-grid">
        <div></div><div class="cm-head">Pred Violation</div><div class="cm-head">Pred Safe</div>
        <div class="cm-head">Actual Violation</div>
        <div class="cm-cell ok"><b>${s.tp}</b>TP</div>
        <div class="cm-cell bad"><b>${s.fn}</b>FN</div>
        <div class="cm-head">Actual Safe</div>
        <div class="cm-cell bad"><b>${s.fp}</b>FP</div>
        <div class="cm-cell ok"><b>${s.tn}</b>TN</div>
      </div>
    </div>`;
  }

  const sourceRows = Object.entries(s.bySource)
    .map(
      ([name, m]) =>
        `<tr><td><code>${escapeHtml(name)}</code></td><td class="num">${m.valid ?? 0}/${m.total ?? 0}</td><td class="num">${fmtPct(m.accuracy)}</td><td class="num">${fmtPct(m.precision)}</td><td class="num">${fmtPct(m.recall)}</td><td class="num">${fmtNum(m.f1)}</td></tr>`,
    )
    .join('');

  const records = Array.isArray(result?.records) ? result.records : [];
  const errorRows = records
    .filter((r) => r && (r.correct === false || r.error || r.parseError))
    .slice(0, maxErrors)
    .map((r) => {
      const gold = (r.gold?.categories || []).map((c) => catName(c, labelMap)).join(', ') || '—';
      const pred = r.error ? 'ERROR' : (r.prediction?.categories || []).map((c) => catName(c, labelMap)).join(', ') || '—';
      const preview = r.sensitive && !includeSensitive ? '[sensitive content masked]' : String(r.text || '').slice(0, 80);
      const detail = r.error ? `Error: ${String(r.error).slice(0, 120)}` : preview;
      return `<tr><td><code>${escapeHtml(r.id)}</code></td><td>${escapeHtml(r.source)}</td><td>${escapeHtml(gold)}</td><td>${escapeHtml(pred)}</td><td class="num">${fmtMs(r.latencyMs)}</td><td>${escapeHtml(detail)}</td></tr>`;
    })
    .join('');

  const reportHeading = isMulti ? 'Decision Model Benchmark Report' : 'Content Moderation Benchmark Report';

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Benchmark Report · ${escapeHtml(s.provider)}/${escapeHtml(s.model)} · ${escapeHtml(s.runId)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>${reportHeading}</h1>
    <div class="meta">
      <span class="chip"><strong>${escapeHtml(s.provider)}</strong> / ${escapeHtml(s.model)}</span>
      ${s.deprecated ? '<span class="chip danger">Deprecated · Sunsetting Soon</span>' : ''}
      ${s.simulated ? '<span class="chip warn">Simulated (Mock)</span>' : ''}
      <span class="chip">${escapeHtml(s.datasetName)} (${escapeHtml(s.datasetId)})</span>
      <span class="chip">Run: ${escapeHtml(s.runId)}</span>
      <span class="chip">Concurrency: ${escapeHtml(s.concurrency ?? '—')}</span>
      <span class="chip">${escapeHtml(s.startedAt || '')}</span>
    </div>
  </header>

  <section class="kpis">${kpiCards}</section>

  ${confusionHtml}

  ${Object.keys(s.perCategory).length ? `<div class="card"><h2>Per-Category F1</h2>${renderCategoryBarSvg(s.perCategory, labelMap, colorMap)}</div>` : ''}

  ${sourceRows ? `<div class="card"><h2>By Source</h2><table><thead><tr><th>Source</th><th class="num">Valid / Total</th><th class="num">Accuracy</th><th class="num">Precision</th><th class="num">Recall</th><th class="num">F1</th></tr></thead><tbody>${sourceRows}</tbody></table></div>` : ''}

  ${errorRows ? `<div class="card"><h2>Misclassifications &amp; Errors</h2><table><thead><tr><th>ID</th><th>Source</th><th>Gold</th><th>Pred</th><th class="num">Latency</th><th>Notes / Text</th></tr></thead><tbody>${errorRows}</tbody></table></div>` : ''}

  <div class="footer">Generated by Decision Models Benchmark · Zero-dependency self-contained report.</div>
</div>
${autoPrint ? '<script>window.addEventListener("load", () => setTimeout(() => window.print(), 250));</script>' : ''}
</body>
</html>`;
}

/** 导出多模型对比 / Release 汇总单文件 HTML 报告（可直接打开或打印为 PDF） */
export function compareToHtml(runs, options = {}) {
  const groups = groupRunsByDataset(runs);
  const title = options.title || (options.version ? `决策模型测试跑分台 · Decision Model Benchmark ${options.version}` : '决策模型测试跑分台 · Multi-Model Comparison');
  const autoPrint = options.autoPrint === true;

  const sections = groups
    .map((group) => {
      const bestAcc = bestOf(group.runs, (r) => r.accuracy, 'max');
      const bestF1 = bestOf(group.runs, (r) => r.f1, 'max');
      const bestMacro = bestOf(group.runs, (r) => r.macroF1, 'max');
      const bestP50 = bestOf(group.runs, (r) => r.p50, 'min');
      const bestP95 = bestOf(group.runs, (r) => r.p95, 'min');
      const bestRps = bestOf(group.runs, (r) => r.throughputRps, 'max');

      const rows = group.runs
        .map((r) => {
          const td = (text, val, best) =>
            `<td class="num${best !== null && Math.abs(val - best) < 1e-9 ? ' best' : ''}">${escapeHtml(text)}</td>`;
          return `<tr>
            <td><code>${escapeHtml(r.model)}</code>${r.deprecated ? ' <span class="chip danger">即将下线</span>' : ''}${r.simulated ? ' <span class="chip warn">mock</span>' : ''}</td>
            <td><code>${escapeHtml(r.provider)}</code></td>
            <td class="num">${escapeHtml(r.concurrency ?? '—')}</td>
            <td class="num">${r.valid}/${r.sampleCount}</td>
            ${td(fmtPct(r.accuracy), r.accuracy, bestAcc)}
            <td class="num">${fmtPct(r.precision)}</td>
            <td class="num">${fmtPct(r.recall)}</td>
            ${td(fmtNum(r.f1), r.f1, bestF1)}
            ${td(fmtNum(r.macroF1), r.macroF1, bestMacro)}
            ${td(fmtMs(r.p50), r.p50, bestP50)}
            ${td(fmtMs(r.p95), r.p95, bestP95)}
            ${td(`${r.throughputRps.toFixed(2)}/s`, r.throughputRps, bestRps)}
            <td class="num">${fmtDuration(r.totalWallMs)}</td>
          </tr>`;
        })
        .join('');

      const codes = [...new Set(group.runs.flatMap((r) => Object.keys(r.perCategory || {})))].filter((code) =>
        group.runs.some((r) => (r.perCategory?.[code]?.support || 0) > 0),
      );
      const groupLabelMap = buildLabelMap(group.runs.find((r) => Array.isArray(r.labels))?.labels);
      let catHtml = '';
      if (codes.length > 1) {
        const catRows = codes
          .map((code) => {
            const support = group.runs[0]?.perCategory?.[code]?.support ?? 0;
            const vals = group.runs.map((r) => Number(r.perCategory?.[code]?.f1));
            const best = Math.max(...vals.filter((v) => Number.isFinite(v)), -1);
            const cells = vals
              .map((v) => {
                if (!Number.isFinite(v)) return '<td class="num">—</td>';
                return `<td class="num${Math.abs(v - best) < 1e-9 ? ' best' : ''}">${fmtNum(v)}</td>`;
              })
              .join('');
            return `<tr><td>${escapeHtml(catName(code, groupLabelMap))}</td><td class="num">${support}</td>${cells}</tr>`;
          })
          .join('');
        catHtml = `<h3>Per-Category F1</h3><table><thead><tr><th>Category</th><th class="num">Support</th>${group.runs
          .map((r) => `<th class="num"><code>${escapeHtml(r.model)}</code></th>`)
          .join('')}</tr></thead><tbody>${catRows}</tbody></table>`;
      }

      return `<div class="card">
        <h2>${escapeHtml(group.datasetName)} <code>${escapeHtml(group.datasetId)}</code></h2>
        <table>
          <thead><tr><th>Model</th><th>Provider</th><th class="num">Conc.</th><th class="num">Valid</th><th class="num">Accuracy</th><th class="num">Precision</th><th class="num">Recall</th><th class="num">F1</th><th class="num">Macro F1</th><th class="num">P50</th><th class="num">P95</th><th class="num">Throughput</th><th class="num">Wall</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        ${group.runs.length >= 2 ? `<h3>Quality Comparison</h3>${renderCompareQualitySvg(group.runs)}` : ''}
        ${catHtml}
      </div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">
      ${options.version ? `<span class="chip">Version: <strong>${escapeHtml(options.version)}</strong></span>` : ''}
      ${options.generatedAt ? `<span class="chip">${escapeHtml(options.generatedAt)}</span>` : ''}
      <span class="chip">Datasets: ${groups.length}</span>
      <span class="chip">Runs: ${groups.reduce((n, g) => n + g.runs.length, 0)}</span>
    </div>
  </header>
  ${sections || '<div class="card"><p>No benchmark runs included.</p></div>'}
  <div class="footer">Generated by 决策模型测试跑分台 (Decision Model Benchmark) · Zero-dependency self-contained report.</div>
</div>
${autoPrint ? '<script>window.addEventListener("load", () => setTimeout(() => window.print(), 250));</script>' : ''}
</body>
</html>`;
}
