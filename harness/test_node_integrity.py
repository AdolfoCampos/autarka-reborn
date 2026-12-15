"""Selección de huellas y prueba de copia con el binario instalado en Cloud."""
from pathlib import Path
import shutil
import tempfile
import unittest

from dynamic_user import check_node_digest, verify_node

# Referencias del contrato 7730404899, independientes de las constantes bajo prueba.
CLOUD = 'acbe4b8d9153b841ed0697cbfc4f93e767386620edb745ab9358306c0a6f31aa'
WSL = 'a7ec1b37e6ff9d187e4198c5b6df9a4eb1c74dd31804fb3bac55cc4ceca1ac01'


class NodeIntegrity(unittest.TestCase):
    def test_exact_profiles(self):
        check_node_digest(CLOUD, local=False)
        check_node_digest(WSL, local=True)

    def test_swapped_profiles(self):
        for local, other in ((True, CLOUD), (False, WSL)):
            with self.subTest(local=local), self.assertRaisesRegex(RuntimeError, 'SHA-256'):
                check_node_digest(other, local)

    def test_unknown_digest(self):
        for local in (True, False):
            with self.subTest(local=local), self.assertRaisesRegex(RuntimeError, 'SHA-256'):
                check_node_digest('0' * 64, local)

    def test_unknown_mode(self):
        with self.assertRaisesRegex(RuntimeError, 'modo'):
            check_node_digest(WSL, local='local')

    def test_modified_cloud_copy(self):
        with tempfile.TemporaryDirectory() as folder:
            copy = Path(folder)/'node'
            shutil.copyfile(shutil.which('node'), copy)
            verify_node(copy, local=False)
            with copy.open('r+b') as binary:
                first = binary.read(1)
                binary.seek(0)
                binary.write(bytes([first[0] ^ 1]))
            with self.assertRaisesRegex(RuntimeError, 'SHA-256'):
                verify_node(copy, local=False)
