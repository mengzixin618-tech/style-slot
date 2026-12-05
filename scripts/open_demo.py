"""Open this checkout's published game, starting its local service when needed."""
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
url = "http://127.0.0.1:5173/"

def service_ready():
    for port, path in [(8000, "/health"), (5173, "/ai-fitting.html")]:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=2)
        try:
            conn.request("GET", path)
            response = conn.getresponse()
            if response.status != 200:
                return False
            if port == 8000 and json.load(response).get("service") != "style-slot":
                return False
        except (ValueError, OSError, http.client.HTTPException):
            return False
        finally:
            conn.close()
    return True

if __name__ == "__main__":
    print(url, flush=True)
    if "--check" in sys.argv:
        sys.exit(0 if service_ready() else 1)
    if service_ready():
        os.startfile(url)
    else:
        sys.exit(subprocess.call([sys.executable, str(root / "frontend/serve.py"), "--open"]))
