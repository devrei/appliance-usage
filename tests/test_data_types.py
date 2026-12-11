"""The committed files in web/data match the types in usage/data_types.py.

The check is small: it follows TypedDicts (exactly their keys), lists, dicts, unions with None,
and str, int, float and bool. An int passes for a float, as JSON does not tell them apart.
"""

import json
import types
import typing
import unittest
from pathlib import Path

from usage import data_types as T

DATA = Path(__file__).resolve().parent.parent / "web" / "data"


def problems(value, kind, where="") -> list[str]:
    """Every place where value does not fit kind, as "where: what"; empty when it fits."""
    if typing.is_typeddict(kind):
        if not isinstance(value, dict):
            return [f"{where}: expected an object"]
        hints = typing.get_type_hints(kind)
        if set(value) != set(hints):
            return [f"{where}: keys {sorted(value)} differ from {sorted(hints)}"]
        return [p for k, h in hints.items() for p in problems(value[k], h, f"{where}.{k}")]
    origin, args = typing.get_origin(kind), typing.get_args(kind)
    if origin in (typing.Union, types.UnionType):
        tried = [problems(value, a, where) for a in args]
        return [] if any(not t for t in tried) else [f"{where}: {value!r} fits none of {kind}"]
    if origin is list:
        if not isinstance(value, list):
            return [f"{where}: expected a list"]
        return [p for i, v in enumerate(value) for p in problems(v, args[0], f"{where}[{i}]")]
    if origin is dict:
        if not isinstance(value, dict):
            return [f"{where}: expected an object"]
        return [p for k, v in value.items() for p in problems(v, args[1], f"{where}.{k}")]
    if kind is type(None):
        return [] if value is None else [f"{where}: expected null"]
    if kind is float:
        ok = isinstance(value, (int, float)) and not isinstance(value, bool)
    elif kind is int:
        ok = isinstance(value, int) and not isinstance(value, bool)
    else:
        ok = isinstance(value, kind)
    return [] if ok else [f"{where}: {value!r} is not {kind.__name__}"]


class TestChecker(unittest.TestCase):
    def test_catches_a_missing_key(self):
        self.assertTrue(problems({"name": "x"}, T.ReportAppliance))

    def test_catches_a_wrong_type(self):
        self.assertTrue(problems({"name": "x", "background": "no"}, T.ReportAppliance))

    def test_allows_none_where_typed(self):
        self.assertEqual(problems([1.5, None], list[float | None]), [])


class TestCommittedFiles(unittest.TestCase):
    def check(self, pattern, kind):
        files = sorted(DATA.glob(pattern))
        self.assertTrue(files, f"no {pattern} in web/data")
        for f in files:
            with self.subTest(file=f.name):
                self.assertEqual(problems(json.loads(f.read_text()), kind, f.name)[:5], [])

    def test_homes(self):
        self.check("homes.json", list[T.ReplayHome])

    def test_days(self):
        self.check("day_*.json", T.Day)

    def test_reports(self):
        self.check("report_*.json", T.Report)

    def test_appliances(self):
        self.check("appliances_*.json", T.ApplianceFile)

    def test_kinds(self):
        self.check("appliance_types.json", T.KindsFile)

    def test_supplier(self):
        self.check("supplier.json", T.Supplier)


if __name__ == "__main__":
    unittest.main()
