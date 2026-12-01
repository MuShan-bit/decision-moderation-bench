#!/usr/bin/env node
// 跑分结果多格式导出 CLI（CSV / Markdown / HTML）。
// 用法：node scripts/export-report.mjs --input results/latest.json --formats csv,md,html --out exports/
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/lib/env.mjs';
import {
  resultToCsv,
  resultToMarkdown,
  resultToHtml,
  compareToMarkdown,
  compareToHtml,
} from '../public/report-export.mjs';
import { selectReleaseRuns } from './lib/release.mjs';

const HELP = `评测结果多格式导出 CLI（CSV / Markdown / HTML）

用法：
  node scripts/export-report.mjs [options]

选项：
  -i, --input <file|dir>   输入跑分 JSON 文件或结果目录（默认 results/latest.json）
  -f, --formats <list>     导出格式，逗号分隔：csv,md,html（默认 csv,md,html）
  -o, --out <dir>          输出目录（默认 exports/）
      --version <tag>      报告标题中的版本号（如 v2026.12.01）
      --all                输入目录时导出全部有效记录，不去重
      --include-sensitive  Markdown/HTML 错题明细中不打码敏感文本
  -h, --help               显示帮助

示例：
  node scripts/export-report.mjs --input results/latest.json --formats csv,md,html --out exports/
  node scripts/export-report.mjs --input results/ --formats md,html --version v2026.12.01 --out exports/
`;

function parseArgs(argv) {
  const opts = {
    input: 'results/latest.json',
    formats: ['csv', 'md', 'html'],
    out: 'exports',
    version: null,
    all: false,
    includeSensitive: false,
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
      case '-i':
      case '--input':
        opts.input = take('--input');
        break;
      case '-f':
      case '--formats':
        opts.formats = take('--formats')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        break;
      case '-o':
      case '--out':
        opts.out = take('--out');
        break;
      case '--version':
        opts.version = take('--version');
        break;
      case '--all':
        opts.all = true;
        break;
      case '--include-sensitive':
        opts.includeSensitive = true;
        break;
      default:
        throw new Error(`未知参数：${arg}`);
    }
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }

  const inputPath = path.resolve(ROOT, opts.input);
  const outDir = path.resolve(ROOT, opts.out);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`输入路径不存在：${inputPath}`);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const stat = fs.statSync(inputPath);
  const written = [];

  if (stat.isFile()) {
    const result = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
    const baseName = result.runId || path.basename(inputPath, '.json');
    if (opts.formats.includes('csv')) {
      const p = path.join(outDir, `${baseName}.csv`);
      fs.writeFileSync(p, `\ufeff${resultToCsv(result)}`, 'utf8');
      written.push(p);
    }
    if (opts.formats.includes('md') || opts.formats.includes('markdown')) {
      const p = path.join(outDir, `${baseName}.md`);
      fs.writeFileSync(p, resultToMarkdown(result, { includeSensitive: opts.includeSensitive }), 'utf8');
      written.push(p);
    }
    if (opts.formats.includes('html')) {
      const p = path.join(outDir, `${baseName}.html`);
      fs.writeFileSync(p, resultToHtml(result, { includeSensitive: opts.includeSensitive }), 'utf8');
      written.push(p);
    }
  } else if (stat.isDirectory()) {
    const runs = selectReleaseRuns(inputPath, { allRuns: opts.all });
    if (!runs.length) throw new Error(`目录 ${inputPath} 中没有有效的跑分结果`);
    const tag = opts.version || 'comparison';
    if (opts.formats.includes('md') || opts.formats.includes('markdown')) {
      const p = path.join(outDir, `report-${tag}.md`);
      fs.writeFileSync(p, compareToMarkdown(runs, { version: opts.version, generatedAt: new Date().toISOString() }), 'utf8');
      written.push(p);
    }
    if (opts.formats.includes('html')) {
      const p = path.join(outDir, `report-${tag}.html`);
      fs.writeFileSync(p, compareToHtml(runs, { version: opts.version, generatedAt: new Date().toISOString() }), 'utf8');
      written.push(p);
    }
    if (opts.formats.includes('csv')) {
      const csvDir = path.join(outDir, 'csv');
      fs.mkdirSync(csvDir, { recursive: true });
      for (const run of runs) {
        const p = path.join(csvDir, `${run.runId}.csv`);
        fs.writeFileSync(p, `\ufeff${resultToCsv(run)}`, 'utf8');
        written.push(p);
      }
    }
  }

  console.log(`已导出 ${written.length} 个文件：`);
  for (const file of written) console.log(`  - ${file}`);
}

try {
  main();
} catch (error) {
  console.error(`[export] 失败：${error?.message || error}`);
  process.exitCode = 1;
}
