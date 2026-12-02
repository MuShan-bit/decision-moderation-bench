#!/usr/bin/env node
// 决策模型测试跑分台（Decision Model Benchmark）统一 CLI 入口（零依赖）。
// 子命令：bench / suite / export / build-pages / release / import-images
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

const COMMANDS = Object.freeze({
  bench: {
    script: 'benchmark.mjs',
    summary: '单模型单数据集跑分（支持内容审核与 4 套 HuggingFace 视觉决策数据集）',
  },
  suite: {
    script: 'run-suite.mjs',
    summary: '按预设矩阵一键跑完全部可用模型与数据集',
  },
  export: {
    script: 'export-report.mjs',
    summary: '导出跑分或对比报告（CSV / Markdown / HTML）',
  },
  'build-pages': {
    script: 'build-pages.mjs',
    summary: '构建多版本 GitHub Pages 纯静态展示台（dist/）',
  },
  release: {
    script: 'release.mjs',
    summary: '按日期版本号（vYYYY.MM.DD）打包结果集并一键发布 GitHub Release',
  },
  'import-images': {
    script: 'import_real_images.mjs',
    summary: '导入本地真实图像评测集到 data/real-images/（不入库）',
  },
});

const HELP = `决策模型测试跑分台 · Decision Model Benchmark CLI (dmb)

用法：
  dmb <command> [options]
  node scripts/cli.mjs <command> [options]

命令：
${Object.entries(COMMANDS)
  .map(([cmd, meta]) => `  ${cmd.padEnd(15)} ${meta.summary}`)
  .join('\n')}

示例：
  dmb bench --provider dashscope --model decision-model --dataset text --concurrency 4
  dmb suite --dry-run
  dmb export --input results/ --formats md,html,csv --out exports/
  dmb build-pages --from-results results/ --out dist/
  dmb release --dry-run
  dmb release

查看子命令详情：
  dmb <command> --help
`;

const [cmd, ...rest] = process.argv.slice(2);

if (!cmd || cmd === '-h' || cmd === '--help' || cmd === 'help') {
  console.log(HELP);
  process.exit(0);
}

const target = COMMANDS[cmd];
if (!target) {
  console.error(`[dmb] 未知命令：${cmd}\n\n${HELP}`);
  process.exit(1);
}

const scriptPath = path.join(HERE, target.script);
const result = spawnSync(process.execPath, [scriptPath, ...rest], {
  stdio: 'inherit',
  cwd: process.cwd(),
});
process.exit(result.status ?? 1);
