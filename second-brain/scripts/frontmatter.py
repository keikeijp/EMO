"""Obsidianノートの YAML frontmatter を読む最小実装（外部依存なし）。

`key: value`、`key: [a, b]` の2形式だけ扱えれば足りるので、PyYAMLは入れていない。
"""

import re


def parse_note(path):
    """(frontmatter dict, body str) を返す。"""
    with open(path, encoding="utf-8") as f:
        text = f.read()
    return parse_text(text)


def parse_text(text):
    if not text.startswith("---"):
        return {}, text
    m = re.match(r"^---\s*\n(.*?)\n---\s*\n?(.*)$", text, re.S)
    if not m:
        return {}, text
    return parse_block(m.group(1)), m.group(2)


def parse_block(block):
    data = {}
    for line in block.splitlines():
        line = line.rstrip()
        if not line or line.lstrip().startswith("#") or ":" not in line:
            continue
        key, _, raw = line.partition(":")
        data[key.strip()] = coerce(raw.strip())
    return data


def coerce(raw):
    # 行末コメントを落とす（値がクォートされていない場合のみ）
    if not raw.startswith(("'", '"', "[")) and "#" in raw:
        raw = raw.split("#", 1)[0].strip()
    if raw in ("", "null", "~"):
        return None
    if raw.startswith("[") and raw.endswith("]"):
        inner = raw[1:-1].strip()
        return [coerce(x.strip()) for x in inner.split(",")] if inner else []
    if len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in "\"'":
        return raw[1:-1]
    low = raw.lower()
    if low in ("true", "false"):
        return low == "true"
    try:
        return int(raw)
    except ValueError:
        pass
    try:
        return float(raw)
    except ValueError:
        return raw
