import unittest
from copy import deepcopy
from triggerdiff import compare, load


class TestDiff(unittest.TestCase):
    def setUp(self):
        self.a = load("examples/source.json")["triggers"][:1]
        self.b = deepcopy(self.a)

    def result(self):
        return compare(self.a, self.b)[0]

    def test_demo(self):
        rows = compare(load("examples/source.json"), load("examples/target.json"),
                       load("examples/map.json"))
        self.assertEqual([r["status"] for r in rows],
                         ["matched", "changed", "source_only", "target_only"])
        self.assertEqual(rows[1]["fields"], ["active", "actions"])

    def test_duplicate(self):
        self.b *= 2
        self.assertEqual(self.result()["status"], "ambiguous")

    def test_ignore_ids(self):
        self.b[0]["id"] = 32
        self.assertEqual(self.result()["status"], "matched")

    def test_order(self):
        self.b[0]["position"] = 3
        self.assertEqual(self.result()["fields"], ["position"])

    def test_conditions(self):
        for t in (self.a, self.b):
            t[0]["conditions"]["all"].append(dict(field="priority", operator="is", value="high"))
        self.b[0]["conditions"]["all"].reverse()
        self.assertEqual(self.result()["status"], "matched")

    def test_actions(self):
        for t in (self.a, self.b):
            t[0]["actions"].append(dict(field="priority", value="high"))
        self.b[0]["actions"].reverse()
        self.assertEqual(self.result()["fields"], ["actions"])

    def test_partial(self):
        for flag in ({"next_page":"url"}, {"meta":{"has_more":True}}):
            with self.assertRaises(ValueError):
                compare(dict(triggers=self.a, **flag), self.b)

    def test_invalid(self):
        self.b[0]["active"] = "false"
        with self.assertRaises(ValueError):
            self.result()

    def test_sensitive_value(self):
        self.b[0]["actions"][0]["value"] = "secret-example"
        self.assertNotIn("secret-example", str(self.result()))
