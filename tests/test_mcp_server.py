import json
import subprocess
import sys
import unittest
from pathlib import Path

from usage.mcp_server import handle

ROOT = Path(__file__).resolve().parents[1]


def call(method, params=None, mid=1):
    return handle({"jsonrpc": "2.0", "id": mid, "method": method, "params": params or {}})


class HandleTest(unittest.TestCase):
    def test_initialize_agrees_on_a_version(self):
        r = call("initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "t", "version": "1"}})
        self.assertEqual(r["result"]["protocolVersion"], "2025-06-18")
        self.assertIn("tools", r["result"]["capabilities"])
        r = call("initialize", {"protocolVersion": "1999-01-01"})
        self.assertEqual(r["result"]["protocolVersion"], "2025-11-25")

    def test_notifications_get_no_reply(self):
        self.assertIsNone(handle({"jsonrpc": "2.0", "method": "notifications/initialized"}))

    def test_tools_are_listed_without_internals(self):
        tools = call("tools/list")["result"]["tools"]
        self.assertIn("get_day", [t["name"] for t in tools])
        for t in tools:
            self.assertNotIn("_fn", t)
            self.assertEqual(t["inputSchema"]["type"], "object")

    def test_tool_call_returns_text_and_structured_data(self):
        r = call("tools/call", {"name": "get_day", "arguments": {"home": 2, "date": "2015-01-07"}})["result"]
        self.assertNotIn("isError", r)
        self.assertEqual(json.loads(r["content"][0]["text"])["kwh"], 15.547)
        self.assertEqual(r["structuredContent"]["kwh"], 15.547)

    def test_appliance_tools(self):
        r = call("tools/call", {"name": "appliance_costs", "arguments": {"home": 2, "price_p": 24.5}})["result"]
        self.assertEqual(r["structuredContent"]["price_p"], 24.5)
        r = call("tools/call", {"name": "compare_appliance", "arguments": {"home": 2, "appliance": "dish"}})["result"]
        self.assertEqual(r["structuredContent"]["rank_from_highest"], 3)
        r = call("tools/call", {"name": "appliance_timing", "arguments": {"home": 9, "appliance": "teapot"}})["result"]
        self.assertTrue(r["isError"])
        self.assertEqual(call("tools/call", {"name": "appliance_costs", "arguments": {"home": 2, "price_p": "33"}})["error"]["code"], -32602)

    def test_data_problems_are_tool_errors_the_model_can_read(self):
        r = call("tools/call", {"name": "get_day", "arguments": {"home": 5, "date": "2015-01-07"}})["result"]
        self.assertTrue(r["isError"])
        self.assertIn("homes with it", r["content"][0]["text"])

    def test_bad_calls_are_protocol_errors(self):
        self.assertEqual(call("tools/call", {"name": "nope"})["error"]["code"], -32602)
        self.assertEqual(call("tools/call", {"name": "get_day", "arguments": {"home": "2", "date": "2015-01-07"}})["error"]["code"], -32602)
        self.assertEqual(call("tools/call", {"name": "get_day", "arguments": {"home": 2}})["error"]["code"], -32602)
        self.assertEqual(call("tools/call", {"name": "list_homes", "arguments": {"x": 1}})["error"]["code"], -32602)
        self.assertEqual(call("resources/list")["error"]["code"], -32601)


class StdioTest(unittest.TestCase):
    def test_a_whole_session_over_stdin_and_stdout(self):
        lines = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "compare_homes", "arguments": {"season": "winter"}}},
        ]
        stdin = "\n".join(json.dumps(m) for m in lines) + "\nnot json\n"
        out = subprocess.run([sys.executable, "-m", "usage.mcp_server"], input=stdin, capture_output=True,
                             text=True, cwd=ROOT, timeout=30)
        replies = [json.loads(l) for l in out.stdout.splitlines()]
        self.assertEqual([r.get("id") for r in replies], [1, 2, 3, None])
        self.assertEqual(len(replies[2]["result"]["structuredContent"]["homes"]), 20)
        self.assertEqual(replies[3]["error"]["code"], -32700)
