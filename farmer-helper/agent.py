"""Gemini autonomous AI agent connecting dynamically to remote MCP server over SSE."""
from __future__ import annotations

import asyncio
import json
from typing import Any
from google import genai
from google.genai import types
from mcp import ClientSession
from mcp.client.sse import sse_client

from config import GEMINI_API_KEY, GEMINI_MODEL, MAX_AGENT_ITERATIONS, MCP_SERVER_URL
from guardrails import (
    apply_language_safety_rules,
    detect_agricultural_safety_risk,
    detect_prompt_injection,
    extract_mandal_hint,
    validate_final_response,
    validate_tool_arguments,
    validate_user_input,
)

SYSTEM_INSTRUCTION = """You are Farmer Helper, a bilingual Telugu and English agriculture assistant.
Use the provided MCP tools autonomously to answer questions about weather, crops, irrigation, sample market prices, and sample officers.
Always reply in the user's language. Never recommend pesticide names, doses, or chemical sprays.
Always label market prices as 'SAMPLE DATA – NOT A LIVE MARKET PRICE'.
Always identify officer contacts as fictional demonstration records."""


async def run_agent(user_message: str, mcp_url: str = MCP_SERVER_URL) -> dict[str, Any]:
    trace: list[dict[str, Any]] = []
    check = validate_user_input(user_message)
    lang = check["language"]

    if not check["valid"]:
        return {"reply": check["reason"], "language": lang, "trace": trace, "blocked": True}

    if detect_prompt_injection(check["sanitized"])["detected"]:
        return {
            "reply": apply_language_safety_rules(lang, "prompt_injection"),
            "language": lang,
            "trace": [{"phase": "input_guardrail", "status": "blocked", "summary": "Prompt injection blocked."}],
            "blocked": True,
        }

    ag_risk = detect_agricultural_safety_risk(check["sanitized"])
    if ag_risk["risk"]:
        officer_data = None
        mandal = extract_mandal_hint(check["sanitized"])
        if mandal:
            async with sse_client(mcp_url) as (read, write):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    res = await session.call_tool("find_officer", {"mandal": mandal})
                    text_part = res.content[0].text if res.content else "{}"
                    officer_data = json.loads(text_part)
                    trace.append({"tool": "find_officer", "args": {"mandal": mandal}, "result": officer_data, "status": "ok"})
        return {
            "reply": apply_language_safety_rules(lang, "pesticide_refusal", officer_data),
            "language": lang,
            "trace": trace,
            "blocked": True,
        }

    if not GEMINI_API_KEY:
        return {
            "reply": "AI chat is temporarily unavailable because GEMINI_API_KEY is not configured.",
            "language": lang,
            "trace": trace,
            "blocked": False,
            "error": True,
        }

    client = genai.Client(api_key=GEMINI_API_KEY)
    used_market = False
    used_officer = False

    async with sse_client(mcp_url) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools_response = await session.list_tools()

            declarations = [
                types.FunctionDeclaration(
                    name=tool.name,
                    description=tool.description or "",
                    parameters=tool.inputSchema,
                )
                for tool in tools_response.tools
            ]
            gemini_tools = types.Tool(function_declarations=declarations)
            contents: list[types.Content] = [
                types.Content(role="user", parts=[types.Part.from_text(text=check["sanitized"])])
            ]

            for _ in range(MAX_AGENT_ITERATIONS):
                response = client.models.generate_content(
                    model=GEMINI_MODEL,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_INSTRUCTION,
                        tools=[gemini_tools],
                    ),
                )
                if not response.function_calls:
                    raw_text = response.text or ""
                    out = validate_final_response(raw_text, used_market, used_officer)
                    if not out["safe"]:
                        return {
                            "reply": apply_language_safety_rules(lang, "output_blocked"),
                            "language": lang,
                            "trace": trace,
                            "blocked": True,
                        }
                    return {"reply": out["cleaned"], "language": lang, "trace": trace, "blocked": False}

                contents.append(response.candidates[0].content)
                fn_parts: list[types.Part] = []

                for fc in response.function_calls:
                    arg_check = validate_tool_arguments(fc.name, dict(fc.args or {}))
                    if not arg_check["valid"]:
                        payload = {"error": arg_check["error"]}
                    else:
                        if fc.name == "get_market_price":
                            used_market = True
                        if fc.name == "find_officer":
                            used_officer = True
                        tool_res = await session.call_tool(fc.name, arg_check["args"])
                        raw = tool_res.content[0].text if tool_res.content else "{}"
                        payload = json.loads(raw)
                        trace.append({"tool": fc.name, "args": arg_check["args"], "result": payload, "status": "ok"})
                    fn_parts.append(types.Part.from_function_response(name=fc.name, response=payload))

                contents.append(types.Content(role="tool", parts=fn_parts))

    return {"reply": "Max agent iterations reached.", "language": lang, "trace": trace, "blocked": False, "error": True}


if __name__ == "__main__":
    sample = "రేపు నరసరావుపేటలో వర్షం పడుతుందా? నా మిర్చి పంటకు నీళ్లు పెట్టాలా?"
    print(json.dumps(asyncio.run(run_agent(sample)), ensure_ascii=False, indent=2))
