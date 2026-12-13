"""Verificar referencias y grafo desde harness/ antes y después de npm ci."""
import hashlib
import json
import re
from pathlib import Path

def reference(name, digest):
    data = (Path('../references/harness-historical') / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(name)
    return json.loads(data)

manifest = reference('package.json', '7bdaf8c5bb230619166f11913b69fbbb86a741529967652ad57de7a62a588d69')
lock = reference('package-lock.json', 'f323222877ddae96c22079a6d12e715d8dc0f7d6d2857ae7d0f9738c83551cd1')
packages = lock['packages']
if len(packages) != 660:
    raise ValueError('Cantidad de paquetes')
for path, entry in packages.items():
    if path and not (re.fullmatch(r'https://registry\.npmjs\.org/[^?#]+', entry['resolved'])
                     and re.fullmatch(r'sha512-[A-Za-z0-9+/]{86}==', entry['integrity'])):
        raise ValueError(path)

root = packages['']
lock['name'] = root['name'] = 'reborn-harness'
del root['license']
for group in ('dependencies', 'devDependencies'):
    if root[group] != manifest[group]:
        raise ValueError(group)
    for name in root[group]:
        root[group][name] = packages['node_modules/' + name]['version']
        print(name, root[group][name])

expected = {'package.json': dict(root, private=True, type='module'), 'package-lock.json': lock}
for name, content in expected.items():
    if json.loads(Path(name).read_bytes()) != content:
        raise ValueError(name)
print('OK: 659 entradas intactas')

if Path('node_modules').is_dir():
    installed = 0
    for path, entry in packages.items():
        if not path:
            continue
        package = Path(path) / 'package.json'
        if entry.get('optional') and not package.exists():
            continue
        if json.loads(package.read_bytes())['version'] != entry['version']:
            raise ValueError(path)
        installed += 1
    print(f'{installed} versiones instaladas coinciden, {659 - installed} opcionales ausentes')
