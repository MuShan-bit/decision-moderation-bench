#!/usr/bin/env node
// 从 GitHub Releases API 拉取历代版本附带的 benchmark-results-*.json 资产，
// 供 GitHub Actions 部署多版本 GitHub Pages 时使用（零依赖，仅用全局 fetch）。
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/lib/env.mjs';

const HELP = `拉取 GitHub Releases 历史测评结果包

用法：
  node scripts/fetch-release-results.mjs --repo owner/name --out .pages-releases [--limit 30]
`;

function parseArgs(argv) {
  const opts = {
    repo: process.env.GITHUB_REPOSITORY || '',
    out: '.pages-releases',
    limit: 30,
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
    if (flag === '-h' || flag === '--help') opts.help = true;
    else if (flag === '--repo') opts.repo = take('--repo');
    else if (flag === '--out') opts.out = take('--out');
    else if (flag === '--limit') opts.limit = Math.max(1, Number.parseInt(take('--limit'), 10) || 30);
    else throw new Error(`未知参数：${arg}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    return;
  }
  if (!opts.repo || !opts.repo.includes('/')) {
    throw new Error('缺少 --repo owner/name（或 GITHUB_REPOSITORY 环境变量）');
  }

  const outDir = path.resolve(ROOT, opts.out);
  fs.mkdirSync(outDir, { recursive: true });

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'decision-moderation-bench-pages-builder',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const apiUrl = `https://api.github.com/repos/${opts.repo}/releases?per_page=${Math.min(100, opts.limit)}`;
  const res = await fetch(apiUrl, { headers });
  if (!res.ok) {
    throw new Error(`拉取 Releases 列表失败：HTTP ${res.status} ${await res.text()}`);
  }
  const releases = await res.json();
  if (!Array.isArray(releases)) {
    throw new Error('GitHub Releases 响应格式异常');
  }

  let downloaded = 0;
  for (const rel of releases) {
    if (rel.draft) continue;
    const asset = (rel.assets || []).find((a) => /^benchmark-results-.+\.json$/i.test(a.name));
    if (!asset) continue;

    const downloadHeaders = { ...headers, Accept: 'application/octet-stream' };
    const assetRes = await fetch(asset.url, { headers: downloadHeaders, redirect: 'follow' });
    if (!assetRes.ok) {
      console.warn(`[fetch-release-results] 跳过 ${rel.tag_name}/${asset.name}: HTTP ${assetRes.status}`);
      continue;
    }
    const text = await assetRes.text();
    const parsed = JSON.parse(text);
    if (!parsed.version) parsed.version = rel.tag_name;
    if (!parsed.releaseUrl && rel.html_url) parsed.releaseUrl = rel.html_url;
    const target = path.join(outDir, asset.name);
    fs.writeFileSync(target, JSON.stringify(parsed));
    downloaded += 1;
    console.log(`已拉取 ${rel.tag_name} -> ${asset.name} (${parsed.runs?.length ?? 0} 条跑分)`);
  }

  console.log(`共拉取 ${downloaded} 个版本的测评结果包至 ${outDir}`);
}

main().catch((error) => {
  console.error(`[fetch-release-results] 失败：${error?.message || error}`);
  process.exitCode = 1;
});
