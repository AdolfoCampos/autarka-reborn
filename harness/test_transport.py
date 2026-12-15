"""Servidor de un solo uso, exclusivamente loopback. Sin entrada del operador."""
from contextlib import contextmanager
import signal
import sqlite3
import json
import os
from pathlib import Path
import pty
import secrets
import select
import socket
import ssl
import subprocess as sp
import sys
import tempfile
import termios
import time

from guard import require
from single_check import inspect
from supervisor import HOST, claim, connect_once, prepare, read_tty, turn

MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b'
BODY = dict(model=MODEL, messages=[dict(role='system', content='Ensayo local'), dict(role='user', content='uno')],
            stream=False, max_tokens=512, reasoning_budget=128, chat_template_kwargs=dict(enable_thinking=False))


def compact(data):
    return json.dumps(data, separators=(',', ':')).encode()


def response(case):
    data = dict(model=MODEL, choices=[dict(index=0, message=dict(role='assistant', content='texto local 🧪'), finish_reason='stop')],
                usage=dict(prompt_tokens=43, completion_tokens=8, total_tokens=51,
                           completion_tokens_details=dict(reasoning_tokens=2)))
    if case == 'missing':
        del data['usage']
    body = compact(data)
    header = b'HTTP/1.1 '+(case.encode() if case.isdigit() else b'200')+b' Test\r\nContent-Type: application/json\r\n'
    if case == 'sse':
        header = header.replace(b'application/json', b'text/event-stream')
    if case == 'charset':
        header = header.replace(b'application/json', b'application/json; charset=utf-8')
    if case == 'compressed':
        header += b'Content-Encoding: gzip\r\n'
    if case == 'duplicate':
        header += b'Content-Type: application/json\r\n'
    if case == 'framing':
        header += b'Content-Length: 7\r\n'
    if case == 'large':
        body = b'x'*32769
    if case == 'success':
        return header+b'Content-Length: %d\r\n\r\n'%len(body)+body
    if case == 'double':
        return header+b'Content-Length: %d\r\n\r\n'%len(body)+body+b'HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n'
    if case == 'short':
        return header+b'Content-Length: 30000\r\n\r\n'+body
    if case == 'cancel':
        return header+b'Transfer-Encoding: chunked\r\n\r\n'
    return header+b'Transfer-Encoding: chunked\r\n\r\n%x\r\n'%len(body)+body+b'\r\n0\r\n\r\n'


def serve(listener, ctx, case, token, reference):
    names = []
    ctx.set_servername_callback(lambda _, name, context: names.append(name))
    listener.settimeout(12)
    peer, _ = listener.accept()
    with peer:
        peer.settimeout(12)
        try:
            tls = ctx.wrap_socket(peer, server_side=True)
        except ssl.SSLError:
            require(case in ('chain', 'hostname') and names == [HOST], 'TLS negativo')
            return 0
        with tls:
            require(names == [HOST] and case not in ('chain', 'hostname'), 'SNI')
            body = compact(BODY)
            expected = (b'POST /v1/chat/completions HTTP/1.1\r\nHost: '+HOST.encode()+
                        b'\r\nAuthorization: Bearer '+token+b'\r\nConnection: close\r\nAccept: application/json'
                        b'\r\nContent-Type: application/json\r\nContent-Length: '+str(len(body)).encode()+b'\r\n\r\n'+body)
            request = b''
            while len(request) < len(expected):
                part = tls.recv(4096)
                require(part, 'EOF prematuro')
                request += part
            require(request == expected and inspect(reference, 'spent') is None, 'POST o reserva')
            tls.sendall(response(case))
            if case == 'short':
                tls.shutdown(socket.SHUT_WR)
            require(not tls.recv(1), 'segundo envío')
            return 1


@contextmanager
def server(ctx, case, token, reference):
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        listener.listen()
        pid = os.fork()
        if pid == 0:
            try:
                count = serve(listener, ctx, case, token, reference)
            except BaseException:
                os._exit(9)
            os._exit(count)
        try:
            yield listener.getsockname()
            _, status = os.waitpid(pid, 0)
            pid = None
            expected = 0 if case in ('chain', 'hostname') else 1
            require(os.waitstatus_to_exitcode(status) == expected and not select.select([listener], [], [], 0)[0],
                    'servidor '+case)
            print(case, 'TCP 1 POST', expected)
        finally:
            if pid:
                os.kill(pid, 9)
                os.waitpid(pid, 0)


def certificate(build, env, restrict, name):
    cert, key = build/(name+'.crt'), build/(name+'.key')
    sp.run(['/usr/bin/openssl', 'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256',
            '-noenc', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN='+name,
            '-addext', 'subjectAltName=DNS:'+name], env=env, preexec_fn=restrict, check=True,
           stdin=sp.DEVNULL, stderr=sp.DEVNULL, timeout=5)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(cert, key)
    return ctx, cert


def terminal():
    for value in (secrets.token_hex(24).encode(), b'short', b'x'*257, b'x'*20+b':header', None):
        master, slave = pty.openpty()
        before = termios.tcgetattr(slave)
        child = os.fork()
        if child == 0:
            try:
                token = read_tty(slave)
            except (RuntimeError, SystemExit):
                os._exit(1)
            except BaseException:
                os._exit(2)
            os._exit(0 if token == value else 3)
        try:
            require(select.select([master], [], [], 2)[0] and os.read(master, 100) == b'Entrada local privada: ',
                    'terminal')
            require(not termios.tcgetattr(slave)[3] & termios.ECHO, 'eco')
            if value is None:
                os.kill(child, signal.SIGTERM)
            else:
                os.write(master, value+b'\n')
            status = os.waitpid(child, 0)[1]
            require(os.waitstatus_to_exitcode(status) == int(value is None or len(value) != 48) and
                    termios.tcgetattr(slave) == before and not select.select([master], [], [], 0)[0], 'restauración')
        finally:
            os.close(master)
            os.close(slave)
    print('PTY sin eco, restauración, validación y límite OK')


def checks(args, wsl, started, sha):
    node, build, env, restrict, app, fingerprint = args
    from dynamic_user import service
    command = service('reborn-'+'a'*16+'.service', Path('/var/tmp/reborn-aaaaaaaa/app'), fingerprint, 100,
                      Path('/home/test/reborn-aaaaaaaa'), 'single')
    for prop in ('DynamicUser=yes', 'RuntimeMaxSec=180s', 'ProtectHome=yes', 'PrivateNetwork=yes',
                 'NoNewPrivileges=yes', 'ProtectProc=invisible', 'ProtectSystem=strict'):
        require('--property='+prop in command, 'unidad single')
    require(not any((app/name).exists() for name in ('single.js', 'transport.js', 'supervisor.py')), 'staging')
    terminal()
    channels(node, build, env, restrict)
    print('STOP antes de TLS, reserva 0: socket extra, inyección, par incorrecto')
    ctx, cert = certificate(build, env, restrict, HOST)
    wrong, other = certificate(build, env, restrict, 'localhost')
    cases = ['success', 'chain', 'hostname', '202', '302', '429', 'duplicate', 'framing', 'large', 'short', 'double', 'cancel']
    scenarios(args, wsl, started, sha, cases, ctx, cert, wrong, other)


def json_checks(args):
    _, build, env, restrict, _, _ = args
    ctx, cert = certificate(build, env, restrict, HOST)
    sha = sp.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    cases = ['success', 'missing', 'sse', 'charset', 'compressed', '429', 'duplicate', 'framing', 'large', 'short', 'double', 'cancel']
    # Solo loopback y agente staged ordinario, incluso bajo el pin WSL.
    scenarios(args, False, time.monotonic_ns(), sha, cases, ctx, cert)


def scenarios(args, wsl, started, sha, cases, ctx, cert, wrong=None, other=None):
    node, build, env, restrict, _, _ = args
    for case in cases:
        # La guarda recibe la ruta real bajo /home/usuario. Retirar solo tras el reinicio.
        with tempfile.TemporaryDirectory(prefix='reborn-', dir=Path.home() if wsl else build) as folder:
            home = Path(folder)
            identity = secrets.token_hex(16)
            digest = prepare(home, identity)
            try:
                with claim(home, identity, '0'*64):
                    raise AssertionError('referencia ajena')
            except RuntimeError:
                pass
            with claim(home, identity, digest, sha if case == 'success' else None) as reference:
                token = bytearray(secrets.token_hex(32).encode())
                with server(wrong if case == 'hostname' else ctx, case, token, reference) as endpoint:
                    if case == 'success':
                        turn(*args, home, reference, started, wsl, (endpoint, token, cert))
                    else:
                        # Negativos solo del transporte. Sin repetir Mastra o crear más unidades.
                        origin = time.monotonic_ns() - (178_000_000_000 if case == 'cancel' else 0)
                        command = [node, build/'calibration.js', 'transport', 'loop', 'nim', reference, str(origin)]
                        line = compact(dict(model=MODEL, messages=BODY['messages'], stream=True, max_tokens=512))
                        stub = [sys.executable, '-I', '-S', '-c',
                                'import sys; print(sys.argv[1],flush=True); sys.exit(bool(sys.stdin.read()))', line]
                        try:
                            connect_once(command, lambda _: stub, env, restrict, None, time.monotonic()+10,
                                         endpoint, token, other if case in ('chain', 'hostname') else cert)
                        except RuntimeError as exc:
                            require('agente=0 broker=1' in str(exc), 'STOP broker')
                        else:
                            raise AssertionError('negativo aceptado')
                    require(not any(token), 'buffer custodia')
            report = inspect(reference, 'closed')
            require(report['result'] == ('OK' if case == 'success' else 'STOP'), 'medición')
            if case not in ('success', 'chain', 'hostname'):
                expected = 'RESPONSE' if case.isdigit() else 'UNCLASSIFIED'
                if case == 'missing':
                    expected = 'USAGE_MISSING'
                require(report['metric']['rejection'] == expected, 'diagnóstico')
            if case.isdigit():
                require(report['metric']['http'] == int(case), 'estado HTTP')
            if case == 'success':
                m = report['metric']
                require([m[k] for k in ('http', 'input', 'output', 'total', 'reasoning', 'difference')] ==
                        [200, 43, 8, 51, 2, -545] and 'rejection' not in m, 'medición JSON')
                audit = json.loads((home/'result').read_text())
                require(audit['sha'] == sha and audit['functional'] == 'OK' and audit['measurement'] == report,
                        'registro funcional')
                print('Mastra single OK', identity, report)
                child = sp.run([sys.executable, '-B', '-c', """
from supervisor import claim, Path
import sys
try:
    with claim(Path(sys.argv[1]), *sys.argv[2:]):
        sys.exit(1)
except (RuntimeError, FileExistsError):
    sys.exit(0)
""", home, identity, digest], env=env, preexec_fn=restrict, timeout=5)
                require(child.returncode == 0 and report == inspect(reference, 'closed'), 'reinicio')
                print('Reinicio rechazado antes de custodia y TCP')
        require(not home.exists(), 'limpieza')
    print('Fixtures retirados. Sin tráfico externo.')


class EarlyStop(Exception):
    pass


@contextmanager
def rejected(home, identity, digest):
    try:
        with claim(home, identity, digest, '0'*40) as reference:
            yield reference
    except EarlyStop:
        audit = json.loads((home/'result').read_text())
        db = sqlite3.connect(home/'state/nim-single.sqlite')
        try:
            require(db.execute('SELECT state,reserved FROM trials').fetchall() == [('closed', 0)] and
                    audit['functional'] == 'STOP' and audit['reserved'] == 0, 'cierre')
        finally:
            db.close()
        return
    raise AssertionError('STOP ausente')


def channels(node, build, env, restrict):
    for case in ('extra', 'injection', 'peer'):
        home = build/case
        home.mkdir(mode=0o700)
        identity = secrets.token_hex(16)
        digest = prepare(home, identity)
        with rejected(home, identity, digest) as reference, socket.socket() as listener, socket.socket() as tcp:
            listener.bind(('127.0.0.1', 0))
            listener.listen()
            tcp.connect(listener.getsockname())
            peer, _ = listener.accept()
            r, w = os.pipe()
            with peer, os.fdopen(r, 'rb') as reader, os.fdopen(w, 'wb') as writer:
                cmd = [node, build/'calibration.js', 'transport', 'loop', 'nim', reference, str(time.monotonic_ns()),
                       str(tcp.fileno()), str(r), '127.0.0.1', str(1 if case == 'peer' else peer.getsockname()[1]),
                       build/'unused.crt']
                fds = (tcp.fileno(), r) + ((listener.fileno(),) if case == 'extra' else ())
                with sp.Popen(cmd, pass_fds=fds, stdin=sp.PIPE, stdout=sp.PIPE, stderr=sp.PIPE,
                              env=env, preexec_fn=restrict) as broker:
                    tcp.close()
                    reader.close()
                    writer.write(secrets.token_hex(24).encode() + (b'\r\nx' if case == 'injection' else b''))
                    writer.close()
                    try:
                        out, err = broker.communicate(b'{}\n', timeout=5)
                    finally:
                        if broker.poll() is None:
                            broker.kill()
                    require(broker.returncode == 1 and not out and not err, 'canal')
                    peer.settimeout(2)
                    require(not peer.recv(1), 'TLS prematuro')
            db = sqlite3.connect(home/'state/nim-single.sqlite')
            try:
                require(db.execute('SELECT state,reserved FROM trials').fetchall() == [('ready', 0)], 'admisión')
            finally:
                db.close()
            # Simular STOP del supervisor antes de admisión.
            raise EarlyStop
