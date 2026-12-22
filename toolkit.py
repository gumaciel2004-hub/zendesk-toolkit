"""Zendesk Toolkit 0.2.0: read-only inventory and offline comparison."""
import argparse
import base64
import hashlib
import html
import json
import os
import re
import secrets
import sys
import time
import webbrowser
from collections import defaultdict
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from triggerdiff import canonical, compare, load

RESOURCES = ("triggers", "automations", "macros", "groups", "ticket_fields")
CALLBACK = "http://127.0.0.1:8765/callback"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def origin(subdomain):
    if not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", subdomain):
        raise ValueError("Use the Zendesk subdomain only")
    return f"https://{subdomain}.zendesk.com"


def request_json(url, *, token=None, grant=None):
    headers = {"Accept": "application/json"}
    body = None
    if grant is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(grant).encode()
    elif token:
        headers["Authorization"] = "Bearer " + token
    else:
        raise ValueError("Missing authorization")
    req = Request(url, data=body, headers=headers)
    opener = build_opener(NoRedirect)
    for attempt in range(3):
        try:
            with opener.open(req, timeout=30) as response:
                return json.load(response)
        except HTTPError as err:
            delay = err.headers.get("Retry-After", "2")
            if grant or err.code != 429 or attempt == 2 or not delay.isdigit() or int(delay) > 60:
                raise
            time.sleep(int(delay))


def receive(url, state, timeout=180):
    result = []

    class Callback(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            path = urlsplit(self.path)
            params = parse_qs(path.query)
            if (path.path != "/callback" or params.get("state") != [state]
                    or self.headers.get("Host") != "127.0.0.1:8765"):
                self.send_error(400)
                return
            codes = params.get("code", [])
            result.append(codes[0] if len(codes) == 1 and "error" not in params else None)
            self.send_response(200)
            self.send_header("Content-Type", "text/plain")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(b"Return to the terminal. You can close this tab.")

    with HTTPServer(("127.0.0.1", 8765), Callback) as server:
        server.timeout = 1
        deadline = time.monotonic() + timeout
        print("Open locally if your browser does not start:", url, file=sys.stderr)
        webbrowser.open(url)
        while not result and time.monotonic() < deadline:
            server.handle_request()
    if not result or not result[0]:
        raise ValueError("Authorization declined or expired")
    return result[0]


def login(host, client):
    verifier = secrets.token_urlsafe(64)
    digest = hashlib.sha256(verifier.encode()).digest()
    challenge = base64.urlsafe_b64encode(digest).decode().rstrip("=")
    state = secrets.token_urlsafe(32)
    common = dict(client_id=client, scope="read", redirect_uri=CALLBACK)
    params = dict(common, response_type="code", state=state,
                  code_challenge=challenge, code_challenge_method="S256")
    code = receive(host + "/oauth/authorizations/new?" + urlencode(params), state)
    grant = dict(common, grant_type="authorization_code", code=code, code_verifier=verifier)
    data = request_json(host + "/oauth/tokens", grant=grant)
    token = data["access_token"]
    if not isinstance(token, str) or not token or data.get("scope", "read") != "read":
        raise ValueError("Unexpected OAuth response")
    return token


def collect(host, resource, token):
    if resource not in RESOURCES:
        raise ValueError("Unknown resource")
    base = f"{host}/api/v2/{resource}.json"
    url = base + "?page%5Bsize%5D=100"
    rows, seen, ids = [], set(), set()
    while url:
        if url in seen or url.split("?", 1)[0] not in (base, base[:-5]):
            raise ValueError("Unexpected pagination URL")
        seen.add(url)
        page = request_json(url, token=token)
        batch = page[resource]
        if not isinstance(batch, list):
            raise ValueError("Expected array")
        for item in batch:
            if not isinstance(item, dict) or type(item.get("id")) is not int or item["id"] in ids:
                raise ValueError("Missing or duplicate record ID")
            ids.add(item["id"])
            rows.append(item)
        more = page.get("meta", {}).get("has_more")
        if more is False:
            break
        if more is True:
            url = page["links"]["next"]
        elif "next_page" in page:
            url = page["next_page"]
            if url is None:
                break
        elif "next" in page.get("links", {}):
            url = page["links"]["next"]
            if url is None:
                break
        else:
            raise ValueError("Missing pagination metadata")
        if not isinstance(url, str) or not url:
            raise ValueError("Missing next page")
    return rows


def snapshot(subdomain, client):
    host = origin(subdomain)
    token = login(host, client)
    data = {"schema": 1, "captured": datetime.now(timezone.utc).isoformat()}
    for key in RESOURCES:
        data[key] = collect(host, key, token)
        print(f"{key}: {len(data[key])}", file=sys.stderr)
    return data


def summaries(data, key):
    groups = defaultdict(list)
    for item in data:
        name = item["name" if key == "groups" else "title"]
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Missing title")
        groups[name].append({k: canonical(v) for k, v in item.items()
                             if k not in ("id", "url", "created_at", "updated_at")})
    return groups


def differences(a, b, mapping=None):
    if a.get("schema") != 1 or b.get("schema") != 1:
        raise ValueError("Expected two Toolkit inventories")
    rows = []
    for key in RESOURCES:
        if not isinstance(a[key], list) or not isinstance(b[key], list):
            raise ValueError("Missing resource list")
        if key == "triggers":
            rows.extend(dict(row, resource=key) for row in compare(a[key], b[key], mapping))
            continue
        left, right = summaries(a[key], key), summaries(b[key], key)
        for title in sorted(left.keys() | right.keys()):
            x, y = left[title], right[title]
            fields = []
            if max(len(x), len(y)) > 1:
                status = "ambiguous"
            elif not x or not y:
                status = "target_only" if y else "source_only"
            else:
                fields = sorted(k for k in x[0].keys() | y[0].keys() if x[0].get(k) != y[0].get(k))
                status = "changed" if fields else "matched"
            rows.append(dict(resource=key, title=title, status=status, fields=fields))
    return rows


def report(rows):
    count = sum(row["status"] != "matched" for row in rows)
    parts = ['<!doctype html><html lang="en"><meta charset="utf-8">',
             '<meta name="viewport" content="width=device-width, initial-scale=1">',
             '<title>Zendesk Toolkit | Configuration review</title>',
             '<style>body{font:16px system-ui;color:#143b40;margin:5%}table{border-collapse:collapse;width:100%}'
             'td,th{padding:12px;text-align:left;border-bottom:1px solid #cde0df;overflow-wrap:anywhere}'
             'th{background:#123f46;color:white}tr:not(.matched){background:#fff4df}'
             'h1{font-size:1.6rem}section{overflow:auto}</style>',
             '<h1>Zendesk Toolkit · Configuration review</h1>',
             f'<p>{count} of {len(rows)} titles need review. Compare visible records only.</p>',
             '<section><table><thead><tr><th>Resource<th>Title<th>Status<th>Fields</tr></thead><tbody>']
    for row in sorted(rows, key=lambda r: r["status"] == "matched"):
        cells = [row["resource"], row["title"], row["status"], ", ".join(row["fields"])]
        parts.append('<tr class="' + html.escape(row["status"]) + '">' +
                     "".join("<td>" + html.escape(s) + "</td>" for s in cells) + "</tr>")
    return "".join(parts) + "</tbody></table></section></html>"


def save(path, text):
    with open(path, "x", encoding="utf-8", opener=lambda p, f: os.open(p, f, 0o600)) as output:
        output.write(text + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    capture = commands.add_parser("snapshot")
    capture.add_argument("subdomain")
    capture.add_argument("--client-id", required=True)
    capture.add_argument("--out", required=True)
    diff = commands.add_parser("diff")
    diff.add_argument("source")
    diff.add_argument("target")
    diff.add_argument("--map")
    diff.add_argument("--html")
    args = parser.parse_args()
    try:
        if args.action == "snapshot":
            if Path(args.out).exists():
                raise FileExistsError
            save(args.out, json.dumps(snapshot(args.subdomain, args.client_id), ensure_ascii=False))
            return 0
        rows = differences(load(args.source), load(args.target), load(args.map) if args.map else None)
        if args.html:
            save(args.html, report(rows))
        print(json.dumps(rows, indent=2, ensure_ascii=False))
        return int(any(r["status"] != "matched" for r in rows))
    except HTTPError as err:
        print(f"Zendesk HTTP {err.code}. Check permissions, client settings and limits.", file=sys.stderr)
    except FileExistsError:
        print("Output already exists. Choose a new path.", file=sys.stderr)
    except (OSError, KeyError, ValueError, TypeError, AttributeError, webbrowser.Error) as err:
        print("Check inputs, OAuth, network and pagination:", type(err).__name__, file=sys.stderr)
    return 2


if __name__ == "__main__":
    sys.exit(main())
