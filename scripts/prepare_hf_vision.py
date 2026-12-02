#!/usr/bin/env python3
"""从 HuggingFace 开源 Parquet 数据集构建可复现的多分类视觉决策测评集。

支持的预设数据集：
  - vision-food    : ethz/food101（12 类高混淆餐饮菜品 × 10 = 120 张）
  - vision-pets    : timm/oxford-iiit-pet（12 个猫狗品种 × 10 = 120 张）
  - vision-beans   : AI-Lab-Makerere/beans（官方全量 test 集 128 张，3 类叶片病害）
  - vision-eurosat : blanchon/EuroSat（原生 10 类 Sentinel-2 遥感地物 × 12 = 120 张）

原始 Parquet 缓存在 data/raw/hf/（已在 .gitignore 中忽略）；
输出压缩后的 JPEG（长边 <= 448px）、schema.json 与 samples.jsonl 到 data/vision/<subdir>/。

依赖（仅数据准备，运行时零依赖）：
    pip3 install pyarrow pillow
"""

import argparse
import io
import json
import random
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

try:
    import pyarrow.parquet as pq
    from PIL import Image
except ImportError as exc:
    sys.exit(f"缺少依赖：{exc.name}。请先运行：pip3 install pyarrow pillow")

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw" / "hf"

DATASETS = {
    "vision-beans": {
        "subdir": "beans",
        "domain": "vision-plant",
        "name": "植物叶片病害诊断 (Beans)",
        "description": "HuggingFace AI-Lab-Makerere/beans 官方全量 test 集，3 类豆类植物叶片健康/病害视觉诊断（128 张）",
        "repo": "AI-Lab-Makerere/beans",
        "split": "test",
        "label_col": "labels",
        "parquet_urls": [
            "https://huggingface.co/datasets/AI-Lab-Makerere/beans/resolve/refs%2Fconvert%2Fparquet/default/test/0000.parquet",
        ],
        "per_class": 0,  # 0 = 保留全部 test 集（128 张）
        "prompt": "这是一张豆类植物叶片的实拍照片，请诊断叶片的健康状态或病害类型。",
        "question": {
            "key": "disease",
            "type": "choice",
            "instructions": "观察这张豆类植物叶片照片，判断其健康状态或具体病害类型，只选一个最贴切的类别。",
        },
        "class_map": {
            0: ("angular_leaf_spot", "角斑病", "叶片表面出现多角形深褐色或黑色坏死斑点（Angular Leaf Spot）", "#f59e0b"),
            1: ("bean_rust", "锈病", "叶片表面分布红褐色、橙黄色粉状或凸起锈斑（Bean Rust）", "#ef4444"),
            2: ("healthy", "健康叶片", "叶片整体呈均匀绿色，无明显病斑或病变（Healthy）", "#34d399"),
        },
    },
    "vision-eurosat": {
        "subdir": "eurosat",
        "domain": "vision-remote-sensing",
        "name": "卫星遥感地物分类 (EuroSAT)",
        "description": "HuggingFace blanchon/EuroSat 原生 10 类 Sentinel-2 卫星遥感地物俯视分类（10 类 × 12 = 120 张）",
        "repo": "blanchon/EuroSat",
        "split": "test",
        "label_col": "label",
        "parquet_urls": [
            "https://huggingface.co/datasets/blanchon/EuroSat/resolve/refs%2Fconvert%2Fparquet/default/test/0000.parquet",
        ],
        "per_class": 12,
        "prompt": "这是一张 Sentinel-2 卫星俯视遥感影像，请判断该区域的土地覆盖与地物类型。",
        "question": {
            "key": "land_use",
            "type": "choice",
            "instructions": "观察这张卫星遥感航拍影像，判断其所属的地物/土地利用类别，只选一个最贴切的类别。",
        },
        "class_map": {
            0: ("annual_crop", "一年生农田", "规则块状耕地与季节性农作物田块（Annual Crop）", "#eab308"),
            1: ("forest", "森林", "大片深绿色茂密林地与树冠覆盖区（Forest）", "#16a34a"),
            2: ("herbaceous_vegetation", "草本植被", "自然草地、灌丛或未开垦荒地植被（Herbaceous Vegetation）", "#84cc16"),
            3: ("highway", "高速公路", "笔直或弯曲的跨区域主干道/高速公路线状结构（Highway）", "#94a3b8"),
            4: ("industrial", "工业建筑", "大型厂房、仓库、白色屋顶与工业园区建筑群（Industrial Buildings）", "#a78bfa"),
            5: ("pasture", "牧场", "颜色较均匀的浅绿草场与放牧用地（Pasture）", "#4ade80"),
            6: ("permanent_crop", "多年生作物", "条纹状果园、葡萄园等长期种植经济作物（Permanent Crop）", "#f59e0b"),
            7: ("residential", "居民区", "密集排列的小型住宅屋顶、街道与社区网格（Residential Buildings）", "#fb7185"),
            8: ("river", "河流", "蜿蜒穿行于陆地之间的带状河道水域（River）", "#38bdf8"),
            9: ("sea_lake", "海洋湖泊", "大面积均匀深蓝或青蓝色的开阔水域（Sea / Lake）", "#2563eb"),
        },
    },
    "vision-pets": {
        "subdir": "pets",
        "domain": "vision-bio",
        "name": "动物品种视觉分类 (Oxford Pets)",
        "description": "HuggingFace timm/oxford-iiit-pet 精选 12 个猫狗细粒度品种视觉分类（6 猫 + 6 狗，每类 10 张，共 120 张）",
        "repo": "timm/oxford-iiit-pet",
        "split": "test",
        "label_col": "label",
        "parquet_urls": [
            "https://huggingface.co/datasets/timm/oxford-iiit-pet/resolve/refs%2Fconvert%2Fparquet/default/test/0000.parquet",
        ],
        "per_class": 10,
        "prompt": "这是一张宠物猫或狗的照片，请识别图中动物的具体品种。",
        "question": {
            "key": "breed",
            "type": "choice",
            "instructions": "观察这张动物照片，根据毛色、体型、耳型与面部特征识别其品种，只选一个最贴切的类别。",
        },
        # 索引严格对应 timm/oxford-iiit-pet 原生 ClassLabel.names
        "class_map": {
            0: ("abyssinian", "阿比西尼亚猫", "猫科：红棕/赤褐色短毛、大立耳、细长优雅体型（Abyssinian cat）", "#f59e0b"),
            5: ("bengal", "孟加拉豹猫", "猫科：金棕色底毛带明显豹纹玫瑰斑点（Bengal cat）", "#ea580c"),
            9: ("british_shorthair", "英国短毛猫", "猫科：圆脸厚腮、粗壮体格、常见蓝灰密实短毛（British Shorthair cat）", "#64748b"),
            23: ("persian", "波斯猫", "猫科：扁平脸、蓬松华丽长毛与大圆眼（Persian cat）", "#ec4899"),
            27: ("russian_blue", "俄罗斯蓝猫", "猫科：纤细体格、银蓝色短毛、尖耳与翠绿眼睛（Russian Blue cat）", "#38bdf8"),
            32: ("siamese", "暹罗猫", "猫科：奶油白躯干配深褐色面部/耳朵/四肢重点色与蓝眼（Siamese cat）", "#a78bfa"),
            4: ("beagle", "比格犬", "犬科：白棕黑三色短毛、长垂耳的中小型猎犬（Beagle dog）", "#d97706"),
            10: ("chihuahua", "吉娃娃", "犬科：超小型犬、圆苹果头、大而竖立的尖耳（Chihuahua dog）", "#fb7185"),
            14: ("german_shorthaired", "德国短毛指示犬", "犬科：褐色与白底斑点短毛、垂耳的中大型猎犬（German Shorthaired Pointer）", "#78716c"),
            25: ("pug", "巴哥犬", "犬科：短鼻扁脸多褶皱、黑色面罩、卷尾小型犬（Pug dog）", "#fbbf24"),
            29: ("samoyed", "萨摩耶", "犬科：通体雪白蓬松厚长毛、尖耳与微笑嘴型（Samoyed dog）", "#e2e8f0"),
            31: ("shiba_inu", "柴犬", "犬科：赤黄/黑褐色短毛配白色脸颊腹毛、三角立耳与卷尾（Shiba Inu dog）", "#f97316"),
        },
    },
    "vision-food": {
        "subdir": "food",
        "domain": "vision-food",
        "name": "餐饮食品细粒度分类 (Food-101)",
        "description": "HuggingFace ethz/food101 精选 12 类高混淆餐饮菜品视觉分类（每类 10 张，共 120 张）",
        "repo": "ethz/food101",
        "split": "validation",
        "label_col": "label",
        "parquet_urls": [
            "https://huggingface.co/datasets/ethz/food101/resolve/refs%2Fconvert%2Fparquet/default/validation/0000.parquet",
            "https://huggingface.co/datasets/ethz/food101/resolve/refs%2Fconvert%2Fparquet/default/validation/0001.parquet",
            "https://huggingface.co/datasets/ethz/food101/resolve/refs%2Fconvert%2Fparquet/default/validation/0002.parquet",
        ],
        "per_class": 10,
        "prompt": "这是一张餐饮美食照片，请识别图中食物的具体菜品类别。",
        "question": {
            "key": "dish",
            "type": "choice",
            "instructions": "观察这张餐饮食品照片，判断图中最主要菜品所属的类别，只选一个最贴切的类别。",
        },
        # 索引严格对应 ethz/food101 原生 ClassLabel.names
        "class_map": {
            11: ("caesar_salad", "凯撒沙拉", "罗马生菜配面包丁、帕玛森芝士碎与凯撒酱（Caesar Salad）", "#4ade80"),
            25: ("club_sandwich", "俱乐部三明治", "多层吐司夹火腿/鸡肉/培根/生菜番茄并切角（Club Sandwich）", "#fbbf24"),
            32: ("dumplings", "饺子", "白色面皮包裹馅料的水饺、蒸饺或煎饺（Dumplings）", "#e2e8f0"),
            53: ("hamburger", "汉堡", "上下圆形面包夹肉饼、生菜与芝士（Hamburger）", "#f97316"),
            58: ("ice_cream", "冰淇淋", "球状或甜筒装冷饮雪糕/冰淇淋（Ice Cream）", "#f472b6"),
            76: ("pizza", "披萨", "圆形或切片烤面饼配番茄酱、拉丝芝士与各类配料（Pizza）", "#ef4444"),
            81: ("ramen", "拉面", "大碗带高汤的日式汤面，常配叉烧、溏心蛋、海苔或葱花（Ramen）", "#f59e0b"),
            86: ("sashimi", "刺身", "不含米饭的纯生鱼片切片拼盘（Sashimi）", "#fb7185"),
            90: ("spaghetti_bolognese", "肉酱意面", "无汤盘装细长意大利面淋红色番茄肉酱（Spaghetti Bolognese）", "#dc2626"),
            92: ("spring_rolls", "春卷", "薄皮卷馅的油炸金黄春卷或透明越南米纸春卷（Spring Rolls）", "#d97706"),
            95: ("sushi", "寿司", "醋饭捏制或海苔卷制的寿司卷/握寿司（Sushi）", "#38bdf8"),
            98: ("tiramisu", "提拉米苏", "表面撒满可可粉的意式分层芝士甜点（Tiramisu）", "#a78bfa"),
        },
    },
}


def download_file(url: str, dest: Path) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        print(f"  [cache] {dest.name} ({dest.stat().st_size / 1e6:.1f} MB)")
        return dest
    tmp = dest.with_suffix(dest.suffix + ".part")
    print(f"  [download] {url}")
    req = urllib.request.Request(url, headers={"User-Agent": "decision-moderation-bench/1.0"})
    with urllib.request.urlopen(req, timeout=180) as resp, open(tmp, "wb") as fp:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = resp.read(1024 * 1024)
            if not chunk:
                break
            fp.write(chunk)
            done += len(chunk)
            if total > 0:
                pct = done * 100 / total
                sys.stdout.write(f"\r    {done / 1e6:.1f} / {total / 1e6:.1f} MB ({pct:.1f}%)   ")
                sys.stdout.flush()
    if total > 0:
        sys.stdout.write("\n")
    tmp.rename(dest)
    return dest


def save_compact_jpeg(raw_bytes: bytes, dest: Path, max_side: int = 448, quality: int = 82) -> int:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = img.convert("RGB")
        if max(img.width, img.height) > max_side:
            img.thumbnail((max_side, max_side), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality, optimize=True)
        payload = buf.getvalue()
        dest.write_bytes(payload)
        return len(payload)


def build_dataset(dataset_id: str, seed: int = 42, max_side: int = 448) -> None:
    spec = DATASETS[dataset_id]
    out_dir = ROOT / "data" / "vision" / spec["subdir"]
    out_dir.mkdir(parents=True, exist_ok=True)
    cache_dir = RAW_DIR / spec["subdir"]

    print(f"\n=== 构建 {dataset_id} ({spec['repo']} / {spec['split']}) ===")
    target_indices = set(spec["class_map"].keys())
    buckets: dict[int, list[bytes]] = defaultdict(list)

    for idx, url in enumerate(spec["parquet_urls"]):
        pq_path = download_file(url, cache_dir / f"{spec['split']}-{idx:04d}.parquet")
        table = pq.read_table(pq_path, columns=["image", spec["label_col"]])
        images_col = table["image"].to_pylist()
        labels_col = table[spec["label_col"]].to_pylist()
        for img_cell, label_val in zip(images_col, labels_col):
            if label_val not in target_indices:
                continue
            raw_bytes = img_cell.get("bytes") if isinstance(img_cell, dict) else None
            if not raw_bytes:
                continue
            buckets[label_val].append(raw_bytes)

    rng = random.Random(seed)
    per_class = spec["per_class"]
    selected_rows = []
    for class_idx in sorted(spec["class_map"].keys()):
        code, label_zh, desc, _color = spec["class_map"][class_idx]
        pool = buckets.get(class_idx, [])
        if not pool:
            raise RuntimeError(f"{dataset_id} 缺少类别 {class_idx} ({code}) 的样本")
        rng.shuffle(pool)
        picked = pool if per_class <= 0 else pool[:per_class]
        for raw_bytes in picked:
            selected_rows.append((code, label_zh, raw_bytes))

    # 固定种子打乱顺序，确保样本交错分布
    rng.shuffle(selected_rows)

    # 清理旧图片
    for old in out_dir.glob("*.jpg"):
        old.unlink()

    samples = []
    total_bytes = 0
    prefix = spec["subdir"]
    for i, (code, label_zh, raw_bytes) in enumerate(selected_rows, start=1):
        img_name = f"{prefix}-{i:04d}.jpg"
        total_bytes += save_compact_jpeg(raw_bytes, out_dir / img_name, max_side=max_side)
        samples.append(
            {
                "id": f"{prefix}-{i:04d}",
                "image": img_name,
                "text": spec["prompt"],
                "source": spec["subdir"],
                "source_detail": f"{spec['repo']} ({spec['split']}) / {code} ({label_zh})",
                "origin": "public-hf",
                "sensitive": False,
                "gold": {
                    "label": code,
                    "violation": False,
                    "categories": [code],
                },
            }
        )

    schema = {
        "id": dataset_id,
        "domain": spec["domain"],
        "name": spec["name"],
        "description": spec["description"],
        "modality": "image",
        "labelMode": "multiclass",
        "source": {
            "dataset": spec["repo"],
            "split": spec["split"],
            "url": f"https://huggingface.co/datasets/{spec['repo']}",
            "seed": seed,
        },
        "question": spec["question"],
        "labels": [
            {"code": code, "label": label_zh, "description": desc, "color": color}
            for _idx, (code, label_zh, desc, color) in sorted(spec["class_map"].items())
        ],
    }

    (out_dir / "schema.json").write_text(
        json.dumps(schema, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (out_dir / "samples.jsonl").write_text(
        "\n".join(json.dumps(row, ensure_ascii=False) for row in samples) + "\n",
        encoding="utf-8",
    )
    print(
        f"  [done] {len(samples)} 张图片（{total_bytes / 1e6:.2f} MB），"
        f"{len(schema['labels'])} 类 -> {out_dir}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="构建 HuggingFace 多分类视觉决策测评集")
    parser.add_argument(
        "--dataset",
        default="all",
        help=f"数据集 ID（all 或 {', '.join(DATASETS.keys())}）",
    )
    parser.add_argument("--seed", type=int, default=42, help="固定抽样种子（默认 42）")
    parser.add_argument("--max-side", type=int, default=448, help="图片长边上限（默认 448px）")
    args = parser.parse_args()

    targets = list(DATASETS.keys()) if args.dataset == "all" else [d.strip() for d in args.dataset.split(",") if d.strip()]
    for ds in targets:
        if ds not in DATASETS:
            raise SystemExit(f"未知数据集：{ds}（可选：{', '.join(DATASETS.keys())}）")
        build_dataset(ds, seed=args.seed, max_side=args.max_side)


if __name__ == "__main__":
    main()
