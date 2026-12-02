# 视觉决策测评集（HuggingFace 开源数据源）

本目录包含 4 套来自 HuggingFace 权威开源 Parquet 数据集的视觉多分类决策测评集，均以固定种子 `seed=42` 抽取、按原生类别规范定义 `schema.json`，图片已压缩为紧凑 JPEG（长边 ≤ 448px / 384px）：

| 测评集 ID | 目录 | 视觉维度 | HuggingFace 数据源 | Split | 类别数 | 样本数 |
| --- | --- | --- | --- | --- | ---: | ---: |
| `vision-food` | `data/vision/food/` | 餐饮食品细粒度分类 | [`ethz/food101`](https://huggingface.co/datasets/ethz/food101) | `validation` | 12 | 120 |
| `vision-pets` | `data/vision/pets/` | 动物品种细粒度分类 | [`timm/oxford-iiit-pet`](https://huggingface.co/datasets/timm/oxford-iiit-pet) | `test` | 12 | 120 |
| `vision-beans` | `data/vision/beans/` | 植物叶片病害诊断 | [`AI-Lab-Makerere/beans`](https://huggingface.co/datasets/AI-Lab-Makerere/beans) | `test`（全量） | 3 | 128 |
| `vision-eurosat` | `data/vision/eurosat/` | 卫星遥感地物分类 | [`blanchon/EuroSat`](https://huggingface.co/datasets/blanchon/EuroSat) | `test` | 10 | 120 |

## 复现命令

原始 Parquet 缓存在 `data/raw/hf/`（已在 `.gitignore` 中忽略）。可用以下命令一键重新生成：

```bash
uv run --with pyarrow --with pillow python3 scripts/prepare_hf_vision.py --dataset all
```

每套目录结构：
- `schema.json`：声明 `domain`、`labelMode: "multiclass"`、题干 `question`、原生类别 `labels`（含 code、中文名、判定描述、可视化配色）与数据源信息；
- `samples.jsonl`：样本清单（`id`、`image`、`text`、`gold.label`、`source_detail`）；
- `*.jpg`：脱敏缩放后的评测图片。
