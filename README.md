# 🎬 AutoStream AI Agent

> A Conversational AI Agent that captures qualified business leads for AutoStream — an automated video editing SaaS for content creators.

---

## 📁 Project Structure

```
autostream_agent/
├── agent.py            ← Main agent code (ALL the logic lives here)
├── knowledge_base.json ← AutoStream's pricing, features, policies (RAG data)
├── requirements.txt    ← Python packages to install
└── README.md           ← This file
```

---

## 🚀 How to Run Locally

### Step 1: Make sure Python 3.9+ is installed
```bash
python --version
# Should show Python 3.9.x or higher
```

### Step 2: Clone / download this project
```bash
git clone https://github.com/YOUR_USERNAME/autostream-agent.git
cd autostream-agent
```

### Step 3: Create a virtual environment (keeps packages clean)
```bash
# Create it
python -m venv venv

# Activate it (Mac/Linux)
source venv/bin/activate

# Activate it (Windows)
venv\Scripts\activate
```

### Step 4: Install all required packages
```bash
pip install -r requirements.txt
```

### Step 5: Set your Anthropic API key
```bash
# Mac/Linux
export ANTHROPIC_API_KEY="your-api-key-here"

# Windows (Command Prompt)
set ANTHROPIC_API_KEY=your-api-key-here

# Windows (PowerShell)
$env:ANTHROPIC_API_KEY="your-api-key-here"
```
> Get your API key at: https://console.anthropic.com/

### Step 6: Run the agent!
```bash
python agent.py
```

### Example Conversation
```
You: Hi there!
Agent: Hey! 👋 Welcome to AutoStream! I'm Maya, your AI assistant...

You: What are your pricing plans?
Agent: We have two plans! The Basic Plan at $29/month gives you 10 videos...

You: Sounds great, I want to try the Pro plan for my YouTube channel
Agent: Awesome! I'd love to help you get started! Could I get your name first?

You: I'm Sarah, sarah@gmail.com
Agent: Great to meet you, Sarah! And which platform do you mainly create for?

You: YouTube
Agent: 🎉 You're all set, Sarah! I've saved your details...
```

---

## 🏗️ Architecture Explanation (~200 words)

### Why LangGraph?

LangGraph was chosen over simple LangChain chains because it models the conversation as a **directed graph** — exactly matching the branching nature of a lead-capture conversation. Unlike a linear chain, a graph lets us:
- Jump between different "modes" (answering questions vs. collecting info)
- Retain full state across turns without losing context
- Add new nodes (like payment processing) without rewriting existing logic

### How State Is Managed

The agent uses LangGraph's `StateGraph` with a custom `AgentState` TypedDict. This acts as the agent's persistent memory across the entire conversation. It stores:
- **Full message history** — every human and AI message (via `Annotated[list, add_messages]`)
- **Intent** — what the user wants, re-detected each turn
- **Lead fields** — name, email, platform (populated progressively)
- **Control flags** — `collecting_lead`, `lead_captured` to guide flow

Each node receives the full state, can read any field, and returns only the fields it updates — LangGraph merges them automatically. This means the agent never "forgets" a name or email given 5 turns ago.

### RAG Implementation

Rather than a vector database (overkill for small data), the entire `knowledge_base.json` is injected directly into the system prompt. This is called **"stuffing"** — a valid RAG strategy when the knowledge base is small (<4K tokens). For larger knowledge bases, this would be replaced with FAISS or Chroma vector search.

---

## 📱 WhatsApp Deployment via Webhooks

### Overview
To deploy this agent on WhatsApp, use the **WhatsApp Business API** (via Meta) combined with a webhook server.

### Architecture

```
WhatsApp User
     ↓  (sends message)
WhatsApp Business API (Meta Cloud API)
     ↓  (HTTP POST to your webhook)
Your Webhook Server (FastAPI/Flask)
     ↓  (extracts message, calls agent)
AutoStream AI Agent (agent.py)
     ↓  (returns response)
Webhook Server
     ↓  (HTTP POST back to WhatsApp API)
WhatsApp User (sees the reply)
```

### Step-by-Step Implementation

#### 1. Set up Meta Business Account
- Go to [developers.facebook.com](https://developers.facebook.com)
- Create a new App → Select "Business" → Add "WhatsApp" product
- Get your `Phone Number ID` and `Access Token`

#### 2. Create a Webhook Server (FastAPI example)

```python
from fastapi import FastAPI, Request
import httpx
import json

app = FastAPI()
agent = AutoStreamAgent()
conversation_states = {}  # Stores state per phone number

WHATSAPP_TOKEN = "your_access_token"
PHONE_NUMBER_ID = "your_phone_number_id"

@app.get("/webhook")
async def verify_webhook(request: Request):
    """
    Meta calls this once to verify your webhook is real.
    They send a challenge string — you must echo it back.
    """
    params = dict(request.query_params)
    if params.get("hub.verify_token") == "MY_SECRET_TOKEN":
        return int(params["hub.challenge"])  # Echo back the challenge
    return {"error": "Invalid token"}

@app.post("/webhook")
async def receive_message(request: Request):
    """
    Every time a WhatsApp user sends a message,
    Meta sends it here as a JSON POST request.
    """
    body = await request.json()
    
    # Extract the message from Meta's nested JSON format
    entry = body["entry"][0]["changes"][0]["value"]
    message = entry["messages"][0]
    
    phone_number = message["from"]      # e.g., "919876543210"
    user_text = message["text"]["body"] # What the user typed
    
    # Get (or create) conversation state for this phone number
    # Each user gets their own "memory"
    state = conversation_states.get(phone_number)
    
    # Run the agent
    response_text, new_state = agent.chat(user_text, state)
    
    # Save updated state
    conversation_states[phone_number] = new_state
    
    # Send reply back to WhatsApp
    await send_whatsapp_message(phone_number, response_text)
    
    return {"status": "ok"}

async def send_whatsapp_message(to: str, text: str):
    """Sends a message back to the WhatsApp user via Meta's API."""
    url = f"https://graph.facebook.com/v18.0/{PHONE_NUMBER_ID}/messages"
    headers = {
        "Authorization": f"Bearer {WHATSAPP_TOKEN}",
        "Content-Type": "application/json"
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "text",
        "text": {"body": text}
    }
    async with httpx.AsyncClient() as client:
        await client.post(url, headers=headers, json=payload)
```

#### 3. Deploy and Register Webhook
```bash
# Deploy to a public URL (e.g., using Railway, Render, or ngrok for testing)
ngrok http 8000

# Register your webhook URL in Meta Developer Console:
# Webhook URL: https://your-domain.com/webhook
# Verify Token: MY_SECRET_TOKEN
# Subscribe to: messages
```

#### 4. Key Considerations for Production
- **State Persistence**: Replace `conversation_states = {}` (in-memory) with Redis or a database so state survives server restarts
- **Rate Limits**: WhatsApp has messaging limits; implement queuing for high volume
- **Message Formatting**: WhatsApp supports bold (`*text*`), italic (`_text_`) — format responses accordingly
- **Session Timeout**: Clear conversation state after 24 hours of inactivity

---

## 🧠 Agent Flow Diagram

```
User Message
     │
     ▼
[detect_intent node]
     │
     ├─ greeting/inquiry ──────► [rag_response node] ──► Reply with KB info
     │
     ├─ high_intent ───────────► [collect_lead node]
     │                                  │
     │                                  ├─ Missing name? Ask for name
     │                                  ├─ Missing email? Ask for email  
     │                                  └─ Missing platform? Ask for platform
     │
     └─ providing_info ────────► [collect_lead node]
                                        │
                                   All 3 collected?
                                        │
                                        ▼
                               [capture_lead node] ──► mock_lead_capture() ──► Confirmation
```

---

## 🔧 Technologies Used

| Technology | Purpose |
|-----------|---------|
| Python 3.9+ | Core language |
| LangGraph | Conversation state management as a graph |
| LangChain | LLM framework and message handling |
| Claude claude-haiku-4-5-20251001 | Fast, smart language model for responses |
| JSON | Local knowledge base storage |

---

## 📝 License
MIT — feel free to use this as a starting point for your own projects.
