"""Regression checks against real linked Mach-O binaries, not mocked load lists."""
import importlib.util
from pathlib import Path
import plistlib
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('native_package', ROOT / 'scripts/ios-native-package.py')
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


class NativePackageTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='coverlane-link-test-')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.app = self.root / 'Fixture.app'
        self.frameworks = self.app / 'Frameworks'
        self.frameworks.mkdir(parents=True)
        (self.app / 'Info.plist').write_bytes(plistlib.dumps({'CFBundleExecutable': 'Fixture'}))
        self.sdk = package.run('xcrun', '--sdk', 'iphoneos', '--show-sdk-path').strip()
        self.compile_framework('Codec', 'int decode(void) { return 0; }')
        self.compile_framework('Image', 'extern int decode(void); int image(void) { return decode(); }', 'Codec')
        source = self.root / 'main.c'
        source.write_text('extern int image(void); int main(void) { return image(); }')
        package.run('xcrun', 'clang', '-target', 'arm64-apple-ios16.4', '-isysroot', self.sdk,
                    source, '-F', self.frameworks, '-framework', 'Image',
                    '-Wl,-rpath,@executable_path/Frameworks', '-o', self.app / 'Fixture')

    def compile_framework(self, name, code, dependency=None, simulator=False):
        framework = self.frameworks / f'{name}.framework'
        framework.mkdir(exist_ok=True)
        (framework / 'Info.plist').write_bytes(plistlib.dumps({'CFBundleExecutable': name}))
        source = self.root / f'{name}.c'
        source.write_text(code)
        sdk = package.run('xcrun', '--sdk', 'iphonesimulator', '--show-sdk-path').strip() if simulator else self.sdk
        args = ['xcrun', 'clang', '-target', 'arm64-apple-ios16.4' + ('-simulator' if simulator else ''),
                '-isysroot', sdk, '-dynamiclib', str(source), '-install_name', f'@rpath/{name}.framework/{name}',
                '-o', str(framework / name)]
        if dependency:
            args += ['-F', str(self.frameworks), '-framework', dependency]
        subprocess.run(args, check=True, capture_output=True)

    def test_complete_package(self):
        result = package.audit(self.app, 'iphoneos', 'arm64')
        self.assertTrue(result['passed'], result)
        self.assertEqual(result['binariesChecked'], 3)

    def test_missing_direct_framework_rejects_package(self):
        shutil.rmtree(self.frameworks / 'Image.framework')
        result = package.audit(self.app, 'iphoneos', 'arm64')
        self.assertFalse(result['passed'])
        self.assertTrue(any('requires missing @rpath/Image.framework/Image' in e for e in result['errors']))

    def test_missing_transitive_framework_rejects_package(self):
        shutil.rmtree(self.frameworks / 'Codec.framework')
        result = package.audit(self.app, 'iphoneos', 'arm64')
        self.assertFalse(result['passed'])
        self.assertTrue(any('Image.framework/Image requires missing @rpath/Codec.framework/Codec' in e for e in result['errors']))

    def test_simulator_library_in_device_package_rejected(self):
        self.compile_framework('Codec', 'int decode(void) { return 0; }', simulator=True)
        result = package.audit(self.app, 'iphoneos', 'arm64')
        self.assertFalse(result['passed'])
        self.assertTrue(any('Wrong platform: Frameworks/Codec.framework/Codec' in e for e in result['errors']))


if __name__ == '__main__':
    unittest.main()
