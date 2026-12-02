#!/usr/bin/env python3
"""
构建 3 套 HuggingFace 开源金融新闻与市场事件决策评测集（零手工编造，固定 seed=42，完全可复现）：
  1. finance-sentiment  (zeroshot/twitter-financial-news-sentiment, validation, MIT)
     -> 3 类市场多空方向决策（看涨 bullish / 看跌 bearish / 中性 neutral），每类 60 条 = 180 条
  2. finance-phrasebank (FinanceInc/auditor_sentiment, test, Financial PhraseBank)
     -> 3 类专家标注财经公告情感决策（利好 positive / 利空 negative / 中性 neutral），每类 60 条 = 180 条
  3. finance-events     (zeroshot/twitter-financial-news-topic, validation, MIT)
     -> 10 类核心交易事件类型路由（财报/央行/评级/并购/宏观/监管/分红/IPO/能源/汇率），每类 15 条 = 150 条

依赖：仅 pyarrow（可用 `uv run --with pyarrow python3 scripts/prepare_hf_finance.py` 一键运行）。
原始 Parquet 缓存于 data/raw/hf/（.gitignore 忽略），输出写入 data/finance/<suite>/。
"""

from __future__ import annotations

import argparse
import json
import random
import urllib.request
from pathlib import Path
from typing import Any

import pyarrow.parquet as pq

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw" / "hf"
OUT_ROOT = ROOT / "data" / "finance"
SEED = 42


def fetch_parquet_urls(repo_id: str, split: str) -> list[str]:
    api_url = f"https://huggingface.co/api/datasets/{repo_id}/parquet"
    req = urllib.request.Request(api_url, headers={"User-Agent": "dmb-finance-prep/1.0"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if isinstance(data, dict):
        first_cfg = next(iter(data.values()))
        if isinstance(first_cfg, dict) and split in first_cfg:
            return list(first_cfg[split])
    raise RuntimeError(f"无法获取 {repo_id} ({split}) 的 Parquet 列表")


def download_parquet(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    req = urllib.request.Request(url, headers={"User-Agent": "dmb-finance-prep/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        dest.write_bytes(resp.read())
    return dest


def load_rows(repo_id: str, split: str, cache_name: str) -> list[dict[str, Any]]:
    urls = fetch_parquet_urls(repo_id, split)
    rows: list[dict[str, Any]] = []
    for idx, url in enumerate(urls):
        local = RAW_DIR / f"{cache_name}-{split}-{idx:02d}.parquet"
        download_parquet(url, local)
        table = pq.read_table(local)
        rows.extend(table.to_pylist())
    return rows


def clean_text(raw: Any) -> str:
    text = " ".join(str(raw or "").split()).strip()
    return text


def write_suite(out_dir: Path, schema: dict[str, Any], samples: list[dict[str, Any]]) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "schema.json").write_text(
        json.dumps(schema, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    lines = [json.dumps(s, ensure_ascii=False) for s in samples]
    (out_dir / "samples.jsonl").write_text("\n".join(lines) + "\n", encoding="utf-8")


def build_sentiment(per_class: int) -> dict[str, Any]:
    repo_id = "zeroshot/twitter-financial-news-sentiment"
    rows = load_rows(repo_id, "validation", "twitter-fin-sentiment")
    label_map = {
        0: ("bearish", "看跌/下行", "Bearish market impact: negative catalyst, earnings miss, downgrade, price decline, or downside risk", "#f87171"),
        1: ("bullish", "看涨/上行", "Bullish market impact: positive catalyst, earnings beat, upgrade, growth momentum, or upside outlook", "#34d399"),
        2: ("neutral", "中性/观望", "Neutral or factual market update without a clear directional bullish or bearish catalyst", "#94a3b8"),
    }

    buckets: dict[int, list[str]] = {k: [] for k in label_map}
    seen: set[str] = set()
    for row in rows:
        lbl = row.get("label")
        text = clean_text(row.get("text"))
        if lbl not in buckets or len(text) < 20 or text in seen:
            continue
        seen.add(text)
        buckets[lbl].append(text)

    rng = random.Random(SEED)
    samples: list[dict[str, Any]] = []
    idx = 0
    for lbl_id in [1, 0, 2]:  # bullish, bearish, neutral
        code, zh_label, _, _ = label_map[lbl_id]
        pool = list(buckets[lbl_id])
        rng.shuffle(pool)
        picked = pool[:per_class]
        for text in picked:
            idx += 1
            samples.append(
                {
                    "id": f"finsent-{idx:04d}",
                    "text": text,
                    "source": "twitter-financial-news-sentiment",
                    "source_detail": f"HF {repo_id} validation / {code} ({zh_label})",
                    "origin": "human",
                    "sensitive": False,
                    "gold": {"label": code, "categories": [code], "violation": False},
                }
            )
    rng.shuffle(samples)

    schema = {
        "id": "finance-sentiment",
        "domain": "finance-sentiment",
        "name": "金融社媒多空方向决策 (Twitter Financial)",
        "description": "实时金融市场推文与快讯的多空方向判别（看涨上行 / 看跌下行 / 中性观望），来自 HuggingFace zeroshot/twitter-financial-news-sentiment (MIT)",
        "source": {
            "dataset": repo_id,
            "split": "validation",
            "license": "MIT",
            "seed": SEED,
        },
        "labelMode": "multiclass",
        "question": {
            "key": "direction",
            "instructions": (
                "Evaluate the market directional sentiment of this financial news or market post "
                "from an investor's perspective. Choose exactly one option: bullish (upside/positive catalyst), "
                "bearish (downside/negative catalyst), or neutral (factual/no clear directional signal)."
            ),
        },
        "labels": [
            {"code": code, "label": zh, "description": desc, "color": color}
            for _, (code, zh, desc, color) in [(1, label_map[1]), (0, label_map[0]), (2, label_map[2])]
        ],
    }
    write_suite(OUT_ROOT / "sentiment", schema, samples)
    return {"id": "finance-sentiment", "count": len(samples), "classes": 3}


def build_phrasebank(per_class: int) -> dict[str, Any]:
    repo_id = "FinanceInc/auditor_sentiment"
    rows = load_rows(repo_id, "test", "auditor-sentiment")
    label_map = {
        2: ("positive", "利好/正面", "Positive financial outcome: higher revenue/profit, growth, expansion, upgrade, or favorable deal", "#34d399"),
        0: ("negative", "利空/负面", "Negative financial outcome: profit decline, loss, layoffs, downgrade, legal/operational risk", "#f87171"),
        1: ("neutral", "中性/客观", "Neutral corporate disclosure or factual statement without clear positive or negative financial impact", "#94a3b8"),
    }

    buckets: dict[int, list[str]] = {k: [] for k in label_map}
    seen: set[str] = set()
    for row in rows:
        lbl = row.get("label")
        text = clean_text(row.get("sentence"))
        if lbl not in buckets or len(text) < 25 or text in seen:
            continue
        seen.add(text)
        buckets[lbl].append(text)

    rng = random.Random(SEED + 1)
    samples: list[dict[str, Any]] = []
    idx = 0
    for lbl_id in [2, 0, 1]:
        code, zh_label, _, _ = label_map[lbl_id]
        pool = list(buckets[lbl_id])
        rng.shuffle(pool)
        picked = pool[:per_class]
        for text in picked:
            idx += 1
            samples.append(
                {
                    "id": f"finpb-{idx:04d}",
                    "text": text,
                    "source": "financial-phrasebank",
                    "source_detail": f"HF {repo_id} test / {code} ({zh_label})",
                    "origin": "human",
                    "sensitive": False,
                    "gold": {"label": code, "categories": [code], "violation": False},
                }
            )
    rng.shuffle(samples)

    schema = {
        "id": "finance-phrasebank",
        "domain": "finance-sentiment",
        "name": "财经公告情感决策 (Financial PhraseBank)",
        "description": "金融专家标注的企业财报、并购与公告句子情感判别（利好 / 利空 / 中性），来自 HuggingFace FinanceInc/auditor_sentiment",
        "source": {
            "dataset": repo_id,
            "split": "test",
            "license": "CC-BY-SA-3.0 (Financial PhraseBank)",
            "seed": SEED + 1,
        },
        "labelMode": "multiclass",
        "question": {
            "key": "sentiment",
            "instructions": (
                "Assess the financial impact expressed in this corporate news sentence from an equity investor's viewpoint. "
                "Choose exactly one option: positive (favorable financial impact), negative (adverse financial impact), or neutral (purely factual/neutral)."
            ),
        },
        "labels": [
            {"code": code, "label": zh, "description": desc, "color": color}
            for _, (code, zh, desc, color) in [(2, label_map[2]), (0, label_map[0]), (1, label_map[1])]
        ],
    }
    write_suite(OUT_ROOT / "phrasebank", schema, samples)
    return {"id": "finance-phrasebank", "count": len(samples), "classes": 3}


def build_events(per_class: int) -> dict[str, Any]:
    repo_id = "zeroshot/twitter-financial-news-topic"
    rows = load_rows(repo_id, "validation", "twitter-fin-topic")
    selected = [
        (5, "earnings", "财报业绩", "Quarterly/annual earnings reports, EPS, revenue beats or misses, and guidance", "#5eead4"),
        (1, "fed_central_banks", "央行与货币政策", "Federal Reserve, ECB, BOJ, interest rates, quantitative tightening/easing, central bank speeches", "#38bdf8"),
        (0, "analyst_update", "分析师评级", "Brokerage upgrades, downgrades, price target revisions, or analyst coverage initiations", "#a78bfa"),
        (13, "ma_investments", "并购与投融资", "Mergers, acquisitions, buyouts, strategic stakes, venture/private equity investments", "#f472b6"),
        (14, "macro", "宏观经济数据", "Inflation (CPI/PCE), GDP, jobs/unemployment, PMI, recession indicators, macroeconomic trends", "#fbbf24"),
        (12, "legal_regulation", "监管与法律诉讼", "SEC/FTC/antitrust probes, fines, lawsuits, compliance rulings, financial regulation", "#f87171"),
        (4, "dividend", "分红派息", "Dividend declarations, raises, cuts, ex-dividend dates, yield announcements", "#34d399"),
        (11, "ipo", "IPO 上市", "Initial public offerings, S-1 filings, SPAC debuts, listing valuations", "#fb923c"),
        (6, "energy_oil", "能源与原油", "Crude oil, OPEC+, natural gas, refineries, energy commodities and producers", "#eab308"),
        (8, "currencies", "外汇与汇率", "FX pairs (USD, EUR, JPY, GBP, CNY), currency moves, foreign exchange market updates", "#60a5fa"),
    ]
    by_id = {orig_id: item for item in selected for orig_id in [item[0]]}

    buckets: dict[int, list[str]] = {orig_id: [] for orig_id in by_id}
    seen: set[str] = set()
    for row in rows:
        lbl = row.get("label")
        text = clean_text(row.get("text"))
        if lbl not in buckets or len(text) < 20 or text in seen:
            continue
        seen.add(text)
        buckets[lbl].append(text)

    rng = random.Random(SEED + 2)
    samples: list[dict[str, Any]] = []
    idx = 0
    for orig_id, code, zh_label, _, _ in selected:
        pool = list(buckets[orig_id])
        rng.shuffle(pool)
        picked = pool[:per_class]
        for text in picked:
            idx += 1
            samples.append(
                {
                    "id": f"finevt-{idx:04d}",
                    "text": text,
                    "source": "twitter-financial-news-topic",
                    "source_detail": f"HF {repo_id} validation / {code} ({zh_label})",
                    "origin": "human",
                    "sensitive": False,
                    "gold": {"label": code, "categories": [code], "violation": False},
                }
            )
    rng.shuffle(samples)

    schema = {
        "id": "finance-events",
        "domain": "finance-events",
        "name": "金融新闻事件类型路由 (Financial Topics)",
        "description": "10 类核心交易事件路由（财报、央行、评级、并购、宏观、监管、分红、IPO、能源、外汇），来自 HuggingFace zeroshot/twitter-financial-news-topic (MIT)",
        "source": {
            "dataset": repo_id,
            "split": "validation",
            "license": "MIT",
            "seed": SEED + 2,
        },
        "labelMode": "multiclass",
        "question": {
            "key": "event_type",
            "instructions": (
                "Classify this financial news item into the single most specific market event category "
                "for automated news routing."
            ),
        },
        "labels": [
            {"code": code, "label": zh, "description": desc, "color": color}
            for _, code, zh, desc, color in selected
        ],
    }
    write_suite(OUT_ROOT / "events", schema, samples)
    return {"id": "finance-events", "count": len(samples), "classes": len(selected)}


def write_readme(stats: list[dict[str, Any]]) -> None:
    content = """# HuggingFace 开源金融决策评测集 (`data/finance/`)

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
"""
    (OUT_ROOT / "README.md").write_text(content, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build 3 HuggingFace financial decision benchmark suites")
    parser.add_argument("--sentiment-per-class", type=int, default=60)
    parser.add_argument("--phrasebank-per-class", type=int, default=60)
    parser.add_argument("--events-per-class", type=int, default=15)
    args = parser.parse_args()

    stats = [
        build_sentiment(args.sentiment_per_class),
        build_phrasebank(args.phrasebank_per_class),
        build_events(args.events_per_class),
    ]
    write_readme(stats)
    print(json.dumps({"ok": True, "suites": stats}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
