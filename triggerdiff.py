"""Offline comparison of Zendesk ticket triggers. Python 3.10+."""
import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, allow_nan=False)


def index(data, mapping):
    if isinstance(data, dict):
        if data.get("next_page") or (data.get("meta") or {}).get("has_more"):
            raise ValueError("Incomplete export: combine all pages first")
        data = data["triggers"]
    if not isinstance(data, list):
        raise ValueError("Expected a trigger list")
    groups = defaultdict(list)
    for item in data:
        title = item["title"]
        if not isinstance(title, str) or not title.strip():
            raise ValueError("Missing trigger title")
        if type(item["active"]) is not bool:
            raise ValueError("Expected boolean active")
        if "position" in item and type(item["position"]) is not int:
            raise ValueError("Invalid position")
        conditions = item["conditions"]
        if not isinstance(conditions, dict) or set(conditions) - {"all","any"}:
            raise ValueError("Invalid conditions")
        rule = {"active": item["active"], "position": item.get("position")}
        for key in ("all", "any", "actions"):
            entries = item["actions"] if key == "actions" else conditions.get(key, [])
            if not isinstance(entries, list):
                raise ValueError("Expected a list of rules")
            normalized = []
            for entry in entries:
                field = entry["field"]
                if not isinstance(field, str) or not field:
                    raise ValueError("Invalid field")
                if key != "actions" and not isinstance(entry["operator"], str):
                    raise ValueError("Invalid operator")
                value = entry["value"]
                if field in mapping and type(value) in (int, str):
                    value = mapping[field].get(str(value), value)
                normalized.append(canonical(dict(entry, value=value)))
            rule[key] = normalized if key == "actions" else sorted(normalized)
        groups[title].append(rule)
    return groups


def compare(source, target, mapping=None):
    mapping = {} if mapping is None else mapping
    if not isinstance(mapping, dict) or any(
        not isinstance(m, dict) or any(type(v) not in (int, str) for v in m.values())
        for m in mapping.values()
    ):
        raise ValueError("Invalid field mapping")
    left, right = index(source, mapping), index(target, {})
    results = []
    for title in sorted(left.keys() | right.keys()):
        a, b = left[title], right[title]
        fields = []
        if max(len(a), len(b)) > 1:
            status = "ambiguous"
        elif not a or not b:
            status = "target_only" if b else "source_only"
        else:
            fields = [key for key in a[0] if a[0][key] != b[0][key]]
            status = "changed" if fields else "matched"
        results.append({"title": title, "status": status, "fields": fields})
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source")
    parser.add_argument("target")
    parser.add_argument("--map", dest="mapping")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    try:
        rows = compare(load(args.source), load(args.target),
                       load(args.mapping) if args.mapping else {})
    except (ValueError, OSError, KeyError, TypeError, AttributeError) as exc:
        print("Invalid or incomplete input. Check files and schema:", type(exc).__name__,
              file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(rows, ensure_ascii=False, indent=2))
    else:
        for row in rows:
            print(row["status"].ljust(12), canonical(row["title"]), ", ".join(row["fields"]))
        print(f"{len(rows)} titles reviewed")
    return int(any(row["status"] != "matched" for row in rows))


if __name__ == "__main__":
    sys.exit(main())
