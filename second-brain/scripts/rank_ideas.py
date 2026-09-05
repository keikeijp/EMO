#!/usr/bin/env python3
"""40_Ideas の事業案ノートを採点して順位表を作る。

    python3 scripts/rank_ideas.py

総合点 = 参入容易性×0.25 + 自社適合×0.25 + 収益×0.30 + 防御力×0.15 + (6-リスク)×0.05
重みは --weights で上書きできる（例: --weights entry_ease=0.4,profit_potential=0.2）。
"""

import argparse
import glob
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from frontmatter import parse_note  # noqa: E402

DEFAULT_WEIGHTS = {
    "entry_ease": 0.25,
    "fit": 0.25,
    "profit_potential": 0.30,
    "durability": 0.15,
    "risk": 0.05,  # リスクは (6 - risk) に変換してから掛ける
}
LABELS = {
    "entry_ease": "参入容易性",
    "fit": "自社適合",
    "profit_potential": "収益",
    "durability": "防御力",
    "risk": "リスク",
}


def score(fm, weights):
    total = 0.0
    for key, w in weights.items():
        v = fm.get(key)
        if not isinstance(v, (int, float)):
            v = 3  # 未記入は中央値扱い
        total += (6 - v) * w if key == "risk" else v * w
    return round(total, 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="vault/40_Ideas")
    ap.add_argument("--out", default="vault/40_Ideas/_ranking.md")
    ap.add_argument("--include-killed", action="store_true", help="status: killed の案も含める")
    ap.add_argument("--weights", default="", help="例: entry_ease=0.4,risk=0.1")
    args = ap.parse_args()

    weights = dict(DEFAULT_WEIGHTS)
    for pair in filter(None, args.weights.split(",")):
        key, _, val = pair.partition("=")
        key = key.strip()
        if key not in weights:
            sys.exit(f"未知の軸です: {key}（使えるのは {', '.join(weights)}）")
        weights[key] = float(val)

    ideas = []
    for path in sorted(glob.glob(os.path.join(args.dir, "*.md"))):
        if os.path.basename(path).startswith("_"):
            continue
        fm, _ = parse_note(path)
        if fm.get("type") != "idea":
            continue
        if fm.get("status") == "killed" and not args.include_killed:
            continue
        fm["_name"] = fm.get("name") or os.path.splitext(os.path.basename(path))[0]
        fm["_score"] = score(fm, weights)
        ideas.append(fm)

    ideas.sort(key=lambda x: x["_score"], reverse=True)

    header = "| # | 案 | " + " | ".join(LABELS[k] for k in DEFAULT_WEIGHTS) + " | 初期投資 | 黒字化 | 総合 |"
    sep = "|---" * (len(DEFAULT_WEIGHTS) + 5) + "|"
    lines = [
        "---",
        "type: index",
        "tags: [idea/ranking]",
        "---",
        "",
        "# 事業案ランキング（自動生成 / scripts/rank_ideas.py）",
        "",
        "重み: " + ", ".join(f"{LABELS[k]} {v}" for k, v in weights.items()),
        "",
        header,
        sep,
    ]
    for i, idea in enumerate(ideas, 1):
        cost = idea.get("initial_cost_jpy")
        months = idea.get("months_to_breakeven")
        lines.append(
            "| {} | [[{}]] | {} | {} | {} | {} |".format(
                i,
                idea["_name"],
                " | ".join(str(idea.get(k, "-")) for k in DEFAULT_WEIGHTS),
                f"{cost:,}円" if isinstance(cost, (int, float)) else "-",
                f"{months}ヶ月" if months else "-",
                idea["_score"],
            )
        )
    if not ideas:
        lines.append("| - | （事業案ノートがまだありません） | " + " | ".join(["-"] * (len(DEFAULT_WEIGHTS) + 3)) + " |")

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print("\n".join(lines[9:]))
    print(f"\n-> {args.out} に保存しました（{len(ideas)}件）")


if __name__ == "__main__":
    main()
