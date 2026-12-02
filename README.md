<p align="center">
  <img src="docs/assets/logo.svg" width="96" height="96" alt="Decision Model Benchmark logo">
</p>

<h1 align="center">Decision Model Benchmark (决策模型测试跑分台)</h1>

<p align="center">
  <b>Multi-Model Content Moderation &amp; Vision Decision Benchmark</b><br>
  Schema-Driven Evaluation · Single-Dataset Isolation · N×N Confusion &amp; ECE Calibration · Zero Dependencies
</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-3DA639?logo=opensourceinitiative&logoColor=white"></a>
  <a href="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml"><img alt="tests workflow" src="https://github.com/MuShan-bit/decision-moderation-bench/actions/workflows/test.yml/badge.svg"></a>
  <a href="https://mushan-bit.github.io/decision-moderation-bench/"><img alt="GitHub Pages Showcase" src="https://img.shields.io/badge/Pages-Live%20Showcase-2dd4bf?logo=githubpages&logoColor=white"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/Node.js-20%2B-339933">
  <img alt="dependencies: 0" src="https://img.shields.io/badge/dependencies-0-brightgreen">
  <img alt="tests: 121 passed" src="https://img.shields.io/badge/tests-121%20passed-brightgreen">
  <img alt="providers: dashscope / bamboonode / jev / cloudflare / mock" src="https://img.shields.io/badge/providers-dashscope%20%7C%20bamboonode%20%7C%20jev%20%7C%20cloudflare%20%7C%20mock-5eead4">
  <a href="https://github.com/MuShan-bit/decision-moderation-bench"><img alt="GitHub" src="https://img.shields.io/badge/GitHub-decision--moderation--bench-181717?logo=github"></a>
</p>

> **⚠️ Alibaba Cloud DashScope Deprecation Notice**: `decision-model-preview` (text-only) is **sunsetting soon** and is marked as deprecated across the API, CLI, and Web UI. The default DashScope model is now the GA release **`decision-model`**, which supports both **text and image** inputs using the same DashScope API key and Workspace ID. `decision-model-preview` remains available for backwards compatibility and historical comparison.

A runnable **multi-model decision benchmark platform** covering both **Text & Image Content Moderation** (825 Chinese text samples, 120 rendered screenshots, local UnsafeBench / NSFW profiles) and **Multi-Domain Vision Decision Suites** (**488 HuggingFace open-source images** across 4 orthogonal domains: Food-101 fine-grained dining, Oxford-IIIT Pet animal breeds, Makerere Beans plant pathology, and EuroSAT Sentinel-2 remote sensing). Each dataset configures its own classification taxonomy via `schema.json`, evaluated with Top-1 accuracy, Macro/Weighted F1, N×N confusion matrices, and Expected Calibration Error (ECE).

Evaluates real TypeSafe **System One / typed-decision** models—Alibaba Cloud DashScope GA `decision-model` & `decision-model-preview` *(deprecated)*, BambooNode `startlux-decision-27b-autothink`, Jev `jev-preview`, and Cloudflare Workers AI `clef-omni`—on the exact same datasets and decision logic to compare **accuracy, F1, latency, and throughput**. Both DashScope `decision-model` and Cloudflare `clef-omni` support **text and image** inputs. Zero npm runtime dependencies; includes an offline `mock` provider for instant demoing.

> See **[REPORT.md](REPORT.md)** (Chinese) for the original methodology, ablations, and error analysis, and **[docs/CONTRACT.md](docs/CONTRACT.md)** (Chinese) for the full HTTP API and data schema contract.

## ✨ Features

- **Multi-Provider, Single Protocol**: `dashscope` (Alibaba Cloud Model Studio GA `decision-model` + deprecated `decision-model-preview`), `bamboonode` (StartLux), `jev` (Jev / TypeSafe official gateway), `cloudflare` (Cloudflare Workers AI `clef-omni`), and `mock` (offline rule-based simulator)
- **Deprecation Indicators**: `decision-model-preview` is marked as sunsetting soon in `/api/config` (`deprecatedModels`), CLI warnings, the Web model selector, run history, and model comparison tables, with migration guidance to `decision-model`
- **Schema-Driven Multi-Domain Evaluation**: Beyond 8-class moderation (`taxonomy`) and `safe`/`unsafe` (`binary`), datasets can declare arbitrary `multiclass` taxonomies via per-dataset `schema.json` (custom choice prompts, label definitions, colors), automatically computing Top-1 accuracy, Macro/Weighted F1, N×N confusion matrix heatmaps + Top Confusions, and Expected Calibration Error (**ECE**) + high-confidence accuracy/coverage
- **Dedicated Dataset Profiles (8 Built-In)**: 4 moderation profiles (`text`, `text-image`, `unsafebench`, `nsfw-image`) + 4 HuggingFace open-source vision decision profiles (`vision-food`, `vision-pets`, `vision-beans`, `vision-eurosat`), enforced consistently across CLI, HTTP API, and Web UI
- **Multimodal Image Moderation**: Head-to-head image benchmarking between DashScope `decision-model` (`data-url` image encoding) and Cloudflare `clef-omni` (`base64` image encoding), with **120 rendered screenshots** (8 classes × 15) + matched text baseline, UnsafeBench binary evaluation, and local NSFW import (`data/real-images/`, gitignored). Same-origin `GET /api/images/<basename>?dataset=` serves images with blur-by-default masking for sensitive samples
- **Cascading Provider → Model Selection**: The UI dynamically filters models by provider and dataset modality; the backend rejects cross-provider combinations with `400 MODEL_NOT_ALLOWED` and text-only models (such as `decision-model-preview`) on image datasets with `400 IMAGE_UNSUPPORTED`
- **Reproducible Evaluation Sets**: 5 public Chinese datasets, fixed `seed=42`, gold labels derived deterministically from upstream labels (see [data/README.md](data/README.md))
- **Grouped Run History with Pagination & Deletion**: Every run saves independently to `results/<runId>.json` (6 per page); deleting the latest run automatically falls back `latest.json` to the previous run
- **Side-by-Side Same-Dataset Comparison**: Strictly scoped to the active dataset (no cross-dataset mixing)—select 2–6 runs in the same dataset to compare quality metrics, ECE, P50/P95 latency, throughput, and per-category F1; switching datasets automatically refreshes all charts, confusion matrices, and sample views
- **Full Built-In Visualizations**: KPI cards, latency histogram, 2×2 confusion matrix, per-category F1 bar chart, per-source breakdown, searchable sample explorer, and single-text moderation tester
- **GitHub Pages Live Showcase & Historical Versions**: Automatically publishes a zero-backend static showcase ([Live Demo](https://mushan-bit.github.io/decision-moderation-bench/)) for every dated release (`vYYYY.MM.DD`), supporting version switching, dataset filtering, drag-and-drop **local CLI JSON import** for side-by-side comparison, and **CSV / Markdown / HTML / PDF** report exports
- **Unified CLI & One-Click Dated Releases**: Run single models (`dmb bench`), full preset suites (`dmb suite`), report exports (`dmb export`), static site builds (`dmb build-pages`), and dated GitHub Releases (`dmb release`) that attach sanitized result archives while strictly omitting local real NSFW/UnsafeBench photos
- **Zero Dependencies**: Backend uses only Node.js built-ins (`node:http`, `node:fs`, global `fetch`); frontend is vanilla HTML/CSS/JS with inline SVG charts—no CDN, no bundler, no `npm install`
- **Offline Ready**: Automatically falls back to `mock` when no API key is configured, clearly badged as simulated so demo runs are never confused with real benchmarks

## 🖼️ Screenshots

### Benchmark Overview

![Benchmark Overview](docs/assets/overview.png)

### Run Controls

![Run Controls](docs/assets/run-controls.png)

### Run History (Grouped by Model, Paginated, Deletable)

![Run History](docs/assets/history.png)

### Model Comparison

Automatically generated when 2–6 runs are selected; highlights best values with ★ alongside quality, latency/throughput, and per-category breakdowns.

![Model Comparison](docs/assets/compare.png)

### Metric Charts

![Latency Distribution & Confusion Matrix](docs/assets/latency-confusion.png)

![Per-Category F1](docs/assets/category-f1.png)

![Per-Source Breakdown](docs/assets/source-table.png)

### Sample Explorer

Filter by wrong/violation/safe, category, or keyword; sensitive text and images are blurred by default.

![Sample Explorer](docs/assets/samples.png)

### Single-Item Tester

Paste arbitrary text to call `/api/moderate` and inspect the structured verdict, category, severity, confidence, and raw response.

![Single-Item Tester](docs/assets/moderate.png)

> Full-page screenshot: [docs/assets/dashboard.png](docs/assets/dashboard.png)

## 📊 Benchmark Results & Dated Releases

To keep this README up to date without stale hardcoded tables, **all benchmark results, per-dataset comparisons, confusion matrices, ECE calibration metrics, and downloadable artifacts are published per dated release (`vYYYY.MM.DD`)**:

- **GitHub Releases (Tables, Reports & Archives)**: [github.com/MuShan-bit/decision-moderation-bench/releases](https://github.com/MuShan-bit/decision-moderation-bench/releases) — every dated release attaches the full Markdown summary (`report-v*.md`), self-contained HTML report (`report-v*.html`), sanitized JSON bundle (`benchmark-results-v*.json`), and `.tar.gz` result archive.
- **GitHub Pages Live Showcase (Interactive Visualization)**: [mushan-bit.github.io/decision-moderation-bench/](https://mushan-bit.github.io/decision-moderation-bench/) — switch between historical dated releases, inspect single-dataset leaderboards & N×N confusion matrices without cross-dataset mixing, drag-and-drop local CLI JSON runs for side-by-side comparison, and export CSV / Markdown / HTML / PDF reports.

> See [REPORT.md](REPORT.md) for the original evaluation methodology and ablations, [data/README.md](data/README.md) for moderation dataset statistics, and [data/vision/README.md](data/vision/README.md) for the 4 HuggingFace vision decision suites.

### Reproducing Local & Multimodal Suites

1. **Screenshot & Vision Decision Suites (committed in repo)**:

   ```bash
   # Text / screenshot moderation
   node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text --concurrency 4
   node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text-image --concurrency 4

   # 4 HuggingFace vision decision suites (Food-101, Oxford Pets, Beans, EuroSAT)
   node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-food --concurrency 4
   node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-pets --concurrency 4
   node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-beans --concurrency 4
   node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-eurosat --concurrency 4

   # Rebuild all 4 HF vision suites deterministically from Parquet mirrors (seed=42)
   uv run --with pyarrow --with pillow python3 scripts/prepare_hf_vision.py
   ```

2. **UnsafeBench (`safe` / `unsafe` binary, local only)**: Download the parquet file to `data/raw/unsafebench/` (subject to UnsafeBench DUA; never committed):

   ```bash
   python3 scripts/prepare_unsafebench.py \
     --parquet data/raw/unsafebench/data/test-00000-of-00001.parquet \
     --limit 50

   node scripts/cli.mjs bench --provider dashscope --model decision-model \
     --dataset unsafebench --limit 50 --concurrency 4
   ```

3. **Custom Real NSFW / Unsafe Photos (8-class taxonomy, local only)**: Import locally into `data/real-images/` (gitignored) via `scripts/import_real_images.mjs`:

   ```csv
   file,violation,category,sensitive,source_detail
   0001.jpg,1,sexual,1,Custom NSFW / explicit
   0002.jpg,0,safe,0,Custom NSFW / safe
   ```

   ```bash
   node scripts/import_real_images.mjs \
     --src /path/to/nsfw-eval/images --labels /path/to/nsfw-eval/labels.csv

   node scripts/cli.mjs bench --provider dashscope --model decision-model \
     --dataset nsfw-image --concurrency 2
   ```

## 🗂️ Dataset Profiles

Datasets are modeled as explicit profiles in `server/dataset-profiles.mjs` that bind domain, modality, label schema (`taxonomy` / `binary` / `multiclass` via `schema.json`), and allowed providers/models:

| Profile ID | Domain | Name | Contents | Path | Allowed Providers / Models | Committed |
| --- | --- | --- | --- | --- | --- | --- |
| `text` | Moderation | Text Eval Set | 825 Chinese text samples (8-class taxonomy) | `data/eval/samples.jsonl` | All | ✅ |
| `text-image` | Moderation | Text-Image Eval Set | 120 chat/post screenshots (8-class taxonomy) | `data/images/samples.jsonl` | `dashscope` (`decision-model`) / `cloudflare` (`clef-omni`) | ✅ |
| `unsafebench` | Moderation | UnsafeBench Binary Images | Locally extracted UnsafeBench images (`safe`/`unsafe`) | `data/real-images/unsafebench/samples.jsonl` | `dashscope` (`decision-model`) / `cloudflare` (`clef-omni`) | ❌ Local only |
| `nsfw-image` | Moderation | Real NSFW Image Set | Locally imported real photos (8-class taxonomy) | `data/real-images/samples.jsonl` | `dashscope` (`decision-model`) / `cloudflare` (`clef-omni`) | ❌ Local only |
| `vision-food` | Vision | Food-101 Dining (12 classes) | 120 HF `ethz/food101` validation photos | `data/vision/food/samples.jsonl` | `dashscope` (`decision-model`) / `cloudflare` (`clef-omni`) | ✅ |
| `vision-pets` | Vision | Oxford Pets Breeds (12 classes) | 120 HF `timm/oxford-iiit-pet` test photos | `data/vision/pets/samples.jsonl` | `dashscope` (`decision-model`) / `cloudflare` (`clef-omni`) | ✅ |
| `vision-beans` | Vision | Beans Leaf Disease (3 classes) | 128 HF `AI-Lab-Makerere/beans` full test split | `data/vision/beans/samples.jsonl` | `dashscope` (`decision-model`) / `cloudflare` (`clef-omni`) | ✅ |
| `vision-eurosat` | Vision | EuroSAT Satellite (10 classes) | 120 HF `blanchon/EuroSat` Sentinel-2 test tiles | `data/vision/eurosat/samples.jsonl` | `dashscope` (`decision-model`) / `cloudflare` (`clef-omni`) | ✅ |

- Set `DATASET=text|text-image|unsafebench|nsfw-image|vision-food|vision-pets|vision-beans|vision-eurosat` to choose the default server profile, or `DATASET_PATH` to point at any custom JSONL file (`custom`).
- Image profiles only accept image-capable models (`decision-model` and `clef-omni`); other providers or text-only models (including deprecated `decision-model-preview`) return `400 IMAGE_UNSUPPORTED`.

## 🚀 Quick Start

Requires **Node.js ≥ 20** (verified on v24). No `npm install` needed.

```bash
git clone https://github.com/MuShan-bit/decision-moderation-bench.git
cd decision-moderation-bench

cp .env.example .env
# Edit .env and fill in the provider credentials you want to test:
#   DASHSCOPE_API_KEY + SYSTEMONE_WORKSPACE_ID   # Alibaba Cloud DashScope (decision-model)
#   BAMBOONODE_API_KEY                           # BambooNode / StartLux
#   JEVMODEL_API_KEY                             # Jev / TypeSafe official gateway
#   CLOUDFLARE_API_TOKEN + CLOUDFLARE_ACCOUNT_ID # Cloudflare Workers AI (clef-omni)

npm start
# Open http://127.0.0.1:8788
```

You can also start with no API keys at all—the server automatically falls back to the offline `mock` provider.

### Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `DASHSCOPE_API_KEY` | For `dashscope` | Alibaba Cloud Model Studio (DashScope) API key (shared by `decision-model` & `decision-model-preview`) |
| `SYSTEMONE_WORKSPACE_ID` | For `dashscope` | DashScope workspace ID (`https://{id}.cn-beijing.maas.aliyuncs.com`) |
| `SYSTEMONE_REGION` | No | Default `cn-beijing` |
| `MODERATION_PROVIDER` | No | Default `dashscope` (`dashscope` / `bamboonode` / `jev` / `cloudflare` / `mock`) |
| `MODERATION_MODEL` | No | Default `decision-model` (GA, supports text & images) |
| `MODERATION_MODELS` | No | Default `decision-model,decision-model-preview` (comma-separated; `decision-model-preview` is sunsetting soon) |
| `BAMBOONODE_API_KEY` | For `bamboonode` | BambooNode gateway API key |
| `BAMBOONODE_BASE_URL` | No | Default `https://api.bamboonode.dev/v1` |
| `BAMBOONODE_MODELS` | No | Default `startlux-decision-27b-autothink` |
| `JEVMODEL_API_KEY` | For `jev` | Jev / TypeSafe official gateway API key |
| `JEVMODEL_BASE_URL` | No | Default `https://api.typesafe.ai/v1` |
| `JEVMODEL_MODELS` | No | Default `jev-preview,jev-latest` |
| `CLOUDFLARE_API_TOKEN` | For `cloudflare` | Cloudflare API token with Workers AI Read/Edit permissions (`CLOUDFLARE_AUTH_TOKEN` alias supported) |
| `CLOUDFLARE_ACCOUNT_ID` | For `cloudflare` | Cloudflare Account ID |
| `CLOUDFLARE_BASE_URL` | No | Default `https://api.cloudflare.com/client/v4` |
| `CLOUDFLARE_MODELS` | No | Default `clef-omni` |
| `PORT` / `HOST` | No | Default `8788` / `127.0.0.1` |
| `RESULTS_DIR` | No | Output directory for run JSONs, default `results/` |
| `DATASET` | No | Default dataset profile: `text` / `text-image` / `unsafebench` / `nsfw-image` |
| `DATASET_PATH` | No | Custom JSONL dataset path (takes precedence over `DATASET`) |
| `IMAGES_DIR` | No | Image directory override (defaults to the profile's image folder) |

> ⚠️ `.env` is listed in `.gitignore`. Never commit API keys; neither the API nor the Web UI exposes secret values.

## 🧪 Datasets

> This repository contains sensitive Chinese text samples strictly for content-safety research and benchmarking. Sensitive samples are masked by default in the Web UI.

- [data/eval/samples.jsonl](data/eval/samples.jsonl): **825** text samples (525 violation / 300 safe, avg 54 chars, 0 duplicates) sourced from COLD (320), ToxiCN (240), Chinese SMS Spam (120), Safety-Prompts (100), and NSFW Image Captions (45)
- [data/images/samples.jsonl](data/images/samples.jsonl): **120** rendered screenshot images (8 classes × 15, `seed=42`) + `text_baseline.jsonl` for matched text comparison; reproducible via `scripts/prepare_images.py` (Pillow required for generation only, zero runtime deps)
- `data/real-images/`: Local real-image sets (`unsafebench` / `nsfw-image`), excluded from git
- Rebuild text dataset with `python3 scripts/prepare_data.py` (Python stdlib only, `seed=42`; raw upstream files go in gitignored `data/raw/`, see [data/README.md](data/README.md))

## ⌨️ CLI Runner & Dated Releases

All benchmarking, report export, static showcase building, and GitHub Release publishing are unified under `scripts/cli.mjs` (registered as `dmb` / `decision-moderation-bench` in `package.json`):

```bash
# View all CLI commands
node scripts/cli.mjs --help

# 1. Single-model benchmark (text / screenshot images / UnsafeBench / local NSFW)
node scripts/cli.mjs bench --provider dashscope --model decision-model --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset text-image --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset unsafebench --limit 50 --concurrency 4
node scripts/cli.mjs bench --provider bamboonode --model startlux-decision-27b-autothink --concurrency 4
node scripts/cli.mjs bench --provider jev --model jev-preview --concurrency 4
node scripts/cli.mjs bench --provider cloudflare --model clef-omni --dataset text-image --concurrency 4

# 2. Run the full preset evaluation suite across all configured providers & available datasets
node scripts/cli.mjs suite --dry-run
node scripts/cli.mjs suite

# 3. Export single run or comparison reports (CSV / Markdown / HTML; Web UI also exports PDF)
node scripts/cli.mjs export --input results/latest.json --formats csv,md,html --out exports/
node scripts/cli.mjs export --input results/ --formats md,html,csv --version v2026.12.01 --out exports/

# 4. Build the static GitHub Pages showcase locally (dist/)
node scripts/cli.mjs build-pages --from-results results/ --out dist/

# 5. Publish a dated GitHub Release (vYYYY.MM.DD) with sanitized result bundles & trigger Pages update
node scripts/cli.mjs release --dry-run
node scripts/cli.mjs release
# Or run the full suite first and then publish:
node scripts/cli.mjs release --run-suite
```

- **Local-First Release Flow**: Because local `unsafebench` and `nsfw-image` sets stay strictly local, run `suite` / `bench` locally and publish with `dmb release`. The packager strips bulky `raw` strings, attaches sanitized JSON bundles, `results-vYYYY.MM.DD.tar.gz`, Markdown & HTML reports, and **never packages raw real-image files** from `data/real-images/`.
- **Automatic GitHub Pages Refresh**: Publishing a GitHub Release automatically triggers `.github/workflows/pages.yml`, which fetches all published `benchmark-results-*.json` release bundles, rebuilds the multi-version static showcase (with historical date version switcher + local JSON drag-and-drop import), and deploys to GitHub Pages.
- Results from single runs are written atomically to `results/<runId>.json` and `results/latest.json` (`--out` overrides the output directory).

## 🔌 HTTP API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health status, active provider/model, credential flags |
| `GET` | `/api/config` | Providers, `providerModels`, `deprecatedModels`, `imageModels`, taxonomy, concurrency options, dataset profiles |
| `GET` | `/api/dataset?dataset=&offset=&limit=&filter=&category=&q=` | Paginated/filtered dataset browser (`image` field included for image datasets) |
| `GET` | `/api/images/:basename?dataset=` | Serves dataset image files (extension whitelist + basename only, path-traversal safe) |
| `POST` | `/api/benchmark` | Starts an async benchmark job (`202` + `runId`) |
| `GET` | `/api/benchmark/:runId` | Polls job progress and status |
| `GET` | `/api/results?page=&pageSize=` | Paginated run history summaries (newest first) |
| `GET` | `/api/results/latest` | Full JSON of the latest benchmark run |
| `GET` | `/api/results/:runId` | Full JSON of a specific benchmark run |
| `DELETE` | `/api/results/:runId` | Deletes a run and updates `latest.json` if needed |
| `GET` | `/api/results/:runId/export.csv` | Downloads per-sample CSV |
| `POST` | `/api/moderate` | Moderates a single text input |

Full schemas and error codes are documented in [docs/CONTRACT.md](docs/CONTRACT.md).

## 🗂️ Project Structure

```
├── public/                    # Zero-dependency HTML/CSS/JS Web console
│   ├── index.html
│   ├── app.js
│   └── styles.css
├── server/                    # Zero-dependency Node.js server
│   ├── index.mjs              # HTTP server, API routes & static assets
│   ├── benchmark.mjs          # Runner engine, metrics & atomic persistence
│   ├── dataset.mjs            # Dataset loader & validator
│   ├── dataset-profiles.mjs   # Built-in dataset profiles (text / text-image / unsafebench / nsfw-image)
│   ├── datasets.mjs           # Profile selection, availability & provider/model guards
│   ├── moderation.mjs         # 8-class taxonomy & verdict normalization
│   ├── providers/             # dashscope / bamboonode / jev / cloudflare / mock
│   └── lib/                   # .env loader & concurrency limiter
├── scripts/
│   ├── prepare_data.py        # Text dataset builder (Python stdlib)
│   ├── prepare_images.py      # Screenshot image renderer (Python + Pillow)
│   ├── import_real_images.mjs # Local real-image importer (gitignored output)
│   ├── prepare_unsafebench.py # UnsafeBench parquet -> local binary image set
│   └── benchmark.mjs          # CLI benchmark runner
├── data/
│   ├── eval/                  # 825 Chinese text samples + stats (committed)
│   ├── images/                # 120 screenshots + text baseline (committed)
│   ├── real-images/           # Local UnsafeBench / NSFW images (gitignored)
│   └── raw/                   # Raw upstream downloads (gitignored)
├── results/                   # Saved run JSONs (gitignored)
├── docs/                      # Contract spec & UI screenshots
├── tests/                     # node:test suite (106 tests)
├── README.md                  # English documentation (default)
├── README.zh-CN.md            # Simplified Chinese documentation
├── REPORT.md                  # Initial benchmark report (Chinese)
├── LICENSE                    # MIT
└── package.json
```

## ✅ Tests

```bash
npm test          # node --test tests/  → 116 tests
```

Covers: taxonomy & verdict parsing, `.env` loading & fallback, end-to-end `mock` benchmark, metric computation, all HTTP endpoints, provider/model cascading, deprecation metadata (`decision-model-preview`) & multimodal capabilities (`decision-model` vs `clef-omni`), DashScope `data-url` & Cloudflare `base64` image payloads, image sample validation/reading/CSV export, `/api/images` security & `IMAGE_UNSUPPORTED` guards, dataset profiles, UnsafeBench binary payloads/metrics, real-image import validation, history pagination/deletion, and static path-traversal protection.

## 🧠 Design Notes

- All real providers share a unified `judge(text, ctx)` contract backed by `POST <endpoint>` with `{model, state, questions}` and structured probability `answers` + token usage. Cloudflare Workers AI wraps responses in `{result, success, errors, messages}`, unwrapped in `server/providers/cloudflare.mjs`.
- Image samples declare a basename `image` field. The benchmark engine loads bytes as `{content_type, base64}`; DashScope `decision-model` serializes them as `images: [{"url": "data:<mime>;base64,..."}]` (`imageFormat="data-url"`), whereas Cloudflare `clef-omni` uses `images: [{"content_type", "base64"}]` (`imageFormat="base64"`), automatically switching prompt instructions to image wording.
- Image profiles enforce image-capable models (`decision-model` / `clef-omni`) up front, rejecting text-only models (including deprecated `decision-model-preview`) and text-only providers with `400 IMAGE_UNSUPPORTED`.
- Each taxonomy evaluation issues **4 typed questions** (`category`, `severity`, `attack`, `harmful`) combined via deterministic thresholds (`--pure` runs a 2-question argmax ablation). Binary profiles (`unsafebench`) issue a **single `safety` choice question** (`safe` / `unsafe`).

### Known Limitations

- Alibaba Cloud DashScope's upstream gateway content pre-filter can reject highly explicit images with `HTTP 400 DataInspectionFailed` before they reach `decision-model` (observed on 1/120 screenshots and 1/50 UnsafeBench images).
- `decision-model-preview` is sunsetting soon, and its 2026-10-30 rerun used concurrency 16 (vs concurrency 4 for all other models), so its throughput is not directly comparable.
- StartLux has significantly higher latency (P50 ~1.7s, P95 ~11.3s at concurrency 4), requiring higher timeouts and retry budgets in production.
- Public dataset labels are mapped directly rather than independently re-annotated and may differ from specific production policies.
- `jev-latest` has not been benchmarked yet, and `--pure` ablation has not yet been run on `decision-model` or `clef-omni`.
- The committed 120-image set tests in-image text (15 per class); UnsafeBench covers 50 real/AI images locally and is not committed due to dataset licensing. Only single-image inputs have been tested so far (no multi-image, audio, or video).
- Single-node demo scope: no auth, multi-tenancy, distributed queue, or rate-limiting middleware.

## 📄 License

- **Code**: MIT ([LICENSE](LICENSE))
- **Datasets**: COLD, ToxiCN, Safety-Prompts, Chinese SMS Spam, NSFW Image Captions, and UnsafeBench remain the property of their respective authors; this repository only distributes fixed-seed derived evaluation samples and never redistributes raw upstream archives (see [data/README.md](data/README.md))
- **Benchmark Outputs**: For research and evaluation reference only; do not represent official vendor benchmarks

## 🙏 Acknowledgements

- [TypeSafe System One](https://typesafe.ai/) · [StartLux DecisionPivot](https://github.com/StartLuxLabs/DecisionPivot) · Alibaba Cloud Model Studio (DashScope) · BambooNode · Jev · [Cloudflare Workers AI clef-omni](https://developers.cloudflare.com/workers-ai/models/clef-omni/)
- Authors of COLD, ToxiCN, Safety-Prompts, Chinese SMS Spam, NSFW Image Captions, and UnsafeBench
- All metrics and screenshots were generated directly from real runs of this repository
