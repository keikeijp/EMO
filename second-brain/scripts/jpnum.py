"""日本語表記の金額・数値を数値(円/整数)に正規化するユーティリティ。

調査会社のCSVは「1,200百万円」「12億3000万」「1.2億円」「3,500」など表記が揺れるので、
取り込み時にここで吸収する。
"""

import re
import unicodedata

_UNITS = [("兆", 10**12), ("億", 10**8), ("万", 10**4), ("千", 10**3)]
_SCALES = {"百万円": 10**6, "百万": 10**6, "千円": 10**3, "億円": 10**8, "万円": 10**4}


def normalize(text):
    """全角→半角、空白除去。"""
    if text is None:
        return ""
    return unicodedata.normalize("NFKC", str(text)).strip()


def parse_amount(text, default_scale=1):
    """金額文字列を円単位の float で返す。解釈できなければ None。

    default_scale: 単位表記が無い数値をどの単位とみなすか（例: 列が百万円単位なら 10**6）。
    """
    s = normalize(text).replace(",", "").replace(" ", "")
    if not s or s in {"-", "―", "N/A", "NA", "不明", "非公開"}:
        return None

    sign = -1 if s.startswith("△") or s.startswith("▲") or s.startswith("-") else 1
    s = s.lstrip("△▲-")

    # 「1,200百万円」のような明示的スケール
    for suffix, scale in _SCALES.items():
        if s.endswith(suffix):
            body = s[: -len(suffix)]
            value = _parse_kanji_number(body)
            return sign * value * scale if value is not None else None

    s = s.rstrip("円")
    value = _parse_kanji_number(s)
    if value is None:
        return None
    # 億・万などの漢数字単位を含んでいた場合は既に円単位になっている
    if any(u in s for u, _ in _UNITS):
        return sign * value
    return sign * value * default_scale


def _parse_kanji_number(s):
    """「12億3000万」「1.2億」「3500」を数値化する。"""
    s = s.strip()
    if not s:
        return None
    if not any(u in s for u, _ in _UNITS):
        try:
            return float(s)
        except ValueError:
            return None

    total = 0.0
    rest = s
    for unit, mult in _UNITS:
        if unit in rest:
            head, rest = rest.split(unit, 1)
            try:
                total += float(head or 0) * mult
            except ValueError:
                return None
    if rest:
        try:
            total += float(rest)
        except ValueError:
            pass
    return total


def parse_int(text):
    """従業員数などの整数。"""
    s = normalize(text).replace(",", "")
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    return int(float(m.group())) if m else None


def parse_year(text):
    """設立年を西暦4桁で返す。「2022年4月」「2022/04/01」「令和4年」に対応。"""
    s = normalize(text)
    m = re.search(r"(19|20)\d{2}", s)
    if m:
        return int(m.group())
    m = re.search(r"令和(\d+)", s)
    if m:
        return 2018 + int(m.group(1))
    m = re.search(r"平成(\d+)", s)
    if m:
        return 1988 + int(m.group(1))
    return None
