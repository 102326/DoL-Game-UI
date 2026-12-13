"""Real ZIP mutations must fail; the original package stays untouched."""
import importlib.util
import copy
import shutil
import json
from pathlib import Path
import sys
import tempfile
import unittest
import warnings
import runpy
import re
import os
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'scripts'))
spec = importlib.util.spec_from_file_location('check_ci_packages', ROOT / 'scripts/check-ci-packages.py')
checks = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checks)


def rewrite_zip(target, original, files, mutate_info=None, reverse=False, archive_comment=b'', duplicate=None):
    with zipfile.ZipFile(original) as archive:
        infos = {name: copy.copy(archive.getinfo(name)) for name in archive.namelist()}
    with zipfile.ZipFile(target, 'w') as archive:
        archive.comment = archive_comment
        for name in sorted(files, reverse=reverse):
            info = infos.get(name, zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)))
            if name not in infos:
                info.create_system = 3
                info.external_attr = 0o600 << 16
                info.compress_type = zipfile.ZIP_DEFLATED
            if mutate_info:
                mutate_info(info)
            archive.writestr(info, files[name], compress_type=info.compress_type, compresslevel=6)
        if duplicate:
            with warnings.catch_warnings():
                warnings.simplefilter('ignore', UserWarning)
                archive.writestr(copy.copy(infos[duplicate]), files[duplicate], compress_type=infos[duplicate].compress_type, compresslevel=6)


def contents(path):
    with zipfile.ZipFile(path) as archive:
        return {name: archive.read(name) for name in archive.namelist()}


class PackageChecks(unittest.TestCase):
    def test_rejects_broken_packages(self):
        for name, original, directory in checks.package_paths():
            if directory is not None:
                continue
            checks.check_package(original, name)
            with zipfile.ZipFile(original) as archive:
                clean = {key: archive.read(key) for key in archive.namelist()}
            defects = ['version', 'license', 'dependency', 'entry', 'payload', 'unsafe', 'extra', 'duplicate']
            if name == 'DoLGameUI': defects += ['release-doc', 'install-doc']
            for defect in defects:
                with self.subTest(package=name, defect=defect), tempfile.TemporaryDirectory() as tmp:
                    files = dict(clean)
                    if defect == 'version':
                        boot = json.loads(files['boot.json'])
                        boot['version'] = 'controlled-wrong-version'
                        files['boot.json'] = json.dumps(boot).encode()
                    elif defect == 'license':
                        del files['LICENSE']
                    elif defect == 'release-doc':
                        del files[f'docs/RELEASE_{checks.component_version(name)}.md']
                    elif defect == 'install-doc':
                        del files[f"docs/INSTALL_{'.'.join(checks.component_version(name).split('.')[:2])}.md"]
                    elif defect == 'dependency':
                        boot = json.loads(files['boot.json'])
                        boot['dependenceInfo'][0]['version'] = '*'
                        files['boot.json'] = json.dumps(boot).encode()
                    elif defect == 'entry':
                        del files['index.js']
                    elif defect == 'payload':
                        files['index.js'] += b'\n/* unverified replacement */'
                    elif defect == 'unsafe':
                        files['../outside'] = b'bad'
                    elif defect == 'extra':
                        files['private.save'] = b'not for distribution'
                    target = Path(tmp) / original.name
                    rewrite_zip(target, original, files, duplicate='index.js' if defect == 'duplicate' else None)
                    reason = {'version': 'Wrong Mod identity', 'license': 'Missing referenced member', 'dependency': 'Dependency policy drift',
                              'entry': 'Missing referenced member', 'payload': 'Member differs from build/source input',
                              'unsafe': 'Unsafe ZIP path', 'extra': 'Missing or unexpected ZIP member',
                              'duplicate': 'Duplicate ZIP member', 'release-doc': 'Missing referenced member', 'install-doc': 'Missing referenced member'}[defect]
                    with self.assertRaisesRegex(AssertionError, reason):
                        checks.check_package(target, name)



class AdapterDeterminism(unittest.TestCase):
    def test_ignores_source_mtime_and_permissions(self):
        import os
        import subprocess
        import hashlib
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            boot = {'name': 'ControlledFixture', 'version': '1.0.0',
                    'dependenceInfo': [{'modName': 'ControlledTarget', 'version': '>=1.0.0'}],
                    'scriptFileList': ['fixture.js'], 'styleFileList': [], 'tweeFileList': [],
                    'additionFile': ['README.md', 'LICENSE']}
            (folder / 'boot.json').write_text(json.dumps(boot), encoding='utf-8')
            for name in ['fixture.js', 'README.md', 'LICENSE']:
                (folder / name).write_text('controlled first-party fixture', encoding='utf-8')
            observations = []
            for stamp, mode in [(946684800, 0o644), (946857600, 0o600)]:
                for file in folder.iterdir():
                    if file.is_file():
                        os.utime(file, (stamp, stamp))
                        file.chmod(mode)
                subprocess.run([sys.executable, str(ROOT / 'scripts/package-adapter.py'), str(folder)], check=True, stdout=subprocess.DEVNULL)
                target = next((folder / 'dist').glob('*.mod.zip'))
                with zipfile.ZipFile(target) as archive:
                    observations.append({'sha256': hashlib.sha256(target.read_bytes()).hexdigest(),
                                         'members': {name: archive.read(name) for name in archive.namelist()}})
            self.assertEqual(observations[0]['members'], observations[1]['members'])
            self.assertEqual(observations[0]['sha256'], observations[1]['sha256'], 'CJ3C: unrelated source mtime/permissions must not alter ZIP bytes')


class SourceVersions(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.originals = {name: (ROOT / name).read_text(encoding='utf-8') for name in [
            'project-identity.json', 'package.json', 'src/main.ts', 'framework/official-ui/main.ts',
            'scripts/package-framework.py', 'framework/contracts.ts']}
        self.restore()

    def restore(self):
        for name, text in self.originals.items():
            (self.root / name).parent.mkdir(parents=True, exist_ok=True)
            (self.root / name).write_text(text, encoding='utf-8')

    def write_component_version(self, name, version):
        filename, pattern = {
            'core': ('src/main.ts', r"(\?\s*productVersion\s*:\s*)['\"][^'\"]+['\"]"),
            'host': ('scripts/package-framework.py', r"(?m)^(host_version\s*=\s*)['\"][^'\"]+['\"]"),
        }[name]
        text, count = re.subn(pattern, lambda match: match[1] + repr(version), self.originals[filename])
        self.assertEqual(count, 1, 'component version source must be unique')
        (self.root / filename).write_text(text, encoding='utf-8')

    def test_product_labels_are_not_a_frozen_ci_policy(self):
        project = json.loads(self.originals['project-identity.json'])['projectId']
        for version in ['3.0.4', '3.5.0', '4.0.0']:
            self.restore()
            data = json.loads(self.originals['package.json'])
            data['version'] = version
            (self.root / 'package.json').write_text(json.dumps(data), encoding='utf-8')
            self.write_component_version('core', '7.8.9')
            self.write_component_version('host', '1.0.0')
            with self.subTest(version=version):
                result = checks.check_version_sources(self.root)
                self.assertEqual((result['ui'], result['core'], result['hostPackage']), (version, '7.8.9', '1.0.0'))
                self.assertEqual(result['projectId'], project)
                self.assertEqual(result['officialRuntime'], version)
        # No README or version-named release file was copied into this fixture.

    def test_rejects_wrong_initial_version_even_if_official_runtime_repairs_it(self):
        for old, new, reason in [('? productVersion', "? '2.7.0'", 'CJ3C_CORE_VERSION_SOURCE'),
                                 ('../package.json', '../other.json', 'CJ3C_CORE_PACKAGE_SOURCE')]:
            with self.subTest(old=old):
                entry = self.originals['src/main.ts']
                self.assertIn(old, entry)
                (self.root / 'src/main.ts').write_text(entry.replace(old, new), encoding='utf-8')
                with self.assertRaisesRegex(AssertionError, reason):
                    checks.check_version_sources(self.root)

    def test_rejects_mismatches_in_independent_sources(self):
        for defect, reason in [('root', 'CJ3C_VERSION_FORMAT'), ('runtime', 'CJ3C_VERSION_RUNTIME'),
                               ('host', 'CJ3C_HOST_COMPATIBILITY'), ('protocol', 'CJ3C_HOST_PROTOCOL'),
                               ('range', 'CJ3C_HOST_RANGE')]:
            with self.subTest(defect=defect):
                self.restore()
                if defect == 'root':
                    data = json.loads(self.originals['package.json']);data['version'] = '../outside'
                    (self.root / 'package.json').write_text(json.dumps(data), encoding='utf-8')
                if defect == 'runtime':
                    (self.root / 'framework/official-ui/main.ts').write_text(self.originals['framework/official-ui/main.ts'].replace('visualVersion=productVersion', "visualVersion='controlled-wrong'"), encoding='utf-8')
                if defect == 'host':
                    self.write_component_version('host', '3.5.0')
                if defect == 'protocol':
                    (self.root / 'framework/contracts.ts').write_text(self.originals['framework/contracts.ts'].replace("PROTOCOL = '0.1-experimental'", "PROTOCOL = '0.2-experimental'"), encoding='utf-8')
                if defect == 'range':
                    (self.root / 'scripts/package-framework.py').write_text(self.originals['scripts/package-framework.py'].replace("official_host_requirement = '=1.0.0'", "official_host_requirement = '*'"), encoding='utf-8')
                with self.assertRaisesRegex(AssertionError, reason):
                    checks.check_version_sources(self.root)
        for version, supported in [('0.1.5-experimental', False), ('1.0.0-rc.0', False),
                                   ('1.0.0-rc.1', False), ('1.0.0-rc.2', False),
                                   ('1.0.0', True), ('2.0.0', False),
                                   ('1.0.0-rc.01', False), ('1.0.0+bad..metadata', False)]:
            self.restore()
            self.write_component_version('host', version)
            with self.subTest(host=version):
                if supported:self.assertEqual(checks.check_version_sources(self.root)['hostPackage'], version)
                else:
                    with self.assertRaisesRegex(AssertionError, 'CJ3C_HOST_COMPATIBILITY'):checks.check_version_sources(self.root)


class OptionalContracts(unittest.TestCase):
    def test_all_current_positive_and_precise_mutations(self):
        self.assertEqual(len(checks.ADAPTERS), 7)
        self.assertNotIn('lyra-wardrobe-mouth-soft-wet', checks.ADAPTERS)
        for directory in checks.ADAPTERS:
            policy, filename = checks.adapter_policy(directory)
            original = ROOT / 'compat' / directory / 'dist' / filename
            self.assertEqual(checks.check_adapter(original, directory)['status'], 'PASS')
            clean = contents(original)
            for defect, reason in [('version', 'CJ3C_ADAPTER_POLICY'), ('dependency', 'CJ3C_ADAPTER_POLICY'),
                                   ('entry-list', 'CJ3C_ADAPTER_POLICY'), ('missing', 'CJ3C_ADAPTER_MEMBERS'),
                                   ('extra', 'CJ3C_ADAPTER_MEMBERS'), ('unsafe', 'Unsafe ZIP path'),
                                   ('license', 'CJ3C_ADAPTER_BYTES'), ('payload', 'CJ3C_ADAPTER_BYTES'),
                                   ('duplicate', 'Duplicate ZIP member')]:
                with self.subTest(package=directory, defect=defect), tempfile.TemporaryDirectory() as tmp:
                    files = dict(clean)
                    boot = json.loads(files['boot.json'])
                    script = policy['scriptFileList'][0]
                    if defect == 'version': boot['version'] = '9.9.9'
                    if defect == 'dependency': boot['dependenceInfo'][0]['version'] = '*'
                    if defect == 'entry-list': boot['scriptFileList'] = ['replacement.js']
                    if defect in ['version', 'dependency', 'entry-list']: files['boot.json'] = json.dumps(boot).encode()
                    if defect == 'missing': del files[script]
                    if defect == 'extra': files['private.save'] = b'controlled counterexample only'
                    if defect == 'unsafe': files['../outside'] = b'controlled'
                    if defect == 'license': files['LICENSE'] += b' altered'
                    if defect == 'payload': files[script] += b' altered'
                    target = Path(tmp) / original.name
                    rewrite_zip(target, original, files, duplicate=script if defect == 'duplicate' else None)
                    with self.assertRaisesRegex(AssertionError, reason): checks.check_adapter(target, directory)

    def test_joint_manifest_corruption_and_incomplete_compilation(self):
        directory = 'modhub-soft-wet'
        policy, filename = checks.adapter_policy(directory)
        original = ROOT / 'compat' / directory / 'dist' / filename
        with tempfile.TemporaryDirectory() as tmp:
            fixture_root = Path(tmp)
            base = ROOT / 'compat' / directory
            destination = fixture_root / 'compat' / directory
            # Copy only the known contract inputs; never sweep arbitrary local reproduction files.
            for name in ['boot.json'] + [name for field in checks.ENTRY_FIELDS for name in policy[field]]:
                relative = 'dist/scripts/' + name if name.endswith('.js') else name
                (destination / relative).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(base / relative, destination / relative)
            prior_root = checks.ROOT
            try:
                checks.ROOT = fixture_root
                self.assertEqual(checks.check_adapter(original, directory)['status'], 'PASS')
                bad = contents(original)
                manifest = json.loads(bad['boot.json'])
                manifest['dependenceInfo'][0]['version'] = '*'
                bad['boot.json'] = json.dumps(manifest).encode()
                (fixture_root / 'compat' / directory / 'boot.json').write_bytes(bad['boot.json'])
                target = fixture_root / filename
                rewrite_zip(target, original, bad)
                with self.assertRaisesRegex(AssertionError, 'CJ3C_ADAPTER_POLICY'):
                    checks.check_adapter(target, directory)
                (fixture_root / 'compat' / directory / 'boot.json').write_bytes(contents(original)['boot.json'])
                (fixture_root / 'compat' / directory / 'dist/scripts' / policy['scriptFileList'][0]).unlink()
                with self.assertRaisesRegex(AssertionError, 'CJ3C_ADAPTER_INPUT'):
                    checks.check_adapter(original, directory)
            finally:
                checks.ROOT = prior_root
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            (base / 'dist/scripts').mkdir(parents=True)
            manifest = {'name': 'ControlledFixture', 'version': '1.0.0', 'dependenceInfo': [{'modName': 'ControlledTarget', 'version': '>=1.0.0'}], 'scriptFileList': ['fixture.js']}
            (base / 'boot.json').write_text(json.dumps(manifest), encoding='utf-8')
            (base / 'fixture.ts').write_text('export const fresh = true;', encoding='utf-8')
            (base / 'dist/scripts/fixture.js').write_text('stale output', encoding='utf-8')
            (base / 'dist/preserved.log').write_text('keep unrelated local log', encoding='utf-8')
            with patch.object(sys, 'argv', ['package-adapter.py', str(base)]), patch('subprocess.run') as compiler:
                compiler.return_value.returncode = 0  # Controlled compiler exits 0 but writes nothing.
                with self.assertRaisesRegex(AssertionError, 'CJ3C_MISSING_COMPILED_ADAPTER'):
                    runpy.run_path(str(ROOT / 'scripts/package-adapter.py'), run_name='__main__')
            compiler.assert_called_once()
            self.assertEqual(Path(compiler.call_args.args[0][-2]), ROOT / 'scripts/build-adapters.ts')
            self.assertEqual((base / 'dist/preserved.log').read_text(encoding='utf-8'), 'keep unrelated local log')
        mouth = json.loads((ROOT / 'compat/mouth-compat-051213/boot.json').read_text(encoding='utf-8'))
        mouth['dependenceInfo'].append({'modName': 'DoLGameUI', 'version': '>=3.0.0'})
        with self.assertRaisesRegex(AssertionError, 'CJ3C_ADAPTER_POLICY'):
            checks.check_adapter_manifest(mouth, 'mouth-compat-051213')
        legacy = json.loads((ROOT / 'compat/lyra-wardrobe-mouth-soft-wet/boot.json').read_text(encoding='utf-8'))
        with self.assertRaisesRegex(AssertionError, 'CJ3C_ADAPTER_POLICY'):
            checks.check_adapter_manifest(legacy, 'mouth-compat-051213')


class ZipMetadata(unittest.TestCase):
    def test_metadata_drift_and_comparison_diagnostics(self):
        original = next(path for name, path, _ in checks.package_paths() if name == 'StoneFreeHost')
        checks.check_package(original, 'StoneFreeHost')
        clean = contents(original)
        mutations = {
            'time': lambda i: setattr(i, 'date_time', (2026, 1, 3, 0, 0, 0)),
            'permissions': lambda i: setattr(i, 'external_attr', 0o644 << 16),
            'system': lambda i: setattr(i, 'create_system', 0),
            'extra': lambda i: setattr(i, 'extra', b'\x01\x00\x00\x00'),
            'comment': lambda i: setattr(i, 'comment', b'controlled'),
            'compression': lambda i: setattr(i, 'compress_type', zipfile.ZIP_STORED),
        }
        for defect, mutate in mutations.items():
            with self.subTest(defect=defect), tempfile.TemporaryDirectory() as tmp:
                target = Path(tmp) / original.name
                rewrite_zip(target, original, clean, mutate_info=mutate)
                with self.assertRaisesRegex(AssertionError, 'CJ3C_ZIP_METADATA'):
                    checks.check_package(target, 'StoneFreeHost')
                differences = checks.compare_snapshots(checks.archive_snapshot(original), checks.archive_snapshot(target))
                self.assertTrue(any('member' in d and d['field'].startswith('metadata.') for d in differences))
        for defect in ['order', 'archive-comment', 'content', 'member']:
            with self.subTest(defect=defect), tempfile.TemporaryDirectory() as tmp:
                target = Path(tmp) / original.name
                files = dict(clean)
                if defect == 'content': files['index.js'] += b' altered'
                if defect == 'member': files['extra.txt'] = b'controlled'
                rewrite_zip(target, original, files, reverse=defect == 'order', archive_comment=b'controlled' if defect == 'archive-comment' else b'')
                differences = checks.compare_snapshots(checks.archive_snapshot(original), checks.archive_snapshot(target))
                expected = {'order': 'memberOrderOrSet', 'archive-comment': 'archiveComment', 'content': 'contentSha256', 'member': 'memberOrderOrSet'}[defect]
                self.assertTrue(any(d['field'] == expected for d in differences))
                if defect in ['order', 'archive-comment']:
                    with self.assertRaisesRegex(AssertionError, 'CJ3C_ZIP_ORDER' if defect == 'order' else 'CJ3C_ZIP_ARCHIVE_COMMENT'):
                        checks.check_package(target, 'StoneFreeHost')


class BuildEvidence(unittest.TestCase):
    def test_independent_local_commands_reuse_the_build_run_only_locally(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            checks.write_json(root / 'dist/CJ3C_BUILD_RECEIPT.json', {'runId': 'local-producer'})
            checks.write_json(root / 'project-identity.json', {'projectId': 'fixture'})
            actions = {'GITHUB_ACTIONS': 'true', 'GITHUB_RUN_ID': '123', 'GITHUB_RUN_ATTEMPT': '2'}
            with patch.object(checks, 'ROOT', root), patch.object(checks, 'observed_source', return_value={'head': 'abc'}):
                for env, expected in [({}, 'local-producer'), ({'MOODY_EVIDENCE_ID': 'explicit'}, 'explicit'),
                                      (actions, '123-2'), ({**actions, 'MOODY_EVIDENCE_ID': 'stale'}, '123-2')]:
                    with self.subTest(env=env), patch.object(os, 'environ', dict(env)):
                        identity = checks.observed_identity(reuse_build=True)
                        self.assertEqual(identity['projectId'], 'fixture')
                        self.assertEqual(identity['run']['id'], expected)
                        if 'GITHUB_ACTIONS' in env:
                            self.assertEqual(checks.build_identity(identity)['runId'], '123')
                            self.assertEqual(identity['run']['attempt'], '2')
                with patch.object(os, 'environ', {'GITHUB_ACTIONS': 'true'}):
                    with self.assertRaisesRegex(AssertionError, 'Missing Actions build identity'):
                        checks.observed_identity(reuse_build=True)

    def test_stale_incomplete_receipts_and_report_limit(self):
        # Receipts are mutated in an isolated directory; contract readers remain real.
        packages = checks.all_packages()
        records = [{key: item[key] for key in ['name', 'file', 'sha256']} for item in packages]
        paths = checks.package_paths()
        source = {'head': 'controlled', 'contentSha256': 'controlled'}
        identity = {'projectId': json.loads((ROOT / 'project-identity.json').read_text())['projectId'], 'source': source, 'run': {'id': 'controlled-run', 'githubRunId': 'controlled-github-run', 'attempt': '2'}}
        receipt = {'source': source, 'buildIdentity': checks.build_identity(identity), 'runId': 'controlled-run', 'invocation': 'first', 'packages': records}
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            receipt_file = root / 'dist/CJ3C_BUILD_RECEIPT.json'
            with patch.object(checks, 'ROOT', root), patch.object(checks, 'all_packages', return_value=packages), patch.object(checks, 'package_paths', return_value=paths):
                checks.write_json(receipt_file, receipt)
                observation, _ = checks.build_observation(identity, 'controlled-run')
                self.assertEqual(len(observation['snapshots']), 9)
                for mutation, reason in [({'source': {'head': 'old'}}, 'CJ3C_STALE_BUILD_SOURCE'),
                                         ({'runId': 'other'}, 'CJ3C_STALE_BUILD_RUN'),
                                         ({'invocation': ''}, 'CJ3C_MISSING_BUILD_INVOCATION'),
                                         ({'packages': records[:-1]}, 'CJ3C_INCOMPLETE_BUILD_RECEIPT'),
                                         ({'packages': [dict(r, sha256='bad') for r in records]}, 'CJ3C_INCOMPLETE_BUILD_RECEIPT')]:
                    with self.subTest(reason=reason):
                        checks.write_json(receipt_file, dict(receipt, **mutation))
                        with self.assertRaisesRegex(AssertionError, reason):
                            checks.build_observation(identity, 'controlled-run')
                for key in ['projectId', 'commit', 'runId', 'attempt']:
                    checks.write_json(receipt_file, dict(receipt, buildIdentity=dict(receipt['buildIdentity'], **{key: 'other'})))
                    with self.assertRaisesRegex(AssertionError, 'CJ3C_STALE_BUILD_IDENTITY'):
                        checks.build_observation(identity, 'controlled-run')
                bounded = root / 'bounded.json'
                checks.write_json(bounded, {'status': 'PARTIAL'})
                original = bounded.read_bytes()
                with self.assertRaisesRegex(AssertionError, 'CJ3C_REPORT_LIMIT'):
                    checks.write_json(bounded, {'padding': 'x' * 262144})
                self.assertEqual(bounded.read_bytes(), original, 'oversized report must fail, never truncate into PASS')


if __name__ == '__main__':
    unittest.main()
