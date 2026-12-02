#!/usr/bin/env node
// 本地一键发版 CLI（零依赖）：
// 1. 可选先运行全方位测评套件（--run-suite），或直接收集本地 results/ 中最新有效跑分；
// 2. 按日期生成版本号 vYYYY.MM.DD（自动检测已有 tag 防冲突）；
// 3. 打包脱敏后的完整结果集（绝不含 data/real-images/ 原图）+ Markdown / HTML / CSV 报告；
// 4. 调用 gh release create 发布带结果集附件的 GitHub Release，自动触发 GitHub Pages 部署。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { ROOT, loadEnv, getConfig } from '../server/lib/env.mjs';
import {
  resultToCsv,
  compareToMarkdown,
  compareToHtml,
} from '../public/report-export.mjs';
import {
  buildReleaseBundle,
  formatDateVersion,
  selectReleaseRuns,
} from './lib/release.mjs';

loadEnv();

const HELP = `本地一键发布日期版本 Release & 触发 GitHub Pages 更新

用法：
  node scripts/release.mjs [options]

选项：
  --version <vYYYY.MM.DD>  指定版本号（默认按当天日期生成，同日自动递增 -2）
  --results-dir <dir>      读取跑分结果的目录（默认 results/）
  --run-suite              发版前先运行预设模型全方位测评套件（含本地可用数据集）
  --datasets <list>        限定收录的数据集，逗号分隔
  --providers <list>       限定收录的 provider，逗号分隔
  --all-runs               不去重，收录目录中全部有效跑分
  --staging <dir>          临时打包目录（默认 .release-staging/）
  --draft                  创建为 GitHub Draft Release
  --dry-run                仅在本地生成发版产物与报告，不创建 GitHub Release
  -h, --help               显示帮助

示例：
  node scripts/release.mjs --dry-run
  node scripts/release.mjs
  node scripts/release.mjs --run-suite
`;

function parseArgs(argv) {
  const opts = {
    version: null,
    resultsDir: null,
    runSuite: false,
    datasets: null,
    providers: null,
    allRuns: false,
    staging: '.release-staging',
    draft: false,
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
      if (next === undefined || next.startsWith('-')) throw new Error(`${name} 缺少参数值`);
      i += 1;
      return next;
    };
    switch (flag) {
      case '-h':
      case '--help':
        opts.help = true;
        break;
      case '--version':
        opts.version = take('--version');
        break;
      case '--results-dir':
        opts.resultsDir = take('--results-dir');
        break;
      case '--run-suite':
        opts.runSuite = true;
        break;
      case '--datasets':
        opts.datasets = take('--datasets').split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case '--providers':
        opts.providers = take('--providers').split(',').map((s) => s.trim()).filter(Boolean);
        break;
      case '--all-runs':
        opts.allRuns = true;
        break;
      case '--staging':
        opts.staging = take('--staging');
        break;
      case '--draft':
        opts.draft = true;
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

function getExistingTags() {
  const tags = new Set();
  try {
    const out = execFileSync('git', ['tag', '-l'], { cwd: ROOT, encoding: 'utf8' });
    for (const line of out.split(/\r?\n/)) {
      if (line.trim()) tags.add(line.trim());
    }
  } catch {
    // ignore
  }
  try {
    const out = execFileSync('gh', ['release', 'list', '--limit', '100', '--json', 'tagName'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    const list = JSON.parse(out);
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item?.tagName) tags.add(String(item.tagName).trim());
      }
    }
  } catch {
    // gh 未登录或离线时尝试 git ls-remote
    try {
      const out = execFileSync('git', ['ls-remote', '--tags', 'origin'], { cwd: ROOT, encoding: 'utf8' });
      for (const line of out.split(/\r?\n/)) {
        const m = line.match(/refs\/tags\/([^\^]+)$/);
        if (m && m[1]) tags.add(m[1].trim());
      }
    } catch {
      // ignore
    }
  }
  return [...tags];
}

function detectRepoSlug() {
  try {
    const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const match = remote.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/i);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

/** 打包单次版本全部发布产物（导出便于测试） */
export function stageReleaseArtifacts({
  version,
  resultsDir,
  stagingRoot,
  datasets = null,
  providers = null,
  allRuns = false,
  repoSlug = null,
}) {
  const runs = selectReleaseRuns(resultsDir, { datasets, providers, allRuns });
  if (!runs.length) {
    throw new Error(`在 ${resultsDir} 中未找到有效跑分结果，请先运行测评`);
  }

  const generatedAt = new Date().toISOString();
  const releaseUrl = repoSlug ? `https://github.com/${repoSlug}/releases/tag/${version}` : null;
  const bundle = buildReleaseBundle({ version, runs, generatedAt, releaseUrl });

  const stageDir = path.join(stagingRoot, version);
  fs.rmSync(stageDir, { recursive: true, force: true });
  fs.mkdirSync(stageDir, { recursive: true });

  // 1. 供 GitHub Pages 直接拉取的统一结果包（紧凑 JSON，减少传输体积）
  const bundlePath = path.join(stageDir, `benchmark-results-${version}.json`);
  fs.writeFileSync(bundlePath, JSON.stringify(bundle), 'utf8');

  // 2. Markdown（同时作为 Release Notes）与单文件 HTML 报告
  const mdBody = [
    compareToMarkdown(runs, { version, generatedAt }),
    '---',
    '',
    '### Included Artifacts',
    `- \`benchmark-results-${version}.json\` — Sanitized full benchmark bundle (used by GitHub Pages Showcase)`,
    `- \`results-${version}.tar.gz\` — Archive of sanitized per-run JSONs, manifest and per-sample CSVs`,
    `- \`report-${version}.md\` / \`report-${version}.html\` — Standalone Markdown & self-contained HTML reports`,
    '',
    '> Note: Real-world NSFW / UnsafeBench photographs are never packaged or published; only aggregate metrics and sanitized records are included.',
    '',
  ].join('\n');
  const mdPath = path.join(stageDir, `report-${version}.md`);
  fs.writeFileSync(mdPath, mdBody, 'utf8');

  const htmlPath = path.join(stageDir, `report-${version}.html`);
  fs.writeFileSync(htmlPath, compareToHtml(runs, { version, generatedAt }), 'utf8');

  // 3. 整理归档目录（逐条 JSON + manifest + CSV，打包成 tar.gz）
  const archiveSrc = path.join(stageDir, 'archive');
  const archiveRunsDir = path.join(archiveSrc, 'runs');
  const archiveCsvDir = path.join(archiveSrc, 'csv');
  fs.mkdirSync(archiveRunsDir, { recursive: true });
  fs.mkdirSync(archiveCsvDir, { recursive: true });
  fs.writeFileSync(
    path.join(archiveSrc, 'manifest.json'),
    JSON.stringify(
      {
        version,
        generatedAt,
        releaseUrl,
        datasets: bundle.datasets,
        runCount: bundle.runCount,
        runs: bundle.summaries,
      },
      null,
      2,
    ),
    'utf8',
  );
  for (const run of bundle.runs) {
    fs.writeFileSync(path.join(archiveRunsDir, `${run.runId}.json`), JSON.stringify(run, null, 2), 'utf8');
    fs.writeFileSync(path.join(archiveCsvDir, `${run.runId}.csv`), `\ufeff${resultToCsv(run)}`, 'utf8');
  }

  const tarPath = path.join(stageDir, `results-${version}.tar.gz`);
  const tarRes = spawnSync('tar', ['-czf', tarPath, '-C', archiveSrc, '.'], { stdio: 'pipe' });
  if (tarRes.status !== 0) {
    throw new Error(`打包 tar.gz 失败：${tarRes.stderr?.toString('utf8') || 'unknown error'}`);
  }

  return {
    version,
    stageDir,
    bundle,
    files: {
      bundlePath,
      mdPath,
      htmlPath,
      tarPath,
    },
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }

  const cfg = getConfig();
  const resultsDir = opts.resultsDir ? path.resolve(ROOT, opts.resultsDir) : cfg.resultsDir;

  if (opts.runSuite) {
    console.log('[release] 先运行全方位测评套件...');
    const suiteArgs = [path.join(ROOT, 'scripts/run-suite.mjs'), '--out', resultsDir];
    if (opts.datasets?.length) suiteArgs.push('--datasets', opts.datasets.join(','));
    if (opts.providers?.length) suiteArgs.push('--providers', opts.providers.join(','));
    const res = spawnSync(process.execPath, suiteArgs, { stdio: 'inherit', cwd: ROOT });
    if (res.status !== 0) {
      console.warn('[release] 警告：部分测评任务未成功，将继续汇总已有有效结果。');
    }
  }

  const version = opts.version || formatDateVersion(new Date(), getExistingTags());
  const repoSlug = detectRepoSlug();
  const staged = stageReleaseArtifacts({
    version,
    resultsDir,
    stagingRoot: path.resolve(ROOT, opts.staging),
    datasets: opts.datasets,
    providers: opts.providers,
    allRuns: opts.allRuns,
    repoSlug,
  });

  console.log('=== 发版产物已就绪 ===');
  console.log(`版本号   : ${staged.version}`);
  console.log(`收录跑分 : ${staged.bundle.runCount} 条（数据集：${staged.bundle.datasets.join(', ')}）`);
  console.log(`暂存目录 : ${staged.stageDir}`);
  for (const [label, filePath] of Object.entries(staged.files)) {
    const kb = (fs.statSync(filePath).size / 1024).toFixed(1);
    console.log(`  - ${label.padEnd(10)} ${path.basename(filePath)} (${kb} KB)`);
  }

  const ghArgs = [
    'release',
    'create',
    staged.version,
    staged.files.bundlePath,
    staged.files.tarPath,
    staged.files.mdPath,
    staged.files.htmlPath,
    '--title',
    `Benchmark ${staged.version}`,
    '--notes-file',
    staged.files.mdPath,
  ];
  if (opts.draft) ghArgs.push('--draft');

  if (opts.dryRun) {
    console.log('\n[release] --dry-run 模式，未创建 GitHub Release。实际发布将执行：');
    console.log(`  gh ${ghArgs.join(' ')}`);
    return;
  }

  console.log(`\n[release] 正在创建 GitHub Release ${staged.version}...`);
  const createRes = spawnSync('gh', ghArgs, { stdio: 'inherit', cwd: ROOT });
  if (createRes.status !== 0) {
    throw new Error('gh release create 执行失败，请确认已登录 gh auth status');
  }

  console.log('\n[release] Release 已发布！正在触发 pages.yml（main 分支）重建并部署 GitHub Pages...');
  if (!opts.draft) {
    const wfRes = spawnSync('gh', ['workflow', 'run', 'pages.yml', '--ref', 'main'], {
      stdio: 'pipe',
      cwd: ROOT,
    });
    if (wfRes.status === 0) {
      console.log('[release] 已触发 pages.yml 工作流刷新展示台。');
    } else {
      console.warn(
        `[release] 提示：触发 pages.yml 失败，请手动执行：gh workflow run pages.yml --ref main（${wfRes.stderr?.toString('utf8').trim() || ''}）`,
      );
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    console.error(`[release] 失败：${error?.message || error}`);
    process.exitCode = 1;
  }
}
