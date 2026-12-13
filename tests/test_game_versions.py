"""Small declaration fixtures. No CI build or downloaded release needed."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
import check_game_versions as versions


class GameVersions(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.sums = self.directory / 'SHA256SUMS.txt'
        # Independent inputs: adapter source manifests and the two 5.0 player contracts.
        self.deps = {
            'StoneFreeHost': {'ModLoader': '>=2.100.0'},
            'DoLGameUI': {'ModLoader': '>=2.100.0', 'StoneFreeHost': '=1.0.0',
                          'TweeReplacer': '>=1.0.0', 'GameVersion': '=0.5.12.13'},
        }
        for directory in versions.checks.ADAPTERS:
            if directory == 'smartphone-soft-wet':
                continue
            boot = json.loads((ROOT / 'compat' / directory / 'boot.json').read_bytes())
            self.deps[boot['name']] = {d['modName']: d['version'] for d in boot['dependenceInfo']}

    def fixtures(self):
        lines = []
        for name, deps in self.deps.items():
            version = '5.0.0' if name == 'DoLGameUI' else '1.0.0'
            suffix = '-' if name in ('DoLGameUI', 'StoneFreeHost') else '-example-v'
            path = self.directory / f'{name}{suffix}{version}.mod.zip'
            boot = {'name': name, 'version': version, 'dependenceInfo': [
                {'modName': mod, 'version': req} for mod, req in deps.items()]}
            with zipfile.ZipFile(path, 'w') as archive:
                archive.writestr('boot.json', json.dumps(boot))
            lines.append(f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}\n')
        self.sums.write_text(''.join(lines), encoding='utf-8')

    def test_declarations_only(self):
        self.fixtures()
        data = versions.report(self.directory, ['0.5.13.0', '0.5.14.2'], self.sums)
        self.assertEqual(data['runtime'], 'NOT_TESTED')
        rows = data['packages']
        self.assertEqual(len(rows), 8)
        self.assertNotIn('SmartPhoneSoftWet', rows)
        for name, row in rows.items():
            expected = {'0.5.12.13': 'MATCH', '0.5.13.0': 'MISMATCH', '0.5.14.2': 'MISMATCH'}
            if name == 'StoneFreeHost':
                expected = dict.fromkeys(expected, 'UNDECLARED')
            self.assertEqual(row['gameVersion'], expected, name)
        self.assertEqual(rows['LyraMouthCompat051213']['dependencies'], {
            'GameVersion': '=0.5.12.13', 'Lyra': '=0.5.12.13-1.0.1a-1004.1-goose-ucb',
            'maplebirch': '>=5.2.3 <6.0.0'})

    def test_rejects_drift_even_with_updated_checksums(self):
        for name, mod, wrong in [
            ('DoLGameUI', 'StoneFreeHost', '>=1.0.0'),
            ('DoLGameUI', 'GameVersion', '>=0.5.12.13'),
            ('ModHubSoftWet', 'ModHub', '*'),
            ('LyraMouthCompat051213', 'Lyra', '=0.5.12.13'),
            ('LyraMouthCompat051213', 'maplebirch', '>=5.2.3'),
        ]:
            with self.subTest(name=name, dependency=mod), patch.dict(self.deps[name], {mod: wrong}):
                self.fixtures()
                with self.assertRaisesRegex(ValueError, 'Dependency policy drift: ' + name):
                    versions.report(self.directory, [], self.sums)

    def test_rejects_invalid_candidates_and_damaged_inputs(self):
        for version in ('0.5.13.x', '0.5.13', '0.5.13.0-rc.1', '0.5.13.0.1'):
            with self.assertRaisesRegex(ValueError, 'four-part'):
                versions.report(self.directory, [version])
        self.fixtures()
        next(self.directory.glob('*.zip')).write_bytes(b'changed')
        with self.assertRaisesRegex(ValueError, 'SHA-256 mismatch'):
            versions.report(self.directory, [], self.sums)
        self.fixtures()
        lines = self.sums.read_text(encoding='utf-8').splitlines(keepends=True)
        self.sums.write_text(''.join(lines[:-1] + [lines[0]]), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'duplicate release package'):
            versions.report(self.directory, [], self.sums)
        self.sums.write_text('', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'eight release checksums'):
            versions.report(self.directory, [], self.sums)
