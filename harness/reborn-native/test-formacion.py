"""Desde harness, con el filtro offline de R-003 y una base desechable."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

source = Path("reborn-native/test-demo-brain.py").read_text()
start = source.index("    # El filtro focal")
end = source.index("    # Declaraciones", start)
exec(source[:source.index("def main():")] + source[start:end].replace("\n    ", "\n").lstrip())
with tempfile.TemporaryDirectory() as tmp:
    prueba = subprocess.run([shutil.which("node"), "reborn-native/test-formacion.mjs", tmp + "/curso.db"],
                            env={"HOME":tmp, "MASTRA_TELEMETRY_DISABLED":"1", "DO_NOT_TRACK":"1"},
                            capture_output=True, text=True, timeout=45)
    for line in (prueba.stdout + prueba.stderr).splitlines():
        if line.startswith(('{"estado":', 'STOP ')):
            print(line)
    sys.exit(prueba.returncode or int('{"estado":"PASS"' not in prueba.stdout))
