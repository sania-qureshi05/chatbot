from fastapi import FastAPI
from pydantic import BaseModel
from agent import run_agent

app = FastAPI()

class ChatRequest(BaseModel):
    message: str

@app.get("/")
def home():
    return {"message": "Backend is working"}

@app.post("/chat")
def chat(req: ChatRequest):
    response = run_agent(req.message)
    return {"response": response}