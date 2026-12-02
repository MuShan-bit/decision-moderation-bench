# HuggingFace 开源金融决策评测集 (`data/finance/`)

本目录包含 3 套从 HuggingFace 公开 Parquet 数据集确定性抽样（固定 `seed=42`）生成的金融新闻与市场事件决策套件，每套目录自带独立的 `schema.json` 与 `samples.jsonl`，专为评估 **DMIND/Kairos** 等金融决策模型以及通用决策模型在金融领域的判别与置信度校准能力而设计：

| 档案 ID | 上游 HuggingFace 数据集 | Split | 许可证 | 类别数 | 样本量 | 评测维度 |
| --- | --- | --- | --- | ---: | ---: | --- |
| `finance-sentiment` | [`zeroshot/twitter-financial-news-sentiment`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-sentiment) | `validation` | MIT | 3 | 180 (60×3) | 实时金融社媒/快讯多空方向（看涨 / 看跌 / 中性） |
| `finance-phrasebank` | [`FinanceInc/auditor_sentiment`](https://huggingface.co/datasets/FinanceInc/auditor_sentiment) | `test` | CC-BY-SA-3.0 | 3 | 180 (60×3) | 专家标注企业财报/公告情感决策（利好 / 利空 / 中性） |
| `finance-events` | [`zeroshot/twitter-financial-news-topic`](https://huggingface.co/datasets/zeroshot/twitter-financial-news-topic) | `validation` | MIT | 10 | 150 (15×10) | 核心交易事件类型路由（财报/央行/评级/并购/宏观/监管/分红/IPO/能源/外汇） |

## 复现命令

```bash
uv run --with pyarrow python3 scripts/prepare_hf_finance.py
```

原始 Parquet 文件缓存在 `data/raw/hf/`（已加入 `.gitignore`，不入库）。
