# Figma 向け素材 — 触れるディテール、30。

各パーツの代表的な2状態（A / B）を編集可能なSVGとして書き出しています。
`sheet.svg` は60状態を1枚に並べたコンタクトシートです（FigmaにドラッグするとフレームとしてImportされます）。

## 配色

| 名前 | 値 |
|---|---|
| paper | `#ffffff` |
| light grey | `#f7f8fa` |
| charcoal | `#1b1e23` |
| ink | `#14161a` |
| cobalt | `#1a4dff` |
| cobalt 2 | `#4d78ff` |
| orange | `#ff6a1a` |
| lime | `#c6ff2e` |
| lime 2 | `#9ee600` |
| chrome hi/mid/lo | `#f4f5f7 / #a9aeb6 / #7f858e` |

## 一覧

| No. | 名前 | English | カテゴリー | ステージ | 状態 A | 状態 B | 使用色 |
|---|---|---|---|---|---|---|---|
| 01 | クローム・ダイヤル | Chrome Dial | 質感 | dark | 35% | 80% | chrome, cobalt2, lime |
| 02 | メタル・トグル | Metal Toggle | 質感 | dark | OFF | ON | chrome, cobalt, lime |
| 03 | ホログラム・カード | Holographic Card | 質感 | dark | rest | tilt | charcoal, foil, gold |
| 04 | ピール・チケット | Peel Ticket | 質感 | light | flat | peeled | paper, cobalt, orange |
| 05 | リキッド・タブ | Liquid Tab | 質感 | dark | tab 1 | tab 3 (moving) | glass, cobalt, lime |
| 06 | エッジ・ライト | Edge Light | 質感 | dark | orbit | flare | panel, cobalt, lime |
| 07 | スプリング・スライダー | Spring Slider | 操作 | dark | 40 | 75 | chrome, cobalt |
| 08 | プレッシャー・ボタン | Pressure Button | 操作 | light | up | pressed | paper, grey, cobalt |
| 09 | スライド・トゥ・センド | Slide to Send | 操作 | dark | idle | sent | chrome, cobalt, lime |
| 10 | マグネティック・ボタン | Magnetic Button | 操作 | dark | rest | attracted | cobalt, lime |
| 11 | シャッター・トグル | Shutter Toggle | 操作 | dark | open | closed | metal, cobalt |
| 12 | モーフ・プレイヤー | Morph Player | 操作 | dark | play | pause | chrome, cobalt2, lime |
| 13 | マグネット・ドック | Magnet Dock | ナビゲーション | dark | rest | hover + lift | glass, cobalt2, orange, lime |
| 14 | モーフ・メニュー | Morph Menu | ナビゲーション | light | button | menu | ink, paper, cobalt |
| 15 | オービタル・メニュー | Orbital Menu | ナビゲーション | dark | closed | open | chrome, charcoal3, cobalt |
| 16 | スタック・ブラウザー | Stack Browser | ナビゲーション | dark | stacked | swiping | cobalt, orange, lime2, graphite |
| 17 | セグメント・レール | Segment Rail | ナビゲーション | light | Day | moving to Year | paper, grey, cobalt |
| 18 | コンテキスト・ツールバー | Context Toolbar | ナビゲーション | dark | collapsed | expanded | chrome, charcoal2, cobalt |
| 19 | ドット・チャート | Dot Chart | 情報表示 | light | rest | hover column | ink, cobalt, lime |
| 20 | スペクトラム・ミキサー | Spectrum Mixer | 情報表示 | dark | balanced | high boosted | cobalt2, lime, orange, chrome |
| 21 | スプリット・フラップ | Split Flap | 情報表示 | dark | 0030 | flipping to 0031 | charcoal3, paper |
| 22 | ラジアル・プログレス | Radial Progress | 情報表示 | dark | 64% | 92% | cobalt2, lime |
| 23 | ミニ・カレンダー | Mini Calendar | 情報表示 | light | Sep 12 selected | Sep 24 selected | paper, cobalt, orange |
| 24 | サーマル・ゲージ | Thermal Gauge | 情報表示 | dark | 42° warm | 90° hot | cobalt, lime, orange |
| 25 | スクラッチ・パス | Scratch Path | フィードバック | light | coated | scratched | coat, ink, lime |
| 26 | フォーカス・リング | Focus Ring | フィードバック | dark | holding 45% | confirmed | chrome, cobalt2, lime |
| 27 | シンク・ボタン | Sync Button | フィードバック | dark | idle | done | cobalt, charcoal2, lime |
| 28 | スタック・トースト | Stack Toast | フィードバック | light | stacked | expanded | paper, cobalt, lime2, orange |
| 29 | フォルダー・スタック | Folder Stack | フィードバック | light | closed | open | cobalt, paper, orange, lime2 |
| 30 | リプレイ・タイムライン | Replay Timeline | フィードバック | dark | paused 0:00 | scrubbing 0:24 | cobalt2, lime, chrome |

## ファイル

`svg/NN-id--a.svg` / `svg/NN-id--b.svg`（260×180、共通のグラデーション定義を各ファイルに内包）。

再生成: `node figma/generate.mjs`
