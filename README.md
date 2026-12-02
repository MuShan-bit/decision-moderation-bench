<p align="center">
  <img src="docs/assets/logo.svg" width="96" height="96" alt="Decision Model Benchmark logo">
</p>

<h1 align="center">Decision Model Benchmark (决策模型测试跑分台)</h1>

<p align="center">
  <b>Multi-Model Content Moderation &amp; Vision Decision Benchmark Platform</b><br>
  Schema-Driven Evaluation · Single-Dataset Isolation · N×N Confusion &amp; ECE Calibration · Zero Dependencies
</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-3DA639?logo=opensourceinitiative&logoColor=white"></a>
  <a href="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml"><img alt="tests workflow" src="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml/badge.svg"></a>
  <a href="https://mushan-bit.github.io/decision-moderation-bench/"><img alt="Live Pages Preview" src="https://img.shields.io/badge/Pages-Live%20Preview-2dd4bf?logo=githubpages&logoColor=white"></a>
  <a href="https://github.com/MuShan-bit/decision-moderation-bench/releases"><img alt="Releases" src="https://img.shields.io/badge/Releases-Benchmark%20History-38bdf8?logo=github"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/Node.js-20%2B-339933">
  <img alt="dependencies: 0" src="https://img.shields.io/badge/dependencies-0-brightgreen">
</p>

## 🎯 Purpose

**Decision Model Benchmark (决策模型测试跑分台)** is a zero-dependency, reproducible evaluation platform for **System One / typed-decision models** across both **content moderation** and **multi-domain vision decision tasks**.

- **Unified Protocol Benchmarking**: Evaluates multiple decision-model providers on the exact same datasets, prompts, and schema rules to compare accuracy, Macro/Weighted F1, N×N confusion matrices, Expected Calibration Error (ECE), latency, throughput, and token usage.
- **Schema-Driven Classification**: Supports 8-class moderation (`taxonomy`), `safe`/`unsafe` (`binary`), and arbitrary `multiclass` tasks defined per dataset via `schema.json`.
- **Single-Dataset Isolation**: The Web console and static showcase strictly scope run history, model comparison, charts, confusion matrices, and sample inspection to one selected dataset at a time (never mixing metrics across different datasets).
- **Zero Runtime Dependencies**: Built purely with Node.js built-ins and vanilla HTML/CSS/JS + inline SVG—no `npm install`, no bundler, no CDN, with an offline `mock` provider for instant local demos.

> **📊 Viewing Benchmark Results**: This README intentionally does **not** include static benchmark scores. All official benchmark results, multi-model comparison tables, N×N confusion matrices, calibration metrics, and downloadable reports are published via:
> - **Release History (GitHub Releases)**: [github.com/MuShan-bit/decision-moderation-bench/releases](https://github.com/MuShan-bit/decision-moderation-bench/releases) (dated `vYYYY.MM.DD` releases with Markdown/HTML reports, sanitized JSON bundles, and `.tar.gz` archives)
> - **Live Pages Preview (GitHub Pages)**: [mushan-bit.github.io/decision-moderation-bench/](https://mushan-bit.github.io/decision-moderation-bench/) (interactive charts, historical release switcher, local CLI JSON drag-and-drop comparison, and CSV / Markdown / HTML / PDF export)

## 🤖 Evaluated Models & Supported Providers

| Model | Provider (`--provider`) | Input Modalities | Status / Notes |
| --- | --- | --- | --- |
| `decision-model` | Alibaba Cloud DashScope (`dashscope`) | Text & Image (`data-url`) | Default GA model (recommended) |
| `decision-model-preview` | Alibaba Cloud DashScope (`dashscope`) | Text only | **Deprecated / Sunsetting soon** — migrate to `decision-model` |
| `startlux-decision-27b-autothink` | BambooNode (`bamboonode`) | Text | StartLux DecisionPivot model |
| `jev-preview` / `jev-latest` | Jev / TypeSafe (`jev`) | Text | Official TypeSafe gateway (`jev-preview` evaluated; `jev-latest` supported) |
| `clef-omni` | Cloudflare Workers AI (`cloudflare`) | Text & Image (`base64`) | Multimodal decision model on Workers AI |
| `DMIND/Kairos` | Minara Cloud (`minara` / `kairos`) | Text & Image (`assets`) | Financial & event-driven System 1 decision model (`https://minara.cloud/docs/system-one`) |
| `mock-rule-v1` | Built-in Mock (`mock`) | Text | Offline rule-based simulator (for demo & testing only) |

## 🗂️ Available Datasets & Sources

Each dataset is registered as an explicit profile in `server/dataset-profiles.mjs`, binding its domain, modality, classification schema, and allowed model capabilities:

### Built-In Profiles

| Profile ID | Domain | Mode / Classes | Samples | Path | Committed |
| --- | --- | --- | ---: | --- | --- |
| `text` | Content Moderation | `taxonomy` (8 classes) | 825 | `data/eval/samples.jsonl` | ✅ |
| `text-image` | Content Moderation | `taxonomy` (8 classes, screenshots) | 120 | `data/images/samples.jsonl` | ✅ |
| `unsafebench` | Content Moderation | `binary` (`safe` / `unsafe`) | Local | `data/real-images/unsafebench/samples.jsonl` | ❌ Local only |
| `nsfw-image` | Content Moderation | `taxonomy` (8 classes, real photos) | Local | `data/real-images/samples.jsonl` | ❌ Local only |
| `vision-food` | Vision Decision | `multiclass` (12 food classes) | 120 | `data/vision/food/samples.jsonl` | ✅ |
| `vision-pets` | Vision Decision | `multiclass` (12 cat/dog breeds) | 120 | `data/vision/pets/samples.jsonl` | ✅ |
| `vision-beans` | Vision Decision | `multiclass` (3 leaf disease classes) | 128 | `data/vision/beans/samples.jsonl` | ✅ |
| `vision-eurosat` | Vision Decision | `multiclass` (10 satellite land-use classes) | 120 | `data/vision/eurosat/samples.jsonl` | ✅ |
| `finance-sentiment` | Financial Decision | `multiclass` (3 market directions: bullish/bearish/neutral) | 180 | `data/finance/sentiment/samples.jsonl` | ✅ |
| `finance-phrasebank` | Financial Decision | `multiclass` (3 corporate sentiment classes) | 180 | `data/finance/phrasebank/samples.jsonl` | ✅ |
| `finance-events` | Financial Decision | `multiclass` (10 market event routing classes) | 149 | `data/finance/events/samples.jsonl` | ✅ |

> Also includes `data/images/text_baseline.jsonl` (120-sample matched text baseline for `text-image`) and supports custom JSONL datasets via `DATASET_PATH` or `--dataset <path>`.

### Upstream Dataset Sources

| Dataset Group | Upstream Sources | Reference Docs |
| --- | --- | --- |
| Chinese Text & Screenshot Moderation (`text`, `text-image`) | **COLD**, **ToxiCN**, **Chinese SMS Spam**, **Safety-Prompts**, **NSFW Image Captions** (stratified sampling, `seed=42`) | [data/README.md](data/README.md) · [data/images/README.md](data/images/README.md) |
| Real-Image Binary Moderation (`unsafebench`) | [**UnsafeBench**](https://arxiv.org/abs/2405.03486) (local parquet extraction under upstream DUA; raw images never committed or uploaded) | [scripts/prepare_unsafebench.py](scripts/prepare_unsafebench.py) |
| Real NSFW Photos (`nsfw-image`) | User-supplied local images & CSV/JSONL labels (strictly gitignored; never committed or uploaded) | [scripts/import_real_images.mjs](scripts/import_real_images.mjs) |
| Food Classification (`vision-food`) | HuggingFace [`ethz/food101`](https://huggingface.co/datasets/ethz/food101) (`validation` split, 12 classes × 10, `seed=42`) | [data/vision/README.md](data/vision/README.md) |
| Pet Breed Classification (`vision-pets`) | HuggingFace [`timm/oxford-iiit-pet`](https://huggingface.co/datasets/timm/oxford-iiit-pet) (`test` split, 12 breeds × 10, `seed=42`) | [data/vision/README.md](data/vision/README.md) |
| Plant Leaf Pathology (`vision-beans`) | HuggingFace [`AI-Lab-Makerere/beans`](https://huggingface.co/datasets/AI-Lab-Makerere/beans) (full official `test` split, 128 images) | [data/vision/README.md](data/vision/README.md) |
| Satellite Remote Sensing (`vision-eurosat`) | HuggingFace [`blanchon/EuroSat`](https://huggingface.co/datasets/blanchon/EuroSat) (`test` split, 10 classes × 12, `seed=42`) | [data/vision/README.md](data/vision/README.md) |
| Market Direction (`finance-sentiment`) | HuggingFace [`zeroshot/twitter-financial-news-sentiment`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-sentiment) (`validation`, MIT, 3 × 60, `seed=42`) | [data/finance/README.md](data/finance/README.md) |
| Corporate Financial Sentiment (`finance-phrasebank`) | HuggingFace [`FinanceInc/auditor_sentiment`](https://huggingface.co/datasets/FinanceInc/auditor_sentiment) (`test`, Financial PhraseBank, 3 × 60, `seed=42`) | [data/finance/README.md](data/finance/README.md) |
| Financial Event Routing (`finance-events`) | HuggingFace [`zeroshot/twitter-financial-news-topic`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-topic) (`validation`, MIT, 10 classes, `seed=42`) | [data/finance/README.md](data/finance/README.md) |

## 🚀 Usage

Requires **Node.js ≥ 20** (zero `npm install` needed).

### 1. Start the Local Web Console

```bash
git clone https://github.com/MuShan-bit/decision-moderation-bench.git
cd decision-moderation-bench

cp .env.example .env
# Fill in API credentials for the providers you want to benchmark (or leave empty to run offline mock)

npm start
# Open http://127.0.0.1:8788
```

### 2. Environment Variables (`.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `DASHSCOPE_API_KEY` | For `dashscope` | Alibaba Cloud DashScope API key (`decision-model` & `decision-model-preview`) |
| `SYSTEMONE_WORKSPACE_ID` | For `dashscope` | DashScope workspace ID (`https://{id}.cn-beijing.maas.aliyuncs.com`) |
| `BAMBOONODE_API_KEY` | For `bamboonode` | BambooNode gateway API key |
| `JEVMODEL_API_KEY` | For `jev` | Jev / TypeSafe official gateway API key |
| `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` | For `cloudflare` | Cloudflare Workers AI credentials (`clef-omni`) |
| `MINARA_API_KEY` (or `KAIROS_API_KEY`) | For `minara` | Minara Cloud API key (`DMIND/Kairos`, `MINARA_BASE_URL` defaults to `https://minara.cloud/v1`) |
| `MODERATION_PROVIDER` / `MODERATION_MODEL` | No | Defaults: `dashscope` / `decision-model` |
| `DATASET` / `DATASET_PATH` | No | Default profile ID (e.g. `text`, `vision-food`) or custom JSONL path |
| `PORT` / `HOST` / `RESULTS_DIR` | No | Defaults: `8788` / `127.0.0.1` / `results/` |

> ⚠️ `.env` is gitignored. Never commit API keys.

### 3. Unified CLI (`dmb` / `scripts/cli.mjs`)

```bash
# List all commands
node scripts/cli.mjs --help

# Run a single model on any dataset profile
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text-image --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-food --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-pets --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-beans --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-eurosat --concurrency 4

# Run the full preset benchmark suite across configured providers & available datasets
node scripts/cli.mjs suite --dry-run
node scripts/cli.mjs suite

# Export reports (CSV / Markdown / HTML; Web UI also prints vector PDF)
node scripts/cli.mjs export --input results/latest.json --formats csv,md,html --out exports/
node scripts/cli.mjs export --input results/ --formats md,html,csv --out exports/

# Build the static multi-version GitHub Pages showcase locally (dist/)
node scripts/cli.mjs build-pages --from-results results/ --out dist/

# Publish a dated GitHub Release (vYYYY.MM.DD) with sanitized result bundles & trigger Pages rebuild
node scripts/cli.mjs release --dry-run
node scripts/cli.mjs release
```

### 4. Local Dataset Preparation & Tests

```bash
# Rebuild text / screenshot / HF vision datasets deterministically (seed=42)
python3 scripts/prepare_data.py
python3 scripts/prepare_images.py
uv run --with pyarrow --with pillow python3 scripts/prepare_hf_vision.py

# Prepare local-only UnsafeBench or custom NSFW sets (never committed or uploaded)
python3 scripts/prepare_unsafebench.py --parquet data/raw/unsafebench/data/test-00000-of-00001.parquet --limit 50
node scripts/import_real_images.mjs --src /path/to/images --labels /path/to/labels.csv

# Run unit & integration tests
npm test
```

> Full HTTP API and schema contract: [docs/CONTRACT.md](docs/CONTRACT.md).

## 📄 License

- **Code**: MIT License — see [LICENSE](LICENSE).
- **Datasets**: Upstream datasets (**COLD**, **ToxiCN**, **Safety-Prompts**, **Chinese SMS Spam**, **NSFW Image Captions**, **UnsafeBench**, **Food-101**, **Oxford-IIIT Pet**, **Makerere Beans**, **EuroSAT**) remain the property of their respective authors and are governed by their original licenses / DUAs. Local real-image moderation sets (`data/real-images/`) are strictly excluded from version control, releases, and GitHub Pages.
- **Disclaimer**: Benchmark scripts and published releases are for research and evaluation reference only and do not represent official vendor benchmarks.

## 🙏 Acknowledgements

- **Protocols & Model Providers**: [TypeSafe System One](https://typesafe.ai/) · [StartLux DecisionPivot](https://github.com/StartLuxLabs/DecisionPivot) · Alibaba Cloud Model Studio (DashScope) · BambooNode · Jev · [Cloudflare Workers AI (`clef-omni`)](https://developers.cloudflare.com/workers-ai/models/clef-omni/) · [DMind Kairos & Minara Cloud](https://minara.cloud/docs/system-one)
- **Content Moderation Datasets**: Authors of COLD, ToxiCN, Safety-Prompts, Chinese SMS Spam, NSFW Image Captions, and [UnsafeBench](https://arxiv.org/abs/2405.03486)
- **Vision Decision Datasets (HuggingFace)**: Authors & maintainers of [`ethz/food101`](https://huggingface.co/datasets/ethz/food101), [`timm/oxford-iiit-pet`](https://huggingface.co/datasets/timm/oxford-iiit-pet), [`AI-Lab-Makerere/beans`](https://huggingface.co/datasets/AI-Lab-Makerere/beans), and [`blanchon/EuroSat`](https://huggingface.co/datasets/blanchon/EuroSat)
- **Financial Decision Datasets (HuggingFace)**: Authors & maintainers of [`zeroshot/twitter-financial-news-sentiment`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-sentiment), [`zeroshot/twitter-financial-news-topic`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-topic), and [`FinanceInc/auditor_sentiment`](https://huggingface.co/datasets/FinanceInc/auditor_sentiment) (Financial PhraseBank)
