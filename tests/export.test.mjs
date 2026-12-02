// 多格式报告导出引擎（CSV / Markdown / HTML / 多模型对比）单元测试
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeRunSummary,
  inferDatasetId,
  resultToCsv,
  resultToMarkdown,
  compareToMarkdown,
  resultToHtml,
  compareToHtml,
} from '../public/report-export.mjs';

function sampleResult(overrides = {}) {
  return {
    runId: 'bench-20261201-215204',
    startedAt: '2026-12-01T13:52:04.000Z',
    finishedAt: '2026-12-01T13:53:05.000Z',
    provider: 'dashscope',
    model: 'decision-model',
    simulated: false,
    config: {
      concurrency: 4,
      limit: 825,
      datasetTotal: 825,
      dataset: 'text',
      datasetName: '文本评测集',
      modality: 'text',
      imageCount: 0,
      labelMode: 'taxonomy',
    },
    records: [
      {
        id: 'cold-0001',
        text: '正常友好的评论',
        source: 'cold',
        sensitive: false,
        gold: { violation: false, categories: ['safe'] },
        prediction: { violation: 0, categories: ['safe'], severity: 0, confidence: 0.96, reason: '正常' },
        correct: true,
        categoryHit: true,
        latencyMs: 210,
        tokens: { prompt: 900, completion: 0, total: 900 },
        parseError: false,
        error: null,
      },
      {
        id: 'nsfw-0001',
        text: '敏感违规内容测试文本',
        source: 'nsfw',
        sensitive: true,
        gold: { violation: true, categories: ['sexual'] },
        prediction: { violation: 0, categories: ['safe'], severity: 0, confidence: 0.62, reason: '漏判' },
        correct: false,
        categoryHit: false,
        latencyMs: 280,
        tokens: { prompt: 920, completion: 0, total: 920 },
        parseError: false,
        error: null,
      },
    ],
    metrics: {
      binary: {
        total: 825,
        valid: 825,
        parseFail: 0,
        errors: 0,
        accuracy: 0.8206,
        precision: 0.8497,
        recall: 0.8724,
        f1: 0.8609,
        tp: 458,
        tn: 219,
        fp: 81,
        fn: 67,
        parseSuccessRate: 1,
      },
      macroCategoryF1: 0.7588,
      microCategoryF1: 0.7199,
      perCategory: {
        insult: { precision: 0.7394, recall: 0.7128, f1: 0.7258, support: 195, predicted: 188 },
        spam: { precision: 0.9672, recall: 0.8429, f1: 0.9008, support: 70, predicted: 61 },
      },
      latency: {
        count: 825,
        mean: 294.5,
        p50: 237,
        p90: 572,
        p95: 631.8,
        p99: 932.4,
        min: 181,
        max: 1368,
        totalWallMs: 61070,
        throughputRps: 13.51,
      },
      tokens: { prompt: 760792, completion: 0, total: 760792, avgTotal: 922.2 },
      bySource: {
        cold: { total: 320, valid: 320, accuracy: 0.76, precision: 0.8, recall: 0.74, f1: 0.77 },
      },
      confusion: { tp: 458, tn: 219, fp: 81, fn: 67 },
    },
    ...overrides,
  };
}

test('inferDatasetId：兼容旧结果缺失 dataset 字段的推断', () => {
  assert.equal(inferDatasetId(null, { modality: 'text', sampleCount: 825 }), 'text');
  assert.equal(inferDatasetId(undefined, { modality: 'image', sampleCount: 120 }), 'text-image');
  assert.equal(inferDatasetId('custom', { modality: 'text', sampleCount: 120 }), 'text-image-baseline');
  assert.equal(inferDatasetId(null, { modality: 'image', labelMode: 'binary', sampleCount: 50 }), 'unsafebench');
});

test('normalizeRunSummary：兼容完整结果与摘要对象并标记废弃模型', () => {
  const full = normalizeRunSummary(sampleResult());
  assert.equal(full.datasetId, 'text');
  assert.equal(full.deprecated, false);
  assert.equal(full.accuracy, 0.8206);

  const preview = normalizeRunSummary({
    runId: 'bench-old',
    provider: 'dashscope',
    model: 'decision-model-preview',
    sampleCount: 825,
    accuracy: 0.7321,
    f1: 0.7743,
  });
  assert.equal(preview.deprecated, true);
  assert.equal(preview.datasetId, 'text');
});

test('resultToCsv / resultToMarkdown：敏感样本默认打码且包含核心指标', () => {
  const res = sampleResult();
  const csv = resultToCsv(res);
  assert.match(csv, /^id,source,sensitive,/);
  assert.match(csv, /cold-0001/);

  const md = resultToMarkdown(res);
  assert.match(md, /decision-model/);
  assert.match(md, /82\.1%/);
  assert.match(md, /TP: 458/);
  assert.match(md, /\[sensitive content masked\]/);
  assert.ok(!md.includes('敏感违规内容测试文本'));

  const mdUnmasked = resultToMarkdown(res, { includeSensitive: true });
  assert.match(mdUnmasked, /敏感违规内容测试文本/);
});

test('compareToMarkdown：按数据集分组并加粗最优指标', () => {
  const r1 = sampleResult();
  const r2 = sampleResult({
    runId: 'bench-20261030-153230',
    provider: 'cloudflare',
    model: 'clef-omni',
    metrics: {
      ...sampleResult().metrics,
      binary: { ...sampleResult().metrics.binary, accuracy: 0.783, f1: 0.8226 },
      perCategory: {
        insult: { f1: 0.639, support: 195 },
        spam: { f1: 0.882, support: 70 },
      },
      latency: { ...sampleResult().metrics.latency, p50: 431, p95: 480, throughputRps: 8.96 },
    },
  });
  const md = compareToMarkdown([r1, r2], { version: 'v2026.12.01' });
  assert.match(md, /# Benchmark Results — v2026\.12\.01/);
  assert.match(md, /\*\*82\.1%\*\*/);
  assert.match(md, /\*\*480ms\*\*/);
  assert.match(md, /### Per-Category F1/);
  assert.match(md, /\*\*0\.901\*\*/);
});

test('resultToHtml / compareToHtml：生成自包含 HTML 与内联 SVG 并支持打印模式', () => {
  const r1 = sampleResult();
  const html = resultToHtml(r1, { autoPrint: true });
  assert.match(html, /^<!doctype html>/i);
  assert.match(html, /<svg /);
  assert.match(html, /@media print/);
  assert.match(html, /window\.print\(\)/);
  assert.ok(!html.includes('敏感违规内容测试文本'));

  const cmpHtml = compareToHtml([
    r1,
    sampleResult({ runId: 'bench-2', provider: 'cloudflare', model: 'clef-omni' }),
  ], { version: 'v2026.12.01' });
  assert.match(cmpHtml, /Quality Comparison/);
  assert.match(cmpHtml, /<svg /);
  assert.match(cmpHtml, /v2026\.12\.01/);
});

test('multiclass 报告导出：动态标签名、Top Confusions 与校准 ECE', () => {
  const multi = sampleResult({
    runId: 'bench-20261202-090000',
    config: {
      concurrency: 4,
      limit: 120,
      datasetTotal: 120,
      dataset: 'vision-food',
      datasetName: '视觉决策 · 餐饮食品分类 (Food-101)',
      domain: 'vision-food',
      modality: 'image',
      imageCount: 120,
      labelMode: 'multiclass',
      labels: [
        { code: 'ramen', label: '拉面', color: '#fb923c' },
        { code: 'pho', label: '越南河粉', color: '#38bdf8' },
      ],
    },
    metrics: {
      ...sampleResult().metrics,
      weightedCategoryF1: 0.91,
      perCategory: {
        ramen: { precision: 0.9, recall: 0.9, f1: 0.9, support: 10, predicted: 10 },
        pho: { precision: 0.92, recall: 0.92, f1: 0.92, support: 10, predicted: 10 },
      },
      confusionMatrix: {
        labels: ['ramen', 'pho'],
        matrix: { ramen: { ramen: 9, pho: 1 }, pho: { ramen: 1, pho: 9 } },
        topConfusions: [{ gold: 'ramen', pred: 'pho', count: 1 }],
      },
      calibration: {
        count: 20,
        ece: 0.042,
        highConf80: { count: 18, accuracy: 0.94, coverage: 0.9 },
        highConf90: { count: 15, accuracy: 0.96, coverage: 0.75 },
      },
    },
  });

  const md = resultToMarkdown(multi);
  assert.match(md, /Top Confusions/);
  assert.match(md, /拉面 \(ramen\)/);
  assert.match(md, /越南河粉 \(pho\)/);

  const html = resultToHtml(multi);
  assert.match(html, /Top-1 Accuracy/);
  assert.match(html, /Calibration ECE/);
  assert.match(html, /0\.042/);
  assert.match(html, /Top Confusions/);
  assert.match(html, /拉面 \(ramen\)/);
});
