"""Responsive Streamlit public interface for Farmer Helper (Workshop Deliverable)."""
from __future__ import annotations

import asyncio
import json
import uuid
import streamlit as st
from agent import run_agent
from config import DATA_DIR, MCP_SERVER_URL
from utils.weather import fetch_weather

st.set_page_config(page_title="Farmer Helper — Smart Agriculture AI", layout="wide")

if "session_id" not in st.session_state:
    st.session_state.session_id = str(uuid.uuid4())
if "messages" not in st.session_state:
    st.session_state.messages = []

page = st.sidebar.radio(
    "Farmer Helper",
    ["Home", "AI Chat", "Weather", "Crop Information", "Market Prices", "Agriculture Officers", "About & Safety"],
)

if page == "Home":
    st.title("Farmer Helper")
    st.subheader("Smart Farming Starts With Better Information.")
    st.write("Your intelligent agriculture assistant for live weather forecasts, crops, sample market prices, and officer lookup in Telugu and English.")
elif page == "AI Chat":
    st.header("AI Chat (Telugu & English)")
    if st.button("Clear Conversation"):
        st.session_state.messages = []
    for m in st.session_state.messages:
        with st.chat_message(m["role"]):
            st.write(m["content"])
            if m.get("trace"):
                with st.expander("Actual MCP Tool Execution Trace"):
                    st.json(m["trace"])
    prompt = st.chat_input("Ask in Telugu or English...")
    if prompt:
        st.session_state.messages.append({"role": "user", "content": prompt})
        with st.spinner("Executing MCP tools and Gemini reasoning..."):
            result = asyncio.run(run_agent(prompt, MCP_SERVER_URL))
        st.session_state.messages.append({"role": "assistant", "content": result["reply"], "trace": result.get("trace", [])})
        st.rerun()
elif page == "Weather":
    st.header("Live Open-Meteo Weather")
    place = st.text_input("Enter town or mandal", "Narasaraopet")
    if st.button("Get Tomorrow Forecast"):
        st.json(fetch_weather(place))
elif page == "Crop Information":
    st.header("Crop Information (crops.json)")
    crops = json.loads((DATA_DIR / "crops.json").read_text(encoding="utf-8"))
    choice = st.selectbox("Select Crop", [c["name"] for c in crops])
    st.json(next(c for c in crops if c["name"] == choice))
elif page == "Market Prices":
    st.header("Market Prices (Sample Data)")
    st.warning("These are sample demonstration prices, not verified live market prices.")
    data = json.loads((DATA_DIR / "market_prices.json").read_text(encoding="utf-8"))
    st.dataframe(data["records"], use_container_width=True)
elif page == "Agriculture Officers":
    st.header("Agriculture Officers (Fictional Sample Records)")
    st.warning("Fictional demonstration records — not real government officer contacts.")
    data = json.loads((DATA_DIR / "officers.json").read_text(encoding="utf-8"))
    st.dataframe(data["officers"], use_container_width=True)
else:
    st.header("About & Safety")
    st.write("Farmer Helper enforces independent safety guardrails: no pesticide names, doses, or chemical spray recommendations.")
