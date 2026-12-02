// 发版与 GitHub Pages 静态快照工具库（零依赖）：
// - 日期版本号生成（vYYYY.MM.DD，同日冲突自动递增 -2/-3）
// - 跑分结果脱敏与精简（去掉大体积 raw；对本地实拍图数据集绝不打包原图，仅保留聚合指标与脱敏记录）
// - 多模型结果筛选去重（按 provider/model/dataset 取最新有效结果）
import fs from 'node:fs';
import path from 'node:path';
import {
  normalizeRunSummary,
  inferDatasetId,
  defaultDatasetName,
} from '../../public/report-export.mjs';

const COMMITTED_IMAGE_DATASETS = new Set([
  'text-image',
  'vision-food',
  'vision-pets',
  'vision-beans',
  'vision-eurosat',
]);
const LOCAL_ONLY_IMAGE_DATASETS = new Set(['unsafebench', 'nsfw-image']);
const RUN_FILE_RE = /^[A-Za-z0-9._-]+\.json$/;

const pad2 = (n) => String(n).padStart(2, '0');

/** 生成按日期命名的版本号 vYYYY.MM.DD；若已存在则递增为 vYYYY.MM.DD-2, -3... */
export function formatDateVersion(date = new Date(), existingTags = []) {
  const base = `v${date.getFullYear()}.${pad2(date.getMonth() + 1)}.${pad2(date.getDate())}`;
  const taken = new Set((existingTags || []).map((t) => String(t).trim()));
  if (!taken.has(base)) return base;
  let seq = 2;
  while (taken.has(`${base}-${seq}`)) seq += 1;
  return `${base}-${seq}`;
}

/** 比较两个日期版本号（新版本排前） */
export function compareVersionsDesc(a, b) {
  const parse = (v) => {
    const m = String(v || '').match(/^v?(\d{4})\.(\d{2})\.(\d{2})(?:[-.](\d+))?$/);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4] || 1)];
  };
  const pa = parse(a);
  const pb = parse(b);
  if (pa && pb) {
    for (let i = 0; i < 4; i += 1) {
      if (pa[i] !== pb[i]) return pb[i] - pa[i];
    }
    return 0;
  }
  if (pa) return -1;
  if (pb) return 1;
  return String(b || '').localeCompare(String(a || ''));
}

/**
 * 归一化并脱敏单次跑分结果，供 GitHub Release 与 GitHub Pages 公开托管：
 * - 补齐旧结果缺失的 config.dataset / datasetName / modality
 * - 剔除冗余的 record.raw，大幅降低 JSON 体积
 * - 对本地实拍图数据集（unsafebench / nsfw-image / 其他非入库图像集）：
 *   标记 localImagesOmitted=true 与 record.imageOmitted=true，确保公开发布不包含原图文件
 */
export function normalizeResultForRelease(result, options = {}) {
  if (!result || typeof result !== 'object') return null;
  const keepRaw = options.keepRaw === true;
  const summary = normalizeRunSummary(result);
  if (!summary) return null;

  const isImageModality = summary.modality === 'image';
  const isLocalOnlyImages =
    isImageModality &&
    (LOCAL_ONLY_IMAGE_DATASETS.has(summary.datasetId) || !COMMITTED_IMAGE_DATASETS.has(summary.datasetId));

  const records = Array.isArray(result.records)
    ? result.records.map((rec) => {
        if (!rec || typeof rec !== 'object') return rec;
        const clean = {
          id: rec.id,
          text: rec.text,
          source: rec.source,
          sensitive: rec.sensitive === true,
          gold: rec.gold,
          prediction: rec.prediction ?? null,
          correct: rec.correct === true,
          categoryHit: rec.categoryHit === true,
          latencyMs: rec.latencyMs ?? 0,
          tokens: rec.tokens ?? null,
          parseError: rec.parseError === true,
          error: rec.error ?? null,
        };
        if (rec.source_detail !== undefined) clean.source_detail = rec.source_detail;
        if (rec.image) {
          clean.image = rec.image;
          if (isLocalOnlyImages) clean.imageOmitted = true;
        }
        if (keepRaw && typeof rec.raw === 'string') clean.raw = rec.raw;
        return clean;
      })
    : [];

  return {
    runId: summary.runId,
    startedAt: result.startedAt || null,
    finishedAt: result.finishedAt || null,
    provider: summary.provider,
    model: summary.model,
    simulated: summary.simulated,
    deprecated: summary.deprecated,
    config: {
      ...(result.config || {}),
      concurrency: summary.concurrency,
      limit: summary.sampleCount,
      datasetTotal: summary.datasetTotal,
      dataset: summary.datasetId,
      datasetName: summary.datasetName,
      modality: summary.modality,
      imageCount: summary.imageCount,
      labelMode: summary.labelMode,
      localImagesOmitted: isLocalOnlyImages,
    },
    datasetFallback: result.datasetFallback === true,
    records,
    metrics: result.metrics || {},
  };
}

/** 从目录读取全部合法跑分 JSON */
export function loadResultsFromDir(resultsDir) {
  let entries;
  try {
    entries = fs.readdirSync(resultsDir);
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
  const items = [];
  for (const name of entries) {
    if (name === 'latest.json' || name.startsWith('.') || !RUN_FILE_RE.test(name)) continue;
    const fullPath = path.join(resultsDir, name);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || !parsed.metrics) continue;
      if (!parsed.runId) parsed.runId = name.slice(0, -5);
      items.push(parsed);
    } catch {
      // 忽略损坏或非跑分 JSON
    }
  }
  items.sort((a, b) =>
    String(b.finishedAt || b.startedAt || b.runId).localeCompare(
      String(a.finishedAt || a.startedAt || a.runId),
    ),
  );
  return items;
}

/**
 * 筛选用于本次发版的跑分集合：
 * - 默认排除 mock 模拟结果与 valid=0 的彻底失败结果
 * - 默认按 (provider, model, datasetId) 去重，保留最新一条
 */
export function selectReleaseRuns(resultsDir, options = {}) {
  const {
    includeSimulated = false,
    includeFailed = false,
    allRuns = false,
    datasets = null,
    providers = null,
    models = null,
  } = options;

  const rawRuns = [...(Array.isArray(resultsDir) ? resultsDir : loadResultsFromDir(resultsDir))].sort(
    (a, b) =>
      String(b?.finishedAt || b?.startedAt || b?.runId || '').localeCompare(
        String(a?.finishedAt || a?.startedAt || a?.runId || ''),
      ),
  );
  const dsFilter = datasets?.length ? new Set(datasets) : null;
  const provFilter = providers?.length ? new Set(providers) : null;
  const modelFilter = models?.length ? new Set(models) : null;

  const seen = new Set();
  const selected = [];

  for (const raw of rawRuns) {
    const summary = normalizeRunSummary(raw);
    if (!summary) continue;
    if (!includeSimulated && summary.simulated) continue;
    if (!includeFailed && summary.valid <= 0) continue;
    if (dsFilter && !dsFilter.has(summary.datasetId)) continue;
    if (provFilter && !provFilter.has(summary.provider)) continue;
    if (modelFilter && !modelFilter.has(summary.model)) continue;

    if (!allRuns) {
      const key = `${summary.provider}||${summary.model}||${summary.datasetId}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    selected.push(normalizeResultForRelease(raw, { keepRaw: options.keepRaw === true }));
  }

  // 按数据集顺序 + 准确率降序排列，便于展示与对比
  const dsOrder = [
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
  selected.sort((a, b) => {
    const sa = normalizeRunSummary(a);
    const sb = normalizeRunSummary(b);
    const ia = dsOrder.indexOf(sa.datasetId);
    const ib = dsOrder.indexOf(sb.datasetId);
    const da = ia === -1 ? 99 : ia;
    const db = ib === -1 ? 99 : ib;
    if (da !== db) return da - db;
    return sb.accuracy - sa.accuracy || sb.f1 - sa.f1;
  });

  return selected;
}

/** 构造单版本发布包（benchmark-results-<version>.json），供 Release 归档与 GitHub Pages 消费 */
export function buildReleaseBundle({ version, runs, generatedAt = new Date().toISOString(), releaseUrl = null, notes = null }) {
  const sanitized = (runs || [])
    .map((run) => normalizeResultForRelease(run))
    .filter(Boolean);
  const summaries = sanitized.map((run) => ({
    ...normalizeRunSummary(run),
    localImagesOmitted: run.config?.localImagesOmitted === true,
  }));
  const datasets = [...new Set(summaries.map((s) => s.datasetId))];

  return {
    schemaVersion: 1,
    version,
    generatedAt,
    releaseUrl,
    notes,
    datasets,
    runCount: sanitized.length,
    summaries,
    runs: sanitized,
  };
}

export { inferDatasetId, defaultDatasetName, COMMITTED_IMAGE_DATASETS, LOCAL_ONLY_IMAGE_DATASETS };
