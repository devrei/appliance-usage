"""An MCP server that lets an AI assistant answer questions about the REFIT homes.

    python3 -m usage.mcp_server          (normally started by the MCP client)

It speaks the Model Context Protocol over stdin/stdout: one JSON-RPC 2.0
message per line. Only the parts this server needs are implemented:
initialize, ping, tools/list and tools/call. Standard library only; it reads
the small files in web/data, so it works straight after cloning the repository.
"""

from __future__ import annotations

import json
import sys
import traceback

from . import query

NAME, VERSION = "appliance-usage", "0.1.0"
# Protocol versions this server can speak; tools/list and tools/call are the same in all of them.
PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]

INSTRUCTIONS = (
    "Real electricity readings from 20 UK homes in the Loughborough area, 2013-2015 "
    "(REFIT Electrical Load Measurements, University of Strathclyde, CC BY 4.0). "
    "Homes 2, 9 and 19 have every recorded day; the other homes appear only in the all-homes tools. "
    "Start with list_homes. Averages use complete days (at least 90% recorded); say when a period has "
    "incomplete days. Only state numbers that a tool returned."
)

HOME = {"type": "integer", "description": "Home number. Day-by-day tools work for homes 2, 9 and 19."}
DATE = {"type": "string", "description": "A date, YYYY-MM-DD."}
PERIOD = {"type": "string", "enum": ["week", "month"], "description": "Week (Monday to Sunday) or calendar month."}
SEASON = {"type": "string", "enum": ["all", "winter", "summer"], "default": "all",
          "description": "all = every complete hour; winter = Dec-Feb; summer = Jun-Aug."}
APPLIANCE = {"type": "string", "description": "Appliance name or the start of a word in it, e.g. 'kettle' or 'washer'."}


def _tool(name, title, description, properties, required, fn):
    return {
        "name": name, "title": title, "description": description,
        "inputSchema": {"type": "object", "properties": properties, "required": required, "additionalProperties": False},
        "annotations": {"readOnlyHint": True, "openWorldHint": False},
        "_fn": fn,
    }


TOOLS = [
    _tool("list_homes", "List homes",
          "Every home with its monitored appliances; for homes 2, 9 and 19 also the first and last recorded day, "
          "how many days are complete, and which days have run-by-run detail.",
          {}, [], lambda a: query.list_homes()),
    _tool("get_day", "One day",
          "One day of one home: whole-home kWh, how much of the day was recorded, and each appliance's kWh and "
          "number of runs. On replay days it also lists every run with start and end times.",
          {"home": HOME, "date": DATE}, ["home", "date"], lambda a: query.get_day(a["home"], a["date"])),
    _tool("get_period", "A week or month",
          "A week or calendar month of one home: kWh per day, total, average complete day, busiest day, each "
          "appliance's kWh and runs, and the change in the average day from the period before.",
          {"home": HOME, "period": PERIOD, "date": {**DATE, "description": "Any date inside the week or month."}},
          ["home", "period", "date"], lambda a: query.get_period(a["home"], a["period"], a["date"])),
    _tool("rank_periods", "Rank weeks or months",
          "Weeks or months of one home ranked by the average complete day's kWh, for the whole home or one "
          "appliance. Use it for questions like 'which week used the most heating'.",
          {"home": HOME, "period": PERIOD, "appliance": {**APPLIANCE, "description": APPLIANCE["description"] + " Leave out for the whole home."},
           "order": {"type": "string", "enum": ["most", "least"], "default": "most"},
           "top": {"type": "integer", "minimum": 1, "maximum": 20, "default": 5}},
          ["home", "period"],
          lambda a: query.rank_periods(a["home"], a["period"], a.get("appliance"), a.get("order", "most"), a.get("top", 5))),
    _tool("appliance_usage", "One appliance over time",
          "One appliance of one home between two dates (inclusive): kWh, runs, Wh per run, days used and its "
          "busiest days.",
          {"home": HOME, "appliance": APPLIANCE, "first": DATE, "last": DATE}, ["home", "appliance", "first", "last"],
          lambda a: query.appliance_usage(a["home"], a["appliance"], a["first"], a["last"])),
    _tool("all_homes_by_hour", "All homes by hour",
          "All 20 homes: the average home's power in each hour of the day, split into appliance groups, with the "
          "evening peak (16:00-19:00) and how much of it is washing and drying.",
          {"season": SEASON}, [], lambda a: query.all_homes_by_hour(a.get("season", "all"))),
    _tool("compare_homes", "Compare homes",
          "All 20 homes side by side: average kWh per day, share used in the evening peak, days recorded and "
          "monitored appliances.",
          {"season": SEASON}, [], lambda a: query.compare_homes(a.get("season", "all"))),
    _tool("appliance_costs", "Appliance costs",
          "Every appliance of home 2, 9 or 19, most expensive first: kWh and cost a year, uses a week, kWh and cost "
          "per use, idle draw while not in use and its yearly cost, and the share used in the evening peak "
          "(16:00-19:00). Costs leave out the standing charge.",
          {"home": HOME, "price_p": {"type": "number", "description": f"Price in pence per kWh. Leave out for {query.DEFAULT_P}p, "
                                     f"{query.PRICE_SOURCE}; say so when you use it."}},
          ["home"], lambda a: query.appliance_costs(a["home"], a.get("price_p"))),
    _tool("appliance_timing", "When an appliance runs",
          "When one appliance of home 2, 9 or 19 uses energy: its average day hour by hour, busiest hours, kWh by "
          "weekday, the share of its uses starting before, during and after the evening peak, the energy of a typical "
          "use, and how much falls in the evening peak.",
          {"home": HOME, "appliance": APPLIANCE}, ["home", "appliance"],
          lambda a: query.appliance_timing(a["home"], a["appliance"])),
    _tool("compare_appliance", "Compare an appliance with other homes",
          "One appliance of home 2, 9 or 19 against the same kind (kettle, dishwasher, fridge-freezer...) in every "
          "REFIT home that had one monitored for at least 30 complete days: each home's kWh a day, the middle home "
          "and this home's rank.",
          {"home": HOME, "appliance": APPLIANCE}, ["home", "appliance"],
          lambda a: query.compare_appliance(a["home"], a["appliance"])),
]
BY_NAME = {t["name"]: t for t in TOOLS}


class RpcError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def _check_arguments(tool, args):
    """Light schema check: no unknown names, required present, simple types right."""
    schema = tool["inputSchema"]
    if not isinstance(args, dict):
        raise RpcError(-32602, "arguments must be an object")
    unknown = set(args) - set(schema["properties"])
    if unknown:
        raise RpcError(-32602, f"unknown arguments for {tool['name']}: {sorted(unknown)}")
    missing = [k for k in schema["required"] if k not in args]
    if missing:
        raise RpcError(-32602, f"missing arguments for {tool['name']}: {missing}")
    for k, v in args.items():
        spec = schema["properties"][k]
        ok = {"integer": isinstance(v, int) and not isinstance(v, bool), "string": isinstance(v, str),
              "number": isinstance(v, (int, float)) and not isinstance(v, bool)}[spec["type"]]
        if not ok or ("enum" in spec and v not in spec["enum"]):
            raise RpcError(-32602, f"{k} must be {spec.get('enum') or spec['type']}, got {v!r}")


def handle(msg):
    """The response to one JSON-RPC message, or None for notifications."""
    if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0" or "method" not in msg:
        return {"jsonrpc": "2.0", "id": msg.get("id") if isinstance(msg, dict) else None,
                "error": {"code": -32600, "message": "invalid request"}}
    method, params, mid = msg["method"], msg.get("params") or {}, msg.get("id")
    if "id" not in msg:  # a notification, such as notifications/initialized: nothing to answer
        return None
    try:
        result = dispatch(method, params)
        return {"jsonrpc": "2.0", "id": mid, "result": result}
    except RpcError as e:
        return {"jsonrpc": "2.0", "id": mid, "error": {"code": e.code, "message": str(e)}}


def dispatch(method, params):
    if method == "initialize":
        asked = params.get("protocolVersion")
        return {
            "protocolVersion": asked if asked in PROTOCOL_VERSIONS else PROTOCOL_VERSIONS[0],
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": NAME, "title": "Appliance Usage (REFIT homes)", "version": VERSION},
            "instructions": INSTRUCTIONS,
        }
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": [{k: v for k, v in t.items() if k != "_fn"} for t in TOOLS]}
    if method == "tools/call":
        tool = BY_NAME.get(params.get("name"))
        if not tool:
            raise RpcError(-32602, f"unknown tool {params.get('name')!r}; tools: {list(BY_NAME)}")
        args = params.get("arguments") or {}
        _check_arguments(tool, args)
        try:
            data = tool["_fn"](args)
        except query.QueryError as e:
            # A question the data cannot answer is a tool result the model should read, not a protocol error.
            return {"content": [{"type": "text", "text": str(e)}], "isError": True}
        return {"content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}], "structuredContent": data}
    raise RpcError(-32601, f"method not found: {method}")


def serve(stdin=sys.stdin, stdout=sys.stdout):
    for line in stdin:
        if not line.strip():
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            reply = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "parse error"}}
        else:
            try:
                reply = handle(msg)
            except Exception as e:  # never let one bad call end the session
                traceback.print_exc(file=sys.stderr)
                reply = {"jsonrpc": "2.0", "id": msg.get("id") if isinstance(msg, dict) else None,
                         "error": {"code": -32603, "message": f"internal error: {e}"}}
        if reply is not None:
            stdout.write(json.dumps(reply, ensure_ascii=False) + "\n")
            stdout.flush()


if __name__ == "__main__":
    serve()
