# このディレクトリについて

Obsidian で「第二の脳」を作り、高収益企業リストと自社資産を突き合わせて新規事業案を生成するための仕組み。

## 作業する時のルール

- 金額は frontmatter では必ず円単位の整数（`*_jpy`）で扱う。表示用の整形は `scripts/build_context.py` の `yen()` で行う。
- スクリプトは Python 3 標準ライブラリのみ。外部依存を増やさない。
- `vault/30_Market/companies/*.md` と `data/*.csv` は購入データなので**絶対にコミットしない**（.gitignore 済み）。
- 事業案ノートのスコア軸は `entry_ease` / `fit` / `profit_potential` / `durability` / `risk` の5つ。`risk` だけ高いほど悪い。

## よく使うコマンド

```bash
python3 scripts/import_companies.py --csv data/companies.csv --revenue-scale 1000000
python3 scripts/build_context.py --top 40
python3 scripts/rank_ideas.py
```
