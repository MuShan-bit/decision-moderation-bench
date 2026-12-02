<p align="center">
  <img src="docs/assets/logo.svg" width="96" height="96" alt="决策模型测试跑分台 logo">
</p>

<h1 align="center">决策模型测试跑分台</h1>

<p align="center">
  <b>Decision Model Benchmark</b><br>
  多模型内容合规审核与多领域视觉决策评测平台 · Schema 驱动分类 / 单数据集隔离对比 / 零运行时依赖
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-3DA639?logo=opensourceinitiative&logoColor=white"></a>
  <a href="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml"><img alt="tests workflow" src="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml/badge.svg"></a>
  <a href="https://mushan-bit.github.io/decision-moderation-bench/"><img alt="在线页面预览" src="https://img.shields.io/badge/Pages-%E5%9C%A8%E7%BA%BF%E9%A1%B5%E9%9D%A2%E9%A2%84%E8%A7%88-2dd4bf?logo=githubpages&logoColor=white"></a>
  <a href="https://github.com/MuShan-bit/decision-moderation-bench/releases"><img alt="版本更新历史" src="https://img.shields.io/badge/Releases-%E7%89%88%E6%9C%AC%E6%9B%B4%E6%96%B0%E5%8E%86%E5%8F%B2-38bdf8?logo=github"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/Node.js-20%2B-339933">
  <img alt="dependencies: 0" src="https://img.shields.io/badge/dependencies-0-brightgreen">
</p>

## 🎯 项目用途

**决策模型测试跑分台（Decision Model Benchmark）** 是一个零运行时依赖、可复现的 **System One / typed-decision 决策模型**多维度评测平台，覆盖**内容合规审核**与**多领域视觉决策分类**两大场景：

- **统一协议横向对比**：在相同数据集、相同决策题干与评估口径下评测多个决策模型 Provider，统计准确率、Macro/Weighted F1、N×N 混淆矩阵、期望校准误差（ECE）、延迟分位数、吞吐与 Token 消耗。
- **Schema 驱动多分类规范**：支持 8 类内容审核（`taxonomy`）、`safe`/`unsafe` 二分类（`binary`），以及任意按数据集 `schema.json` 自定义分类体系的多分类视觉决策任务（`multiclass`）。
- **严格单数据集隔离**：Web 控制台与静态展示台均按单个当前选中数据集展示跑分记录、同数据集模型对比、图表、混淆矩阵与样本明细，不同数据集结果不混排、不跨集对比。
- **零依赖开箱即用**：后端仅使用 Node.js 内置模块，前端为纯原生 HTML/CSS/JS + 内联 SVG（无需 `npm install`、无构建、无 CDN），内置离线 `mock` 模拟器。

> **📊 查看测试结果**：本 README 不再保留静态测试数据。全部历史与最新测评结果请通过以下两个入口查看：
> - **版本更新历史（GitHub Releases）**：[github.com/MuShan-bit/decision-moderation-bench/releases](https://github.com/MuShan-bit/decision-moderation-bench/releases)（按日期版本号 `vYYYY.MM.DD` 发布，附带 Markdown/HTML 汇总报告、脱敏 JSON 合集与 `.tar.gz` 结果包）
> - **在线页面预览（GitHub Pages）**：[mushan-bit.github.io/decision-moderation-bench/](https://mushan-bit.github.io/decision-moderation-bench/)（交互式可视化看板、支持切换历史日期版本、单数据集隔离对比、拖拽导入本地 CLI JSON 结果，以及 CSV / Markdown / HTML / PDF 多格式导出）

## 🤖 已测模型与支持的 Provider

| 模型 | Provider（`--provider`） | 支持模态 | 状态 / 说明 |
| --- | --- | --- | --- |
| `decision-model` | 阿里云百炼（`dashscope`） | 文本 & 图像（`data-url`） | 百炼默认正式版（推荐） |
| `decision-model-preview` | 阿里云百炼（`dashscope`） | 仅文本 | **即将下线**，建议迁移至 `decision-model` |
| `startlux-decision-27b-autothink` | BambooNode（`bamboonode`） | 文本 | StartLux DecisionPivot 决策模型 |
| `jev-preview` / `jev-latest` | Jev / TypeSafe（`jev`） | 文本 | TypeSafe 官方网关（已测 `jev-preview`，同时支持 `jev-latest`） |
| `clef-omni` | Cloudflare Workers AI（`cloudflare`） | 文本 & 图像（`base64`） | Workers AI 多模态决策模型 |
| `DMIND/Kairos` | Minara Cloud（`minara` / `kairos`） | 文本 & 图像（`assets`） | 面向金融/市场事件驱动的 System 1 决策模型（[接口文档](https://minara.cloud/docs/system-one)） |
| `mock-rule-v1` | 内置模拟器（`mock`） | 文本 | 离线规则模拟（仅用于演示与测试） |

## 🗂️ 可用数据集与数据集来源

所有评测集在 `server/dataset-profiles.mjs` 中以独立档案管理，选择档案即确定领域、模态、分类规范与允许的模型能力：

### 可用数据集档案

| 档案 ID | 所属领域 | 标签模式 / 类别数 | 样本量 | 路径 | 是否入库 |
| --- | --- | --- | ---: | --- | --- |
| `text` | 内容审核 | `taxonomy`（8 类） | 825 | `data/eval/samples.jsonl` | ✅ |
| `text-image` | 内容审核 | `taxonomy`（8 类，截图） | 120 | `data/images/samples.jsonl` | ✅ |
| `unsafebench` | 内容审核 | `binary`（`safe` / `unsafe`） | 本地抽取 | `data/real-images/unsafebench/samples.jsonl` | ❌ 仅本地 |
| `nsfw-image` | 内容审核 | `taxonomy`（8 类，实拍图） | 本地导入 | `data/real-images/samples.jsonl` | ❌ 仅本地 |
| `vision-food` | 视觉决策 | `multiclass`（12 类餐饮食品） | 120 | `data/vision/food/samples.jsonl` | ✅ |
| `vision-pets` | 视觉决策 | `multiclass`（12 类猫狗品种） | 120 | `data/vision/pets/samples.jsonl` | ✅ |
| `vision-beans` | 视觉决策 | `multiclass`（3 类叶片病害） | 128 | `data/vision/beans/samples.jsonl` | ✅ |
| `vision-eurosat` | 视觉决策 | `multiclass`（10 类卫星地物） | 120 | `data/vision/eurosat/samples.jsonl` | ✅ |
| `finance-sentiment` | 金融决策 | `multiclass`（3 类市场多空方向） | 180 | `data/finance/sentiment/samples.jsonl` | ✅ |
| `finance-phrasebank` | 金融决策 | `multiclass`（3 类财经公告情感） | 180 | `data/finance/phrasebank/samples.jsonl` | ✅ |
| `finance-events` | 金融决策 | `multiclass`（10 类金融事件路由） | 149 | `data/finance/events/samples.jsonl` | ✅ |

> 另附 `data/images/text_baseline.jsonl`（与 `text-image` 同批 120 条纯文本对照），并支持通过 `DATASET_PATH` 或 `--dataset <path>` 接入任意自定义 JSONL 数据集。

### 数据集来源

| 数据集分组 | 上游开源来源 | 详细说明 |
| --- | --- | --- |
| 中文文本与截图内容审核（`text`、`text-image`） | **COLD**、**ToxiCN**、**中文垃圾短信**、**Safety-Prompts**、**NSFW 图片描述**（固定 `seed=42` 分层抽样） | [data/README.md](data/README.md) · [data/images/README.md](data/images/README.md) |
| 真实图像二分类审核（`unsafebench`） | [**UnsafeBench**](https://arxiv.org/abs/2405.03486)（按上游 DUA 在本地从 Parquet 解包，原图绝不入库或上传） | [scripts/prepare_unsafebench.py](scripts/prepare_unsafebench.py) |
| 自定义 NSFW 实拍图（`nsfw-image`） | 用户本地自备图片与 CSV/JSONL 标注（位于 `.gitignore` 忽略目录，绝不入库或上传） | [scripts/import_real_images.mjs](scripts/import_real_images.mjs) |
| 餐饮食品细粒度分类（`vision-food`） | HuggingFace [`ethz/food101`](https://huggingface.co/datasets/ethz/food101)（`validation` 集，12 类 × 10，`seed=42`） | [data/vision/README.md](data/vision/README.md) |
| 动物品种视觉分类（`vision-pets`） | HuggingFace [`timm/oxford-iiit-pet`](https://huggingface.co/datasets/timm/oxford-iiit-pet)（`test` 集，12 品种 × 10，`seed=42`） | [data/vision/README.md](data/vision/README.md) |
| 植物叶片病害诊断（`vision-beans`） | HuggingFace [`AI-Lab-Makerere/beans`](https://huggingface.co/datasets/AI-Lab-Makerere/beans)（官方完整 `test` 集，128 张） | [data/vision/README.md](data/vision/README.md) |
| 卫星遥感地物分类（`vision-eurosat`） | HuggingFace [`blanchon/EuroSat`](https://huggingface.co/datasets/blanchon/EuroSat)（`test` 集，10 类 × 12，`seed=42`） | [data/vision/README.md](data/vision/README.md) |
| 金融社媒多空方向（`finance-sentiment`） | HuggingFace [`zeroshot/twitter-financial-news-sentiment`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-sentiment)（`validation`，MIT，3 类 × 60，`seed=42`） | [data/finance/README.md](data/finance/README.md) |
| 财经公告情感决策（`finance-phrasebank`） | HuggingFace [`FinanceInc/auditor_sentiment`](https://huggingface.co/datasets/FinanceInc/auditor_sentiment)（`test`，Financial PhraseBank，3 类 × 60，`seed=42`） | [data/finance/README.md](data/finance/README.md) |
| 金融事件类型路由（`finance-events`） | HuggingFace [`zeroshot/twitter-financial-news-topic`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-topic)（`validation`，MIT，10 类，`seed=42`） | [data/finance/README.md](data/finance/README.md) |

## 🚀 使用方法

环境要求：**Node.js ≥ 20**（无需执行 `npm install`）。

### 1. 启动本地 Web 控制台

```bash
git clone https://github.com/MuShan-bit/decision-moderation-bench.git
cd decision-moderation-bench

cp .env.example .env
# 按需填写要测试的 Provider 凭据（留空则自动使用离线 mock 模拟器）

npm start
# 浏览器打开 http://127.0.0.1:8788
```

### 2. 常用环境变量（`.env`）

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DASHSCOPE_API_KEY` | 跑 `dashscope` 必填 | 阿里云百炼 API Key（`decision-model` 与 `decision-model-preview` 共用） |
| `SYSTEMONE_WORKSPACE_ID` | 跑 `dashscope` 必填 | 百炼业务空间 ID（`https://{id}.cn-beijing.maas.aliyuncs.com`） |
| `BAMBOONODE_API_KEY` | 跑 `bamboonode` 必填 | BambooNode 网关 API Key |
| `JEVMODEL_API_KEY` | 跑 `jev` 必填 | Jev / TypeSafe 官方网关 API Key |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | 跑 `cloudflare` 必填 | Cloudflare Workers AI 凭据（`clef-omni`） |
| `MINARA_API_KEY`（或 `KAIROS_API_KEY`） | 跑 `minara` 必填 | Minara Cloud API Key（`DMIND/Kairos`，`MINARA_BASE_URL` 默认 `https://minara.cloud/v1`） |
| `MODERATION_PROVIDER` / `MODERATION_MODEL` | 否 | 默认 `dashscope` / `decision-model` |
| `DATASET` / `DATASET_PATH` | 否 | 默认数据集档案 ID（如 `text`、`vision-food`）或自定义 JSONL 路径 |
| `PORT` / `HOST` / `RESULTS_DIR` | 否 | 默认 `8788` / `127.0.0.1` / `results/` |

> ⚠️ `.env` 已加入 `.gitignore`，切勿提交任何密钥到仓库。

### 3. 统一 CLI 工具（`dmb` / `scripts/cli.mjs`）

```bash
# 查看全部子命令
node scripts/cli.mjs --help

# 单模型单数据集跑分
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text-image --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-food --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-pets --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-beans --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-eurosat --concurrency 4

# 按预设矩阵一键跑完全部已配置模型与可用数据集
node scripts/cli.mjs suite --dry-run
node scripts/cli.mjs suite

# 导出单次或对比报告（CSV / Markdown / HTML；网页端同时支持打印矢量 PDF）
node scripts/cli.mjs export --input results/latest.json --formats csv,md,html --out exports/
node scripts/cli.mjs export --input results/ --formats md,html,csv --out exports/

# 本地构建多版本 GitHub Pages 纯静态展示台（输出到 dist/）
node scripts/cli.mjs build-pages --from-results results/ --out dist/

# 按日期版本号（vYYYY.MM.DD）一键发布 GitHub Release 并自动触发 Pages 更新
node scripts/cli.mjs release --dry-run
node scripts/cli.mjs release
```

### 4. 本地数据集重建与自动化测试

```bash
# 确定性重建文本 / 截图 / 4 套 HuggingFace 视觉数据集（seed=42）
python3 scripts/prepare_data.py
python3 scripts/prepare_images.py
uv run --with pyarrow --with pillow python3 scripts/prepare_hf_vision.py

# 仅本地准备 UnsafeBench 或自定义 NSFW 实拍图（不入库、不随 Release/Pages 上传）
python3 scripts/prepare_unsafebench.py --parquet data/raw/unsafebench/data/test-00000-of-00001.parquet --limit 50
node scripts/import_real_images.mjs --src /path/to/images --labels /path/to/labels.csv

# 运行全部单元与集成测试
npm test
```

> 完整 HTTP 接口与数据结构契约见 [docs/CONTRACT.md](docs/CONTRACT.md)。

## 📄 许可证

- **代码**：MIT 许可证，详见 [LICENSE](LICENSE)。
- **数据集**：上游数据集（**COLD**、**ToxiCN**、**Safety-Prompts**、**中文垃圾短信**、**NSFW 图片描述**、**UnsafeBench**、**Food-101**、**Oxford-IIIT Pet**、**Makerere Beans**、**EuroSAT**）版权归原作者所有并受各自原始许可协议/DUA 约束；本地实拍审核图像（`data/real-images/`）严格不入库、不随 Release 或 GitHub Pages 分发。
- **免责声明**：本仓库脚本与各版本发布的测评结果仅供研究与选型参考，不代表任何模型厂商官方结论。

## 🙏 致谢

- **协议与模型服务方**：[TypeSafe System One](https://typesafe.ai/) · [StartLux DecisionPivot](https://github.com/StartLuxLabs/DecisionPivot) · 阿里云百炼（DashScope） · BambooNode · Jev · [Cloudflare Workers AI（`clef-omni`）](https://developers.cloudflare.com/workers-ai/models/clef-omni/) · [DMind Kairos & Minara Cloud](https://minara.cloud/docs/system-one)
- **内容审核数据集作者**：COLD、ToxiCN、Safety-Prompts、中文垃圾短信、NSFW 图片描述及 [UnsafeBench](https://arxiv.org/abs/2405.03486) 作者
- **开源视觉数据集（HuggingFace）**：[`ethz/food101`](https://huggingface.co/datasets/ethz/food101)、[`timm/oxford-iiit-pet`](https://huggingface.co/datasets/timm/oxford-iiit-pet)、[`AI-Lab-Makerere/beans`](https://huggingface.co/datasets/AI-Lab-Makerere/beans)、[`blanchon/EuroSat`](https://huggingface.co/datasets/blanchon/EuroSat) 原作者与维护者
- **开源金融数据集（HuggingFace）**：[`zeroshot/twitter-financial-news-sentiment`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-sentiment)、[`zeroshot/twitter-financial-news-topic`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-topic)、[`FinanceInc/auditor_sentiment`](https://huggingface.co/datasets/FinanceInc/auditor_sentiment)（Financial PhraseBank）原作者与维护者
