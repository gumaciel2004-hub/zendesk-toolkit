import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import toolkit as t

HOST = t.origin("demo")
BASE = HOST + "/api/v2/groups.json"


def demo(side):
    data = dict.fromkeys(t.RESOURCES, [])
    data.update(schema=1, triggers=t.load("examples/" + side + ".json")["triggers"])
    data["groups"] = [{"name":"Service","id":1 if side == "source" else 2}]
    return data


class ToolkitTest(unittest.TestCase):
    def test_domain(self):
        for bad in ["a.com", "a/b", "a@b", "", "a?"]:
            with self.assertRaises(ValueError):
                t.origin(bad)

    @patch("toolkit.receive", return_value="sample-code")
    @patch("toolkit.request_json", return_value={"access_token":"sample-token"})
    def test_flow(self, http, receive):
        self.assertEqual(t.login(HOST,"demo"), "sample-token")
        url, state = receive.call_args.args
        query = parse_qs(urlsplit(url).query)
        grant = http.call_args.kwargs["grant"]
        self.assertEqual(query["state"], [state])
        self.assertEqual(query["scope"], ["read"])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(grant["scope"], "read")
        self.assertNotIn("client_secret",grant)
        self.assertEqual(grant["redirect_uri"], query["redirect_uri"][0])
        self.assertEqual(http.call_args.args[0], HOST + "/oauth/tokens")

    @patch("toolkit.request_json")
    def test_pages(self, http):
        http.side_effect = [dict(groups=[{"id":1}],meta={"has_more":True},
                                 links={"next":BASE+"?page=2"}),
                            dict(groups=[{"id":2}],meta={"has_more":False})]
        self.assertEqual(len(t.collect(HOST,"groups","demo")),2)

    @patch("toolkit.request_json")
    def test_bad_next(self, http):
        for url in ["https://other.invalid/page", BASE+"?page%5Bsize%5D=100", None]:
            http.reset_mock()
            http.return_value = dict(groups=[],meta={"has_more":True},links={"next":url})
            with self.assertRaises(ValueError):
                t.collect(HOST,"groups","demo")
            self.assertEqual(http.call_count,1)

    @patch("toolkit.request_json",return_value={"groups":[]})
    def test_truncated(self,http):
        with self.assertRaises(ValueError):
            t.collect(HOST,"groups","demo")

    @patch("toolkit.login",return_value="not-in-export")
    @patch("toolkit.collect",return_value=[])
    def test_snapshot(self, fetch, login):
        result = t.snapshot("demo","id")
        self.assertNotIn("not-in-export",json.dumps(result))
        self.assertEqual(fetch.call_count,5)

    def test_compare(self):
        rows = t.differences(demo("source"),demo("target"),t.load("examples/map.json"))
        self.assertEqual([x["status"] for x in rows],
                         ["matched","changed","source_only","target_only","matched"])

    def test_private(self):
        a,b = demo("source"),demo("target")
        a["macros"] = [{"title":"<script>","actions":["private text"]}]
        b["macros"] = [{"title":"<script>","actions":[]}]
        page = t.report(t.differences(a,b))
        self.assertIn("&lt;script&gt;",page)
        self.assertNotIn("private text",page)
        self.assertNotIn("<script>",page)

    def test_duplicate(self):
        a,b = demo("source"),demo("target")
        a["groups"] *= 2
        self.assertEqual(t.differences(a,b)[-1]["status"],"ambiguous")

    def test_no_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"existing"
            t.save(path,"first")
            with self.assertRaises(FileExistsError):
                t.save(path,"second")
            self.assertEqual(path.read_text().strip(),"first")
