"""Embed Expo Image's linked SPM dependencies and audit the actual iOS artifact.

Run embed-image-deps before signing, verify after packaging (accepts .app or .ipa).
Only dependencies present in Mach-O load commands are copied, from the installed
Expo package's matching XCFramework slice. Never downloads or changes versions.
"""
import argparse
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
import tempfile
import zipfile


def run(*args):
    return subprocess.check_output([str(a) for a in args], stderr=subprocess.PIPE, text=True)


def binary_info(binary):
    commands = run('xcrun', 'otool', '-l', binary).split('Load command ')[1:]
    dependencies, rpaths, platforms = [], [], set()
    for block in commands:
        command = re.search(r'\bcmd (\S+)', block)
        if not command:
            continue
        kind = command[1]
        if kind in {'LC_LOAD_DYLIB', 'LC_REEXPORT_DYLIB', 'LC_LOAD_UPWARD_DYLIB'}:
            dependencies.append(re.search(r'\n\s+name (.+?) \(offset', block)[1])
        elif kind == 'LC_RPATH':
            rpaths.append(re.search(r'\n\s+path (.+?) \(offset', block)[1])
        elif kind == 'LC_BUILD_VERSION':
            platforms.add(re.search(r'\bplatform (\S+)', block)[1])
        elif kind == 'LC_VERSION_MIN_IPHONEOS':
            platforms.add('2')
    return dependencies, rpaths, platforms


def executable(app):
    info = plistlib.loads((app / 'Info.plist').read_bytes())
    return app / info['CFBundleExecutable']


def audit(app, platform, arch):
    main = executable(app)
    _, app_rpaths, _ = binary_info(main)
    binaries = [main]
    for framework in sorted((app / 'Frameworks').glob('*.framework')):
        binaries.append(executable(framework))
    binaries.extend(sorted((app / 'Frameworks').glob('*.dylib')))
    errors = []
    expected = {'iphoneos': {'2', 'IOS'}, 'iphonesimulator': {'7', 'IOSSIMULATOR'}}[platform]
    for binary in binaries:
        if not binary.is_file():
            errors.append(f'Missing executable: {binary.relative_to(app)}')
            continue
        dependencies, rpaths, platforms = binary_info(binary)
        if not platforms or not platforms.issubset(expected):
            errors.append(f'Wrong platform: {binary.relative_to(app)}: {sorted(platforms)}')
        if arch not in run('xcrun', 'lipo', '-archs', binary).split():
            errors.append(f'Missing {arch} architecture: {binary.relative_to(app)}')

        def expand(path):
            return Path(path.replace('@executable_path', str(main.parent)).replace('@loader_path', str(binary.parent)))

        for dependency in dependencies:
            if dependency.startswith(('/System/Library/', '/usr/lib/')):
                continue
            candidates = ([expand(p) / dependency[len('@rpath/'):] for p in rpaths + app_rpaths]
                          if dependency.startswith('@rpath/') else [expand(dependency)])
            # A file elsewhere on the build machine cannot satisfy an app dependency.
            if not any(p.is_file() and p.resolve().is_relative_to(app.resolve()) for p in candidates):
                errors.append(f'{binary.relative_to(app)} requires missing {dependency}')
    return {'app': str(app), 'platform': platform, 'architecture': arch,
            'binariesChecked': len(binaries), 'errors': sorted(set(errors)), 'passed': not errors}


def embed(app, root, platform, arch, configuration):
    source = root / 'node_modules/expo-image/prebuilds/spm-deps'
    if not source.is_dir():
        return []  # Source-built Expo Image has no precompiled SPM dependencies.
    pending = [executable(app)]
    pending.extend(executable(p) for p in (app / 'Frameworks').glob('*.framework'))
    visited, copied = set(), []
    variant = 'simulator' if platform == 'iphonesimulator' else None
    while pending:
        binary = pending.pop()
        if binary in visited:
            continue
        visited.add(binary)
        for dependency in binary_info(binary)[0]:
            if not dependency.startswith('@rpath/') or '.framework/' not in dependency:
                continue
            relative = Path(dependency[len('@rpath/'):])
            name = relative.parts[0].removesuffix('.framework')
            destination = app / 'Frameworks' / relative.parts[0]
            if (app / 'Frameworks' / relative).is_file():
                continue
            xc = source / name / configuration.lower() / f'{name}.xcframework'
            if not xc.is_dir():
                continue  # The audit rejects missing dependencies from other packages.
            manifest = plistlib.loads((xc / 'Info.plist').read_bytes())
            slices = [s for s in manifest['AvailableLibraries'] if s['SupportedPlatform'] == 'ios'
                      and s.get('SupportedPlatformVariant') == variant and arch in s['SupportedArchitectures']]
            if len(slices) != 1:
                raise RuntimeError(f'Expected one {platform}/{arch} slice for {name}')
            selected = slices[0]
            shutil.copytree(xc / selected['LibraryIdentifier'] / selected['LibraryPath'], destination,
                            ignore=shutil.ignore_patterns('Headers', 'PrivateHeaders', 'Modules', '_CodeSignature'))
            target = app / 'Frameworks' / relative
            architectures = run('xcrun', 'lipo', '-archs', target).split()
            if len(architectures) > 1:
                thin = target.with_suffix('.thin')
                run('xcrun', 'lipo', target, '-thin', arch, '-output', thin)
                thin.replace(target)
            identity = os.environ.get('EXPANDED_CODE_SIGN_IDENTITY')
            if identity and os.environ.get('CODE_SIGNING_ALLOWED') != 'NO':
                run('codesign', '--force', '--sign', identity, destination)
            pending.append(target)
            copied.append(name)
    return sorted(copied)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['verify', 'embed-image-deps'])
    parser.add_argument('artifact', type=Path)
    parser.add_argument('--platform', choices=['iphoneos', 'iphonesimulator'], default='iphoneos')
    parser.add_argument('--arch', default='arm64')
    parser.add_argument('--root', type=Path, default=Path(__file__).resolve().parent.parent)
    parser.add_argument('--configuration', default='Release')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='coverlane-native-audit-') as temp:
        app = args.artifact.resolve()
        if app.suffix == '.ipa':
            if args.action != 'verify':
                parser.error('Embed into the .app before signing and creating the IPA.')
            with zipfile.ZipFile(app) as archive:
                for name in archive.namelist():
                    if Path(name).is_absolute() or '..' in Path(name).parts:
                        raise ValueError('Unsafe archive entry')
                archive.extractall(temp)
            apps = list((Path(temp) / 'Payload').glob('*.app'))
            if len(apps) != 1:
                raise ValueError('Expected one application in the IPA')
            app = apps[0]
        if args.action == 'embed-image-deps':
            print(json.dumps({'embedded': embed(app, args.root.resolve(), args.platform, args.arch, args.configuration)}))
        else:
            result = audit(app, args.platform, args.arch)
            result['app'] = str(args.artifact)
            print(json.dumps(result, indent=2))
            raise SystemExit(0 if result['passed'] else 1)


if __name__ == '__main__':
    main()
