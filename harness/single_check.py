"""Solo pruebas. Sin DNS externo, autorización de tráfico ni credenciales."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import socket
import sqlite3
import ssl
import subprocess as sp
import sys
import tempfile
import time

from dynamic_user import pair, service, TRACE, stage
from guard import require


def issue_fixture(root):
    return issue(root / secrets.token_hex(12), secrets.token_hex(16))


def issue(directory, identity):
    directory.mkdir(mode=0o700)
    path = directory/'nim-single.sqlite'
    db = sqlite3.connect(path)
    with db:
        db.execute('CREATE TABLE trials(id TEXT PRIMARY KEY,state TEXT,reserved INTEGER,started_ms INTEGER,report TEXT)')
        db.execute("INSERT INTO trials VALUES (?,'ready',0,NULL,NULL)", (identity,))
    db.close()
    info = path.stat()
    return json.dumps(dict(directory=str(directory), id=identity, device=str(info.st_dev),
                           inode=str(info.st_ino), sha256=hashlib.sha256(path.read_bytes()).hexdigest()))


def inspect(ticket, state):
    path = Path(json.loads(ticket)['directory'])/'nim-single.sqlite'
    db = sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)
    rows = db.execute('SELECT state,reserved,started_ms,report FROM trials').fetchall()
    db.close()
    require(len(rows) == 1 and rows[0][:2] == (state, 1536) and rows[0][2], 'reserva')
    return json.loads(rows[0][3]) if rows[0][3] else None


def workers(root, test, env, restrict):
    def start(ticket, action):
        return sp.Popen([*test, 'worker', ticket, action], env=env, preexec_fn=restrict,
                        stdin=sp.DEVNULL, stdout=sp.PIPE, stderr=sp.PIPE)

    def finish(proc):
        with proc:
            try:
                out, err = proc.communicate(timeout=8)
            finally:
                if proc.poll() is None:
                    proc.kill()
            require(not out and not err, 'salida de worker')
            return proc.returncode

    for action, code in [('success', 0), ('failure', 21), ('crash', 23), ('race', 0)]:
        ticket = issue_fixture(root)
        if action == 'race':
            left, right = start(ticket, action), start(ticket, action)
            require(sorted([finish(left), finish(right)]) == [0, 22], 'contención')
        else:
            require(finish(start(ticket, action)) == code, 'resultado inicial')
        require(finish(start(ticket, 'success')) == 22, 'reenvío')
        report = inspect(ticket, 'spent' if action == 'crash' else 'closed')
        require(report is None if action == 'crash' else report['result'] == ('STOP' if code else 'OK'),
                'resultado persistente')
        print('Proceso', action, 'reserva 1536, reinicio sin segundo envío.')


def loopback(root, test, env, restrict):
    # Certificado efímero de prueba. Sin CA instalada ni modificaciones al almacén de confianza.
    cert, key = root/'loop.crt', root/'loop.key'
    sp.run(['/usr/bin/openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
            '-noenc', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=localhost'],
           env=env, preexec_fn=restrict, check=True, stdin=sp.DEVNULL, stderr=sp.DEVNULL, timeout=5)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    seen = []
    context.set_servername_callback(lambda _, name, ctx: seen.append(name))
    with socket.socket() as listener, socket.socket() as client:
        listener.bind(('127.0.0.1', 0))
        listener.listen(1)
        listener.settimeout(5)
        client.connect(listener.getsockname())
        peer, remote = listener.accept()
        with peer:
            require(remote == client.getsockname() and client.getpeername() == listener.getsockname(), 'par local')
            fd = client.fileno()
            # Comprobar el filtro en un hijo con el mismo socket TCP ya conectado.
            sp.run([sys.executable, '-I', '-S', '-c', """
import errno, socket, sys
s = socket.socket(fileno=int(sys.argv[1]))
for addr in [('127.0.0.1', 1), ('127.0.0.2', 443)]:
    if s.connect_ex(addr) != errno.EPERM:
        sys.exit(1)
try:
    socket.socket()
except PermissionError as exc:
    sys.exit(0 if exc.errno == errno.EPERM else 2)
sys.exit(3)
""", str(fd)], env=env, preexec_fn=restrict, pass_fds=(fd,), check=True, timeout=5, stdin=sp.DEVNULL)
            print('Seccomp con socket heredado: socket y connect alternativos denegados por el kernel.')
            with sp.Popen([*test, 'loopback', str(fd)], env=env, preexec_fn=restrict,
                          pass_fds=(fd,), stdin=sp.DEVNULL) as child:
                try:
                    client.close()
                    peer.settimeout(5)
                    try:
                        context.wrap_socket(peer, server_side=True)
                    except ssl.SSLError:
                        pass
                    else:
                        raise RuntimeError('TLS inesperado')
                    require(child.wait(timeout=5) == 0 and seen == ['integrate.api.nvidia.com'], 'SNI')
                finally:
                    if child.poll() is None:
                        child.kill()


def run(node, tmp, env, restrict, wsl_fixture):
    require(not any(int(line.split()[1], 16) for line in Path('/proc/self/status').read_text().splitlines()
                    if line.startswith(('CapEff:', 'CapPrm:', 'CapAmb:'))), 'broker privilegiado')
    root = Path(tmp).resolve()
    test = [node, str(root/'test_single.js')]
    sp.run([*test, 'test'], env=env, preexec_fn=restrict, check=True, timeout=45, stdin=sp.DEVNULL)
    workers(root, test, env, restrict)
    loopback(root, test, env, restrict)
    cmd = service('reborn-' + 'a'*16 + '.service', Path('/var/tmp/reborn-aaaaaaaa/app'), '0'*64, 100,
                  Path('/home/test/reborn-aaaaaaaa'), 'single')
    require('--property=RuntimeMaxSec=180s' in cmd, 'plazo de unidad')
    js = root/'calibration.js'
    trace = root/'trace.mjs'
    trace.write_text(TRACE)
    with tempfile.TemporaryDirectory(dir=root) as agent_home:
        ticket = issue_fixture(root)
        start = time.monotonic_ns()
        pair([node, js, 'single-fixture', '-', 'nim', ticket, str(start)],
             lambda _: [node, '--import', trace, js, 'agent', 'single', 'nim'], {**env, 'HOME': agent_home}, restrict,
             timeout=180, mode='single')
        report = inspect(ticket, 'closed')
        require(report['result'] == 'OK' and report['metric']['input'] == 43, 'uso')
        print('Mastra real, un turno y un POST sintético, texto completo recibido. Reserva 1536.')
        (Path(agent_home)/'files.json').rename(root/'files.json')
    with tempfile.TemporaryDirectory(dir='/var/tmp' if wsl_fixture else '/tmp') as folder:
        app = Path(folder)/'app'
        try:
            stage(app, Path(node).resolve(), root, local=wsl_fixture)
            ticket = issue_fixture(root)
            start = time.monotonic_ns()
            pair([node, js, 'single-fixture', '-', 'nim', ticket, str(start)],
                 lambda _: [app/'node', app/'calibration.js', 'agent', 'single', 'nim'],
                 env, restrict, timeout=180, mode='single')
            require(inspect(ticket, 'closed')['result'] == 'OK', 'agente preparado')
            print('Agente de un turno desde staging con pines intactos.')
        finally:
            for directory, _, _ in os.walk(app):
                Path(directory).chmod(0o700)
    for case in ('groq', 'nim'):
        sp.run([node, js, 'negative', '-', case], env=env, preexec_fn=restrict,
               check=True, timeout=15, stdin=sp.DEVNULL, stderr=sp.DEVNULL)
        pair([node, js, 'success', '-', case], lambda _: [node, js, 'agent', 'success', case], env, restrict)
        print('Regresión de dos turnos y discrepancias históricas:', case)
