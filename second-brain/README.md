# 第二の脳 → 儲かる新規事業案ジェネレータ

Obsidian に自分と自社の情報を入れて「第二の脳」を作り、そこに **設立から日が浅いのに爆益を出している企業のリスト**（調査会社から購入したCSV）を流し込んで、
**参入が容易 × 自社の資産が効く × 儲かる** 新規事業案を AI に量産させるための一式。

```
自分と自社の情報 ──┐
                    ├──> context.md ──> AI（STEP1〜4）──> 採点済みの事業案 ──> 90日検証計画
高収益企業リスト ──┘
```

## セットアップ

1. Obsidian で `second-brain/vault` を Vault として開く（推奨プラグイン: **Dataview**）
2. Python 3 があれば追加インストールは不要（**外部ライブラリは一切使っていない**）

## 使い方

### STEP 0. 自分と自社を書き出す（ここが一番大事）

以下のテンプレートを埋める。ここが空だと、AIは実行不可能な一般論しか出さない。

| ファイル | 何を書くか |
|---|---|
| `vault/10_Self/profile.md` | 強み、使える金と時間、リスク許容度、やりたくないこと |
| `vault/10_Self/track-record.md` | 過去の事業の勝ち負けと、その構造的な理由 |
| `vault/20_Company/company-profile.md` | 売上構成、粗利、キャッシュ、人員 |
| `vault/20_Company/assets.md` | **資産棚卸し**（顧客リスト、チャネル、許認可、人材、データ、与信） |
| `vault/20_Company/constraints.md` | **制約条件**（初期投資上限、黒字化までの期限、撤退基準） |

> 「参入が容易かどうか」は市場ではなく **自社が既に持っているもの** で決まる。
> `assets.md` が厚いほど、「自分だけが楽に勝てる案」が出てくる。

### STEP 1. 買った企業リストを取り込む

CSV を `data/companies.csv` に置いて実行する。ヘッダーは日本語でも英語でもよい
（`会社名` / `設立` / `業種` / `事業内容` / `売上高` / `営業利益` / `従業員数` / `資本金` / `所在地` / `URL`）。

```bash
python3 scripts/import_companies.py --csv data/companies.csv --revenue-scale 1000000
```

- 1社1ノートで `vault/30_Market/companies/` に生成される
- `1,200百万円` `12億3000万` `△500万円` `令和4年` といった表記揺れは自動で吸収
- **営業利益率**と**一人当たり営業利益**を自動計算する（少人数で爆益＝真似する価値のある構造）
- `--revenue-scale` は金額列の単位。列が百万円単位なら `1000000`、円単位そのままなら省略

動作確認は同梱のサンプルでできる:

```bash
python3 scripts/import_companies.py --csv data/sample_companies.csv --revenue-scale 1000000
```

### STEP 2. AIに渡す1枚を作る

```bash
python3 scripts/build_context.py --top 40
```

`context.md` に「自分・自社の全情報」＋「一人当たり営業利益の高い上位40社の表」がまとまる。
**企業を全件流すより、上位に絞ったほうが良い案が出る**（コンテキストが薄まらないため）。

並び替えは `--sort-by operating_margin` などで変更できる。

### STEP 3. AIに投げる（プロンプトは vault 内にある）

`context.md` を貼った同じスレッドで、以下を順番に投げる。

| | プロンプト | 出るもの |
|---|---|---|
| STEP1 | `vault/50_Prompts/01_pattern-extraction.md` | 儲かりパターン8〜12個と、その利益の源泉 |
| STEP2 | `vault/50_Prompts/02_idea-generation.md` | 自社資産と掛け合わせた事業案20個 |
| STEP3 | `vault/50_Prompts/03_scoring.md` | 5軸採点 → 上位5案を Obsidian 形式で出力 |
| STEP4 | `vault/50_Prompts/04_deep-dive.md` | 1案の90日検証計画・撤退基準 |
| 週次 | `vault/50_Prompts/05_weekly-refresh.md` | 脳のアップデート指示 |

Claude Code を使う場合は、このディレクトリで `claude` を起動して
「`context.md` と `vault/50_Prompts/01_pattern-extraction.md` を読んで実行して」と言えばファイルを直接読ませられる。

### STEP 4. 出た案を採点して並べる

STEP3の出力を `vault/40_Ideas/` に保存してから:

```bash
python3 scripts/rank_ideas.py
```

```
総合点 = 参入容易性×0.25 + 自社適合×0.25 + 収益ポテンシャル×0.30 + 防御力×0.15 + (6-リスク)×0.05
```

重みは自分の方針に合わせて変えられる（スピード重視なら参入容易性を上げる）:

```bash
python3 scripts/rank_ideas.py --weights entry_ease=0.4,profit_potential=0.2
```

## ファイル構成

```
second-brain/
├── vault/                    # Obsidian Vault
│   ├── 10_Self/              # 自分
│   ├── 20_Company/           # 自社（資産棚卸し・制約条件）
│   ├── 30_Market/companies/  # 買った企業リスト（自動生成・gitignore）
│   ├── 40_Ideas/             # 事業案
│   ├── 50_Prompts/           # STEP1〜5のプロンプト
│   └── 90_Meta/              # 運用ルール
├── scripts/
│   ├── import_companies.py   # CSV → Obsidianノート
│   ├── build_context.py      # Vault → context.md
│   ├── rank_ideas.py         # 事業案の採点・順位表
│   ├── frontmatter.py        # YAML frontmatter パーサ（依存なし）
│   └── jpnum.py              # 「12億3000万」などの正規化
└── data/
    └── sample_companies.csv  # 動作確認用のダミーデータ
```

## 注意

- **購入データと自社の実数字はコミットされない**ように `.gitignore` 済み。リポジトリを public にする場合は特に確認すること。
- 調査会社のデータは購入契約上、再配布が禁止されていることが多い。第三者へのAPI送信も契約次第では制限に触れるため、利用規約を確認してから使うこと。
- AIの出力は仮説であって事実ではない。数字は必ず一次情報で裏を取る。
