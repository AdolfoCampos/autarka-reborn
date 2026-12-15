"""Prueba NIM aislada. Solo --dynamic-local usa systemd del sistema."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import signal
import sqlite3
import stat
import subprocess as sp
import tempfile
import time

from guard import ENV, MODES, ROOT, digest, require

NODE_CLOUD = 'acbe4b8d9153b841ed0697cbfc4f93e767386620edb745ab9358306c0a6f31aa'
NODE_WSL = 'a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01'
DEPS = 'e907660aed109225d40e6b54c7d541d5e4b12adfd5fa16745c685ff589090dcf'
HOST = {'PATH': '/usr/bin:/bin', 'LC_ALL': 'C'}
PROPERTIES = (
    'DynamicUser=yes', 'NoNewPrivileges=yes', 'CapabilityBoundingSet=', 'AmbientCapabilities=',
    'ProtectSystem=strict', 'ProtectHome=yes', 'PrivateNetwork=yes', 'PrivateDevices=yes',
    'PrivateTmp=yes', 'ProtectKernelTunables=yes', 'ProtectKernelModules=yes',
    'ProtectKernelLogs=yes', 'ProtectControlGroups=yes', 'ProtectProc=invisible',
    'RestrictNamespaces=yes', 'RestrictSUIDSGID=yes', 'LockPersonality=yes',
    'SystemCallArchitectures=native', 'SystemCallErrorNumber=EPERM',
    'SystemCallFilter=~socket socketpair connect bind io_uring_setup unshare setns @mount @debug',
    'TemporaryFileSystem=/run:ro', 'InaccessiblePaths=/mnt -/init -/usr/lib/wsl -/etc/wsl.conf',
    'UMask=0077', 'KillMode=control-group', 'TimeoutStartSec=10s', 'TimeoutStopSec=2s',
    'LimitCORE=0', 'Restart=no',
)
# Inventario de módulos efectivamente cargados por el agente bajo seccomp.
TRACE = """
import {registerHooks} from 'node:module'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'
const files = new Set()
registerHooks({load(url, context, next) {
  const result = next(url,context)
  if (url.startsWith('file:')) files.add(fileURLToPath(url))
  return result
}})
process.on('exit', () => writeFileSync(process.env.HOME+'/files.json', JSON.stringify([...files])))
"""


def check_node_digest(observed, local):
    require(type(local) is bool, 'modo Node desconocido')
    require(observed == (NODE_WSL if local else NODE_CLOUD), 'SHA-256 de Node v24.22.3 inesperado')


def verify_node(path, local):
    with path.open('rb') as src:
        check_node_digest(hashlib.file_digest(src, 'sha256').hexdigest(), local)


def preflight(local):
    os.umask(0o077)
    require(os.getuid() == os.geteuid() != 0 and os.getgid() == os.getegid() != 0, 'usuario')
    require(os.uname().machine == 'x86_64' and Path.cwd() == Path(__file__).resolve().parent, 'plataforma')
    node = Path(shutil.which('node')).resolve(strict=True)
    verify_node(node, local)
    if local:
        require(Path('/proc/1/comm').read_text().strip() == 'systemd' and
                Path('/usr/bin/sudo').is_file() and
                sp.check_output(['/usr/bin/systemd-run', '--version'], env=HOST).startswith(b'systemd 259 '),
                'requiere PID1 systemd 259 y sudo local')
        require(Path.cwd().is_relative_to('/home') and Path.home().resolve().is_relative_to('/home'),
                'checkout y HOME bajo /home')
        signal.signal(signal.SIGTERM, lambda *_: raise_exit())


def raise_exit():
    raise SystemExit(143)


def stage(root, node, build, local):
    cwd = Path.cwd()
    sources = {}
    for path in map(Path, json.loads((build/'files.json').read_text())):
        if path.parent == build:
            continue
        name = path.relative_to(cwd)
        require(name.parts[0] == 'node_modules' and name.suffix in ('.js', '.mjs') and
                '..' not in name.parts, 'dependencia inesperada')
        sources[name] = path
        for directory in name.parents:
            package = directory/'package.json'
            if directory != Path('.') and package.is_file():
                sources[package] = cwd/package
    require(digest(sources, cwd) == DEPS, 'grafo de ejecución distinto')
    sources.update({Path(name): build/name for name in ('admission.js', 'calibration.js', 'native.js')})
    sources.update({Path('node'): node, Path('guard.py'): cwd/'guard.py',
                    Path('package.json'): cwd/'package.json'})
    root.mkdir()
    expected = hashlib.sha256()
    for name, path in sorted(sources.items()):
        info = path.lstat()
        require(path.resolve(strict=True) == path and stat.S_ISREG(info.st_mode) and
                info.st_nlink == 1 and not info.st_mode & 0o6022, 'origen inseguro')
        dest = root/name
        dest.parent.mkdir(parents=True, exist_ok=True)
        with path.open('rb') as src, dest.open('xb') as out:
            expected.update(str(name).encode() + b'\0' + hashlib.file_digest(src, 'sha256').digest())
            src.seek(0)
            shutil.copyfileobj(src, out)
        dest.chmod(0o555 if name == Path('node') else 0o444)
    require(digest([name for name in sources if name.parts[0] == 'node_modules'], root) == DEPS,
            'dependencias alteradas')
    verify_node(root/'node', local)
    for directory, _, _ in os.walk(root, topdown=False):
        Path(directory).chmod(0o555)
    fingerprint = digest(sources, root)
    require(fingerprint == expected.hexdigest(), 'copia alterada')
    print('Staging verificado:', len(sources), 'archivos, SHA-256', fingerprint)
    return fingerprint


def service(unit, root, fingerprint, pid, home, mode):
    require(re.fullmatch(r'reborn-[0-9a-f]{16}\.service', unit) and
            re.fullmatch(r'/var/tmp/reborn-[a-z0-9_]{8}/app', str(root)) and mode in MODES and
            re.fullmatch(r'[a-f0-9]{64}', fingerprint) and pid > 1 and
            re.fullmatch(r'/home/[a-zA-Z0-9_.-]+/reborn-[a-z0-9_]{8}', str(home)), 'argumentos')
    properties = (*PROPERTIES, f'BindReadOnlyPaths={root}:{ROOT}:norbind',
                  'RuntimeMaxSec=3s' if mode == 'timeout' else 'RuntimeMaxSec=25s')
    return ['/usr/bin/sudo', '-n', '/usr/bin/systemd-run', '--system', '--quiet', '--wait',
            '--pipe', '--collect', '--service-type=exec', '--expand-environment=no', '--unit=' + unit,
            *('--property=' + p for p in properties), '--', '/usr/bin/env', '-i',
            *(k+'='+v for k, v in ENV.items()), '/usr/bin/python3', '-I', '-B', '-S',
            str(ROOT/'guard.py'), mode, str(os.getuid()), str(os.getgid()), str(pid), str(home),
            str(os.stat('/proc/self/ns/user').st_ino), str(os.stat('/proc/self/ns/net').st_ino), fingerprint]


def absent(unit):
    for _ in range(30):
        listing = sp.check_output(['/usr/bin/systemctl', '--system', 'list-units', '--all',
                                   '--no-legend', '--no-pager', '--plain', unit], env=HOST, timeout=5)
        if not listing.strip() and not (Path('/run/systemd/transient')/unit).exists():
            return True
        time.sleep(.1)
    return False


def stop_process(child):
    if child.poll() is None:
        child.kill()
    child.wait(timeout=5)


def pair(broker, agent, env, restrict, unit=None, timeout=35):
    with sp.Popen(broker, env=env, preexec_fn=restrict, stdin=sp.PIPE, stdout=sp.PIPE) as peer:
        try:
            cmd = agent(peer.pid)
            with sp.Popen(cmd, stdin=peer.stdout, stdout=peer.stdin, stderr=sp.PIPE, cwd='/' if unit else None,
                          env=HOST if unit else env, preexec_fn=None if unit else restrict) as child:
                peer.stdout.close()
                peer.stdin.close()
                try:
                    _, log = child.communicate(timeout=timeout)
                    code = peer.wait(timeout=5)
                    require(code == 0, 'falló intermediario')
                    return child.returncode, log
                finally:
                    stop_process(child)
        finally:
            stop_process(peer)
            if unit and not absent(unit):
                sp.run(['/usr/bin/sudo', '-n', '/usr/bin/systemctl', '--system', 'stop', unit],
                       env=HOST, check=True, timeout=8)
                require(absent(unit), 'unidad pendiente')


def scenario(node, build, root, fingerprint, home, mode, restrict, local):
    unit = 'reborn-' + secrets.token_hex(8) + '.service'
    env = {**ENV, 'HOME': str(home)}
    fixture = home/'fixture'
    fixture.write_bytes(secrets.token_bytes(32))
    phase = 'eof' if mode in ('startup', 'timeout') else mode
    db = home/('nim-' + phase + '.sqlite')
    require(stat.S_IMODE(home.stat().st_mode) == 0o700, 'directorio broker')
    if local:
        require(absent(unit), 'unidad existente')
        print('Unidad transitoria', unit, mode)

    def command(pid):
        for _ in range(200):
            if db.exists() and db.stat().st_size:
                break
            time.sleep(.01)
        for path in (db, fixture):
            require(path.stat().st_uid == os.getuid() and stat.S_IMODE(path.stat().st_mode) == 0o600,
                    'archivo broker')
        mount = root if local else Path('/var/tmp')/root.parent.name/'app'
        cmd = service(unit, mount, fingerprint, pid, home if local else Path('/home/test/reborn-aaaaaaaa'), mode)
        if local:
            return cmd
        require('--pipe' in cmd and '--collect' in cmd and '--property=DynamicUser=yes' in cmd and
                '--property=ProtectProc=invisible' in cmd and '--property=RestrictNamespaces=yes' in cmd and
                '--property=BindReadOnlyPaths=' + str(mount) + ':/run/reborn:norbind' in cmd, 'contrato')
        return [root/'node', root/'calibration.js', 'agent', mode, 'nim']

    start = time.monotonic()
    rc, log = pair([node, build/'calibration.js', phase, '-', 'nim'], command, env, restrict,
                   unit if local else None)
    if local:
        proof = re.search(rb'^Guard OK uid=\d+ gid=\d+ broker=\d+:\d+ pid=\d+ modo=[a-z0-9]+$', log, re.M)
        if not proof:
            cause = re.search(rb'^STOP guard: ([^\r\n]{1,100})$', log, re.M)
            raise RuntimeError(cause[0].decode() if cause else 'sin evidencia de aislamiento, revisar sudo y unidad')
        print(proof[0].decode(), 'unidad retirada')
    if mode == 'timeout':
        require(rc != 0 and b'SIGTERM recibido' in log and time.monotonic() - start >= 3, 'timeout')
    else:
        require(rc == (127 if mode == 'startup' else 0), 'salida del agente')
    with sqlite3.connect(db.as_uri() + '?mode=ro', uri=True) as conn:
        result = conn.execute('SELECT state,reserved FROM trials').fetchall()
    conn.close()
    expected = 3072 if mode == 'success' else 0 if phase in ('invalid', 'eof') else 1536
    require(result == [('closed' if expected else 'ready', expected)], 'reserva SQLite')
    print(mode, 'reserva final', expected)


def failures(node, root, env, restrict):
    # Inyectar fallos en el supervisor sin arrancar systemd ni usar sudo.
    wait = [node, '-e', 'setTimeout(() => {}, 10000)']
    for command, error in (([root/'missing-node'], FileNotFoundError), (wait, sp.TimeoutExpired)):
        try:
            pair(wait, lambda _: command, env, restrict, timeout=.2)
        except error:
            try:
                os.waitpid(-1, os.WNOHANG)
            except ChildProcessError:
                continue
        raise RuntimeError('fallo no detectado o proceso pendiente')
    for unit, mode in [('otro.service', 'success'), ('reborn-' + 'a'*16 + '.service', '../otro')]:
        try:
            service(unit, Path('/var/tmp/reborn-aaaaaaaa/app'), '0'*64, 100,
                    Path('/home/test/reborn-aaaaaaaa'), mode)
        except RuntimeError:
            continue
        raise RuntimeError('argumento no rechazado')
    print('Arranque fallido y timeout del supervisor sin hijos pendientes. Unidad y modo ajenos rechazados.')


def run(node, tmp, env, restrict, local):
    build, node = Path(tmp).resolve(), Path(node).resolve()
    require(not any(int(line.split()[1], 16) for line in Path('/proc/self/status').read_text().splitlines()
                    if line.startswith(('CapEff:', 'CapPrm:', 'CapAmb:'))), 'broker privilegiado')
    trace = build/'trace.mjs'
    trace.write_text(TRACE)
    js = build/'calibration.js'
    rc, _ = pair([node, js, 'success', '-', 'nim'],
                 lambda _: [node, '--import', trace, js, 'agent', 'success', 'nim'], env, restrict)
    require(rc == 0, 'inventario')
    with tempfile.TemporaryDirectory(prefix='reborn-', dir='/var/tmp' if local else '/tmp') as folder:
        root = Path(folder)/'app'
        try:
            fingerprint = stage(root, node, build, local)
            if not local:
                failures(node, root, env, restrict)
            for mode in MODES if local else MODES[:-2]:
                with tempfile.TemporaryDirectory(prefix='reborn-', dir=Path.home() if local else build) as private:
                    scenario(node, build, root, fingerprint, Path(private), mode, restrict, local)
                require(not Path(private).exists(), 'restos de broker')
        finally:
            for directory, _, _ in os.walk(root):
                Path(directory).chmod(0o700)
    require(not Path(folder).exists(), 'restos de staging')
    print('Limpieza verificada.', 'Servicio local.' if local else 'Sin systemd ni separación real.')
