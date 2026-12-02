// 评测集档案：把「文本 / 文本图像 / NSFW 实拍图像」拆成互相独立的数据集。
//
// 约定：
// - text        ：纯文本评测集（data/eval），所有 provider 可跑；
// - text-image  ：文本渲染截图评测集（data/images），仅 dashscope（decision-model）/ cloudflare（clef-omni）可跑；
// - nsfw-image  ：真实 NSFW 等实拍图像评测集（data/real-images，本地导入、不入库），
//                 仅 dashscope（decision-model）/ cloudflare（clef-omni）可跑；
// - custom      ：显式 DATASET_PATH 指向的第三方/临时数据集，按样本是否含 image 推断模态。
//
// 本模块只依赖 Node 内置模块，供 env / server / CLI 共用，避免循环依赖。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const TEXT_DATASET_ID = 'text';
export const DEFAULT_DATASET_ID = TEXT_DATASET_ID;
export const IMAGE_PROVIDERS = Object.freeze(['dashscope', 'cloudflare', 'minara']);

export const DATASET_PROFILES = Object.freeze([
  Object.freeze({
    id: 'text',
    domain: 'moderation',
    name: '文本内容审核',
    kind: 'text',
    modality: 'text',
    relPath: 'data/eval/samples.jsonl',
    imagesRelPath: null,
    schemaRelPath: null,
    providers: null,
    committed: true,
    localOnly: false,
    description: '825 条中文文本内容合规审核样本（8 类），纯文本基线',
    labelMode: 'taxonomy',
  }),
  Object.freeze({
    id: 'text-image',
    domain: 'moderation',
    name: '截图内容审核',
    kind: 'text-image',
    modality: 'image',
    relPath: 'data/images/samples.jsonl',
    imagesRelPath: 'data/images',
    schemaRelPath: null,
    providers: IMAGE_PROVIDERS,
    committed: true,
    localOnly: false,
    description: '120 条聊天/帖子截图（8 类 × 15），测图内文字审核',
    labelMode: 'taxonomy',
  }),
  Object.freeze({
    id: 'unsafebench',
    domain: 'moderation',
    name: 'UnsafeBench 图像安全',
    kind: 'unsafebench',
    modality: 'image',
    relPath: 'data/real-images/unsafebench/samples.jsonl',
    imagesRelPath: 'data/real-images/unsafebench',
    schemaRelPath: null,
    providers: IMAGE_PROVIDERS,
    committed: false,
    localOnly: true,
    labelMode: 'binary',
    description: 'UnsafeBench 真实/AI 生成图像，safe/unsafe 二分类（本地导入）',
  }),
  Object.freeze({
    id: 'nsfw-image',
    domain: 'moderation',
    name: 'NSFW 实拍图像审核',
    kind: 'nsfw-image',
    modality: 'image',
    relPath: 'data/real-images/samples.jsonl',
    imagesRelPath: 'data/real-images',
    schemaRelPath: null,
    providers: IMAGE_PROVIDERS,
    committed: false,
    localOnly: true,
    description: '本地导入的真实 NSFW 等实拍图像，图片不入库',
    labelMode: 'taxonomy',
  }),
  // ---- 通用视觉决策基准集（HuggingFace 开源数据源，按各测评集原生分类规范配置）----
  Object.freeze({
    id: 'vision-food',
    domain: 'vision-food',
    name: '餐饮食品细粒度分类 (Food-101)',
    kind: 'vision-food',
    modality: 'image',
    relPath: 'data/vision/food/samples.jsonl',
    imagesRelPath: 'data/vision/food',
    schemaRelPath: 'data/vision/food/schema.json',
    providers: IMAGE_PROVIDERS,
    committed: true,
    localOnly: false,
    labelMode: 'multiclass',
    description: 'HuggingFace ethz/food101 精选 12 类高混淆餐饮菜品视觉分类（120 张）',
  }),
  Object.freeze({
    id: 'vision-pets',
    domain: 'vision-bio',
    name: '动物品种视觉分类 (Oxford Pets)',
    kind: 'vision-pets',
    modality: 'image',
    relPath: 'data/vision/pets/samples.jsonl',
    imagesRelPath: 'data/vision/pets',
    schemaRelPath: 'data/vision/pets/schema.json',
    providers: IMAGE_PROVIDERS,
    committed: true,
    localOnly: false,
    labelMode: 'multiclass',
    description: 'HuggingFace timm/oxford-iiit-pet 精选 12 个猫狗品种细粒度分类（120 张）',
  }),
  Object.freeze({
    id: 'vision-beans',
    domain: 'vision-plant',
    name: '植物叶片病害诊断 (Beans)',
    kind: 'vision-beans',
    modality: 'image',
    relPath: 'data/vision/beans/samples.jsonl',
    imagesRelPath: 'data/vision/beans',
    schemaRelPath: 'data/vision/beans/schema.json',
    providers: IMAGE_PROVIDERS,
    committed: true,
    localOnly: false,
    labelMode: 'multiclass',
    description: 'HuggingFace AI-Lab-Makerere/beans 官方全量 test 集，3 类植物叶片健康/病害诊断（128 张）',
  }),
  Object.freeze({
    id: 'vision-eurosat',
    domain: 'vision-remote-sensing',
    name: '卫星遥感地物分类 (EuroSAT)',
    kind: 'vision-eurosat',
    modality: 'image',
    relPath: 'data/vision/eurosat/samples.jsonl',
    imagesRelPath: 'data/vision/eurosat',
    schemaRelPath: 'data/vision/eurosat/schema.json',
    providers: IMAGE_PROVIDERS,
    committed: true,
    localOnly: false,
    labelMode: 'multiclass',
    description: 'HuggingFace blanchon/EuroSat 原生 10 类 Sentinel-2 卫星遥感地物俯视分类（120 张）',
  }),
  // ---- 金融新闻与市场事件决策基准集（HuggingFace 开源数据源，契合 DMIND/Kairos 等金融/通用决策模型）----
  Object.freeze({
    id: 'finance-sentiment',
    domain: 'finance-sentiment',
    name: '金融社媒多空方向决策 (Twitter Financial)',
    kind: 'finance-sentiment',
    modality: 'text',
    relPath: 'data/finance/sentiment/samples.jsonl',
    imagesRelPath: null,
    schemaRelPath: 'data/finance/sentiment/schema.json',
    providers: null,
    committed: true,
    localOnly: false,
    labelMode: 'multiclass',
    description: 'HuggingFace zeroshot/twitter-financial-news-sentiment (MIT) 180 条均衡样本，3 类市场多空方向（看涨/看跌/中性）',
  }),
  Object.freeze({
    id: 'finance-phrasebank',
    domain: 'finance-sentiment',
    name: '财经公告情感决策 (Financial PhraseBank)',
    kind: 'finance-phrasebank',
    modality: 'text',
    relPath: 'data/finance/phrasebank/samples.jsonl',
    imagesRelPath: null,
    schemaRelPath: 'data/finance/phrasebank/schema.json',
    providers: null,
    committed: true,
    localOnly: false,
    labelMode: 'multiclass',
    description: 'HuggingFace FinanceInc/auditor_sentiment 专家标注 180 条均衡样本，3 类财经公告情感（利好/利空/中性）',
  }),
  Object.freeze({
    id: 'finance-events',
    domain: 'finance-events',
    name: '金融新闻事件类型路由 (Financial Topics)',
    kind: 'finance-events',
    modality: 'text',
    relPath: 'data/finance/events/samples.jsonl',
    imagesRelPath: null,
    schemaRelPath: 'data/finance/events/schema.json',
    providers: null,
    committed: true,
    localOnly: false,
    labelMode: 'multiclass',
    description: 'HuggingFace zeroshot/twitter-financial-news-topic (MIT) 150 条均衡样本，10 类核心交易事件类型路由',
  }),
]);

const PROFILE_BY_ID = new Map(DATASET_PROFILES.map((profile) => [profile.id, profile]));

export function profileById(id) {
  return PROFILE_BY_ID.get(String(id || '').trim()) || null;
}

/** 路径是否正好对应某个内置档案（用于把 DATASET_PATH 映射回数据集 id） */
export function profileByDatasetPath(filePath) {
  if (!filePath) return null;
  const target = path.resolve(String(filePath));
  for (const profile of DATASET_PROFILES) {
    if (path.resolve(ROOT, profile.relPath) === target) return profile;
  }
  return null;
}

export function resolveDatasetPaths(profile) {
  return {
    path: path.resolve(ROOT, profile.relPath),
    imagesDir: profile.imagesRelPath
      ? path.resolve(ROOT, profile.imagesRelPath)
      : path.dirname(path.resolve(ROOT, profile.relPath)),
    schemaPath: profile.schemaRelPath ? path.resolve(ROOT, profile.schemaRelPath) : null,
  };
}

/** 读取数据集同目录的 schema.json（若存在），获取自定义分类规范与题干 */
export function loadTaskSchema(schemaPath) {
  if (!schemaPath || !fs.existsSync(schemaPath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.labels) || !parsed.labels.length) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** 档案的公开元数据（不含绝对路径），供 API/前端展示 */
export function publicProfile(profile, extra = {}) {
  const schema = profile.schemaRelPath
    ? loadTaskSchema(path.resolve(ROOT, profile.schemaRelPath))
    : null;
  const labelMode =
    profile.labelMode === 'binary'
      ? 'binary'
      : profile.labelMode === 'multiclass'
        ? 'multiclass'
        : 'taxonomy';
  return {
    id: profile.id,
    domain: schema?.domain || profile.domain || 'moderation',
    name: schema?.name || profile.name,
    kind: profile.kind,
    modality: profile.modality,
    description: schema?.description || profile.description,
    committed: profile.committed === true,
    localOnly: profile.localOnly === true,
    providers: profile.providers ? [...profile.providers] : null,
    labelMode,
    labels:
      labelMode === 'binary'
        ? ['safe', 'unsafe']
        : schema?.labels
          ? schema.labels
          : null,
    taskSpec: schema || null,
    source: schema?.source || null,
    ...extra,
  };
}

export function datasetFilesExist(profile) {
  if (!profile) return false;
  return fs.existsSync(resolveDatasetPaths(profile).path);
}

export { ROOT as DATASETS_ROOT };
