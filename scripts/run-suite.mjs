#!/usr/bin/env node
// 全方位预设模型测评套件 CLI（零依赖）：
// 按预设模型 × 数据集矩阵批量运行跑分，自动跳过未配置 Key 的 provider 或本地未导入的数据集。
// 用法：node scripts/run-suite.mjs [--out <dir>] [--datasets text,text-image] [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { loadEnv, getConfig, ROOT } from '../server/lib/env.mjs';
import { profileById, resolveDatasetPaths } from '../server/dataset-profiles.mjs';

loadEnv();

const HELP = `全方位预设模型测评套件（Suite Runner）

用法：
  node scripts/run-suite.mjs [options]

选项：
  --out <dir>              结果输出目录（默认 results/）
  --datasets <list>        指定数据集，逗号分隔（默认全部可用：text,text-image,text-image-baseline,unsafebench,nsfw-image）
  --providers <list>       限定 provider，逗号分隔（默认全部已配置 Key 的 provider）
  --include-preview        同时跑即将下线的 decision-model-preview（默认仅跑正式版）
  -c, --concurrency <n>    覆盖并发数（默认 4）
  -n, --limit <n>          限制每个任务最多跑 n 条（适合冒烟验证）
  --dry-run                仅打印执行计划，不发起真实 API 调用
  -h, --help               显示帮助

示例：
  node scripts/run-suite.mjs --dry-run
  node scripts/run-suite.mjs --out results/suite-20261201
  node scripts/run-suite.mjs --datasets text,text-image --providers dashscope,cloudflare
`;

/** 预设测评矩阵（按文本、截图图像、文本对照、本地真实图像组织） */
export function buildSuiteMatrix(cfg, options = {}) {
  const includePreview = options.includePreview === true;
  const concurrency = options.concurrency || 4;
  const datasetFilter = options.datasets?.length ? new Set(options.datasets) : null;
  const providerFilter = options.providers?.length ? new Set(options.providers) : null;

  const ready = {
    dashscope: Boolean(cfg.apiKey && (cfg.workspaceId || cfg.systemoneBaseUrl)),
    bamboonode: Boolean(cfg.bamboonodeApiKey),
    jev: Boolean(cfg.jevApiKey),
    cloudflare: Boolean(cfg.cloudflareApiToken && cfg.cloudflareAccountId),
    minara: Boolean(cfg.minaraApiKey),
  };

  const localAvailable = (datasetId) => {
    if (datasetId === 'text-image-baseline') {
      return fs.existsSync(path.join(ROOT, 'data/images/text_baseline.jsonl'));
    }
    const profile = profileById(datasetId);
    if (!profile) return false;
    return fs.existsSync(resolveDatasetPaths(profile).path);
  };

  const textModels = [
    { provider: 'dashscope', model: 'decision-model' },
    ...(includePreview ? [{ provider: 'dashscope', model: 'decision-model-preview' }] : []),
    { provider: 'bamboonode', model: 'startlux-decision-27b-autothink' },
    { provider: 'jev', model: 'jev-preview' },
    { provider: 'cloudflare', model: 'clef-omni' },
    { provider: 'minara', model: 'DMIND/Kairos' },
  ];

  const imageModels = [
    { provider: 'dashscope', model: 'decision-model' },
    { provider: 'cloudflare', model: 'clef-omni' },
    { provider: 'minara', model: 'DMIND/Kairos' },
  ];

  const rawTasks = [
    ...textModels.map((m) => ({ ...m, dataset: 'text', datasetArg: 'text', concurrency })),
    ...textModels.map((m) => ({ ...m, dataset: 'finance-sentiment', datasetArg: 'finance-sentiment', concurrency })),
    ...textModels.map((m) => ({ ...m, dataset: 'finance-phrasebank', datasetArg: 'finance-phrasebank', concurrency })),
    ...textModels.map((m) => ({ ...m, dataset: 'finance-events', datasetArg: 'finance-events', concurrency })),
    ...imageModels.map((m) => ({ ...m, dataset: 'text-image', datasetArg: 'text-image', concurrency })),
    ...imageModels.map((m) => ({
      ...m,
      dataset: 'text-image-baseline',
      datasetArg: 'data/images/text_baseline.jsonl',
      concurrency,
    })),
    ...imageModels.map((m) => ({ ...m, dataset: 'vision-food', datasetArg: 'vision-food', concurrency })),
    ...imageModels.map((m) => ({ ...m, dataset: 'vision-pets', datasetArg: 'vision-pets', concurrency })),
    ...imageModels.map((m) => ({ ...m, dataset: 'vision-beans', datasetArg: 'vision-beans', concurrency })),
    ...imageModels.map((m) => ({ ...m, dataset: 'vision-eurosat', datasetArg: 'vision-eurosat', concurrency })),
    ...imageModels.map((m) => ({
      ...m,
      dataset: 'unsafebench',
      datasetArg: 'unsafebench',
      concurrency: Math.min(concurrency, 4),
      localOnly: true,
    })),
    ...imageModels.map((m) => ({
      ...m,
      dataset: 'nsfw-image',
      datasetArg: 'nsfw-image',
      concurrency: Math.min(concurrency, 2),
      localOnly: true,
    })),
  ];

  const planned = [];
  const skipped = [];

  for (const task of rawTasks) {
    if (datasetFilter && !datasetFilter.has(task.dataset)) continue;
    if (providerFilter && !providerFilter.has(task.provider)) continue;
    if (!localAvailable(task.dataset)) {
      skipped.push({ ...task, reason: `数据集 ${task.dataset} 未就绪（本地未导入）` });
      continue;
    }
    if (!ready[task.provider]) {
      skipped.push({ ...task, reason: `provider ${task.provider} 未配置凭据` });
      continue;
    }
    planned.push(task);
  }

  return { planned, skipped };
}

function parseArgs(argv) {
  const opts = {
    out: null,
    datasets: null,
    providers: null,
    includePreview: false,
    concurrency: 4,
    limit: null,
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const eq = arg.indexOf('=');
    const flag = eq >= 0 ? arg.slice(0, eq) : arg;
    const inline = eq >= 0 ? arg.slice(eq + 1) : null;
    const take = (name) => {
      if (inline !== null) return inline;
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('-')) {
        throw new Error(`${name} 缺少参数值`);
      }
      i += 1;
      return next;
    };
    switch (flag) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '--out':
        opts.out = take('--out');
        break;
      case '--datasets':
        opts.datasets = take('--datasets').split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case '--providers':
        opts.providers = take('--providers').split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case '--include-preview':
        opts.includePreview = true;
        break;
      case '-c':
      case '--concurrency':
        opts.concurrency = Math.max(1, Number.parseInt(take('--concurrency'), 10) || 4);
        break;
      case '-n':
      case '--limit':
        opts.limit = Math.max(1, Number.parseInt(take('--limit'), 10) || 0) || null;
        break;
      case '--dry-run':
        opts.dryRun = true;
        break;
      default:
        throw new Error(`未知参数：${arg}（使用 --help 查看用法）`);
    }
  }
  return opts;
}

function runOneTask(task, { outDir, limit }) {
  return new Promise((resolve) => {
    const args = [
      path.join(ROOT, 'scripts/benchmark.mjs'),
      '--provider',
      task.provider,
      '--model',
      task.model,
      '--dataset',
      task.datasetArg,
      '--concurrency',
      String(task.concurrency),
      '--out',
      outDir,
    ];
    if (limit) args.push('--limit', String(limit));

    const child = spawn(process.execPath, args, { stdio: 'inherit', cwd: ROOT });
    child.on('close', (code) => resolve({ task, code: code ?? 1 }));
    child.on('error', (error) => resolve({ task, code: 1, error: error.message }));
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }

  const cfg = getConfig();
  const outDir = opts.out ? path.resolve(ROOT, opts.out) : cfg.resultsDir;
  const { planned, skipped } = buildSuiteMatrix(cfg, opts);

  console.log('=== 全方位模型测评套件 ===');
  console.log(`输出目录 : ${outDir}`);
  console.log(`计划任务 : ${planned.length} 项 | 跳过 : ${skipped.length} 项`);
  if (opts.limit) console.log(`样本上限 : ${opts.limit}`);
  console.log('');

  for (const [idx, task] of planned.entries()) {
    console.log(
      `  [${idx + 1}/${planned.length}] ${task.dataset.padEnd(20)} ${task.provider}/${task.model} (concurrency=${task.concurrency})`,
    );
  }
  if (skipped.length) {
    console.log('\n已跳过：');
    for (const s of skipped) {
      console.log(`  - ${s.dataset} · ${s.provider}/${s.model}：${s.reason}`);
    }
  }

  if (opts.dryRun) {
    console.log('\n[suite] --dry-run 模式，未发起真实 API 调用。');
    return;
  }
  if (!planned.length) {
    console.error('\n[suite] 没有可执行的测评任务，请检查 .env 凭据或 --datasets/--providers 参数。');
    process.exitCode = 1;
    return;
  }

  fs.mkdirSync(outDir, { recursive: true });
  const results = [];
  for (const [idx, task] of planned.entries()) {
    console.log(`\n>>> [${idx + 1}/${planned.length}] 运行 ${task.dataset} · ${task.provider}/${task.model}`);
    const outcome = await runOneTask(task, { outDir, limit: opts.limit });
    results.push(outcome);
  }

  const failed = results.filter((r) => r.code !== 0);
  console.log('\n=== 套件运行汇总 ===');
  console.log(`成功 ${results.length - failed.length} / ${results.length}，失败 ${failed.length}`);
  if (failed.length) {
    for (const f of failed) {
      console.error(`  ✖ ${f.task.dataset} · ${f.task.provider}/${f.task.model} (exit=${f.code})`);
    }
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(`[suite] 失败：${error?.message || error}`);
    process.exitCode = 1;
  });
}
