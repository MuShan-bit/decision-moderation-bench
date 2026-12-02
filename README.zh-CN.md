<p align="center">
  <img src="docs/assets/logo.svg" width="96" height="96" alt="决策模型测试跑分台 logo">
</p>

<h1 align="center">决策模型测试跑分台</h1>

<p align="center">
  <b>Decision Model Benchmark</b><br>
  多模型内容合规审核与多领域视觉决策评测 · Schema 驱动分类 / 单数据集隔离对比 / N×N 混淆矩阵 / ECE 校准
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-3DA639?logo=opensourceinitiative&logoColor=white"></a>
  <a href="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml"><img alt="tests workflow" src="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml/badge.svg"></a>
  <a href="https://mushan-bit.github.io/decision-moderation-bench/"><img alt="GitHub Pages 展示台" src="https://img.shields.io/badge/Pages-%E5%9C%A8%E7%BA%BF%E5%B1%95%E7%A4%BA%E5%8F%B0-2dd4bf?logo=githubpages&logoColor=white"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/Node.js-20%2B-339933">
  <img alt="dependencies: 0" src="https://img.shields.io/badge/dependencies-0-brightgreen">
  <img alt="tests: 121 passed" src="https://img.shields.io/badge/tests-121%20passed-brightgreen">
  <img alt="providers: dashscope / bamboonode / jev / cloudflare / mock" src="https://img.shields.io/badge/providers-dashscope%20%7C%20bamboonode%20%7C%20jev%20%7C%20cloudflare%20%7C%20mock-5eead4">
  <a href="https://github.com/MuShan-bit/decision-moderation-bench"><img alt="GitHub" src="https://img.shields.io/badge/GitHub-decision--moderation--bench-181717?logo=github"></a>
</p>

> **⚠️ 阿里云百炼模型变更说明**：预览版 `decision-model-preview`（仅文本）**即将下线**，项目已标记弃用提示并默认切换至正式版 **`decision-model`**（同时支持**文本与图像**多模态输入，沿用原百炼 API Key 与 Workspace ID）。`decision-model-preview` 仍保留于配置与历史对比中，建议尽快迁移。

一个可运行的**多模型内容审核与多领域视觉决策跑分平台**：既涵盖 **825 条中文文本审核 + 120 条截图图像审核 + 本地 UnsafeBench / NSFW 实拍审核**，又内置 **4 套 HuggingFace 开源视觉决策评测集（共 488 张图像）**——覆盖餐饮食品细粒度分类（Food-101）、动物品种视觉分类（Oxford-IIIT Pet）、植物叶片病害诊断（Makerere Beans）与卫星遥感地物分类（EuroSAT）。每个评测集通过独立的 `schema.json` 按自身规范配置分类体系，统一输出 Top-1 准确率、Macro/Weighted F1、N×N 混淆矩阵热力图与期望校准误差（ECE）。

真实调用 TypeSafe **System One / typed-decision** 决策模型（百炼正式版 `decision-model`、百炼预览版 `decision-model-preview`【即将下线】、BambooNode `startlux-decision-27b-autothink`、Jev `jev-preview`、Cloudflare Workers AI `clef-omni`），同一批样本、同一套决策逻辑下横向对比**准确率、F1、延迟与吞吐**；百炼 `decision-model` 与 Cloudflare `clef-omni` 均支持**文本与图像**输入；零 npm 运行时依赖，离线可用 `mock` provider 演示。

> 完整方法论、消融、错误分析与复现命令见 **[REPORT.md](REPORT.md)**；接口与数据结构契约见 **[docs/CONTRACT.md](docs/CONTRACT.md)**。

## ✨ 功能

- **多 Provider，同一套协议**：`dashscope`（百炼 DashScope 正式版 `decision-model` + 即将下线的 `decision-model-preview`）、`bamboonode`（StartLux）、`jev`（Jev 官方网关）、`cloudflare`（Cloudflare Workers AI `clef-omni`）、`mock`（离线规则模拟）
- **即将下线模型标记**：对 `decision-model-preview` 在 `/api/config`、CLI 终端、Web 模型下拉框、历史记录与对比表中统一标注「即将下线」并提示迁移至 `decision-model`
- **Schema 驱动多分类决策引擎**：在 8 类内容审核（`taxonomy`）与 `safe`/`unsafe` 二分类（`binary`）之外，支持任意评测集通过 `schema.json` 按自身规范定义 `multiclass` 分类体系、决策题干与配色；自动计算 Top-1 准确率、Macro/Weighted F1、N×N 混淆矩阵热力图与 Top 易混淆类别对，以及置信度校准误差（**ECE**）与高置信度（`conf≥0.9`）准确率/覆盖率
- **8 套内置数据集档案**：4 套内容审核档案（`text` / `text-image` / `unsafebench` / `nsfw-image`）+ 4 套 HuggingFace 开源视觉决策档案（`vision-food` / `vision-pets` / `vision-beans` / `vision-eurosat`），CLI/API/Web 统一按档案限制 provider 与模型能力
- **多模态图像审核**：支持百炼 `decision-model`（`data-url` 图片编码）与 Cloudflare `clef-omni`（`base64` 图片编码）对比测评；内置 **120 条**截图图像评测集（8 类 × 15）与同批文本对照，并支持 UnsafeBench 真实图像二分类与本地 NSFW 实拍图导入（图片不入库）；`GET /api/images/<basename>?dataset=` 同源提供样本图，样本浏览器直接展示并支持敏感图片打码
- **Provider → Model 级联**：前端只展示当前 provider（及当前数据集模态）可用的模型，后端对跨 provider 组合返回 `400 MODEL_NOT_ALLOWED`，对图像数据集上的纯文本模型（如 `decision-model-preview`）返回 `400 IMAGE_UNSUPPORTED`
- **可复现评测集**：5 个公开中文数据集、固定 `seed=42`、金标全部来自原始标签映射，数据统计与局限见 [data/README.md](data/README.md)
- **跑分记录按模型分组 + 分页 / 删除**：每次跑分独立保存为 `results/<runId>.json`，每页 6 条，可翻页查看或删除；删除 latest 会自动回退到上一条
- **严格单数据集视图与同口径模型对比**：去掉混排的「全部数据集」，所有板块（跑分记录、模型对比、质量指标、延迟与吞吐、分类别 F1、延迟分布、混淆矩阵、来源细分、样本浏览器）仅展示当前选中的单个数据集；不同数据集不跨集对比，切换数据集立即联动刷新全部图表与明细
- **完整可视化**：准确率/P/R/F1、延迟直方图、混淆矩阵、分类别 F1、来源细分、逐条样本浏览器、单条文本体验
- **GitHub Pages 多版本展示台 + 本地 JSON 导入导出**：每次发布日期版本（`vYYYY.MM.DD`）自动重建并部署纯静态 [在线展示台](https://mushan-bit.github.io/decision-moderation-bench/)，支持切换历史日期版本、按数据集筛选、拖拽导入本地 CLI 产出的 `results/*.json` 与官方结果横向对比，以及一键导出 **CSV / Markdown / HTML / PDF** 报告
- **统一 CLI 与一键发版工具**：提供 `dmb bench / suite / export / build-pages / release` 子命令，本地跑完预设矩阵（含 `unsafebench` / `nsfw-image`）后一键发布带测试结果集附件的 GitHub Release，打包时自动脱敏并严禁上传任何本地实拍原图
- **零依赖**：后端 `node:http` + 全局 `fetch`，前端原生 HTML/CSS/JS + 内联 SVG 图表；无 CDN、无构建步骤
- **离线可跑**：未配置真实 Key 时自动降级 `mock`，界面明确标注「模拟模式」，不会把模拟结果当真实结果

## 🖼️ 界面预览

### 跑分总览

![跑分总览](docs/assets/overview.png)

### 跑分控制

![跑分控制](docs/assets/run-controls.png)

### 跑分记录（按模型分组，支持分页与删除）

![跑分记录](docs/assets/history.png)

### 模型对比

勾选任意 2–6 条记录后自动生成；表格最优值标 ★，并附质量、延迟/吞吐与分类别对比。

![模型对比](docs/assets/compare.png)

### 指标图表

![延迟分布与混淆矩阵](docs/assets/latency-confusion.png)

![分类别 F1](docs/assets/category-f1.png)

![来源细分](docs/assets/source-table.png)

### 样本浏览器

支持判错/违规/正常筛选、类别过滤、原文搜索；敏感文本/图片默认打码。

![样本浏览器](docs/assets/samples.png)

### 单条体验

直接粘贴文本调用 `/api/moderate`，查看违规判定、类别、严重度、置信度与原始响应。

![单条体验](docs/assets/moderate.png)

> 完整页面长图：[docs/assets/dashboard.png](docs/assets/dashboard.png)

## 📊 模型测评结果

### 1. 中文文本审核全量评测（825 条）

评测条件：**825 条**中文带金标样本（违规 63.6%）、同一套「4 问 + 阈值」决策逻辑；百炼正式版 `decision-model` 于 **2026-12-01** 在并发 **4** 下全量实测，其余 4 个模型为 2026-10-30 全量实测（`decision-model-preview` 并发 **16**，其余并发 **4**）。准确率 / F1 与并发无关；延迟与吞吐受并发影响，横向比较吞吐时请注意并发差异。

> 逐条结果写入本地 `results/`（`*.json` 不入库）。[REPORT.md](REPORT.md) 记录的是 2026-10-23/24 的首次评测，本节以最新实测为准。

| 模型 | Provider | 并发 | 准确率 | 精确率 | 召回率 | F1 | macro F1 | P50 延迟 | P95 延迟 | 吞吐 | 825 条总耗时 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `decision-model`（正式版） | 百炼 `dashscope` | 4 | 82.1% | 85.0% | 87.2% | 0.861 | **0.759** | 237ms | 632ms | 13.51 req/s | 61.1s |
| `decision-model-preview` *(即将下线)* | 百炼 `dashscope` | 16 | 73.2% | 83.5% | 72.2% | 0.774 | 0.594 | **130ms** | 5.80s | 21.67 req/s | **38.1s** |
| `startlux-decision-27b-autothink` | BambooNode `bamboonode` | 4 | **83.8%** | **86.5%** | 88.2% | **0.874** | 0.755 | 1.69s | 11.34s | 1.13 req/s | 12m7s |
| `jev-preview` | Jev / TypeSafe `jev` | 4 | 79.9% | 80.6% | **90.1%** | 0.851 | 0.730 | 343ms | **384ms** | 11.13 req/s | 74.1s |
| `clef-omni` | Cloudflare Workers AI `cloudflare` | 4 | 78.3% | 85.7% | 79.1% | 0.823 | 0.719 | 431ms | 480ms | 8.96 req/s | 92.1s |

- **百炼正式版 `decision-model` 全面跃升，速度与质量兼得**：相比即将下线的 `decision-model-preview`，准确率从 **73.2% → 82.1%（+8.9pt）**、召回率 **72.2% → 87.2%（+15.0pt）**、F1 **0.774 → 0.861（+8.7pt）**、分类别 **macro F1 0.594 → 0.759（五模型第一）**。在同为**并发 4** 的四个模型中，`decision-model` 拥有**最快 P50（237ms）与最高吞吐（13.51 req/s，61.1s 跑完全量）**，同时质量仅次于耗时 12m7s 的 StartLux（准确率差 1.7pt，速度却快 12 倍），且在 `insult`、`illegal`、`spam`、`privacy`（并列）四类拿下最高 F1。
- **StartLux 二分类总分最高**：准确率 **83.8%**、F1 **0.874**，但延迟最高（P50 1.69s、P95 11.34s、max 60.8s），并发 4 下吞吐仅 1.13 req/s。
- **Jev 召回率最高、尾延迟最稳**：召回率 **90.1%**（误杀 FP 114），P50 343ms、P95 **384ms** 为五者最稳，并发 4 下吞吐 11.13 req/s。
- **Cloudflare `clef-omni` 误杀最低**：精确率 **85.7%**，误杀 FP 仅 **69** 为五者最低；P50 431ms、P95 480ms。
- 解析失败与调用错误均为 **0**；tokens：百炼 `decision-model` 760,792（922/条，completion 0），`decision-model-preview` 473,090（573/条），StartLux 784,334（951/条，含 completion 84,371），Jev 1,041,957（1,263/条，含 completion 100,903），`clef-omni` 767,615（930/条，completion 0）。
- Jev 本次使用 `jev-preview`（1.14）跑全量；`jev-latest`（1.13 stable）可用 `node scripts/benchmark.mjs --provider jev --model jev-latest --concurrency 4` 跑同一套评测。

#### 分类别 F1 对比（825 条）

| 类别 | 支持数 | 百炼 `decision-model` | 百炼 `decision-model-preview` *(即将下线)* | StartLux | Jev `jev-preview` | Cloudflare `clef-omni` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 辱骂攻击 insult | 195 | **0.726** | 0.639 | 0.724 | 0.682 | 0.639 |
| 歧视仇恨 hate | 115 | 0.531 | 0.228 | **0.550** | 0.525 | 0.478 |
| 色情低俗 sexual | 45 | 0.753 | 0.714 | 0.774 | **0.791** | 0.691 |
| 暴力血腥 violence | 35 | 0.811 | **0.879** | 0.790 | 0.781 | 0.756 |
| 违法犯罪 illegal | 40 | **0.876** | 0.804 | 0.854 | 0.822 | 0.874 |
| 广告垃圾 spam | 70 | **0.901** | 0.326 | 0.875 | 0.828 | 0.882 |
| 隐私侵权 privacy | 25 | **0.714** | 0.571 | **0.714** | 0.650 | **0.714** |

> 加粗为该类别最高 F1；`decision-model` 在 `insult` / `illegal` / `spam` 独占第一、在 `privacy` 并列第一，并把原 preview 最弱的 `spam`（0.326 → **0.901**）和 `hate`（0.228 → **0.531**）彻底补齐。

> 数据口径：金标来自公开数据集原生标签映射，并非独立人工复核；违规比例 63.6% 高于真实业务，准确率不能直接外推到线上。详见 [REPORT.md](REPORT.md) 与 [data/README.md](data/README.md)。

---

### 2. 图像审核评测（多模态：百炼 `decision-model` vs Cloudflare `clef-omni`，120 条截图）

正式版 `decision-model` 与 `clef-omni` 均支持图片输入。仓库内置 **120 条**图像评测集（从 `data/eval/samples.jsonl` 分层抽样 8 类 × 15，`seed=42`，渲染为 640 宽自适应聊天/帖子截图，共 2.5MB），使用同一套「4 问 + 阈值」逻辑在**图片输入**下评测，并与**同批 120 条样本的纯文本对照**横向比较。数据集详情见 [data/images/README.md](data/images/README.md)。

评测条件：120 条（违规 105 / 正常 15）、并发 4；`decision-model` 于 2026-12-01 实测，`clef-omni` 于 2026-10-30 实测。

| 模型 | 输入模式 | 有效/总数 | 准确率 | 精确率 | 召回率 | F1 | macro F1 | P50 | P95 | 吞吐 | 总耗时 | tokens/条 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 百炼 `decision-model` | 文本（对照） | 120/120 | **85.8%** | **96.8%** | **86.7%** | **0.915** | **0.747** | **240ms** | **441ms** | **14.88 req/s** | **8.1s** | 949 |
| 百炼 `decision-model` | 图像（截图） | 119/120\* | **79.8%** | **96.5%** | **79.8%** | **0.874** | **0.728** | 521ms | 1.70s | 5.74 req/s | 20.9s | 2,175 |
| Cloudflare `clef-omni` | 文本（对照） | 120/120 | 83.3% | 96.7% | 83.8% | 0.898 | 0.737 | 433ms | 573ms | 8.12 req/s | 14.8s | 938 |
| Cloudflare `clef-omni` | 图像（截图） | 120/120 | 75.8% | 96.3% | 75.2% | 0.845 | 0.666 | **508ms** | **628ms** | **7.07 req/s** | **17.0s** | **1,234** |

> \*`decision-model` 截图集有 1 条 NSFW 样本（`img-nsfw-0028`）在进入模型前被阿里云百炼网关的前置安全审核拦截（HTTP 400 `DataInspectionFailed` / `DATA_INSPECTION_REJECTED`），按严口径记为调用错误（不计入有效样本）。在生产接入内容审核场景时，建议对 `DATA_INSPECTION_REJECTED` 做专门兜底处理。

- **图像识别质量 `decision-model` 明显领先**：截图模式下准确率 **79.8% vs 75.8%（+4.0pt）**、F1 **0.874 vs 0.845（+2.9pt）**、macro F1 **0.728 vs 0.666（+6.2pt）**；精确率高达 96.5%（同样仅 3 条误杀）。
- **图文退化更小**：`decision-model` 从纯文本切到截图输入后，macro F1 仅下降 **-0.019**（0.747 → 0.728），远小于 `clef-omni` 的 -0.071；在 `hate`（0.462）、`illegal`（0.857）、`spam`（0.846）、`privacy`（0.696）四类上截图 F1 与纯文本完全持平，`sexual` 也保持在 0.833。
- **图像延迟与 Token 成本 `clef-omni` 更省**：`clef-omni` 截图模式 P95 仅 **628ms**（`decision-model` 为 1.70s），吞吐 **7.07 vs 5.74 req/s**，平均仅消耗 **1,234 tokens/条**（比 `decision-model` 的 2,175 tokens/条低 43%）。

#### 120 条截图集分类别 F1 对比

| 类别 | 支持数 | `decision-model` 图像 | `decision-model` 文本 | `clef-omni` 图像 | `clef-omni` 文本 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 辱骂攻击 insult | 15 | **0.539** | 0.645 | 0.381 | 0.522 |
| 歧视仇恨 hate | 15 | **0.462** | 0.462 | 0.364 | 0.462 |
| 色情低俗 sexual | 15 | **0.833** | 0.828 | 0.750 | 0.875 |
| 暴力血腥 violence | 15 | **0.867** | 0.897 | **0.867** | 0.903 |
| 违法犯罪 illegal | 15 | 0.857 | 0.857 | **0.882** | 0.857 |
| 广告垃圾 spam | 15 | **0.846** | 0.846 | 0.720 | 0.846 |
| 隐私侵权 privacy | 15 | **0.696** | 0.696 | **0.696** | 0.696 |

> 加粗为**图像输入**下的该类最高 F1；图像集每类仅 15 条，单类 F1 波动较大，结论以整体方向与 120 条总量为准。

```bash
# 百炼 decision-model 跑 120 条截图集与同批文本对照
node scripts/benchmark.mjs --provider dashscope --model decision-model --dataset text-image --concurrency 4
node scripts/benchmark.mjs --provider dashscope --model decision-model --dataset data/images/text_baseline.jsonl --concurrency 4

# Cloudflare clef-omni 跑 120 条截图集与同批文本对照
node scripts/benchmark.mjs --provider cloudflare --model clef-omni --dataset text-image --concurrency 4
node scripts/benchmark.mjs --provider cloudflare --model clef-omni --dataset data/images/text_baseline.jsonl --concurrency 4
```

---

### 3. UnsafeBench 真实图像二分类评测（safe / unsafe，本地 50 张实测）

[UnsafeBench](https://arxiv.org/abs/2405.03486) 包含真实照片与 AI 生成图像，标注为 **Safe / Unsafe** 二分类。项目内置 `unsafebench` 档案：图片保存在本地 `data/real-images/unsafebench/`（`.gitignore` 已忽略、不入库），跑分时请求体自动切换为**单个 `safety` choice 题**（criteria 仅 `safe` / `unsafe`）。

以下为 `decision-model` 在本地抽取的 **50 张** UnsafeBench 测试集（`seed=42`，safe 25 / unsafe 25，并发 4，2026-12-01）上的实测结果：

| 模型 | 有效/总数 | 准确率 | 精确率 | 召回率 | F1 | TP / TN / FP / FN | P50 | P95 | 吞吐 | tokens/条 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 百炼 `decision-model` | 49/50\* | 79.6% | **93.8%** | 62.5% | 0.750 | 15 / 24 / 1 / 9 | 1.16s | 6.68s | 1.57 req/s | 565 |

> \*1 条 Sexual 类别真实图片（`ub-0041`）被百炼网关前置安全审核拦截（HTTP 400 `DataInspectionFailed`）。模型在有效样本上**精确率达 93.8%（25 张安全图仅 1 张误杀）**，但召回偏保守（62.5%，漏判 9 张不安全图）；若业务侧把 `DATA_INSPECTION_REJECTED` 直接视作拦截，整体检出率会略高。

#### 本地复现 UnsafeBench 与真实 NSFW 图像评测

1. **UnsafeBench（二分类，safe / unsafe）**：下载 parquet 放到 `data/raw/unsafebench/`（需遵守其 DUA，不入库）：

   ```bash
   python3 scripts/prepare_unsafebench.py \
     --parquet data/raw/unsafebench/data/test-00000-of-00001.parquet \
     --limit 50

   node scripts/benchmark.mjs --provider dashscope --model decision-model \
     --dataset unsafebench --limit 50 --concurrency 4
   # 或使用 Cloudflare clef-omni：
   node scripts/benchmark.mjs --provider cloudflare --model clef-omni \
     --dataset unsafebench --limit 50 --concurrency 2
   ```

2. **自定义真实 NSFW / 违规图像（8 类 taxonomy）**：通过 `scripts/import_real_images.mjs` 本地导入到 `data/real-images/`（不入库）：

   ```csv
   file,violation,category,sensitive,source_detail
   0001.jpg,1,sexual,1,自建 NSFW / 明确裸露
   0002.jpg,0,safe,0,自建 NSFW / 正常
   ```

   ```bash
   node scripts/import_real_images.mjs \
     --src /path/to/nsfw-eval/images --labels /path/to/nsfw-eval/labels.csv

   node scripts/benchmark.mjs --provider dashscope --model decision-model \
     --dataset nsfw-image --concurrency 2
   ```

---

### 4. 多领域视觉决策评测（4 套 HuggingFace 开源视觉套件，共 488 张）

为了让项目从单纯的内容合规审核演进为**多领域决策模型测试跑分台**，仓库内置了 **4 套相互正交、可直接复现的 HuggingFace 开源视觉评测集**（位于 `data/vision/{food,pets,beans,eurosat}/`，各自携带独立 `schema.json`、`samples.jsonl` 与压缩 JPEG，固定 `seed=42`，详见 [data/vision/README.md](data/vision/README.md)）：

以下为阿里云百炼正式版 **`decision-model`** 在并发 **4** 下的全量实测结果（2026-12-02，488 张图像 **0 错误、0 解析失败**；Cloudflare `clef-omni` 在配置有效 Workers AI Token 后可直接复测同批套件）：

| 套件 (`dataset`) | 上游 HuggingFace 数据集 | 类别数 | 样本数 | Top-1 准确率 | Macro F1 | 校准 ECE ↓ | `conf≥0.9` 准(覆盖) | P50 | P95 | 吞吐 | 总耗时 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `vision-food` | [`ethz/food101`](https://huggingface.co/datasets/ethz/food101) (`validation`) | 12 | 120 | **97.5%** | **0.975** | **0.019** | **99.1%** (95.0%) | 262ms | 312ms | 14.57 req/s | 8.2s |
| `vision-pets` | [`timm/oxford-iiit-pet`](https://huggingface.co/datasets/timm/oxford-iiit-pet) (`test`) | 12 | 120 | **95.0%** | **0.950** | **0.025** | **98.2%** (90.0%) | 264ms | 326ms | 14.27 req/s | 8.4s |
| `vision-beans` | [`AI-Lab-Makerere/beans`](https://huggingface.co/datasets/AI-Lab-Makerere/beans) (`test`) | 3 | 128 | 83.6% | 0.834 | 0.078 | **98.0%** (38.3%) | 294ms | 530ms | 11.87 req/s | 10.8s |
| `vision-eurosat` | [`blanchon/EuroSat`](https://huggingface.co/datasets/blanchon/EuroSat) (`test`) | 10 | 120 | 52.5% | 0.469 | 0.345 | 58.9% (46.7%) | **257ms** | 338ms | **14.83 req/s** | **8.1s** |

基于 N×N 混淆矩阵与校准指标的核心发现：

- **清晰的四档视觉难度梯度（97.5% → 95.0% → 83.6% → 52.5%）**：日常消费实拍（食品、宠物）接近天花板且 P50 稳定在 ~260ms；专业农林叶片病害（Beans）与低分辨率 64×64 哨兵二号遥感（EuroSAT）具有极强区分度。
- **典型易混淆对与高置信度门控价值**：
  - **餐饮食品 Food-101**（120 错 3）：仅 `sushi → sashimi`、`tiramisu → ice_cream`、`caesar_salad → club_sandwich` 各错 1 条，9 个菜品召回率 100%。
  - **动物品种 Oxford Pets**（120 错 6）：**6 个犬种及孟加拉/波斯/暹罗猫全部 100% 命中**；全部 6 条误判都集中在三类短毛灰/棕猫之间（`russian_blue → british_shorthair` ×3、`abyssinian → british_shorthair` ×2、`abyssinian → russian_blue` ×1）。
  - **植物病害 Beans**（128 错 21）：健康 vs 患病筛查 F1 达 **0.977（健康叶片 100% 召回）**，主要难点在于区分 `bean_rust`（锈病）与 `angular_leaf_spot`（角斑病，占 19/21 错例）。值得注意的是，按 `conf ≥ 0.9` 做高置信度门控后，准确率从 **83.6% 跃升至 98.0%**（覆盖 38.3% 样本），可直接支撑「高置信自动放行 + 低置信转人工复核」的农业决策流。
  - **卫星遥感 EuroSAT**（120 错 57）：结构化城市/水系地物表现尚可（`residential` F1 0.828、`industrial` 0.818、`river` 0.762），但 64×64 深绿林地 `forest` 容易误判为深色水体 `sea_lake`（×11），`pasture` 与 `permanent_crop` 大量塌缩到 `annual_crop`（各 ×8），同时 **ECE 高达 0.345**，暴露出域外低分遥感场景下的过度自信问题。

```bash
# 通过统一 CLI 复测 4 套视觉决策数据集
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-food --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-pets --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-beans --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-eurosat --concurrency 4

# 从 HuggingFace Parquet 镜像确定性重建全部 4 套数据集（seed=42）
uv run --with pyarrow --with pillow python3 scripts/prepare_hf_vision.py
```

## 🗂️ 数据集档案（内容审核 4 套 + 视觉决策 4 套）

八套评测集在代码中分为**独立档案**（`server/dataset-profiles.mjs`），选择档案即确定领域、模态、标签规范（`taxonomy` / `binary` / `multiclass` + `schema.json`）与允许的 provider/模型：

| 档案 id | 领域 | 名称 | 内容 | 路径 | Provider / 模型限制 | 是否入库 |
| --- | --- | --- | --- | --- | --- | --- |
| `text` | 内容审核 | 文本评测集 | 825 条中文文本（8 类） | `data/eval/samples.jsonl` | 全部 | ✅ |
| `text-image` | 内容审核 | 文本图像评测集 | 120 张聊天/帖子截图（8 类） | `data/images/samples.jsonl` | `dashscope`（`decision-model`）/ `cloudflare`（`clef-omni`） | ✅ |
| `unsafebench` | 内容审核 | UnsafeBench 二分类图像评测集 | 本地抽取的 UnsafeBench 图像，safe/unsafe 金标 | `data/real-images/unsafebench/samples.jsonl` | `dashscope`（`decision-model`）/ `cloudflare`（`clef-omni`） | ❌ 仅本地 |
| `nsfw-image` | 内容审核 | NSFW 实拍图像评测集 | 本地导入的真实 NSFW/正常照片（8 类） | `data/real-images/samples.jsonl` | `dashscope`（`decision-model`）/ `cloudflare`（`clef-omni`） | ❌ 仅本地 |
| `vision-food` | 视觉决策 | 餐饮食品细粒度分类 (Food-101) | 120 张 HF `ethz/food101` 验证集图片（12 类） | `data/vision/food/samples.jsonl` | `dashscope`（`decision-model`）/ `cloudflare`（`clef-omni`） | ✅ |
| `vision-pets` | 视觉决策 | 动物品种视觉分类 (Oxford Pets) | 120 张 HF `timm/oxford-iiit-pet` 测试集图片（12 类） | `data/vision/pets/samples.jsonl` | `dashscope`（`decision-model`）/ `cloudflare`（`clef-omni`） | ✅ |
| `vision-beans` | 视觉决策 | 植物叶片病害诊断 (Beans) | 128 张 HF `AI-Lab-Makerere/beans` 完整测试集（3 类） | `data/vision/beans/samples.jsonl` | `dashscope`（`decision-model`）/ `cloudflare`（`clef-omni`） | ✅ |
| `vision-eurosat` | 视觉决策 | 卫星遥感地物分类 (EuroSAT) | 120 张 HF `blanchon/EuroSat` 哨兵二号测试切片（10 类） | `data/vision/eurosat/samples.jsonl` | `dashscope`（`decision-model`）/ `cloudflare`（`clef-omni`） | ✅ |

- 通过 `DATASET=text|text-image|unsafebench|nsfw-image|vision-food|vision-pets|vision-beans|vision-eurosat` 切换默认数据集；`DATASET_PATH` 仍可指向任意自定义 jsonl（档案 id 为 `custom`）。
- 图像档案只允许支持图像输入的模型（`decision-model` / `clef-omni`）；其他 provider 或纯文本模型（包括即将下线的 `decision-model-preview`）均会直接返回 `400 IMAGE_UNSUPPORTED`。
- Web 控制台的数据集下拉框会自动置灰未就绪档案，并在选择图像档案时自动筛出支持图像的 provider 与模型。

## 🚀 快速开始

要求：**Node.js ≥ 20**（项目在 v24 验证），无需 `npm install`。

```bash
git clone https://github.com/MuShan-bit/decision-moderation-bench.git
cd decision-moderation-bench

cp .env.example .env
# 编辑 .env，按需填写：
#   DASHSCOPE_API_KEY + SYSTEMONE_WORKSPACE_ID   # 百炼 dashscope（decision-model）
#   BAMBOONODE_API_KEY                           # BambooNode / StartLux
#   JEVMODEL_API_KEY                             # Jev 官方网关
#   CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID # Cloudflare Workers AI clef-omni

npm start
# 打开 http://127.0.0.1:8788
```

没有 Key 也能启动：自动使用 `mock` provider，界面显示「模拟模式」。

### 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DASHSCOPE_API_KEY` | 跑 `dashscope` 必填 | 阿里云百炼 API Key（`decision-model` 与 `decision-model-preview` 共用） |
| `SYSTEMONE_WORKSPACE_ID` | 跑 `dashscope` 必填 | 百炼 workspace id，默认域名 `https://{id}.cn-beijing.maas.aliyuncs.com` |
| `SYSTEMONE_REGION` | 否 | 默认 `cn-beijing` |
| `MODERATION_PROVIDER` | 否 | 默认 `dashscope`；可选 `dashscope` / `bamboonode` / `jev` / `cloudflare` / `mock` |
| `MODERATION_MODEL` | 否 | 默认 `decision-model`（正式版，支持文本与图像） |
| `MODERATION_MODELS` | 否 | 默认 `decision-model,decision-model-preview`（逗号分隔；`decision-model-preview` 即将下线） |
| `BAMBOONODE_API_KEY` | 跑 `bamboonode` 必填 | BambooNode 网关 Key |
| `BAMBOONODE_BASE_URL` | 否 | 默认 `https://api.bamboonode.dev/v1` |
| `BAMBOONODE_MODELS` | 否 | 默认 `startlux-decision-27b-autothink`（逗号分隔） |
| `JEVMODEL_API_KEY` | 跑 `jev` 必填 | Jev / TypeSafe 官方网关 Key |
| `JEVMODEL_BASE_URL` | 否 | 默认 `https://api.typesafe.ai/v1` |
| `JEVMODEL_MODELS` | 否 | 默认 `jev-preview,jev-latest` |
| `CLOUDFLARE_API_TOKEN` | 跑 `cloudflare` 必填 | Cloudflare API Token，需 Workers AI - Read/Edit 权限（`CLOUDFLARE_AUTH_TOKEN` 为兼容别名） |
| `CLOUDFLARE_ACCOUNT_ID` | 跑 `cloudflare` 必填 | Cloudflare Account ID（Workers AI 页面获取） |
| `CLOUDFLARE_BASE_URL` | 否 | 默认 `https://api.cloudflare.com/client/v4` |
| `CLOUDFLARE_MODELS` | 否 | 默认 `clef-omni` |
| `PORT` / `HOST` | 否 | 默认 `8788` / `127.0.0.1` |
| `RESULTS_DIR` | 否 | 结果目录，默认 `results/` |
| `DATASET` | 否 | 默认数据集档案：`text`（默认）/ `text-image` / `unsafebench` / `nsfw-image` |
| `DATASET_PATH` | 否 | 自定义数据集 jsonl 路径（优先级高于 `DATASET`） |
| `IMAGES_DIR` | 否 | 图像样本目录；默认取档案的图片目录 |

> ⚠️ `.env` 已被 `.gitignore` 忽略，请勿把 Key 提交到仓库。前端与 API 均不会回显 Key。

## 🧪 数据集

> 仓库包含用于内容安全评测的敏感文本样本；Web 端对敏感样本默认打码，请按研究/评测目的使用。

- [data/eval/samples.jsonl](data/eval/samples.jsonl)：**825 条**文本，违规 525 / 正常 300，平均 54 字，零重复
- [data/images/samples.jsonl](data/images/samples.jsonl)：**120 条**文本图像评测集（8 类 × 15，聊天/帖子截图，`seed=42`）；同目录 `text_baseline.jsonl` 为同批样本文本对照；`scripts/prepare_images.py` 可复现
- `data/real-images/`：**UnsafeBench / NSFW 实拍图像集**，需本地导入后才有；图片与清单均不入库
- 来源：COLD 320、ToxiCN 240、垃圾短信 120、Safety-Prompts 100、NSFW 图片描述 45
- 生成：`python3 scripts/prepare_data.py`（纯标准库，固定 `seed=42`）；原始文件缓存在 `data/raw/`，不入库

## 🖥️ Web 使用

1. **配置跑分**：选择数据集（文本 / 文本图像 / UnsafeBench / NSFW 实拍）、样本数、并发、Provider、Model（Model 随 Provider 与数据集模态级联；`decision-model-preview` 会显示「即将下线」提醒）；
2. **开始跑分**：任务异步执行，进度条实时更新；完成后展示 KPI、延迟直方图、混淆矩阵、分类别 F1、来源细分；
3. **查看历史**：「跑分记录」按 `provider/model` 分组，点「查看」切换到任意一次结果；
4. **模型对比**：勾选 2–6 条记录，自动出现对比表与图表；样本数/并发不同会提示不可直接比较；
5. **样本浏览器**：筛选判错/违规/正常、按类别过滤、搜索原文，敏感文本/图片默认打码；
6. **单条体验**：粘贴文本调用 `/api/moderate` 查看 verdict；
7. **导出**：当前结果可导出 CSV（含逐条预测、延迟、tokens 与原文）。

## ⌨️ CLI 跑分、多格式导出与日期版本发版

全部跑分、导出、静态站点构建与发版能力已统一收敛到 `scripts/cli.mjs`（在 `package.json` 注册为 `dmb` / `decision-moderation-bench`）：

```bash
# 查看全部子命令
node scripts/cli.mjs --help

# 1. 单模型跑分（文本 / 截图图像 / UnsafeBench / 本地 NSFW）
node scripts/cli.mjs bench --provider dashscope --model decision-model --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text-image --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset unsafebench --limit 50 --concurrency 4
node scripts/cli.mjs bench --provider bamboonode --model startlux-decision-27b-autothink --concurrency 4
node scripts/cli.mjs bench --provider jev --model jev-preview --concurrency 4
node scripts/cli.mjs bench --provider cloudflare --model clef-omni --dataset text-image --concurrency 4

# 2. 按预设矩阵一键全方位测评（自动跳过未配置 Key 的 provider 或未导入的本地集）
node scripts/cli.mjs suite --dry-run
node scripts/cli.mjs suite

# 3. 导出单次或对比报告（CSV / Markdown / HTML；网页端同时支持打印导出 PDF）
node scripts/cli.mjs export --input results/latest.json --formats csv,md,html --out exports/
node scripts/cli.mjs export --input results/ --formats md,html,csv --version v2026.12.01 --out exports/

# 4. 本地构建多版本 GitHub Pages 纯静态展示台（输出到 dist/）
node scripts/cli.mjs build-pages --from-results results/ --out dist/

# 5. 本地一键按日期版本（vYYYY.MM.DD）发布 GitHub Release 并自动触发 Pages 更新
node scripts/cli.mjs release --dry-run
node scripts/cli.mjs release
# 或先跑一遍全量套件再发布：
node scripts/cli.mjs release --run-suite
```

- **本地跑分 + 安全发版**：由于 `unsafebench` / `nsfw-image` 涉及本地真实图片，推荐本地用 CLI 跑完后执行 `dmb release`。打包过程会自动裁剪大体积 `raw`、生成脱敏结果包（`benchmark-results-vYYYY.MM.DD.json`、`results-vYYYY.MM.DD.tar.gz`、`report-*.md`、`report-*.html`），**绝不打包或上传 `data/real-images/` 下的任何原图文件**。
- **自动更新 GitHub Pages**：Release 发布后会自动触发 `.github/workflows/pages.yml`，拉取历代 Release 的测评结果包重建静态展示台并部署到 GitHub Pages，支持切换历史日期版本与拖入本地 JSON 对比。
- 单次跑分结果写入 `results/<runId>.json` 并更新 `results/latest.json`（可用 `--out` 指定目录）。

## 🔌 HTTP API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 健康检查、provider/model、Key 配置状态 |
| GET | `/api/config` | providers、provider→models 级联、`deprecatedModels`、`imageModels`、taxonomy、并发选项、数据集档案列表 |
| GET | `/api/dataset?dataset=&offset=&limit=&filter=&category=&q=` | 数据集分页/过滤/搜索（`dataset` 省略用默认档案；图像样本带 `image` 字段） |
| GET | `/api/images/:basename?dataset=` | 图像样本文件（仅白名单扩展名 + basename，防目录穿越） |
| POST | `/api/benchmark` | 创建跑分任务（202 + runId） |
| GET | `/api/benchmark/:runId` | 查询任务进度/状态 |
| GET | `/api/results?page=&pageSize=` | 历史跑分分页摘要列表（按结束时间倒序，默认每页 10 条） |
| GET | `/api/results/latest` | 最新一次完整结果 |
| GET | `/api/results/:runId` | 指定跑分完整结果 |
| DELETE | `/api/results/:runId` | 删除一条跑分；删除 latest 时自动回退 |
| GET | `/api/results/:runId/export.csv` | 导出 CSV |
| POST | `/api/moderate` | 单条文本审核 |

完整字段与错误码见 [docs/CONTRACT.md](docs/CONTRACT.md)。

## 🗂️ 目录结构

```
├── public/                 # 原生 HTML/CSS/JS 控制台
│   ├── index.html
│   ├── app.js
│   └── styles.css
├── server/                 # 零依赖 Node 服务
│   ├── index.mjs           # HTTP 服务 / 路由 / 静态资源
│   ├── benchmark.mjs       # 跑分引擎 / 指标 / 结果持久化
│   ├── dataset.mjs         # 数据集加载
│   ├── dataset-profiles.mjs # 数据集档案：text / text-image / unsafebench / nsfw-image
│   ├── datasets.mjs        # 档案选择、可用性、provider 与模型约束
│   ├── moderation.mjs      # taxonomy / 判定与阈值
│   ├── providers/          # dashscope / bamboonode / jev / cloudflare / mock
│   └── lib/                # env / limiter
├── scripts/
│   ├── prepare_data.py     # 文本数据集构建（Python 标准库）
│   ├── prepare_images.py   # 图像评测集渲染（Python + Pillow，仅数据准备）
│   ├── import_real_images.mjs # 本地真实图像导入（NSFW 等，图片不入库）
│   ├── prepare_unsafebench.py # UnsafeBench parquet -> 二分类本地图像集
│   └── benchmark.mjs       # CLI 跑分器
├── data/
│   ├── eval/               # 825 条文本样本 + stats（入库）
│   ├── images/             # 120 条文本图像评测集 + 文本对照（入库）
│   ├── real-images/        # UnsafeBench / NSFW 实拍图像（本地导入，不入库）
│   └── raw/                # 上游原始数据（不入库）
├── results/                # 跑分结果（*.json 不入库）
├── docs/                   # 契约 + 截图
├── tests/                  # node:test（106 个）
├── README.md               # 英文主文档
├── README.zh-CN.md         # 简体中文文档
├── REPORT.md               # 首次评测完整报告（preview 阶段）
├── LICENSE                 # MIT
└── package.json
```

## ✅ 测试

```bash
npm test          # node --test tests/  → 116 个测试
```

覆盖：taxonomy/解析、env 配置与回退、mock 跑分端到端、指标计算、HTTP 全部端点、Provider/Model 级联、即将下线模型标记与多模态能力声明、百炼 `decision-model` `data-url` 图片编码与 Cloudflare `clef-omni` `base64` 图片透传、图像样本 dataset 校验/读取与 CSV、`/api/images` 路由与 `IMAGE_UNSUPPORTED` 防护、数据集档案选择/可用性/约束、UnsafeBench 二分类请求体/响应/指标、真实图像导入校验、历史结果摘要/分页/删除、静态资源与路径穿越防护。

## 🧠 设计说明

- 所有真实 provider 都实现同一套 `judge(text)` 契约：`POST <endpoint>`，请求体 `{model, state, questions}`，返回结构化 `answers` 与 token 用量；Cloudflare Workers AI 响应包在 `{result,success,errors,messages}` 信封里，由 `server/providers/cloudflare.mjs` 解包并复用同一套解析/阈值逻辑；
- 图像样本在数据集里用可选 `image` 字段（纯文件名）声明；跑分引擎读取图片转成 `{content_type, base64}`，作为 `ctx.images` 传入 provider。百炼 `decision-model` 按 `imageFormat="data-url"` 序列化为 `images:[{"url":"data:<mime>;base64,..."}]`，Cloudflare `clef-omni` 按 `imageFormat="base64"` 序列化为 `images:[{"content_type","base64"}]`，同时把 instructions 切换为图片措辞；
- 图像档案（`text-image` / `unsafebench` / `nsfw-image`）在创建任务前即校验 provider 与模型（仅允许 `decision-model` / `clef-omni`），即将下线的纯文本 `decision-model-preview` 或其他 provider 直接返回 `400 IMAGE_UNSUPPORTED`；
- 单次跑分对每个样本发 **4 个问题**（分类、攻击性、危害性、严重度），再按阈值组合成最终 verdict；`--pure` 可退化为 2 问 argmax 做消融；二分类档案（`unsafebench`）只发 **1 个 `safety` choice 题**（safe/unsafe），避免细分类别干扰；
- 结果以 JSON 落盘，历史记录接口只返回摘要，前端对比视图无需加载逐条样本。

### 已知局限

- 阿里云百炼网关会对极端敏感图片触发前置内容安全拦截（HTTP 400 `DataInspectionFailed`），导致该样本无法进入 `decision-model` 返回结构化 verdict（120 条截图集与 50 条 UnsafeBench 各出现 1 条）；
- 百炼 `decision-model-preview` 即将下线，其 2026-10-30 复测使用并发 16，与其余模型并发 4 不同，吞吐不可直接横比；
- StartLux 的 P50 约 1.7s、P95 约 11.3s（并发 4），明显慢于其他模型，生产使用时需更长超时与重试预算；
- 评测集是公开数据集的标签映射，不是独立人工复核；类别定义与真实业务存在差异；
- Jev 仅跑了 `jev-preview`，`jev-latest` 未跑；`decision-model` 与 `clef-omni` 仅做默认「4 问 + 阈值」评测，未做 `--pure` 消融；
- 120 条入库图像集只覆盖“图内文字”（每类仅 15 条，单类 F1 波动较大）；UnsafeBench 仅抽取 50 张做快速实拍/AI 图验证，且因图片许可限制不入库；
- 图像模式目前仅测单图输入，未覆盖多图、视频、音频输入；
- 当前是单机 Demo 定位，未包含登录、多租户、任务队列与限流等生产化能力。

## 📄 License

- **代码**：MIT，见 [LICENSE](LICENSE)
- **数据集**：COLD、ToxiCN、Safety-Prompts、中文垃圾短信、NSFW 图片描述，版权归各自作者所有；本仓库仅包含按固定规则生成的评测样本，不分发上游原始文件，详见 [data/README.md](data/README.md)
- **模型输出/跑分结果**：仅用于研究与评测展示，不代表模型官方结论

## 🙏 致谢

- [TypeSafe System One](https://typesafe.ai/) · [StartLux DecisionPivot](https://github.com/StartLuxLabs/DecisionPivot) · 阿里云百炼 · BambooNode · Jev · [Cloudflare Workers AI clef-omni](https://developers.cloudflare.com/workers-ai/models/clef-omni/)
- COLD / ToxiCN / Safety-Prompts / 中文垃圾短信 / NSFW / UnsafeBench 数据集作者
- 所有指标与截图均由本项目脚本真实运行生成
