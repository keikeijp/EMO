# 動作確認スクリプト

Playwright（Chromium）で30種類すべてを実際に操作し、状態変化を検証します。

```bash
# リポジトリ直下で静的サーバーを起動（例）
npx http-server -p 8123 -s .
# Playwright はローカル依存でもグローバル（npm i -g playwright）でも可。BASE で配信元を変更できます
node ui-details/test/interact.mjs   # 拡大表示で全30種を操作（60チェック）
node ui-details/test/mobile.mjs     # スマホ幅・タッチ・タブレット列数・動き削減・キーボード（26チェック）
```

スクリーンショットは `ui-details/test/shots/` に出力されます（gitignore 済み）。
