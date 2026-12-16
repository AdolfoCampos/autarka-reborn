"""R-003: prueba integrada, exclusivamente offline, con SDK existente."""
import ctypes as c
import errno
import hashlib
import json
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile

def main():
    node = Path.home() / ".local/opt/node-v24.22.3-linux-x64/bin/node"
    assert hashlib.sha256(node.read_bytes()).hexdigest() == "a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01", "node"
    versions = {p: json.loads(Path("node_modules/@mastra", p, "package.json").read_text())["version"] for p in ("core", "memory", "libsql")}
    print("SDK:", json.dumps(versions))
    assert versions == {"core": "1.89.0", "memory": "1.44.0", "libsql": "1.34.0"}, "sdk"

    # El filtro focal de R-003 permite socketpair interno de LibSQL/Tokio.
    lib = c.CDLL("libseccomp.so.2")
    lib.seccomp_init.restype = c.c_void_p
    ctx = c.c_void_p(lib.seccomp_init(0x7fff0000))
    assert ctx.value, "seccomp"
    for name in (b"socket", b"connect", b"bind", b"io_uring_setup"):
        nr = lib.seccomp_syscall_resolve_name(name)
        assert nr >= 0 and lib.seccomp_rule_add(ctx, 0x50000 | errno.EPERM, nr, 0) == 0, "seccomp"
    assert lib.seccomp_load(ctx) == 0, "seccomp"
    for family in (socket.AF_INET, socket.AF_INET6):
        try:
            with socket.socket(family):
                raise AssertionError("network")
        except PermissionError:
            pass
    print("RED: BLOQUEADA")

    # Declaraciones del SDK instalado, sin volcar su contenido.
    root = Path("node_modules/@mastra/core/dist")
    hits = []
    for p in root.rglob("*.d.ts"):
        source = p.read_text(errors="replace")
        if not re.search(r"\b(?:class|interface|type)\s+(?:FullOutput|GenerateResult|AgentGenerateResult|StepResult)\b", source) and not ("/agent/" in str(p) and re.search(r"\bgenerate\s*(?:<|\()", source)):
            continue
        fields = [f for f in ("generate", "FullOutput", "finishReason", "steps", "usage", "error") if re.search(r"\b"+f+r"\b", source)]
        if fields:
            hits.append({"archivo": str(p.relative_to(root)), "campos": fields})
    print("SDK_TIPOS:", json.dumps(hits[:12]))

    success = True
    with tempfile.TemporaryDirectory(prefix="r003-offline-") as tmp:
        env = {"HOME": tmp, "MASTRA_TELEMETRY_DISABLED": "1", "DO_NOT_TRACK": "1"}
        for scenario in ("integrated", "empty", "http", "abort"):
            db = str(Path(tmp, scenario + ".db"))
            seed = subprocess.run([str(node), "reborn-native/test-brain.mjs", "guardar", db], env=env, capture_output=True, timeout=25)
            if seed.returncode:
                print("SEED STOP:", scenario, seed.returncode)
                success = False
                continue
            test = subprocess.run([str(node), "reborn-native/test-demo-brain.mjs", db, scenario], env=env, capture_output=True, text=True, timeout=80)
            lines = [line for line in test.stdout.splitlines() if line.startswith("R003_FIXTURE ")]
            if len(lines) == 1:
                print(lines[0])
            else:
                print("REPORTE NO DISPONIBLE:", scenario)
            success &= test.returncode == 0 and len(lines) == 1
    print("INFERENCIAS REALES: 0")
    print("R003 DIAGNOSTICO OFFLINE:", "PASS" if success else "STOP")
    return 0 if success else 1

if __name__ == "__main__":
    try:
        sys.exit(main())
    except subprocess.TimeoutExpired:
        print("STOP: timeout del proceso offline")
        sys.exit(1)
    except AssertionError as exc:
        phase = exc.args[0] if exc.args else ""
        print("STOP: preflight", phase if phase in ("node", "sdk", "seccomp", "network") else "unknown")
        sys.exit(1)
    except Exception:
        print("STOP: preflight/runner desconocido")
        sys.exit(1)
