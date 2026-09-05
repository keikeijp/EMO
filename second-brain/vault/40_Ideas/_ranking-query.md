---
type: index
tags: [idea/index]
---

# 事業案ランキング

`python3 scripts/rank_ideas.py` を回すと `40_Ideas/_ranking.md` が生成される。
Dataviewプラグインを入れているならこちらでもリアルタイムに見られる。

```dataview
TABLE
  entry_ease AS "参入容易性",
  fit AS "自社適合",
  profit_potential AS "収益",
  durability AS "防御力",
  risk AS "リスク",
  round((entry_ease * 0.25 + fit * 0.25 + profit_potential * 0.3 + durability * 0.15 + (6 - risk) * 0.05), 2) AS "総合"
FROM "40_Ideas"
WHERE type = "idea" AND status != "killed"
SORT (entry_ease * 0.25 + fit * 0.25 + profit_potential * 0.3 + durability * 0.15 + (6 - risk) * 0.05) DESC
```
