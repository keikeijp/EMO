#!/usr/bin/env python3
"""Vault の中身を1枚のコンテキストファイルにまとめて、AIに丸ごと投げられるようにする。

    python3 scripts/build_context.py --top 40 --out context.md

自分・自社の情報は全文、企業ノートは「利益効率が高い順」に上位N社を要約行で入れる。
（企業を全部入れるとコンテキストが溢れて、AIの出力精度が落ちるため）
"""

import argparse
import glob
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from frontmatter import parse_note  # noqa: E402

FULL_DIRS = ["10_Self", "20_Company", "90_Meta"]


def yen(v):
    """円を人間が読める単位に。"""
    if v is None:
        return "-"
    v = float(v)
    if abs(v) >= 10**8:
        return f"{v / 10**8:.2f}億円"
    if abs(v) >= 10**4:
        return f"{v / 10**4:.0f}万円"
    return f"{v:.0f}円"


def collect_full(vault):
    chunks = []
    for d in FULL_DIRS:
        for path in sorted(glob.glob(os.path.join(vault, d, "**", "*.md"), recursive=True)):
            base = os.path.basename(path)
            if base.startswith("_"):
                continue
            with open(path, encoding="utf-8") as f:
                body = f.read().strip()
            if not body:
                continue
            rel = os.path.relpath(path, vault)
            chunks.append(f"### ファイル: {rel}\n\n{body}\n")
    return chunks


def collect_companies(vault, top, sort_key):
    rows = []
    for path in sorted(glob.glob(os.path.join(vault, "30_Market", "companies", "*.md"))):
        if os.path.basename(path).startswith("_"):
            continue
        fm, body = parse_note(path)
        if fm.get("type") != "company":
            continue
        fm["_path"] = path
        fm["_desc"] = extract_section(body, "事業内容")
        rows.append(fm)

    rows.sort(key=lambda r: (r.get(sort_key) if isinstance(r.get(sort_key), (int, float)) else -1), reverse=True)
    return rows[:top] if top else rows


def extract_section(body, heading):
    m = re.search(rf"^##\s*{re.escape(heading)}\s*$(.*?)(?=^##\s|\Z)", body, re.M | re.S)
    return " ".join(m.group(1).split()) if m else ""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--vault", default="vault")
    ap.add_argument("--out", default="context.md")
    ap.add_argument("--top", type=int, default=40, help="企業ノートを何社まで含めるか（0で全件）")
    ap.add_argument(
        "--sort-by",
        default="profit_per_employee_jpy",
        choices=["profit_per_employee_jpy", "operating_profit_jpy", "operating_margin", "revenue_jpy"],
        help="企業の並び替え基準",
    )
    args = ap.parse_args()

    parts = [
        "# 第二の脳 コンテキスト",
        "",
        "以下は私自身と自社の情報、および『設立から日が浅いのに高収益を出している企業』のリストです。",
        "この情報だけを前提に、事実と推測を分けて回答してください。",
        "",
        "## 1. 私自身と自社の情報",
        "",
    ]
    full = collect_full(args.vault)
    parts += full if full else ["（未入力。10_Self / 20_Company のテンプレートを埋めてください）", ""]

    companies = collect_companies(args.vault, args.top, args.sort_by)
    parts += ["", f"## 2. 高収益企業リスト（{args.sort_by} 降順・上位{len(companies)}社）", ""]
    if companies:
        parts += [
            "| 会社名 | 業種 | 設立から | 売上 | 営業利益 | 利益率 | 一人当たり利益 | 事業内容 |",
            "|---|---|---|---|---|---|---|---|",
        ]
        for c in companies:
            margin = c.get("operating_margin")
            parts.append(
                "| {} | {} | {} | {} | {} | {} | {} | {} |".format(
                    c.get("name", "-"),
                    c.get("industry", "-"),
                    f"{c['years_since_founding']}年" if c.get("years_since_founding") is not None else "-",
                    yen(c.get("revenue_jpy")),
                    yen(c.get("operating_profit_jpy")),
                    f"{margin * 100:.1f}%" if isinstance(margin, (int, float)) else "-",
                    yen(c.get("profit_per_employee_jpy")),
                    (c.get("_desc") or "")[:120],
                )
            )
    else:
        parts.append("（未取り込み。scripts/import_companies.py でCSVを取り込んでください）")

    parts += ["", "## 3. 制約", "", "20_Company/constraints.md の数字を必ず守ること。", ""]

    text = "\n".join(parts)
    with open(args.out, "w", encoding="utf-8") as f:
        f.write(text)

    print(f"{args.out} を生成しました（{len(text)}文字 / 自社ノート{len(full)}件 / 企業{len(companies)}社）")
    if len(text) > 300000:
        print("警告: 長すぎます。--top を減らしてください。")


if __name__ == "__main__":
    main()
