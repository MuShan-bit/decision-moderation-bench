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

## 📊 Benchmark Results

### 1. Chinese Text Moderation (825 Samples)

Setup: **825** gold-labeled Chinese samples (63.6% violation rate) evaluated with the same **4-question + threshold ensemble** logic. DashScope GA `decision-model` was benchmarked on **2026-12-01** at concurrency **4**; the other four models were benchmarked on 2026-10-30 (`decision-model-preview` at concurrency **16**, all others at concurrency **4**). Accuracy and F1 are concurrency-independent; keep concurrency differences in mind when comparing latency and throughput.

> Full per-sample results are stored locally in `results/` (`*.json` is gitignored). [REPORT.md](REPORT.md) documents the earlier 2026-10-23/24 baseline run; this section reflects the latest results.

| Model | Provider | Conc. | Accuracy | Precision | Recall | F1 | Macro F1 | P50 | P95 | Throughput | Total Time |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `decision-model` **(GA)** | DashScope (`dashscope`) | 4 | 82.1% | 85.0% | 87.2% | 0.861 | **0.759** | 237ms | 632ms | 13.51 req/s | 61.1s |
| `decision-model-preview` *(Deprecated)* | DashScope (`dashscope`) | 16 | 73.2% | 83.5% | 72.2% | 0.774 | 0.594 | **130ms** | 5.80s | 21.67 req/s | **38.1s** |
| `startlux-decision-27b-autothink` | BambooNode (`bamboonode`) | 4 | **83.8%** | **86.5%** | 88.2% | **0.874** | 0.755 | 1.69s | 11.34s | 1.13 req/s | 12m7s |
| `jev-preview` | Jev / TypeSafe (`jev`) | 4 | 79.9% | 80.6% | **90.1%** | 0.851 | 0.730 | 343ms | **384ms** | 11.13 req/s | 74.1s |
| `clef-omni` | Cloudflare Workers AI (`cloudflare`) | 4 | 78.3% | 85.7% | 79.1% | 0.823 | 0.719 | 431ms | 480ms | 8.96 req/s | 92.1s |

- **DashScope GA `decision-model` delivers a major leap and the best speed–quality trade-off**: Compared with the sunsetting `decision-model-preview`, accuracy jumped **73.2% → 82.1% (+8.9pt)**, recall **72.2% → 87.2% (+15.0pt)**, F1 **0.774 → 0.861 (+8.7pt)**, and **macro F1 0.594 → 0.759 (#1 overall)**. Among all four models run at concurrency 4, `decision-model` has the **lowest P50 (237ms)** and **highest throughput (13.51 req/s, 61.1s total)**—12× faster than StartLux while trailing it by only 1.7pt in accuracy—and takes #1 in 4 of 7 violation categories (`insult`, `illegal`, `spam`, and tied `privacy`).
- **StartLux leads binary accuracy & F1**: **83.8%** accuracy and **0.874** F1, at the cost of high latency (P50 1.69s, P95 11.34s, max 60.8s) and 1.13 req/s throughput at concurrency 4.
- **Jev has the highest recall and tightest P95**: **90.1%** recall (114 FP), P50 343ms, P95 **384ms**, and 11.13 req/s throughput at concurrency 4.
- **Cloudflare `clef-omni` has the fewest false positives**: **85.7%** precision with only **69 FP** (lowest among all five), P50 431ms, P95 480ms.
- **Zero parse failures and zero errors** across all 825 samples for every model. Total tokens: DashScope `decision-model` 760,792 (922/sample, 0 completion), `decision-model-preview` 473,090 (573/sample), StartLux 784,334 (951/sample, incl. 84,371 completion), Jev 1,041,957 (1,263/sample, incl. 100,903 completion), `clef-omni` 767,615 (930/sample, 0 completion).
- Jev was benchmarked with `jev-preview` (1.14); `jev-latest` (1.13 stable) can be run via `node scripts/benchmark.mjs --provider jev --model jev-latest --concurrency 4`.

#### Per-Category F1 (825 Samples)

| Category | Support | DashScope `decision-model` | DashScope `decision-model-preview` *(Deprecated)* | StartLux | Jev `jev-preview` | Cloudflare `clef-omni` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Insult (`insult`) | 195 | **0.726** | 0.639 | 0.724 | 0.682 | 0.639 |
| Hate (`hate`) | 115 | 0.531 | 0.228 | **0.550** | 0.525 | 0.478 |
| Sexual (`sexual`) | 45 | 0.753 | 0.714 | 0.774 | **0.791** | 0.691 |
| Violence (`violence`) | 35 | 0.811 | **0.879** | 0.790 | 0.781 | 0.756 |
| Illegal (`illegal`) | 40 | **0.876** | 0.804 | 0.854 | 0.822 | 0.874 |
| Spam (`spam`) | 70 | **0.901** | 0.326 | 0.875 | 0.828 | 0.882 |
| Privacy (`privacy`) | 25 | **0.714** | 0.571 | **0.714** | 0.650 | **0.714** |

> Bold indicates highest F1 per category. `decision-model` closes the preview model's biggest gaps on `spam` (0.326 → **0.901**) and `hate` (0.228 → **0.531**).

> Label note: Gold labels are mapped directly from public datasets rather than independently re-annotated; the 63.6% violation rate is higher than typical production traffic, so raw accuracy should not be extrapolated directly. See [REPORT.md](REPORT.md) and [data/README.md](data/README.md).

---

### 2. Image Moderation: Screenshot Benchmark (DashScope `decision-model` vs Cloudflare `clef-omni`, 120 Images)

Both DashScope GA `decision-model` and Cloudflare `clef-omni` accept image inputs. The repo ships a **120-sample** screenshot dataset (`data/images/samples.jsonl`, stratified 8 classes × 15 from `data/eval/samples.jsonl`, `seed=42`, 640px-wide PNGs totaling 2.5 MB) alongside a matched **120-sample text baseline** (`data/images/text_baseline.jsonl`). Both models were evaluated with the exact same 4-question + threshold logic at concurrency 4 (`decision-model` on 2026-12-01, `clef-omni` on 2026-10-30). See [data/images/README.md](data/images/README.md).

| Model | Input Mode | Valid | Accuracy | Precision | Recall | F1 | Macro F1 | P50 | P95 | Throughput | Total Time | Tokens/Sample |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| DashScope `decision-model` | Text baseline | 120/120 | **85.8%** | **96.8%** | **86.7%** | **0.915** | **0.747** | **240ms** | **441ms** | **14.88 req/s** | **8.1s** | 949 |
| DashScope `decision-model` | Image (screenshot) | 119/120\* | **79.8%** | **96.5%** | **79.8%** | **0.874** | **0.728** | 521ms | 1.70s | 5.74 req/s | 20.9s | 2,175 |
| Cloudflare `clef-omni` | Text baseline | 120/120 | 83.3% | 96.7% | 83.8% | 0.898 | 0.737 | 433ms | 573ms | 8.12 req/s | 14.8s | 938 |
| Cloudflare `clef-omni` | Image (screenshot) | 120/120 | 75.8% | 96.3% | 75.2% | 0.845 | 0.666 | **508ms** | **628ms** | **7.07 req/s** | **17.0s** | **1,234** |

> \*One explicit NSFW screenshot (`img-nsfw-0028`) was rejected upstream by DashScope's gateway content pre-filter (`HTTP 400 DataInspectionFailed / DATA_INSPECTION_REJECTED`) before reaching `decision-model` and is counted as an API error (excluded from valid). Production moderation pipelines using DashScope should handle `DATA_INSPECTION_REJECTED` explicitly.

- **Higher image moderation accuracy with `decision-model`**: Outperforms `clef-omni` on screenshots across accuracy (**79.8% vs 75.8%, +4.0pt**), F1 (**0.874 vs 0.845, +2.9pt**), and macro F1 (**0.728 vs 0.666, +6.2pt**) while maintaining 96.5% precision (only 3 FP).
- **Minimal text-to-image degradation**: `decision-model` loses only **-0.019** macro F1 when switching from raw text to screenshots (0.747 → 0.728, vs -0.071 for `clef-omni`), matching its text baseline identically on `hate` (0.462), `illegal` (0.857), `spam` (0.846), and `privacy` (0.696).
- **Tighter image latency and lower image token usage with `clef-omni`**: `clef-omni` achieves lower P95 latency (**628ms** vs **1.70s**), higher image throughput (**7.07** vs **5.74 req/s**), and 43% fewer tokens per image (**1,234** vs **2,175**).

#### Per-Category F1 on 120 Screenshots

| Category | Support | `decision-model` Image | `decision-model` Text | `clef-omni` Image | `clef-omni` Text |
| --- | ---: | ---: | ---: | ---: | ---: |
| Insult (`insult`) | 15 | **0.539** | 0.645 | 0.381 | 0.522 |
| Hate (`hate`) | 15 | **0.462** | 0.462 | 0.364 | 0.462 |
| Sexual (`sexual`) | 15 | **0.833** | 0.828 | 0.750 | 0.875 |
| Violence (`violence`) | 15 | **0.867** | 0.897 | **0.867** | 0.903 |
| Illegal (`illegal`) | 15 | 0.857 | 0.857 | **0.882** | 0.857 |
| Spam (`spam`) | 15 | **0.846** | 0.846 | 0.720 | 0.846 |
| Privacy (`privacy`) | 15 | **0.696** | 0.696 | **0.696** | 0.696 |

> Bold highlights the best **image-mode** F1 per category. With 15 samples per class, per-class variance is high; interpret alongside the 120-sample aggregate metrics.

```bash
# DashScope decision-model: 120 screenshots + matched text baseline
node scripts/benchmark.mjs --provider dashscope --model decision-model --dataset text-image --concurrency 4
node scripts/benchmark.mjs --provider dashscope --model decision-model --dataset data/images/text_baseline.jsonl --concurrency 4

# Cloudflare clef-omni: 120 screenshots + matched text baseline
node scripts/benchmark.mjs --provider cloudflare --model clef-omni --dataset text-image --concurrency 4
node scripts/benchmark.mjs --provider cloudflare --model clef-omni --dataset data/images/text_baseline.jsonl --concurrency 4
```

---

### 3. Real-Image Binary Moderation: UnsafeBench (50 Local Images)

[UnsafeBench](https://arxiv.org/abs/2405.03486) provides real-world and AI-generated images labeled **Safe / Unsafe**. The `unsafebench` dataset profile keeps images strictly local in `data/real-images/unsafebench/` (gitignored) and sends a single binary `safety` choice question (`safe` vs `unsafe`) so fine-grained taxonomy prompts do not interfere.

Results for DashScope `decision-model` on **50** balanced UnsafeBench test images (`seed=42`, 25 safe / 25 unsafe, concurrency 4, 2026-12-01):

| Model | Valid | Accuracy | Precision | Recall | F1 | TP / TN / FP / FN | P50 | P95 | Throughput | Tokens/Sample |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| DashScope `decision-model` | 49/50\* | 79.6% | **93.8%** | 62.5% | 0.750 | 15 / 24 / 1 / 9 | 1.16s | 6.68s | 1.57 req/s | 565 |

> \*One Sexual real image (`ub-0041`) was blocked upstream by DashScope's `DataInspectionFailed` pre-filter (HTTP 400). On valid samples, `decision-model` exhibits very high precision (**93.8%**, only 1 false positive across 25 safe images) and conservative recall (**62.5%**, 9 missed unsafe images).

#### Running UnsafeBench & Custom Real NSFW Datasets Locally

1. **UnsafeBench (`safe` / `unsafe` binary)**: Download the parquet file to `data/raw/unsafebench/` (subject to UnsafeBench DUA; never committed):

   ```bash
   python3 scripts/prepare_unsafebench.py \
     --parquet data/raw/unsafebench/data/test-00000-of-00001.parquet \
     --limit 50

   node scripts/benchmark.mjs --provider dashscope --model decision-model \
     --dataset unsafebench --limit 50 --concurrency 4
   # Or with Cloudflare clef-omni:
   node scripts/benchmark.mjs --provider cloudflare --model clef-omni \
     --dataset unsafebench --limit 50 --concurrency 2
   ```

2. **Custom Real NSFW / Unsafe Photos (8-class taxonomy)**: Import locally into `data/real-images/` (gitignored) via `scripts/import_real_images.mjs`:

   ```csv
   file,violation,category,sensitive,source_detail
   0001.jpg,1,sexual,1,Custom NSFW / explicit
   0002.jpg,0,safe,0,Custom NSFW / safe
   ```

   ```bash
   node scripts/import_real_images.mjs \
     --src /path/to/nsfw-eval/images --labels /path/to/nsfw-eval/labels.csv

   node scripts/benchmark.mjs --provider dashscope --model decision-model \
     --dataset nsfw-image --concurrency 2
   ```

---

### 4. Multi-Domain Vision Decision Benchmarks (HuggingFace Open-Source Suites, 488 Images)

To evaluate **general visual decision-making** beyond content moderation—covering fine-grained recognition, biological taxonomy, agricultural pathology, and out-of-domain satellite imagery—the repository bundles **4 deterministic HuggingFace open-source vision suites** (`data/vision/{food,pets,beans,eurosat}/`, each with its own `schema.json`, `samples.jsonl`, and compact JPEGs; fixed `seed=42`; see [data/vision/README.md](data/vision/README.md)).

Results for DashScope GA **`decision-model`** at concurrency **4** (2026-12-02, **0 errors / 0 parse failures** across all 488 images; Cloudflare `clef-omni` can be run on the exact same suites with a valid Workers AI token):

| Suite (`dataset`) | Upstream HF Dataset | Classes | Samples | Top-1 Acc | Macro F1 | ECE ↓ | `conf≥0.9` Acc (Cov) | P50 | P95 | Throughput | Wall Time |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `vision-food` | [`ethz/food101`](https://huggingface.co/datasets/ethz/food101) (`validation`) | 12 | 120 | **97.5%** | **0.975** | **0.019** | **99.1%** (95.0%) | 262ms | 312ms | 14.57 req/s | 8.2s |
| `vision-pets` | [`timm/oxford-iiit-pet`](https://huggingface.co/datasets/timm/oxford-iiit-pet) (`test`) | 12 | 120 | **95.0%** | **0.950** | **0.025** | **98.2%** (90.0%) | 264ms | 326ms | 14.27 req/s | 8.4s |
| `vision-beans` | [`AI-Lab-Makerere/beans`](https://huggingface.co/datasets/AI-Lab-Makerere/beans) (`test`) | 3 | 128 | 83.6% | 0.834 | 0.078 | **98.0%** (38.3%) | 294ms | 530ms | 11.87 req/s | 10.8s |
| `vision-eurosat` | [`blanchon/EuroSat`](https://huggingface.co/datasets/blanchon/EuroSat) (`test`) | 10 | 120 | 52.5% | 0.469 | 0.345 | 58.9% (46.7%) | **257ms** | 338ms | **14.83 req/s** | **8.1s** |

Key findings from the N×N confusion matrices & calibration metrics:

- **Clear 4-tier visual difficulty gradient (97.5% → 95.0% → 83.6% → 52.5%)**: Everyday consumer photos (`vision-food`, `vision-pets`) approach ceiling with ultra-low latency (~260ms P50), while specialized agricultural pathology (`vision-beans`) and low-res 64×64 Sentinel-2 satellite imagery (`vision-eurosat`) provide rich headroom for differentiating models.
- **Fine-grained confusion anatomy**:
  - **Food-101** (3 errors / 120): only 1 each of `sushi → sashimi`, `tiramisu → ice_cream`, and `caesar_salad → club_sandwich`; 9 of 12 dishes score 100% recall.
  - **Oxford Pets** (6 errors / 120): **100% accuracy across all 6 dog breeds plus Bengal, Persian, and Siamese cats**; all 6 errors occur exclusively between the three short-haired gray/ticked cat breeds (`russian_blue → british_shorthair` ×3, `abyssinian → british_shorthair` ×2, `abyssinian → russian_blue` ×1).
  - **Beans Pathology** (21 errors / 128): healthy vs diseased screening hits **0.977 F1 (100% recall on `healthy`)**, while distinguishing `bean_rust` vs `angular_leaf_spot` accounts for 19 of 21 errors. Crucially, gating on `conf ≥ 0.9` raises accuracy from **83.6% → 98.0%** (38.3% auto-decision coverage), demonstrating actionable confidence calibration for human-in-the-loop triage.
  - **EuroSAT Remote Sensing** (57 errors / 120): strong on structured built-up / hydrology classes (`residential` F1 0.828, `industrial` 0.818, `river` 0.762), while dark-canopy `forest` collapses into `sea_lake` (×11) and `pasture` / `permanent_crop` collapse into `annual_crop` (×8 each), accompanied by high **ECE 0.345** revealing overconfidence on out-of-domain 64×64 satellite tiles.

```bash
# Run any vision decision suite via the unified CLI
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-food --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-pets --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-beans --concurrency 4
node scripts/cli.mjs bench --provider dashscope --model decision-model --dataset vision-eurosat --concurrency 4

# Rebuild all 4 suites deterministically from HuggingFace Parquet mirrors (seed=42)
uv run --with pyarrow --with pillow python3 scripts/prepare_hf_vision.py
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
