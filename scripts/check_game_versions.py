"""Read Soft & Wet 5.0.0 ZIP declarations without a build or a Loader session."""
import argparse
import importlib
import io
import json
from pathlib import Path
import re
import zipfile

checks = importlib.import_module('check-ci-packages')
SUMS = checks.ROOT / 'docs/releases/5.0.0/SHA256SUMS.txt'


def release_policy():
    policy = {name: checks.player_dependencies(name) for name in checks.PACKAGES}
    for directory, (name, *_) in checks.ADAPTERS.items():
        if directory != 'smartphone-soft-wet':
            policy[name] = checks.adapter_dependencies(directory)
    return policy


def game_declarations(game, versions):
    if game is None:
        return dict.fromkeys(versions, 'UNDECLARED')
    # This release only uses exact pins. Never approximate Loader range semantics.
    if not re.fullmatch(r'=[0-9]+(?:\.[0-9]+){3}', game):
        raise ValueError(f'Unsupported GameVersion declaration: {game}')
    return {v: 'MATCH' if game == '=' + v else 'MISMATCH' for v in versions}


def report(directory, candidates, sums=SUMS):
    versions = dict.fromkeys(['0.5.12.13', *candidates])
    for version in versions:
        if not re.fullmatch(r'[0-9]+(?:\.[0-9]+){3}', version):
            raise ValueError(f'Expected a four-part numeric game version: {version!r}')

    policy = release_policy()
    rows = {}
    lines = sums.read_text(encoding='utf-8').splitlines()
    if len(lines) != 8:
        raise ValueError('Expected the eight release checksums')
    for line in lines:
        entry = re.fullmatch(r'([0-9a-f]{64})  ([A-Za-z0-9_.+-]+\.mod\.zip)', line)
        if not entry:
            raise ValueError('Invalid release checksum or ZIP filename')
        sha, filename = entry.groups()
        name = filename.partition('-')[0]
        if name not in policy or name in rows:
            raise ValueError(f'Unexpected or duplicate release package: {name}')
        payload = (directory / filename).read_bytes()
        if checks.digest(payload) != sha:
            raise ValueError(f'SHA-256 mismatch: {filename}')
        boot = json.loads(checks.read_archive(io.BytesIO(payload))['boot.json'])
        version = boot['version']
        suffix = '-' if name in checks.PACKAGES else '-v'
        if boot['name'] != name or not filename.endswith(f'{suffix}{version}.mod.zip'):
            raise ValueError(f'Wrong ZIP identity: {filename}')
        if boot['dependenceInfo'] != policy[name]:
            raise ValueError(f'Dependency policy drift: {name}: {boot["dependenceInfo"]}')
        deps = {item['modName']: item['version'] for item in boot['dependenceInfo']}
        rows[name] = {
            'file': filename, 'version': version, 'sha256': sha, 'dependencies': deps,
            'gameVersion': game_declarations(deps.get('GameVersion'), versions),
        }
    if rows.keys() != policy.keys():
        raise ValueError('Incomplete release set')
    return {'scope': 'GameVersion declarations only. Loader activation, target mods and behavior require runtime tests.',
            'runtime': 'NOT_TESTED', 'packages': rows}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='Directory containing the eight published ZIPs')
    parser.add_argument('versions', nargs='*', help='Four-part candidates to compare alongside 0.5.12.13')
    args = parser.parse_args()
    try:
        result = report(args.directory, args.versions)
    except (AssertionError, KeyError, OSError, ValueError, zipfile.BadZipFile) as error:
        parser.error(str(error))
    print(json.dumps(result, indent=2, ensure_ascii=False))
