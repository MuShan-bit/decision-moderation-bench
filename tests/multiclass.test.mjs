// Schema 驱动通用多分类（multiclass）引擎 + N×N 混淆矩阵 + 置信度校准（ECE）单元测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { normalizeSample } from '../server/dataset.mjs';
import {
  buildSystemOnePayload,
  parseSystemOneResponse,
} from '../server/providers/systemone.mjs';
import { createMockProvider } from '../server/providers/mock.mjs';
import { computeMetrics, runBenchmark } from '../server/benchmark.mjs';

const BEANS_SPEC = {
  id: 'vision-beans',
  domain: 'vision-plant',
  name: '植物叶片病害诊断 (Beans)',
  modality: 'image',
  labelMode: 'multiclass',
  question: {
    key: 'disease',
    type: 'choice',
    instructions: '判断这张豆类叶片照片的健康状态或病害类型，只选一个类别。',
  },
  labels: [
    { code: 'angular_leaf_spot', label: '角斑病', description: '多角形深褐色病斑', color: '#f59e0b' },
    { code: 'bean_rust', label: '锈病', description: '红褐色粉状锈斑', color: '#ef4444' },
    { code: 'healthy', label: '健康', description: '均匀绿色无病斑', color: '#34d399' },
  ],
};

test('multiclass payload & response：按 schema 动态构造 choice 题并解析标签', () => {
  const payload = buildSystemOnePayload('请判断叶片病害类型', {
    model: 'decision-model',
    labelMode: 'multiclass',
    taskSpec: BEANS_SPEC,
    images: [{ content_type: 'image/jpeg', base64: 'aGVsbG8=' }],
    imageFormat: 'data-url',
  });
  assert.deepEqual(Object.keys(payload.questions), ['disease']);
  assert.equal(payload.questions.disease.type, 'choice');
  assert.deepEqual(Object.keys(payload.questions.disease.criteria), [
    'angular_leaf_spot',
    'bean_rust',
    'healthy',
  ]);
  assert.deepEqual(payload.images, [{ url: 'data:image/jpeg;base64,aGVsbG8=' }]);

  const parsed = parseSystemOneResponse(
    {
      answers: {
        disease: {
          choice: 'bean_rust',
          confidence: 0.91,
          probabilities: { angular_leaf_spot: 0.05, bean_rust: 0.91, healthy: 0.04 },
        },
      },
    },
    { labelMode: 'multiclass', taskSpec: BEANS_SPEC },
  );
  assert.equal(parsed.error, null);
  assert.equal(parsed.verdict.label, 'bean_rust');
  assert.deepEqual(parsed.verdict.categories, ['bean_rust']);
  assert.equal(parsed.verdict.confidence, 0.91);
  assert.match(parsed.verdict.reason, /锈病/);
});

test('multiclass 样本归一化：按 allowedLabels 接受合法标签并拒绝未知标签', () => {
  const good = normalizeSample(
    {
      id: 'beans-0001',
      image: 'beans-0001.jpg',
      text: '判断叶片病害类型',
      source: 'beans',
      gold: { label: 'healthy' },
    },
    { labelMode: 'multiclass', allowedLabels: BEANS_SPEC.labels },
  );
  assert.equal(good.gold.label, 'healthy');
  assert.deepEqual(good.gold.categories, ['healthy']);

  const bad = normalizeSample(
    {
      id: 'beans-0002',
      image: 'beans-0002.jpg',
      text: '判断叶片病害类型',
      source: 'beans',
      gold: { label: 'not_in_schema' },
    },
    { labelMode: 'multiclass', allowedLabels: BEANS_SPEC.labels },
  );
  assert.equal(bad, null);
});

test('computeMetrics (multiclass)：Top-1 准确率、Macro/Weighted F1、N×N 混淆矩阵与 ECE 校准', () => {
  const records = [
    {
      id: '1',
      source: 'beans',
      gold: { label: 'healthy', categories: ['healthy'] },
      prediction: { label: 'healthy', categories: ['healthy'], confidence: 0.95 },
      correct: true,
      latencyMs: 200,
      tokens: { total: 400 },
    },
    {
      id: '2',
      source: 'beans',
      gold: { label: 'bean_rust', categories: ['bean_rust'] },
      prediction: { label: 'bean_rust', categories: ['bean_rust'], confidence: 0.92 },
      correct: true,
      latencyMs: 220,
      tokens: { total: 410 },
    },
    {
      id: '3',
      source: 'beans',
      gold: { label: 'angular_leaf_spot', categories: ['angular_leaf_spot'] },
      prediction: { label: 'bean_rust', categories: ['bean_rust'], confidence: 0.85 },
      correct: false,
      latencyMs: 240,
      tokens: { total: 420 },
    },
  ];
  const metrics = computeMetrics(records, { labelMode: 'multiclass', labels: BEANS_SPEC.labels });
  assert.equal(metrics.binary.accuracy, 0.6667);
  assert.equal(metrics.perCategory.healthy.f1, 1);
  assert.equal(metrics.perCategory.bean_rust.f1, 0.6667);
  assert.equal(metrics.perCategory.angular_leaf_spot.f1, 0);
  assert.equal(metrics.macroCategoryF1, 0.5556);
  assert.deepEqual(metrics.confusionMatrix.labels, ['angular_leaf_spot', 'bean_rust', 'healthy']);
  assert.deepEqual(metrics.confusionMatrix.topConfusions, [
    { gold: 'angular_leaf_spot', pred: 'bean_rust', count: 1 },
  ]);
  assert.ok(metrics.calibration.ece >= 0 && metrics.calibration.ece <= 1);
  assert.equal(metrics.calibration.highConf90.count, 2);
  assert.equal(metrics.calibration.highConf90.accuracy, 1);
  assert.equal(metrics.calibration.highConf80.count, 3);
  assert.equal(metrics.calibration.highConf80.accuracy, 0.6667);
});

test('runBenchmark (multiclass)：端到端透传 taskSpec 并保存 labels 与 confusionMatrix', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dmb-multiclass-'));
  try {
    const mock = createMockProvider({ latencyScale: 0 });
    const samples = [
      normalizeSample(
        { id: 'b1', text: '叶片样本 1', source: 'beans', gold: { label: 'healthy' } },
        { labelMode: 'multiclass', allowedLabels: BEANS_SPEC.labels },
      ),
      normalizeSample(
        { id: 'b2', text: '叶片样本 2', source: 'beans', gold: { label: 'bean_rust' } },
        { labelMode: 'multiclass', allowedLabels: BEANS_SPEC.labels },
      ),
    ];
    const result = await runBenchmark({
      samples,
      provider: mock,
      runId: 'mc-test-1',
      resultsDir: tmp,
      datasetMeta: {
        id: 'vision-beans',
        domain: 'vision-plant',
        name: BEANS_SPEC.name,
        kind: 'vision-beans',
        labelMode: 'multiclass',
        labels: BEANS_SPEC.labels,
        taskSpec: BEANS_SPEC,
      },
    });
    assert.equal(result.config.labelMode, 'multiclass');
    assert.equal(result.config.domain, 'vision-plant');
    assert.equal(result.config.labels.length, 3);
    assert.ok(result.metrics.confusionMatrix);
    assert.ok(result.metrics.calibration);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
