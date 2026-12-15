"""B3 · Activación exclusiva del tercer permiso. Issue #20, comentario 7745911151."""
from contextlib import contextmanager
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
import resource
import secrets
import shutil
import signal
import socket
import sqlite3
import stat
import subprocess as sp
import tempfile
import termios
import time

from dynamic_user import TRACE, absent, pair, preflight, service, stage
from guard import require
from single_check import issue, issue_fixture

HOST = 'integrate.api.nvidia.com'
CLOSED_IDS = ('d13a24d764feaab86a3a5d227db5f1a3', '113db2b513e441658a562a0a698ab056')
APPROVED_ID = '8e3a4c45e2574591881d7dc251aac721'
APPROVED_REFERENCE_SHA256 = '1725f5f82a22ffc36916aabf8099004ba40e2f0742ab0200e4e3629a35d2d7ab'


def private(path, directory=False):
    s = path.lstat()
    require(path.resolve(strict=True) == path and s.st_uid == os.getuid() and
            (stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode) and s.st_nlink == 1) and
            stat.S_IMODE(s.st_mode) == (0o700 if directory else 0o600), 'protección de estado')


def prepare(home, identity):
    require(identity not in CLOSED_IDS and
            all('reborn-'+closed[:8] not in home.parts for closed in CLOSED_IDS), 'ensayo cerrado')
    if identity == APPROVED_ID:
        require(APPROVED_REFERENCE_SHA256 is None and
                home == Path.home().resolve()/('reborn-'+APPROVED_ID[:8]), 'preparación no autorizada')
        home.mkdir(mode=0o700)  # Exclusivo incluso si quedó vacío tras un fallo.
    else:
        require('reborn-'+APPROVED_ID[:8] not in home.parts, 'fixture en directorio reservado')
    private(home, True)
    require(not any(home.iterdir()), 'directorio ocupado')
    with (home/'fixture').open('xb') as fixture:
        fixture.write(secrets.token_bytes(32))
    reference = issue(home/'state', identity)
    with (home/'reference').open('x') as stream:
        stream.write(reference)
    return hashlib.sha256(reference.encode()).hexdigest()


def validate(home, identity, digest):
    private(home, True)
    private(home/'state', True)
    db = home/'state/nim-single.sqlite'
    for path in (home/'fixture', home/'reference', db):
        private(path)
    reference = (home/'reference').read_bytes()
    require(hashlib.sha256(reference).hexdigest() == digest and
            list(db.parent.iterdir()) == [db] and db.stat().st_size <= 1048576, 'referencia')
    require(json.loads(reference) == dict(directory=str(db.parent), id=identity,
            device=str(db.stat().st_dev), inode=str(db.stat().st_ino),
            sha256=hashlib.sha256(db.read_bytes()).hexdigest()), 'identidad')
    return reference.decode()


@contextmanager
def claim(home, identity, digest, sha=None):
    reference = validate(home, identity, digest)
    # Exclusión persistente antes de preparación, terminal o red, incluso ante SIGKILL.
    with (home/'attempt').open('xb') as marker:
        os.fsync(marker.fileno())
    fd = os.open(home, os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)
    outcome = 'STOP'
    try:
        yield reference
        outcome = 'OK'
    finally:
        db = home/'state/nim-single.sqlite'
        private(db)
        conn = sqlite3.connect(db.as_uri()+'?mode=rw', uri=True)
        try:
            with conn:
                conn.execute("UPDATE trials SET state='closed' WHERE id=? AND state IN ('ready','spent')",
                             (identity,))
            if sha:
                record = conn.execute("SELECT reserved,report FROM trials WHERE id=?", (identity,)).fetchone()
                report = json.loads(record[1]) if record[1] else None
                require(outcome != 'OK' or (record[0] == 1536 and report and report['result'] == 'OK'),
                        'medición')
                audit = dict(sha=sha, id=identity, functional=outcome, reserved=record[0], measurement=report,
                             utc=time.strftime('%FT%TZ', time.gmtime()), revocation='pending', reconciliation='pending')
                with (home/'result').open('x') as log:
                    json.dump(audit, log)
        finally:
            conn.close()


def read_tty(fd):
    saved = termios.tcgetattr(fd)
    hidden = termios.tcgetattr(fd)
    hidden[3] |= termios.ICANON
    hidden[3] &= ~(termios.ECHO | termios.ECHONL)
    buf = bytearray(258)
    try:
        termios.tcsetattr(fd, termios.TCSAFLUSH, hidden)
        os.write(fd, b'Entrada local privada: ')
        n = os.readv(fd, [buf])
        require(17 <= n <= 257 and buf[n-1] == 10 and
                re.fullmatch(rb'[A-Za-z0-9._~-]+\n', memoryview(buf)[:n]), 'entrada')
        return buf[:n-1]
    finally:
        buf[:] = bytes(len(buf))
        termios.tcsetattr(fd, termios.TCSAFLUSH, saved)


def approved():
    require(APPROVED_ID and re.fullmatch('[a-f0-9]{32}', APPROVED_ID) and
            APPROVED_REFERENCE_SHA256 and re.fullmatch('[a-f0-9]{64}', APPROVED_REFERENCE_SHA256),
            'sin autorización')


def destination():
    approved()
    addr = socket.getaddrinfo(HOST, 443, socket.AF_INET, socket.SOCK_STREAM, socket.IPPROTO_TCP)[0][4]
    ip = ipaddress.IPv4Address(addr[0])
    require(ip.is_global and not ip.is_multicast and not ip.is_reserved and addr[1] == 443, 'destino')
    return addr


def connect_once(command, agent, env, restrict, unit, deadline, endpoint, token, cert=None):
    if cert is None:
        approved()
        require(endpoint[1] == 443, 'puerto')
    else:
        require(endpoint[0] == '127.0.0.1', 'solo local')
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as client:
        client.settimeout(min(30, deadline-time.monotonic()))
        client.connect(endpoint)
        require(client.getpeername() == endpoint, 'par')
        client.setblocking(True)
        tcp = client.fileno()
        r, w = os.pipe()
        with os.fdopen(r, 'rb', buffering=0) as reader, os.fdopen(w, 'wb', buffering=0) as writer:
            def handoff():
                client.close()
                reader.close()
                try:
                    require(writer.write(token) == len(token), 'custodia')
                finally:
                    token[:] = bytes(len(token))
                    writer.close()

            args = [*command, str(tcp), str(r), endpoint[0], str(endpoint[1])]
            if cert is not None:
                args.append(cert)
            proof, _ = pair(args, agent, env, restrict, unit, timeout=180, mode='single',
                            pass_fds=(tcp, r), handoff=handoff, deadline=deadline)
            if unit:
                require(proof.endswith('modo=single'), 'guarda')
                print(proof, 'unidad retirada')


@contextmanager
def staged(node, build, env, restrict, wsl):
    # El inventario se obtiene del agente single sin transporte ni custodia.
    js = build/'calibration.js'
    trace = build/'trace.mjs'
    trace.write_text(TRACE)
    pair([node, js, 'single-fixture', '-', 'nim', issue_fixture(build), str(time.monotonic_ns())],
         lambda _: [node, '--import', trace, js, 'agent', 'single', 'nim'], env, restrict, mode='single')
    with tempfile.TemporaryDirectory(prefix='reborn-', dir='/var/tmp' if wsl else '/tmp') as folder:
        app = Path(folder)/'app'
        try:
            yield app, stage(app, node, build, wsl)
        finally:
            for directory, _, _ in os.walk(app):
                Path(directory).chmod(0o700)
    require(not Path(folder).exists(), 'staging pendiente')


def turn(node, build, env, restrict, app, fingerprint, home, reference, started, wsl, fixture=None):
    unit = 'reborn-' + secrets.token_hex(8) + '.service' if wsl else None
    if unit:
        require(absent(unit), 'unidad existente')
        print('Unidad transitoria', unit, 'single')

    def agent(pid):
        if unit:
            return service(unit, app, fingerprint, pid, home, 'single')
        return [app/'node', app/'calibration.js', 'agent', 'single', 'nim']

    if fixture is None:
        approved()
        require(unit and json.loads(reference)['id'] == APPROVED_ID, 'identidad')
        with open('/dev/tty', 'r+b', buffering=0) as tty:
            token = read_tty(tty.fileno())
        cert = None
    else:
        endpoint, token, cert = fixture
    try:
        if fixture is None:
            endpoint = destination()
        command = [node, build/'calibration.js', 'transport', 'loop' if fixture else 'real',
                   'nim', reference, str(started)]
        connect_once(command, agent, env, restrict, unit, started/1e9+180, endpoint, token, cert)
    finally:
        token[:] = bytes(len(token))


def execute(node, build, restrict, wsl, started, sha, real=None):
    env = {'HOME': str(build), 'MASTRA_TELEMETRY_DISABLED': '1', 'DO_NOT_TRACK': '1', 'NODE_ENV': 'test'}
    sp.run(['python3', '-B', 'verify.py'], check=True, env=env, preexec_fn=restrict, timeout=20)
    sp.run([node, 'node_modules/typescript/bin/tsc', '--strict', '--skipLibCheck', '--target', 'ES2023',
            '--module', 'NodeNext', '--types', 'node', '--outDir', build, 'calibration.ts'],
           check=True, env=env, preexec_fn=restrict, timeout=60, stdin=sp.DEVNULL)
    with staged(node, build, env, restrict, wsl) as (app, fingerprint):
        args = node, build, env, restrict, app, fingerprint
        if real:
            turn(*args, *real, started, wsl)
        else:
            from test_transport import checks
            checks(args, wsl, started, sha)


def stop(*_):
    raise SystemExit('STOP: interrupción')


def launch(mode, restrict):
    if mode not in ('--transport-check', '--transport-wsl', '--transport-prepare', '--transport-real'):
        raise SystemExit('STOP: modo desconocido')
    preparing = mode == '--transport-prepare'
    if preparing and APPROVED_REFERENCE_SHA256 is not None:
        raise SystemExit('STOP: preparación cerrada')
    real = mode == '--transport-real'
    wsl = mode != '--transport-check'
    if real:
        if APPROVED_REFERENCE_SHA256 is None:
            raise SystemExit('STOP: falta referencia aprobada')
        approved()
    started = time.monotonic_ns()
    preflight(wsl)
    require(not any(int(line.split()[1], 16) for line in Path('/proc/self/status').read_text().splitlines()
                    if line.startswith(('CapEff:', 'CapPrm:', 'CapAmb:'))), 'privilegios')
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    for sig in (signal.SIGTERM, signal.SIGHUP, signal.SIGALRM, signal.SIGINT, signal.SIGTSTP):
        signal.signal(sig, stop)
    signal.setitimer(signal.ITIMER_REAL, 180-(time.monotonic_ns()-started)/1e9)
    node = Path(shutil.which('node')).resolve()
    sha = sp.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    print('SHA', sha, 'UTC', time.strftime('%FT%TZ', time.gmtime()))
    if real or preparing:
        require(re.fullmatch('[a-f0-9]{32}', APPROVED_ID) and
                not sp.check_output(['git', 'status', '--porcelain']), 'revisión')
        home = Path.home().resolve()/('reborn-'+APPROVED_ID[:8])
        require(not home.is_relative_to(Path.cwd().parent), 'estado en repo')
        if preparing:
            digest = prepare(home, APPROVED_ID)
            validate(home, APPROVED_ID, digest)
            print('Referencia', APPROVED_ID, digest)
            return
        result = 'STOP'
        try:
            with claim(home, APPROVED_ID, APPROVED_REFERENCE_SHA256, sha) as reference:
                with tempfile.TemporaryDirectory(dir='.') as tmp:
                    execute(node, Path(tmp).resolve(), restrict, True, started, sha, (home, reference))
            result = 'OK'
        finally:
            print('Ensayo', APPROVED_ID, result, 'Revocación inmediata y conciliación pendientes')
    else:
        with tempfile.TemporaryDirectory(dir='.') as tmp:
            execute(node, Path(tmp).resolve(), restrict, wsl, started, sha)
    signal.alarm(0)
