import json

memory = {}

def mock_lead_capture(name, email, platform):
    print(f"Lead captured successfully: {name}, {email}, {platform}")

def detect_intent(text):
    text = text.lower()

    if "hi" in text or "hello" in text:
        return "greeting"
    elif "price" in text or "plan" in text:
        return "pricing"
    elif "buy" in text or "start" in text or "try" in text:
        return "high_intent"
    return "other"

def get_kb():
    with open("knowledge_base.json") as f:
        return json.load(f)

def run_agent(user_input):

    # Continue lead flow
    if memory.get("stage"):
        if memory["stage"] == "name":
            memory["name"] = user_input
            memory["stage"] = "email"
            return "Great! What's your email?"

        elif memory["stage"] == "email":
            memory["email"] = user_input
            memory["stage"] = "platform"
            return "Which platform do you create on?"

        elif memory["stage"] == "platform":
            memory["platform"] = user_input

            mock_lead_capture(
                memory["name"],
                memory["email"],
                memory["platform"]
            )

            memory.clear()
            return "🎉 Lead captured successfully!"

    intent = detect_intent(user_input)

    if intent == "greeting":
        return "Hey 👋 Welcome to AutoStream!"

    elif intent == "pricing":
        kb = get_kb()
        return f"""
Basic: {kb['pricing']['basic']}
Pro: {kb['pricing']['pro']}
"""

    elif intent == "high_intent":
        memory["stage"] = "name"
        return "Awesome! What's your name?"

    return "Can you tell me more?"