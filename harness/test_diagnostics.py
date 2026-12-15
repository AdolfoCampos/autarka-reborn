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
    negatives(restrict)


def negatives(restrict):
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
