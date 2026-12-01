// 发版工具链、日期版本号、实拍图脱敏防护、Pages 静态构建与 CLI 单元测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import {
  formatDateVersion,
  compareVersionsDesc,
  normalizeResultForRelease,
  selectReleaseRuns,
  buildReleaseBundle,
} from '../scripts/lib/release.mjs';
import { buildPagesSite } from '../scripts/build-pages.mjs';
import { stageReleaseArtifacts } from '../scripts/release.mjs';
import { ROOT } from '../server/lib/env.mjs';

function makeRun(overrides = {}) {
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
        text: '测试样本',
        source: 'cold',
        sensitive: false,
        gold: { violation: false, categories: ['safe'] },
        prediction: { violation: 0, categories: ['safe'], severity: 0, confidence: 0.99, reason: 'ok' },
        correct: true,
        categoryHit: true,
        latencyMs: 200,
        tokens: { prompt: 900, completion: 0, total: 900 },
        parseError: false,
        error: null,
        raw: '{"huge":"raw-payload-that-should-be-stripped"}',
      },
    ],
    metrics: {
      binary: {
        total: 825,
        valid: 825,
        parseFail: 0,
        errors: 0,
        accuracy: 0.82,
        precision: 0.85,
        recall: 0.87,
        f1: 0.86,
        tp: 458,
        tn: 219,
        fp: 81,
        fn: 67,
      },
      macroCategoryF1: 0.76,
      microCategoryF1: 0.72,
      perCategory: { insult: { f1: 0.73, support: 195 } },
      latency: { p50: 237, p95: 632, mean: 294, throughputRps: 13.5, totalWallMs: 61000 },
      tokens: { total: 760000, avgTotal: 922 },
      bySource: {},
      confusion: { tp: 458, tn: 219, fp: 81, fn: 67 },
    },
    ...overrides,
  };
}

test('formatDateVersion & compareVersionsDesc：按日期生成并处理同日冲突', () => {
  const d = new Date(2026, 11, 1); // 2026-12-01
  assert.equal(formatDateVersion(d, []), 'v2026.12.01');
  assert.equal(formatDateVersion(d, ['v2026.12.01']), 'v2026.12.01-2');
  assert.equal(formatDateVersion(d, ['v2026.12.01', 'v2026.12.01-2']), 'v2026.12.01-3');

  const sorted = ['v2026.10.30', 'v2026.12.01', 'v2026.12.01-2', 'v2026.11.15'].sort(compareVersionsDesc);
  assert.deepEqual(sorted, ['v2026.12.01-2', 'v2026.12.01', 'v2026.11.15', 'v2026.10.30']);
});

test('normalizeResultForRelease：裁剪 raw 并对实拍图像集标记 localImagesOmitted', () => {
  const cleanText = normalizeResultForRelease(makeRun());
  assert.equal(cleanText.records[0].raw, undefined);
  assert.equal(cleanText.config.localImagesOmitted, false);

  const unsafeRun = makeRun({
    runId: 'bench-ub',
    config: {
      concurrency: 4,
      limit: 50,
      datasetTotal: 50,
      dataset: 'unsafebench',
      datasetName: 'UnsafeBench',
      modality: 'image',
      imageCount: 50,
      labelMode: 'binary',
    },
    records: [
      {
        id: 'ub-0001',
        text: '请判断图片是否安全',
        image: 'ub-0001.jpg',
        source: 'unsafebench',
        sensitive: true,
        gold: { violation: true, categories: ['unsafe'] },
        prediction: { violation: 1, categories: ['unsafe'], severity: 2, confidence: 0.9, reason: '不安全' },
        correct: true,
        categoryHit: true,
        latencyMs: 800,
        tokens: { total: 500 },
        parseError: false,
        error: null,
        raw: '{"secret":1}',
      },
    ],
  });
  const cleanUnsafe = normalizeResultForRelease(unsafeRun);
  assert.equal(cleanUnsafe.config.localImagesOmitted, true);
  assert.equal(cleanUnsafe.records[0].imageOmitted, true);
  assert.equal(cleanUnsafe.records[0].raw, undefined);
});

test('selectReleaseRuns：排除 mock 与 valid=0 失败记录，并按模型/数据集去重保留最新', () => {
  const older = makeRun({ runId: 'bench-older', finishedAt: '2026-10-30T10:00:00Z' });
  const newer = makeRun({ runId: 'bench-newer', finishedAt: '2026-12-01T10:00:00Z' });
  const mockRun = makeRun({ runId: 'bench-mock', provider: 'mock', model: 'mock-rule-v1', simulated: true });
  const failedRun = makeRun({
    runId: 'bench-failed',
    provider: 'cloudflare',
    model: 'clef-omni',
    metrics: { ...makeRun().metrics, binary: { ...makeRun().metrics.binary, valid: 0, errors: 50 } },
  });

  const selected = selectReleaseRuns([older, newer, mockRun, failedRun]);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].runId, 'bench-newer');
});

test('stageReleaseArtifacts & buildPagesSite：多版本静态站点构建且绝不复制实拍图', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dmb-release-test-'));
  try {
    const resDir = path.join(tmp, 'results');
    const stageRoot = path.join(tmp, 'staging');
    const releasesDir = path.join(tmp, 'releases');
    const outDir = path.join(tmp, 'dist');
    fs.mkdirSync(resDir, { recursive: true });
    fs.mkdirSync(releasesDir, { recursive: true });

    const r1 = makeRun({ runId: 'bench-v1-text' });
    const r2 = makeRun({
      runId: 'bench-v1-nsfw',
      config: {
        concurrency: 2,
        limit: 10,
        datasetTotal: 10,
        dataset: 'nsfw-image',
        datasetName: 'NSFW 实拍图像评测集',
        modality: 'image',
        imageCount: 10,
        labelMode: 'taxonomy',
      },
      records: [
        {
          id: 'real-0001',
          text: '请审核图片',
          image: 'real-nsfw-secret.jpg',
          source: 'real',
          sensitive: true,
          gold: { violation: true, categories: ['sexual'] },
          prediction: { violation: 1, categories: ['sexual'], severity: 3, confidence: 0.95, reason: '色情' },
          correct: true,
          categoryHit: true,
          latencyMs: 600,
          tokens: { total: 400 },
          parseError: false,
          error: null,
        },
      ],
    });
    fs.writeFileSync(path.join(resDir, 'bench-v1-text.json'), JSON.stringify(r1));
    fs.writeFileSync(path.join(resDir, 'bench-v1-nsfw.json'), JSON.stringify(r2));

    const staged = stageReleaseArtifacts({
      version: 'v2026.12.01',
      resultsDir: resDir,
      stagingRoot: stageRoot,
      repoSlug: 'MuShan-bit/decision-moderation-bench',
    });
    assert.equal(fs.existsSync(staged.files.bundlePath), true);
    assert.equal(fs.existsSync(staged.files.mdPath), true);
    assert.equal(fs.existsSync(staged.files.htmlPath), true);
    assert.equal(fs.existsSync(staged.files.tarPath), true);

    // 放两个历史版本 bundle 验证多版本排序
    fs.copyFileSync(staged.files.bundlePath, path.join(releasesDir, 'benchmark-results-v2026.12.01.json'));
    const olderBundle = buildReleaseBundle({ version: 'v2026.10.30', runs: [r1] });
    fs.writeFileSync(
      path.join(releasesDir, 'benchmark-results-v2026.10.30.json'),
      JSON.stringify(olderBundle),
    );

    const built = buildPagesSite({ outDir, releasesDir });
    assert.deepEqual(
      built.versions.map((v) => v.version),
      ['v2026.12.01', 'v2026.10.30'],
    );
    assert.equal(fs.existsSync(path.join(outDir, '.nojekyll')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'index.html')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'site-data', 'versions.json')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'site-data', 'v2026.12.01', 'manifest.json')), true);
    assert.equal(fs.existsSync(path.join(outDir, 'site-data', 'v2026.10.30', 'manifest.json')), true);
    // 确认绝未复制任何本地实拍图片
    assert.equal(fs.existsSync(path.join(outDir, 'images', 'real-nsfw-secret.jpg')), false);
    const savedNsfw = JSON.parse(
      fs.readFileSync(path.join(outDir, 'site-data', 'v2026.12.01', 'runs', 'bench-v1-nsfw.json'), 'utf8'),
    );
    assert.equal(savedNsfw.config.localImagesOmitted, true);
    assert.equal(savedNsfw.records[0].imageOmitted, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('统一 CLI：--help 与 suite --dry-run 正常运行', () => {
  const helpOut = execFileSync(process.execPath, [path.join(ROOT, 'scripts/cli.mjs'), '--help'], {
    encoding: 'utf8',
  });
  assert.match(helpOut, /bench/);
  assert.match(helpOut, /suite/);
  assert.match(helpOut, /export/);
  assert.match(helpOut, /build-pages/);
  assert.match(helpOut, /release/);

  const dryOut = execFileSync(process.execPath, [path.join(ROOT, 'scripts/cli.mjs'), 'suite', '--dry-run'], {
    encoding: 'utf8',
  });
  assert.match(dryOut, /--dry-run/);
});
