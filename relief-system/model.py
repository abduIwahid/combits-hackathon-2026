"""Model access: one function, Groq chat completions.

The model is used ONLY for reading (language understanding). All arithmetic,
validation and planning happen in plain code (see plan.py). Token counts are
taken from the API response's own usage object, never estimated.
"""
import json
import os
import time
import urllib.error
import urllib.request

API_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODEL = "openai/gpt-oss-20b"
UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")


def _load_env_file():
    for path in (os.path.join(os.path.dirname(__file__), ".env"),
                 os.path.join(os.getcwd(), ".env")):
        if os.path.exists(path):
            with open(path) as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        os.environ.setdefault(k.strip(), v.strip())


def get_key():
    _load_env_file()
    return os.environ.get("GROQ_API_KEY", "")


def get_model():
    _load_env_file()
    return os.environ.get("RELIEF_MODEL", DEFAULT_MODEL)


class ModelError(Exception):
    pass


_last_call = 0.0


def call_model(system_prompt, user_prompt, max_tokens=700):
    """Returns (content, usage dict with prompt/completion/total tokens)."""
    key = get_key()
    if not key:
        raise ModelError("GROQ_API_KEY is not set (env or relief-system/.env)")
    model = get_model()
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0,
        "max_tokens": max_tokens,
        "response_format": {"type": "json_object"},
    }
    if model.startswith("openai/gpt-oss"):
        payload["reasoning_effort"] = "low"
    data = json.dumps(payload).encode()
    # Free-tier rate limits: space calls out, back off on 429.
    global _last_call
    wait = 1.2 - (time.time() - _last_call)
    if wait > 0:
        time.sleep(wait)
    last_err = None
    for attempt in range(3):
        req = urllib.request.Request(
            API_URL, data=data, method="POST",
            headers={"Authorization": f"Bearer {key}",
                     "Content-Type": "application/json",
                     "User-Agent": UA})
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                body = json.loads(resp.read().decode())
            _last_call = time.time()
            content = body["choices"][0]["message"]["content"] or ""
            usage = body.get("usage") or {}
            return content, {
                "prompt_tokens": usage.get("prompt_tokens", 0),
                "completion_tokens": usage.get("completion_tokens", 0),
                "total_tokens": usage.get("total_tokens", 0),
            }
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError,
                KeyError, json.JSONDecodeError) as exc:
            last_err = exc
            if attempt < 2:
                time.sleep(6 if attempt == 0 else 15)
    raise ModelError(f"model call failed: {last_err}")
