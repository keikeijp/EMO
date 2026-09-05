---
type: index
tags: [market/index]
---

# 爆益企業リスト（調査会社データの取り込み先）

`scripts/import_companies.py` で CSV から自動生成されたノートがこのフォルダに入る。
実データは `.gitignore` 済み（このindexだけコミットされる）。

## 一人当たり営業利益ランキング（Dataviewプラグイン必須）

```dataview
TABLE
  industry AS "業種",
  years_since_founding AS "設立から",
  revenue_jpy AS "売上(円)",
  operating_profit_jpy AS "営業利益(円)",
  profit_per_employee_jpy AS "一人当たり利益(円)",
  operating_margin AS "営業利益率"
FROM "30_Market/companies"
WHERE type = "company" AND profit_per_employee_jpy
SORT profit_per_employee_jpy DESC
LIMIT 50
```

## 設立3年以内 × 高利益率

```dataview
TABLE industry AS "業種", operating_margin AS "利益率", operating_profit_jpy AS "営業利益(円)"
FROM "30_Market/companies"
WHERE type = "company" AND years_since_founding <= 3 AND operating_margin >= 0.2
SORT operating_profit_jpy DESC
```

## 業種別の社数

```dataview
TABLE length(rows) AS "社数", round(average(rows.operating_margin), 3) AS "平均利益率"
FROM "30_Market/companies"
WHERE type = "company"
GROUP BY industry
SORT length(rows) DESC
```
