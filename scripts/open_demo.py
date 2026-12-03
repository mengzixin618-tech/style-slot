"""Open or restore a background instance of this checkout's standalone game."""
import hashlib
import http.client
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

front = Path(__file__).resolve().parents[1] / "frontend"
token = hashlib.sha256(str(front).encode()).hexdigest().encode()


def probe(port):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=.6)
    try:
        conn.request("GET", "/demo-instance")
        response = conn.getresponse()
        return response.status == 200 and response.read(65) == token
    except (OSError, http.client.HTTPException):
        return False
    finally:
        conn.close()


def ensure_demo():
    ports = range(5174, 5184)
    for port in ports:
        if probe(port):
            return port
        # Probe before spawning so a different local service keeps its port.
        with socket.socket() as sock:
            if sock.connect_ex(("127.0.0.1", port)) == 0:
                continue
        child = subprocess.Popen(
            [sys.executable, "-B", str(front / "serve.py"), "--demo", "--port", str(port)],
            creationflags=subprocess.CREATE_NO_WINDOW, stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True)
        for _ in range(50):
            if probe(port):
                return port
            if child.poll() is not None:
                break
            time.sleep(.1)
    raise SystemExit("Could not start Style Slot on localhost ports 5174-5183.")


if __name__ == "__main__":
    port = ensure_demo()
    page = "index.html" if "--3d" in sys.argv else "ai-fitting.html"
    url = f"http://127.0.0.1:{port}/{page}?demo=1&market=MX&lang=zh"
    print(url, flush=True)
    if "--check" not in sys.argv:
        os.startfile(url)
