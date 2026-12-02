#!/usr/bin/env node
// GitHub Pages 静态展示台构建脚本（零依赖）：
// 将 public/ + 入库的 120 张脱敏截图（绝不包含 data/real-images/）+ 历代版本跑分快照打包至 dist/。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/lib/env.mjs';
import { DATASET_PROFILES, resolveDatasetPaths } from '../server/dataset-profiles.mjs';
import { taxonomyConfig } from '../server/moderation.mjs';
import { DEPRECATED_MODELS, IMAGE_MODELS } from '../server/providers/index.mjs';
import {
  buildReleaseBundle,
  compareVersionsDesc,
  formatDateVersion,
  normalizeResultForRelease,
  selectReleaseRuns,
} from './lib/release.mjs';

const HELP = `GitHub Pages 静态展示台构建器

用法：
  node scripts/build-pages.mjs [options]

选项：
  --releases-dir <dir>   包含历史版本 benchmark-results-*.json 的目录
  --from-results <dir>   从本地 results/ 目录生成一个本地预览版本（无 --releases-dir 时默认使用 results/）
  --version <tag>        配合 --from-results 使用的版本号（默认当前日期 vYYYY.MM.DD）
  --out <dir>            静态站点输出目录（默认 dist/）
  -h, --help             显示帮助
`;

const COMMITTED_IMAGE_RE = /\.(png|jpe?g|webp)$/i;

function parseArgs(argv) {
  const opts = {
    releasesDir: null,
    fromResults: null,
    version: null,
    out: 'dist',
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
      case '--releases-dir':
        opts.releasesDir = take('--releases-dir');
        break;
      case '--from-results':
        opts.fromResults = take('--from-results');
        break;
      case '--version':
        opts.version = take('--version');
        break;
      case '--out':
        opts.out = take('--out');
        break;
      default:
        throw new Error(`未知参数：${arg}`);
    }
  }
  return opts;
}

function collectBundlesFromDir(dir) {
  if (!dir || !fs.existsSync(dir)) return [];
  const bundles = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /^benchmark-results-.+\.json$/i.test(entry.name)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
          if (parsed && parsed.version && Array.isArray(parsed.runs)) {
            bundles.push(parsed);
          }
        } catch {
          // 跳过非法 JSON
        }
      }
    }
  };
  walk(dir);
  return bundles;
}

/** 构造静态站点目录（导出便于单测） */
export function buildPagesSite({
  outDir = path.join(ROOT, 'dist'),
  publicDir = path.join(ROOT, 'public'),
  committedImagesDir = path.join(ROOT, 'data/images'),
  releasesDir = null,
  fromResultsDir = null,
  version = null,
} = {}) {
  const bundlesMap = new Map();

  for (const bundle of collectBundlesFromDir(releasesDir)) {
    bundlesMap.set(bundle.version, bundle);
  }

  if (fromResultsDir && fs.existsSync(fromResultsDir)) {
    const runs = selectReleaseRuns(fromResultsDir);
    if (runs.length) {
      const tag = version || formatDateVersion(new Date());
      bundlesMap.set(tag, buildReleaseBundle({ version: tag, runs }));
    }
  }

  // 若两者均未加载到任何版本，则尝试默认 results/
  if (!bundlesMap.size && !releasesDir && !fromResultsDir) {
    const defaultResults = path.join(ROOT, 'results');
    if (fs.existsSync(defaultResults)) {
      const runs = selectReleaseRuns(defaultResults);
      if (runs.length) {
        const tag = version || formatDateVersion(new Date());
        bundlesMap.set(tag, buildReleaseBundle({ version: tag, runs }));
      }
    }
  }

  const bundles = [...bundlesMap.values()].sort((a, b) => compareVersionsDesc(a.version, b.version));

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  // 1. 复制前端静态文件
  for (const name of fs.readdirSync(publicDir)) {
    const src = path.join(publicDir, name);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, path.join(outDir, name));
    }
  }
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');

  // 2. 仅复制入库的开源/脱敏图片（data/images/ 与 data/vision/*），严禁复制 data/real-images/
  const imagesOut = path.join(outDir, 'images');
  fs.mkdirSync(imagesOut, { recursive: true });
  let copiedImages = 0;
  if (fs.existsSync(committedImagesDir)) {
    for (const name of fs.readdirSync(committedImagesDir)) {
      if (!COMMITTED_IMAGE_RE.test(name)) continue;
      const src = path.join(committedImagesDir, name);
      if (fs.statSync(src).isFile()) {
        fs.copyFileSync(src, path.join(imagesOut, name));
        copiedImages += 1;
      }
    }
  }
  // 复制入库的视觉决策测评集图片至 dist/images/<datasetId>/
  for (const profile of DATASET_PROFILES) {
    if (!profile.committed || profile.modality !== 'image' || profile.id === 'text-image') continue;
    const { imagesDir: srcDir } = resolveDatasetPaths(profile);
    if (!srcDir || !fs.existsSync(srcDir)) continue;
    const targetSubDir = path.join(imagesOut, profile.id);
    fs.mkdirSync(targetSubDir, { recursive: true });
    for (const name of fs.readdirSync(srcDir)) {
      if (!COMMITTED_IMAGE_RE.test(name)) continue;
      const src = path.join(srcDir, name);
      if (fs.statSync(src).isFile()) {
        fs.copyFileSync(src, path.join(targetSubDir, name));
        copiedImages += 1;
      }
    }
  }

  // 3. 写入 site-data/versions.json 与每个版本的 manifest + 逐条跑分 JSON
  const siteDataDir = path.join(outDir, 'site-data');
  fs.mkdirSync(siteDataDir, { recursive: true });

  const versionList = [];
  for (const rawBundle of bundles) {
    const safeVersion = String(rawBundle.version).replace(/[^A-Za-z0-9._-]/g, '_');
    const verDir = path.join(siteDataDir, safeVersion);
    const runsDir = path.join(verDir, 'runs');
    fs.mkdirSync(runsDir, { recursive: true });

    const normalized = buildReleaseBundle({
      version: rawBundle.version,
      runs: (rawBundle.runs || []).map((r) => normalizeResultForRelease(r)),
      generatedAt: rawBundle.generatedAt || new Date().toISOString(),
      releaseUrl: rawBundle.releaseUrl || null,
      notes: rawBundle.notes || null,
    });

    for (const run of normalized.runs) {
      fs.writeFileSync(path.join(runsDir, `${run.runId}.json`), JSON.stringify(run));
    }

    const manifest = {
      schemaVersion: 1,
      version: normalized.version,
      generatedAt: normalized.generatedAt,
      releaseUrl: normalized.releaseUrl,
      datasets: normalized.datasets,
      runCount: normalized.runCount,
      runs: normalized.summaries,
    };
    fs.writeFileSync(path.join(verDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

    versionList.push({
      version: normalized.version,
      dir: safeVersion,
      generatedAt: normalized.generatedAt,
      releaseUrl: normalized.releaseUrl,
      runCount: normalized.runCount,
      datasets: normalized.datasets,
    });
  }

  const versionsPayload = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    latestVersion: versionList[0]?.version || null,
    taxonomy: taxonomyConfig(),
    deprecatedModels: DEPRECATED_MODELS,
    imageModels: [...IMAGE_MODELS],
    versions: versionList,
  };
  fs.writeFileSync(path.join(siteDataDir, 'versions.json'), JSON.stringify(versionsPayload, null, 2));

  return {
    outDir,
    versions: versionList,
    copiedImages,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }
  const summary = buildPagesSite({
    outDir: path.resolve(ROOT, opts.out),
    releasesDir: opts.releasesDir ? path.resolve(ROOT, opts.releasesDir) : null,
    fromResultsDir: opts.fromResults ? path.resolve(ROOT, opts.fromResults) : null,
    version: opts.version,
  });
  console.log(`GitHub Pages 静态站点已构建：${summary.outDir}`);
  console.log(`版本数：${summary.versions.length}（${summary.versions.map((v) => v.version).join(', ') || '无'}）`);
  console.log(`静态截图：${summary.copiedImages} 张（已严格隔离本地实拍图）`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    console.error(`[build-pages] 失败：${error?.message || error}`);
    process.exitCode = 1;
  }
}
