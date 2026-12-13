"""Check/rebuild the two player and seven optional packages (including historical SmartPhone); never publish."""
from pathlib import Path, PurePosixPath
import hashlib
import json
import os
import subprocess
import zipfile
import ast
import io
import re
import sys
import tempfile
import uuid
import platform
import zlib
import struct
import unittest

from shop_package import shop_patches

ROOT = Path(__file__).resolve().parent.parent
PACKAGES = {
    'StoneFreeHost': 'host',
    'DoLGameUI': 'official-ui',
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


# Compatibility and package structure policies are independent from product version labels.
ADAPTERS = {
    'modhub-soft-wet': ('ModHubSoftWet', 'ModHub', '>=1.3.0', 'modhub-soft-wet'),
    'maplebirch-soft-wet': ('MapleBirchSoftWet', 'maplebirch', '>=5.2.3', 'maplebirch-soft-wet'),
    'dol-optimization-soft-wet': ('DolOptimizationSoftWet', '原版优化', '>=1.1.1.2', 'dol-optimization-soft-wet'),
    'cheat-extended-soft-wet': ('CheatExtendedSoftWet', 'cheat extended', '>=1.20.3', 'cheat-extended-soft-wet'),
    'reoverfits-soft-wet': ('ReOverfitsSoftWet', 'ReOverfits', '>=4.1.1', 'reoverfits-soft-wet'),
    'mouth-compat-051213': ('LyraMouthCompat051213', 'Lyra', '=0.5.12.13-1.0.1a-1004.1-goose-ucb', 'mouth-compat'),
    'smartphone-soft-wet': ('SmartPhoneSoftWet', 'SmartPhone Alpha', '>=0.3.91', 'smartphone-soft-wet'),
}
HOST_REQUIREMENT = '=1.0.0'
GAME_REQUIREMENT = '=0.5.12.13'
PROTOCOL = '0.1-experimental'
ENTRY_FIELDS = ['scriptFileList', 'scriptFileList_inject_early', 'styleFileList', 'tweeFileList', 'imgFileList', 'additionFile']


def literal_assignment(file, name):
    for statement in ast.parse(file.read_text(encoding='utf-8')).body:
        if isinstance(statement, ast.Assign) and any(isinstance(target, ast.Name) and target.id == name for target in statement.targets):
            return ast.literal_eval(statement.value)
    raise AssertionError(f'CJ3C_VERSION_SOURCE: missing {name}')


def checked_version(value):
    assert isinstance(value, str) and re.fullmatch(r'[0-9A-Za-z][0-9A-Za-z.+_-]{0,99}', value), 'CJ3C_VERSION_FORMAT'
    return value


def component_version(name, root=None):
    root = root or ROOT
    value = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version'] if name == 'DoLGameUI' else literal_assignment(root / 'scripts/package-framework.py', 'host_version')
    return checked_version(value)


def check_version_sources(root=None):
    root = root or ROOT
    project = json.loads((root / 'project-identity.json').read_text(encoding='utf-8'))
    assert project['schema'] == 1 and str(uuid.UUID(project['projectId'])) == project['projectId'], 'CJ3C_PROJECT_ID'
    ui, host = component_version('DoLGameUI', root), component_version('StoneFreeHost', root)
    entry = (root / 'src/main.ts').read_text(encoding='utf-8')
    assert re.search(r"import\s*\{\s*version\s+as\s+productVersion\s*\}\s*from\s*['\"]\.\./package\.json['\"]", entry), 'CJ3C_CORE_PACKAGE_SOURCE'
    core = re.search(r"runtime\.DoLGameUI\s*=\s*\{\s*version\s*:\s*"
                     r"typeof\s+__STONE_FREE_CONSUMER__\s*!==\s*['\"]undefined['\"]\s*&&\s*__STONE_FREE_CONSUMER__"
                     r"\s*\?\s*productVersion\s*:\s*['\"]([^'\"]+)['\"]\s*,", entry)
    assert core, 'CJ3C_CORE_VERSION_SOURCE'
    core_version = checked_version(core.group(1))
    runtime = (root / 'framework/official-ui/main.ts').read_text(encoding='utf-8')
    assert re.search(r"import\s*\{\s*version\s+as\s+productVersion\s*\}\s*from\s*['\"]\.\./\.\./package\.json['\"]", runtime) and re.search(r'visualVersion\s*=\s*productVersion\b', runtime), 'CJ3C_VERSION_RUNTIME'
    producer = root / 'scripts/package-framework.py'
    assert literal_assignment(producer, 'official_host_requirement') == HOST_REQUIREMENT, 'CJ3C_HOST_RANGE'
    protocol = re.search(r"export const PROTOCOL\s*=\s*'([^']+)'", (root / 'framework/contracts.ts').read_text(encoding='utf-8'))
    assert protocol and protocol.group(1) == PROTOCOL, 'CJ3C_HOST_PROTOCOL'
    # The candidate pair is pinned independently of the public SDK protocol.
    assert HOST_REQUIREMENT == '=' + host, 'CJ3C_HOST_COMPATIBILITY'
    return {'status': 'PASS', 'projectId': project['projectId'], 'ui': ui, 'officialRuntime': ui,
            'core': core_version, 'hostPackage': host, 'hostProtocol': PROTOCOL, 'uiHostRequirement': HOST_REQUIREMENT}


def build_identity(identity):
    return {'projectId': identity['projectId'], 'commit': identity['source']['head'],
            'runId': identity['run'].get('githubRunId') or identity['run']['id'], 'attempt': identity['run']['attempt']}


def read_archive(path):
    with zipfile.ZipFile(path) as archive:
        names = archive.namelist()
        assert len(names) == len(set(names)), 'Duplicate ZIP member'
        for member in names:
            parts = PurePosixPath(member)
            assert not parts.is_absolute() and '..' not in parts.parts and '\\' not in member and ':' not in member, 'Unsafe ZIP path'
        assert archive.testzip() is None, 'ZIP CRC failure'
        return {name: archive.read(name) for name in names}


def check_zip_metadata(path):
    with zipfile.ZipFile(path) as archive:
        assert archive.namelist() == sorted(archive.namelist()), 'CJ3C_ZIP_ORDER'
        assert not archive.comment, 'CJ3C_ZIP_ARCHIVE_COMMENT'
        for member in archive.infolist():
            expected = {'date_time': (2026, 1, 1, 0, 0, 0), 'compress_type': zipfile.ZIP_DEFLATED,
                        'create_system': 3, 'external_attr': 0o600 << 16, 'internal_attr': 0,
                        'create_version': 20, 'extract_version': 20, 'extra': b'', 'comment': b'',
                        'flag_bits': 0 if member.filename.isascii() else 0x800}
            for field, value in expected.items():
                assert getattr(member, field) == value, f'CJ3C_ZIP_METADATA: {member.filename}/{field}'


def player_dependencies(name):
    deps = [{'modName': 'ModLoader', 'version': '>=2.100.0'}]
    if name == 'DoLGameUI':
        deps += [{'modName': 'StoneFreeHost', 'version': HOST_REQUIREMENT},
                 {'modName': 'TweeReplacer', 'version': '>=1.0.0'},
                 {'modName': 'GameVersion', 'version': GAME_REQUIREMENT}]
    return deps


def adapter_dependencies(directory):
    _, target, requirement, _ = ADAPTERS[directory]
    mouth = directory == 'mouth-compat-051213'
    deps = [{'modName': target, 'version': requirement}]
    if not mouth:
        ui_requirement = {'modhub-soft-wet': '>=4.2.0', 'smartphone-soft-wet': '>=3.0.2'}.get(directory, '>=3.0.0')
        deps.append({'modName': 'DoLGameUI', 'version': ui_requirement})
    deps.append({'modName': 'GameVersion', 'version': GAME_REQUIREMENT})
    if mouth:
        deps.append({'modName': 'maplebirch', 'version': '>=5.2.3 <6.0.0'})
    return deps


def adapter_policy(directory):
    name, target, requirement, stem = ADAPTERS[directory]
    mouth = directory == 'mouth-compat-051213'
    deps = adapter_dependencies(directory)
    lists = {field: [] for field in ENTRY_FIELDS}
    lists.update(scriptFileList=[stem + '.js'], styleFileList=[] if mouth else [stem + '.css'], additionFile=['README.md', 'LICENSE'])
    suffix = requirement.removeprefix('>=').removeprefix('=') + ('-plus' if requirement.startswith('>=') else '')
    version = checked_version(json.loads((ROOT / 'compat' / directory / 'boot.json').read_text(encoding='utf-8'))['version'])
    target_name = {'原版优化': 'Optimization', 'cheat extended': 'CheatExtended'}.get(target, target)
    return {'name': name, 'version': version, 'dependenceInfo': deps, **lists}, f'{name}-{target_name}-{suffix}-v{version}.mod.zip'


def check_adapter_manifest(boot, directory):
    expected, _ = adapter_policy(directory)
    assert set(boot) <= set(expected) | {'description', 'nickName'}, 'CJ3C_ADAPTER_FIELDS'
    for field in ['name', 'version', 'dependenceInfo'] + ENTRY_FIELDS:
        assert boot.get(field, [] if field in ENTRY_FIELDS else None) == expected[field], f'CJ3C_ADAPTER_POLICY: {directory}/{field}'
    return expected


def check_adapter(path, directory):
    base = ROOT / 'compat' / directory
    source_manifest = (base / 'boot.json').read_bytes()
    check_adapter_manifest(json.loads(source_manifest), directory)
    expected, filename = adapter_policy(directory)
    assert path.name == filename, 'CJ3C_ADAPTER_FILENAME'
    files = read_archive(path)
    assert 'boot.json' in files, 'CJ3C_ADAPTER_MANIFEST_MISSING'
    check_adapter_manifest(json.loads(files['boot.json']), directory)
    assert files['boot.json'] == source_manifest, 'CJ3C_ADAPTER_MANIFEST_BYTES'
    members = {name for field in ENTRY_FIELDS for name in expected[field]} | {'boot.json'}
    assert set(files) == members, 'CJ3C_ADAPTER_MEMBERS'
    for name in sorted(members - {'boot.json'}):
        source = base / ('dist/scripts/' + name if name.endswith('.js') else name)
        assert source.is_file() and not source.is_symlink() and source.resolve().is_relative_to(base.resolve()), f'CJ3C_ADAPTER_INPUT: {directory}/{name}'
        assert files[name] == source.read_bytes(), f'CJ3C_ADAPTER_BYTES: {directory}/{name}'
    check_zip_metadata(path)
    return {'status': 'PASS', 'file': filename, 'name': expected['name'], 'version': expected['version'],
            'dependencies': expected['dependenceInfo'], 'sha256': digest(path.read_bytes()),
            'members': {name: digest(data) for name, data in sorted(files.items())}}


def package_paths():
    return [(name, ROOT / 'dist/framework' / f'{name}-{component_version(name)}.mod.zip', None) for name in PACKAGES] + [
        (ADAPTERS[directory][0], ROOT / 'compat' / directory / 'dist' / adapter_policy(directory)[1], directory) for directory in ADAPTERS]


def all_packages():
    return [check_adapter(path, directory) if directory else check_package(path, name) for name, path, directory in package_paths()]


def observed_identity(reuse_build=False):
    # Independent local build/check commands share the producer's run. CI must
    # always supply its own run identity; never adopt one from an old receipt.
    if reuse_build and not os.environ.get('MOODY_EVIDENCE_ID') and os.environ.get('GITHUB_ACTIONS') != 'true':
        receipt = json.loads((ROOT / 'dist/CJ3C_BUILD_RECEIPT.json').read_text(encoding='utf-8'))
        run_id = receipt['runId']
        assert isinstance(run_id, str) and re.fullmatch(r'[a-zA-Z0-9_-]{1,100}', run_id), 'Invalid build run ID'
        os.environ['MOODY_EVIDENCE_ID'] = run_id
    run_id = os.environ.get('MOODY_EVIDENCE_ID') or str(uuid.uuid4())
    github_id = os.environ.get('GITHUB_RUN_ID')
    if os.environ.get('GITHUB_ACTIONS') == 'true':
        assert github_id and os.environ.get('GITHUB_RUN_ATTEMPT'), 'Missing Actions build identity'
        run_id = f"{github_id}-{os.environ['GITHUB_RUN_ATTEMPT']}"
    assert re.fullmatch(r'[a-zA-Z0-9_-]{1,100}', run_id), 'Invalid build run ID'
    return {'projectId': json.loads((ROOT / 'project-identity.json').read_text(encoding='utf8'))['projectId'],
            'source': observed_source(),
            'run': {'id': run_id, 'githubRunId': github_id, 'attempt': os.environ.get('GITHUB_RUN_ATTEMPT', 'local')}}


def observed_source():
    return json.loads(subprocess.check_output(['node', '-e', "process.stdout.write(JSON.stringify(require('./scripts/ci/source.ts').sourceIdentity()))"], cwd=ROOT, text=True))


def write_json(path, data, limit=262144):
    payload = (json.dumps(data, ensure_ascii=False, indent=2) + '\n').encode('utf-8')
    assert len(payload) <= limit, 'CJ3C_REPORT_LIMIT: report exceeds 256 KiB'
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.tmp')
    temporary.write_bytes(payload)
    temporary.replace(path)


def build_packages():
    identity = observed_identity()
    os.environ['MOODY_EVIDENCE_ID'] = identity['run']['id']
    before = identity['source']
    check_version_sources()
    for directory in ADAPTERS:
        check_adapter_manifest(json.loads((ROOT / 'compat' / directory / 'boot.json').read_text(encoding='utf-8')), directory)
    subprocess.run([sys.executable, str(ROOT / 'scripts/package-framework.py'), '--players-only'], cwd=ROOT, check=True)
    for directory in ADAPTERS:
        subprocess.run([sys.executable, str(ROOT / 'scripts/package-adapter.py'), str(ROOT / 'compat' / directory)], cwd=ROOT, check=True)
    packages = all_packages()
    assert observed_source() == before, 'CJ3C_SOURCE_CHANGED_DURING_BUILD'
    receipt = {'schema': 1, 'buildIdentity': build_identity(identity), 'invocation': str(uuid.uuid4()), 'source': before,
               'runId': identity['run']['id'],
               'packages': [{key: item[key] for key in ['name', 'file', 'sha256']} for item in packages]}
    write_json(ROOT / 'dist/CJ3C_BUILD_RECEIPT.json', receipt)
    print('PASS CJ3C build receipt: two players + six supported optional packages + historical SmartPhone; legacy Lyra excluded')


def archive_snapshot(path):
    data = path.read_bytes()  # Freeze bytes now, before a later build overwrites the path.
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        members = []
        for info in archive.infolist():
            metadata = {field: getattr(info, field) for field in ['date_time', 'compress_type', 'create_system', 'create_version', 'extract_version', 'flag_bits', 'internal_attr', 'external_attr', 'file_size', 'compress_size', 'CRC', 'header_offset']}
            metadata.update(extra=info.extra.hex(), comment=info.comment.hex())
            name_bytes, extra_bytes = struct.unpack_from('<HH', data, info.header_offset + 26)
            start = info.header_offset + 30 + name_bytes + extra_bytes
            members.append({'name': info.filename, 'sha256': digest(archive.read(info.filename)),
                            'compressedSha256': digest(data[start:start + info.compress_size]), 'metadata': metadata})
        return {'file': path.name, 'sha256': digest(data), 'archiveComment': archive.comment.hex(), 'members': members}


def compare_snapshots(first, second):
    differences = []
    for field in ['file', 'sha256', 'archiveComment']:
        if first[field] != second[field]:
            differences.append({'field': field, 'first': first[field], 'second': second[field]})
    left = {member['name']: member for member in first['members']}
    right = {member['name']: member for member in second['members']}
    if [m['name'] for m in first['members']] != [m['name'] for m in second['members']]:
        differences.append({'field': 'memberOrderOrSet', 'first': list(left), 'second': list(right)})
    for name in sorted(left.keys() & right.keys()):
        for field in ['sha256', 'compressedSha256']:
            if left[name][field] != right[name][field]:
                differences.append({'member': name, 'field': 'contentSha256' if field == 'sha256' else field, 'first': left[name][field], 'second': right[name][field]})
        for field in left[name]['metadata'].keys() | right[name]['metadata'].keys():
            if left[name]['metadata'].get(field) != right[name]['metadata'].get(field):
                differences.append({'member': name, 'field': 'metadata.' + field, 'first': left[name]['metadata'].get(field), 'second': right[name]['metadata'].get(field)})
    return differences


def build_observation(identity, expected_run):
    receipt = json.loads((ROOT / 'dist/CJ3C_BUILD_RECEIPT.json').read_text(encoding='utf-8'))
    assert receipt['source'] == identity['source'], 'CJ3C_STALE_BUILD_SOURCE'
    assert not expected_run or receipt['runId'] == expected_run, 'CJ3C_STALE_BUILD_RUN'
    assert receipt.get('buildIdentity') == build_identity(identity), 'CJ3C_STALE_BUILD_IDENTITY'
    assert isinstance(receipt.get('invocation'), str) and receipt['invocation'], 'CJ3C_MISSING_BUILD_INVOCATION'
    packages = all_packages()
    expected = [{key: item[key] for key in ['name', 'file', 'sha256']} for item in packages]
    assert receipt['packages'] == expected, 'CJ3C_INCOMPLETE_BUILD_RECEIPT'
    return {'receipt': receipt, 'snapshots': [archive_snapshot(path) for _, path, _ in package_paths()]}, packages


def check_package(path, name):
    version, directory = component_version(name), PACKAGES[name]
    files = read_archive(path)
    boot = json.loads(files['boot.json'])
    assert (boot['name'], boot['version']) == (name, version), 'Wrong Mod identity'
    assert path.name == f'{name}-{version}.mod.zip', 'Wrong ZIP filename'
    deps = player_dependencies(name)
    expected = {
        'index.js': ROOT / 'dist/framework' / directory / 'index.js',
        'README.md': ROOT / 'framework' / directory / 'README.md',
        'LICENSE': ROOT / 'LICENSE',
    }
    lists = {'scriptFileList': ['index.js'], 'styleFileList': [], 'tweeFileList': [], 'imgFileList': [], 'additionFile': ['README.md', 'LICENSE']}
    if name == 'DoLGameUI':
        lists.update(styleFileList=['style.css'], scriptFileList_inject_early=['shop-page-experiment.js', 'modhub-performance.js'])
        expected['style.css'] = ROOT / 'dist/framework/official-ui/style.css'
        expected['shop-page-experiment.js'] = ROOT / 'dist/shop-page-experiment.js'
        expected['modhub-performance.js'] = ROOT / 'dist/modhub-performance.js'
        expected['MODHUB-PERFORMANCE-NOTICE.txt'] = ROOT / 'MODHUB-PERFORMANCE-NOTICE.txt'
        for filename in ['ui.d.ts', 'wardrobe.d.ts']:
            expected['types/' + filename] = ROOT / 'dist/types' / filename
        release_notes = [f'docs/RELEASE_{version}.md', f"docs/INSTALL_{'.'.join(version.split('.')[:2])}.md"]
        for filename in ['docs/UI_SETTINGS.md', 'docs/OPTIONAL_ADAPTERS.md', *release_notes, 'UPSTREAM-RENDERER-LICENSE', 'UPSTREAM-RENDERER-NOTICE.md']:
            expected[filename] = ROOT / filename
        notices = []
        for module in ['vue', '@vue/shared', '@vue/reactivity', '@vue/runtime-core', '@vue/runtime-dom', 'tailwindcss']:
            license_file = next((ROOT / 'node_modules' / module).glob('LICENSE*'))
            notices.append(module + '\n' + license_file.read_text(encoding='utf-8'))
        gsap_notice = re.search(r'/\*!\s*\n \* GSAP 3\.15\.0\n.*?\*/', (ROOT / 'node_modules/gsap/gsap-core.js').read_text(encoding='utf-8'), re.S)
        assert gsap_notice, 'Missing pinned GSAP source notice'
        notices.append('gsap\n' + gsap_notice.group())
        assert files['THIRD-PARTY-NOTICES.txt'] == '\n\n'.join(notices).encode(), 'Dependency notices differ from installed inputs'
        params = [{'tip': tip, 'passage': 'Clothing Shop v2 Widgets', 'findString': find, 'replaceFile': file} for tip, find, file in shop_patches]
        assert boot['addonPlugin'] == [{'modName': 'TweeReplacer', 'addonName': 'TweeReplacerAddon', 'modVersion': '>=1.0.0', 'params': params}], 'Wrong shop patch metadata'
        for _, _, filename in shop_patches:
            expected[filename] = ROOT / filename
        lists['additionFile'] += ['THIRD-PARTY-NOTICES.txt', 'docs/UI_SETTINGS.md', 'docs/OPTIONAL_ADAPTERS.md', *release_notes, 'types/ui.d.ts', 'types/wardrobe.d.ts', 'MODHUB-PERFORMANCE-NOTICE.txt', 'UPSTREAM-RENDERER-LICENSE', 'UPSTREAM-RENDERER-NOTICE.md']
    else:
        assert not boot.get('addonPlugin') and not boot.get('scriptFileList_inject_early'), 'Unexpected Host entry'
    assert boot['dependenceInfo'] == deps, 'Dependency policy drift'
    assert set(boot) == {'name', 'version', 'nickName', 'dependenceInfo'} | set(lists) | ({'addonPlugin'} if name == 'DoLGameUI' else set()), 'Unexpected metadata field'
    for field, entries in lists.items():
        assert boot[field] == entries, f'Wrong entry list: {field}'
        assert all(filename in files for filename in entries), f'Missing referenced member: {field}'
    allowed = set(expected) | {'boot.json'}
    if name == 'DoLGameUI':
        allowed.add('THIRD-PARTY-NOTICES.txt')
    assert set(files) == allowed, 'Missing or unexpected ZIP member'
    for filename, source in expected.items():
        assert files[filename] == source.read_bytes(), f'Member differs from build/source input: {filename}'
    if name == 'DoLGameUI':
        assert b'Copyright 2008-2026, GreenSock' in files['index.js'] and b'https://gsap.com/standard-license' in files['index.js'], 'GSAP bundled proprietary notice missing'
    check_zip_metadata(path)
    return {'status': 'PASS', 'file': path.name, 'name': name, 'version': version, 'dependencies': deps, 'sha256': digest(path.read_bytes()), 'members': {filename: digest(data) for filename, data in sorted(files.items())}}


def negative_tests():
    suite = unittest.defaultTestLoader.discover(str(ROOT / 'tests'), pattern='test_ci_packages.py')
    def identifiers(tests):
        for test in tests:
            if isinstance(test, unittest.TestSuite):
                yield from identifiers(test)
            else:
                yield test.id()
    plan = list(identifiers(suite))
    required = {'test_rejects_broken_packages', 'test_ignores_source_mtime_and_permissions',
                'test_rejects_mismatches_in_independent_sources', 'test_all_current_positive_and_precise_mutations',
                'test_joint_manifest_corruption_and_incomplete_compilation', 'test_metadata_drift_and_comparison_diagnostics',
                'test_stale_incomplete_receipts_and_report_limit'}
    assert {name.rsplit('.', 1)[-1] for name in plan} >= required, 'CJ3C_MISSING_NEGATIVE_TESTS'
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    good = result.wasSuccessful() and result.testsRun == len(plan) and not result.skipped and not result.expectedFailures
    return {'status': 'PASS' if good else 'FAIL', 'plan': plan, 'testsRun': result.testsRun,
            'failures': len(result.failures), 'errors': len(result.errors), 'skipped': len(result.skipped),
            'expectedFailures': len(result.expectedFailures), 'unexpectedSuccesses': len(result.unexpectedSuccesses)}


def main():
    requested_run = os.environ.get('MOODY_EVIDENCE_ID')
    identity = observed_identity(reuse_build=True)
    os.environ['MOODY_EVIDENCE_ID'] = identity['run']['id']
    assert re.fullmatch(r'[a-zA-Z0-9_-]{1,100}', identity['run']['id']), 'Invalid evidence ID'
    destination = ROOT / 'tests/artifacts/ci' / identity['run']['id'] / 'package-contracts.json'
    report = {'schema': 1, 'kind': 'package-contracts', 'identity': identity, 'buildIdentity': build_identity(identity), 'status': 'PARTIAL',
              'scope': 'Same environment and source; not cross-OS/zlib or installed ModLoader/release proof',
              'runtime': {'python': platform.python_version(), 'zlibRuntime': zlib.ZLIB_RUNTIME_VERSION},
              'expectedPackages': [name for name, _, _ in package_paths()], 'builds': [],
              'negativeTests': {'status': 'UNVERIFIED', 'testsRun': 0}}
    write_json(destination, report)
    try:
        report['versionSources'] = check_version_sources()
        first, packages = build_observation(identity, requested_run)
        report['builds'].append(first)
        report['contracts'] = packages
        write_json(destination, report)
        # Independent checkout/output/cache; volatile identity stays outside ZIPs.
        with tempfile.TemporaryDirectory(prefix='moody-independent-build-') as temporary:
            subprocess.run(['node', str(ROOT / 'scripts/ci/isolated-build.ts'), str(ROOT), temporary, sys.executable], cwd=ROOT, check=True)
            first_root = ROOT
            try:
                globals()['ROOT'] = Path(temporary)
                second, packages = build_observation(identity, identity['run']['id'])
                second['isolation'] = json.loads((ROOT / 'dist/CJ3C_ISOLATION.json').read_text())
            finally:
                globals()['ROOT'] = first_root
        assert observed_source() == identity['source'], 'CJ3C_SOURCE_CHANGED_BETWEEN_BUILDS'
        report['builds'].append(second)
        assert first['receipt']['invocation'] != second['receipt']['invocation'], 'CJ3C_REUSED_BUILD_RECEIPT'
        differences = []
        for left, right in zip(first['snapshots'], second['snapshots']):
            differences.extend({'package': left['file'], **difference} for difference in compare_snapshots(left, right))
        report['reproducibility'] = {'status': 'FAIL' if differences else 'PASS', 'differences': differences}
        assert not differences, 'CJ3C_REPRODUCIBILITY: ' + json.dumps(differences, ensure_ascii=False)
        report['contracts'] = packages
        report['negativeTests'] = negative_tests()
        assert report['negativeTests']['status'] == 'PASS', 'CJ3C_NEGATIVE_TESTS_NOT_PASSING'
        assert observed_source() == identity['source'], 'CJ3C_SOURCE_CHANGED_DURING_NEGATIVES'
        report['status'] = 'PASS'
        write_json(destination, report)
        output = ROOT / 'dist/ci-packages'
        output.mkdir(parents=True, exist_ok=True)
        allowed = {path.name for _, path, _ in package_paths()} | {'PACKAGE_CHECKS.json', 'SHA256SUMS.txt'}
        assert all(path.name in allowed for path in output.iterdir()), 'Unexpected CI artifact; use a clean output directory'
        for _, path, _ in package_paths():
            (output / path.name).write_bytes(path.read_bytes())
        write_json(output / 'PACKAGE_CHECKS.json', report)
        payloads = sorted(path for path in output.iterdir() if path.name != 'SHA256SUMS.txt')
        (output / 'SHA256SUMS.txt').write_text(''.join(f'{digest(path.read_bytes())}  {path.name}\n' for path in payloads), encoding='utf-8')
        for package in packages:
            print(f"PASS {package['file']} {package['sha256']}")
        print('PASS CJ3C independent versions, nine package contracts and two fresh builds (members/bytes/metadata/ZIP SHA)')
    except Exception as error:
        report.update(status='FAIL' if isinstance(error, AssertionError) else 'ERROR', assertionResult='FAIL' if isinstance(error, AssertionError) else 'UNKNOWN', failure={'type': type(error).__name__, 'message': str(error)[:8000]})
        write_json(destination, report)
        raise


if __name__ == '__main__':
    if sys.argv[1:] == ['build']:
        build_packages()
    else:
        assert not sys.argv[1:], 'Expected no arguments or build'
        main()
