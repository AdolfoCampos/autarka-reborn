"""Pruebas con procesos aislados lanzadas desde check.py --diagnostics."""
from pathlib import Path
import sqlite3
import sys

from dynamic_user import pair
from guard import require


def run(node, tmp, env, restrict):
    broker = [node, tmp + '/calibration.js', 'success', '-', 'nim']
    fake = [sys.executable, '-I', '-S', '-c',
            "import sys; print('STOP guard: identidad', file=sys.stderr); sys.exit(17)"]
    try:
        pair(broker, lambda _: fake, env, restrict)
    except RuntimeError as exc:
        message = str(exc)
    else:
        raise RuntimeError('faltó STOP')
    with sqlite3.connect(Path(tmp)/'nim-success.sqlite') as db:
        require(db.execute('SELECT state,reserved FROM trials').fetchall() == [('ready', 0)], 'reserva')
    db.close()
    print('EOF real, reserva 0. Diagnóstico:', message)
    require('STOP guard: identidad' in message and 'agente=17' in message and 'broker=1' in message,
            'se perdió el diagnóstico primario')
    require('reserva=0 intentos=0' in message, 'faltó contexto del broker')
    script = Path(tmp)/'probe_fd.py'
    script.write_text(PROBE)
    descriptors(node, tmp, env, restrict, script)
    negatives(restrict, script)


# Hijos de prueba bajo seccomp. La guarda de producción no recibe opciones de diagnóstico.
MINIMAL = """
import errno, os, stat, sys
for fd in range(3):
    if not stat.S_ISFIFO(os.fstat(fd).st_mode):
        sys.exit(2)
closed = 0
for entry in os.listdir('/proc/self/fd'):
    if int(entry) <= 2:
        continue
    try:
        os.fstat(int(entry))
    except OSError as exc:
        if exc.errno != errno.EBADF:
            raise
        closed += 1
    else:
        raise RuntimeError('FD vivo')
print(closed)
"""

PROBE = """
import os, sys
sys.path.insert(0, os.getcwd())
import guard
case = sys.argv[1]
if case == 'clean':
    # Repetir las lecturas previas sin atribuir identidad dinámica a Cloud.
    status = dict(line.split(':', 1) for line in guard.Path('/proc/self/status').read_text().splitlines())
    os.stat('/proc/self/ns/user')
    os.stat('/proc/self/ns/net')
    guard.check_descriptors()
    sys.exit(0)

# Solo en este hijo se simula la salida de los controles anteriores de WSL.
guard.check_context = lambda: ('success', '1', '1', '1', '/tmp', '0', 1, 1)
guard.os.execve = lambda *_: sys.exit(91)
guard.socket.socket = lambda *_: sys.exit(92)
original = os.fstat
def fail(*_):
    raise PermissionError(13, 'MARCADOR')

if case == 'duplicate':
    fd = os.dup(1)
    os.set_inheritable(fd, True)
elif case == 'listdir':
    os.listdir = fail
else:
    fd = os.open('guard.py', os.O_RDONLY)
    if os.get_inheritable(fd):
        sys.exit(93)
    if case == 'fstat':
        os.fstat = lambda n: fail() if n == fd else original(n)
    if case == 'flags':
        def flags(n):
            raise OSError(9, 'MARCADOR')
        os.get_inheritable = flags
try:
    guard.main()
except SystemExit as exc:
    if exc.code != 1 or guard.stage != 'descriptores':
        sys.exit(94)
    if case != 'listdir':
        original(fd)  # la guarda no cerró el descriptor adicional
    raise
sys.exit(95)
"""


def probe(script, case):
    return [sys.executable, '-I', '-B', '-S', str(script), case]


def descriptors(node, tmp, env, restrict, script):
    import subprocess as sp
    from dynamic_user import evidence, LIMIT
    minimal = sp.run([sys.executable, '-I', '-B', '-S', '-c', MINIMAL], input=b'', capture_output=True,
                     env=env, preexec_fn=restrict, timeout=5)
    require(minimal.returncode == 0 and minimal.stdout == b'1\n', 'enumeración independiente')
    print('Tres pipes con capture_output, una entrada EBADF y cero FD extra.')
    from contextlib import redirect_stderr
    from io import StringIO
    from tempfile import TemporaryDirectory
    with redirect_stderr(StringIO()) as report:
        pair([node, tmp + '/calibration.js', 'eof', '-', 'nim'], lambda _: probe(script, 'clean'), env, restrict)
    require('FD ok ebadf=1' in report.getvalue(), 'entrada efímera')
    print(report.getvalue(), end='', file=sys.stderr)
    print('Tres pipes con broker real, comprobación FD y EOF esperado OK.')
    with TemporaryDirectory(dir=tmp) as home:
        try:
            pair([node, tmp + '/calibration.js', 'success', '-', 'nim'], lambda _: probe(script, 'file'),
                 {**env, 'HOME': str(Path(home).resolve())}, restrict)
        except RuntimeError as exc:
            text = str(exc)
            require(all(part in text for part in ('STOP guard: descriptores', 'FD vivo fd=',
                        'tipo=archivo stdio=000 heredable=0 cloexec=1', 'agente=1 broker=1',
                        'reserva=0 intentos=0')), 'diagnóstico FD perdido con EOF')
            print(text, file=sys.stderr)
        else:
            raise RuntimeError('faltó STOP con FD vivo')
        with sqlite3.connect(Path(home)/'nim-success.sqlite') as db:
            require(db.execute('SELECT state,reserved FROM trials').fetchall() == [('ready', 0)], 'reserva FD')
        db.close()
    valid = b'FD vivo fd=3 tipo=pipe stdio=010 heredable=1 cloexec=0 ebadf=0'
    require(evidence(valid + b'\n')[3] == valid.decode(), 'campos FD')
    for bad in (valid + b' MARCADOR', valid.replace(b'pipe', b'MARCADOR'), valid.replace(b'010', b'020'),
                valid.replace(b'fd=3', b'fd=2'), valid.replace(b'cloexec=0', b'cloexec=1'),
                b'x' * LIMIT + b'\n' + valid):
        require(not evidence(bad + b'\n')[3], 'campos no permitidos')
    require(not evidence(valid)[3], 'línea incompleta')


def negatives(restrict, script):
    import os
    from unittest.mock import patch
    from dynamic_user import stop_process
    from guard import ENV

    def python(script):
        return [sys.executable, '-I', '-S', '-c', script]

    def failure(agent, expected, broker=None, timeout=5):
        try:
            pair(broker or python('import sys; sys.stdin.read(); sys.exit(9)'),
                 lambda _: agent, ENV, restrict, timeout=timeout)
        except RuntimeError as exc:
            text = str(exc)
            require(all(field in text for field in expected) and 'MARCADOR' not in text and
                    'agente=' in text and 'broker=' in text and len(text) < 300, 'diagnóstico incorrecto')
            print(text, file=sys.stderr)
        else:
            raise RuntimeError('faltó STOP')
        try:
            os.waitpid(-1, os.WNOHANG)
        except ChildProcessError:
            return
        raise RuntimeError('quedaron hijos')

    # La guarda real detecta que este proceso sin systemd no tiene identidad dinámica.
    failure([sys.executable, '-I', '-B', '-S', 'guard.py', 'success', str(os.getuid()),
             str(os.getgid()), '1', '/tmp', '0', '0', '0'], ['STOP guard: identidad', 'agente=1'])
    for case, expected in (
        ('duplicate', 'tipo=pipe stdio=010 heredable=1 cloexec=0'),
        ('listdir', 'FD error=listdir ebadf=0'),
        ('fstat', 'FD error=fstat fd='),
        ('flags', 'FD error=inheritable fd='),
    ):
        failure(probe(script, case), ['STOP guard: descriptores', expected, 'agente=1 broker=9'])
    failure(python("import sys; print('FD vivo fd=3 tipo=MARCADOR stdio=010 heredable=1 cloexec=0 ebadf=0',"
                   " file=sys.stderr); print('STOP guard: descriptores', file=sys.stderr); sys.exit(1)"),
            ['STOP guard: descriptores', 'agente=1 broker=9'])
    noisy = """import sys
print('MARCADOR', 'STOP guard: MARCADOR', sep='\\n', file=sys.stderr)
print('STOP guard: ns-user errno=13', file=sys.stderr)
print('STOP guard: exec MARCADOR', file=sys.stderr)
print('MARCADOR' * 20000, file=sys.stderr)
sys.exit(2)"""
    failure(python(noisy), ['STOP guard: ns-user errno=13', 'agente=2 broker=2', 'captura truncada'],
            broker=python(noisy))
    failure(python("import sys; print('Failed to start transient service: MARCADOR', file=sys.stderr); sys.exit(3)"),
            ['systemd-run', 'agente=3 broker=9'])
    failure(['/MARCADOR-inexistente'], ['inicio-agente errno=2', 'agente=NA'])
    failure(python('pass'), ['inicio-broker errno=2', 'broker=NA'], broker=['/MARCADOR-inexistente'])
    failure(python("import sys,time; print('STOP guard: montaje', file=sys.stderr, flush=True); time.sleep(20)"),
            ['STOP guard: montaje', 'timeout-agente', 'agente=-9'], timeout=1)

    failure(python("import sys; print('STOP guard: ns-net errno=1', file=sys.stderr); sys.exit(6)"),
            ['STOP guard: ns-net errno=1', 'timeout-broker', 'agente=6 broker=-9'],
            broker=python('import time; time.sleep(20)'))
    failure(python("import sys; print('STOP guard: exec MARCADOR', file=sys.stderr); sys.exit(7)"),
            ['sin diagnóstico permitido', 'agente=7 broker=9'])

    def cleanup_error(proc):
        stop_process(proc)
        raise PermissionError(13, 'MARCADOR')

    with patch('dynamic_user.stop_process', cleanup_error):
        failure(python("import sys; print('STOP guard: exec errno=2', file=sys.stderr); sys.exit(4)"),
                ['STOP guard: exec errno=2', 'agente=4 broker=9', 'limpieza=agente errno=13'])
    print('Diagnóstico acotado, arranque, timeout y limpieza sin hijos pendientes OK.')
