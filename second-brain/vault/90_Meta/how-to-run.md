---
type: meta
tags: [meta]
---

# 運用フロー（毎回この順で回す）

```
[1] 情報を入れる      10_Self / 20_Company を埋める（初回だけ気合を入れる）
        ↓
[2] 企業リストを流す   python3 scripts/import_companies.py --csv data/companies.csv
        ↓
[3] 文脈を1枚にする    python3 scripts/build_context.py --top 40
        ↓
[4] STEP1 パターン抽出  50_Prompts/01_pattern-extraction.md
        ↓
[5] STEP2 案を20個出す  50_Prompts/02_idea-generation.md
        ↓
[6] STEP3 採点して5つに  50_Prompts/03_scoring.md → 40_Ideas/ に保存
        ↓
[7] 並べ替え           python3 scripts/rank_ideas.py
        ↓
[8] STEP4 90日計画      50_Prompts/04_deep-dive.md（上位1〜2案だけ）
        ↓
[9] 週次で更新          50_Prompts/05_weekly-refresh.md
```

## 精度を落とさないためのコツ

1. **制約条件（20_Company/constraints.md）を必ず埋める。** ここが空だとAIは実行不可能な絵空事を出す。
2. **失敗事例を書く。** 勝ちパターンより負けパターンの方が案の質を上げる。
3. **企業リストは絞って渡す。** 全件流すよりも「一人当たり営業利益が高い上位40社」の方が良い案が出る。
4. **出た案は必ずノート化して採点する。** チャット画面に流したままだと資産にならない。
5. **月1回はSTEP1からやり直す。** 儲かりパターンは陳腐化する。
