#!/usr/bin/env python3
"""調査会社から買った企業リスト(CSV)を Obsidian ノートに変換する。

使い方:
    python3 scripts/import_companies.py --csv data/companies.csv
    python3 scripts/import_companies.py --csv data/companies.csv --revenue-scale 1000000

日本語・英語どちらのヘッダーでも拾えるようにエイリアスを持たせている。
足りない列があってもエラーにはせず、埋まっている項目だけでノートを作る。
"""

import argparse
import csv
import datetime
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import jpnum  # noqa: E402

# CSVヘッダーのゆらぎ吸収。左が正規名、右が受け付ける表記。
ALIASES = {
    "name": ["会社名", "企業名", "商号", "name", "company", "company_name"],
    "established": ["設立", "設立年", "設立年月日", "創業", "established", "founded"],
    "industry": ["業種", "業界", "業種分類", "industry", "sector"],
    "description": ["事業内容", "事業概要", "概要", "description", "business"],
    "revenue": ["売上高", "年商", "売上", "revenue", "sales"],
    "operating_profit": ["営業利益", "利益", "経常利益", "operating_profit", "profit"],
    "employees": ["従業員数", "社員数", "従業員", "employees", "headcount"],
    "capital": ["資本金", "capital"],
    "location": ["所在地", "本社所在地", "住所", "location", "address"],
    "url": ["URL", "HP", "ホームページ", "url", "website"],
    "funding": ["調達額", "資金調達", "funding"],
    "note": ["備考", "メモ", "note", "remarks"],
}


def build_header_map(fieldnames):
    """CSVの実ヘッダー -> 正規名 のマップを作る。"""
    mapping = {}
    for raw in fieldnames or []:
        key = jpnum.normalize(raw).lower().replace(" ", "")
        for canonical, variants in ALIASES.items():
            if key in [jpnum.normalize(v).lower().replace(" ", "") for v in variants]:
                mapping[raw] = canonical
                break
    return mapping


def slugify(name):
    """ファイル名として安全な文字列にする（日本語はそのまま残す）。"""
    s = jpnum.normalize(name)
    s = re.sub(r'[\\/:*?"<>|#^\[\]]', "", s)
    s = re.sub(r"\s+", "_", s).strip("._")
    return s[:80] or "unknown"


def yaml_value(v):
    if v is None:
        return "null"
    if isinstance(v, float):
        return f"{v:.4f}".rstrip("0").rstrip(".") if v % 1 else str(int(v))
    if isinstance(v, int):
        return str(v)
    s = str(v).replace('"', "'")
    return f'"{s}"'


def render_note(row, this_year):
    """1社分のノート本文を組み立てる。"""
    name = row.get("name") or "（社名不明）"
    year = jpnum.parse_year(row.get("established", ""))
    revenue = row.get("_revenue")
    profit = row.get("_profit")
    employees = row.get("_employees")

    fm = {
        "type": "company",
        "name": name,
        "established": row.get("established") or None,
        "established_year": year,
        "years_since_founding": (this_year - year) if year else None,
        "industry": row.get("industry") or None,
        "revenue_jpy": revenue,
        "operating_profit_jpy": profit,
        "employees": employees,
        "capital_jpy": row.get("_capital"),
        "location": row.get("location") or None,
        "url": row.get("url") or None,
    }
    if revenue and profit:
        fm["operating_margin"] = round(profit / revenue, 4)
    if profit and employees:
        fm["profit_per_employee_jpy"] = round(profit / employees)

    industry_tag = re.sub(r"\s+", "-", jpnum.normalize(row.get("industry") or "unknown"))
    lines = ["---"]
    for k, v in fm.items():
        lines.append(f"{k}: {yaml_value(v)}")
    lines.append(f"tags: [market/company, industry/{industry_tag}]")
    lines.append("---")
    lines.append("")
    lines.append(f"# {name}")
    lines.append("")
    if row.get("description"):
        lines += ["## 事業内容", "", row["description"], ""]
    if row.get("funding"):
        lines += [f"- 調達額: {row['funding']}"]
    if row.get("note"):
        lines += [f"- 備考: {row['note']}"]
    lines += [
        "",
        "## なぜ儲かっているのか（AIに埋めさせる）",
        "",
        "- 利益の源泉:",
        "- 人を増やさずに売上が伸びる仕組み:",
        "- 立ち上げに必要だったもの（資金/免許/人脈/在庫/技術）:",
        "",
        "## 自社から見た参入可能性",
        "",
        "- 真似できる部分:",
        "- 真似できない部分:",
        "- 自社資産で代替できるもの（[[assets]]）:",
        "",
    ]
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", required=True, help="調査会社から買った企業リストCSV")
    ap.add_argument("--out", default="vault/30_Market/companies", help="出力先フォルダ")
    ap.add_argument("--encoding", default=None, help="CSVの文字コード（既定: utf-8-sig→cp932の順で試行）")
    ap.add_argument("--revenue-scale", type=int, default=1, help="単位表記が無い金額列（売上・利益・資本金）の倍率。列が百万円単位なら 1000000")
    ap.add_argument("--overwrite", action="store_true", help="既存ノートを上書きする")
    args = ap.parse_args()

    encodings = [args.encoding] if args.encoding else ["utf-8-sig", "cp932"]
    rows, header_map = None, None
    for enc in encodings:
        try:
            with open(args.csv, encoding=enc, newline="") as f:
                reader = csv.DictReader(f)
                header_map = build_header_map(reader.fieldnames)
                rows = list(reader)
            break
        except UnicodeDecodeError:
            continue
    if rows is None:
        sys.exit(f"CSVの文字コードを判定できませんでした: {args.csv}")

    if "name" not in header_map.values():
        sys.exit(
            "会社名の列が見つかりません。ヘッダーに『会社名』『企業名』『name』のいずれかを付けてください。\n"
            f"検出したヘッダー: {list(header_map.keys())}"
        )

    os.makedirs(args.out, exist_ok=True)
    this_year = datetime.date.today().year
    written = skipped = 0

    for raw in rows:
        row = {}
        for k, v in raw.items():
            canonical = header_map.get(k)
            if canonical:
                row[canonical] = jpnum.normalize(v)
        if not row.get("name"):
            continue

        row["_revenue"] = jpnum.parse_amount(row.get("revenue"), args.revenue_scale)
        row["_profit"] = jpnum.parse_amount(row.get("operating_profit"), args.revenue_scale)
        row["_capital"] = jpnum.parse_amount(row.get("capital"), args.revenue_scale)
        row["_employees"] = jpnum.parse_int(row.get("employees"))

        path = os.path.join(args.out, slugify(row["name"]) + ".md")
        if os.path.exists(path) and not args.overwrite:
            skipped += 1
            continue
        with open(path, "w", encoding="utf-8") as f:
            f.write(render_note(row, this_year))
        written += 1

    print(f"生成: {written}件 / スキップ(既存): {skipped}件 -> {args.out}")
    if skipped:
        print("上書きしたい場合は --overwrite を付けてください。")


if __name__ == "__main__":
    main()
