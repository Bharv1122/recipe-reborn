"""Launch already-built apps, without credentials, account writes or stored CI artifacts."""
import base64
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import tarfile
import tempfile
import time
import urllib.request

def run(*args, timeout=180):
    return subprocess.check_output(args, text=True, stderr=subprocess.STDOUT, timeout=timeout).strip()

# Select the newest installed Xcode; no SDK or paid service is installed.
xcodes = list(Path('/Applications').glob('Xcode*.app'))
def version_key(path):
    info = plistlib.loads((path / 'Contents/Info.plist').read_bytes())
    return tuple(int(n) for n in re.findall(r'\d+', info['CFBundleShortVersionString']))
selected = max(xcodes, key=version_key)
os.environ['DEVELOPER_DIR'] = str(selected / 'Contents/Developer')
print('SMOKE_XCODE', run('xcodebuild', '-version'), flush=True)
runtimes = json.loads(run('xcrun', 'simctl', 'list', 'runtimes', '-j'))['runtimes']
ios = [r for r in runtimes if r.get('isAvailable') and r['identifier'].startswith('com.apple.CoreSimulator.SimRuntime.iOS-')]
assert ios, 'No installed iOS Simulator runtime'
runtime = max(ios, key=lambda r: tuple(int(n) for n in r['version'].split('.')))
types = json.loads(run('xcrun', 'simctl', 'list', 'devicetypes', '-j'))['devicetypes']
device = next(d for d in types if d['name'] == 'iPhone 16')
udid = run('xcrun', 'simctl', 'create', 'RecipeReborn isolated smoke', device['identifier'], runtime['identifier'])
print('SMOKE_RUNTIME', json.dumps({'device': device['name'], 'runtime': runtime['version']}), flush=True)
run('xcrun', 'simctl', 'boot', udid)
run('xcrun', 'simctl', 'bootstatus', udid, '-b', timeout=300)

apps = [
    ('recipe-reborn', 'com.recipereborn.app', 'https://expo.dev/artifacts/eas/XZJ4snP1qYIzxPSq3Mv_PM5o_1KVb4BrIpgaxXXmkTE.tar.gz', 'e4d1943c7d5a57d6ab4ecca8da91e9f52c3e18d1910e618a4d6ca4970f52e0e2'),
    ('cheffo', 'com.cheffodoggo.app.preview', 'https://expo.dev/artifacts/eas/I5icrrgekf7voIpGwDliH_s4Y_Tf9Z6yWnSGPTmaXLA.tar.gz', '32ba724b6c1bb9a9caf1a6c9f2828b1d42c96524340d9fcf40d8ff6dd4d96d5f'),
]

# Exercise existing signed-out apps through Apple's UI-testing framework.
with tempfile.TemporaryDirectory() as temp:
    for name, bundle, url, digest in apps:
        archive = Path('test-fixtures/ios') / (name + '.tar.gz')
        assert hashlib.sha256(archive.read_bytes()).hexdigest() == digest
        folder = Path(temp) / name
        folder.mkdir()
        with tarfile.open(archive) as tar:
            tar.extractall(folder, filter='data')
        app = next(folder.glob('*.app'))
        assert plistlib.loads((app/'Info.plist').read_bytes())['CFBundleIdentifier'] == bundle
        run('xcrun', 'simctl', 'install', udid, str(app))
    subprocess.run(['python3', 'scripts/ios-interaction/create-project.py'], check=True)
    try:
        result = subprocess.run(['xcodebuild', 'test', '-project', 'scripts/ios-interaction/Interaction.xcodeproj', '-scheme', 'Interaction', '-only-testing:InteractionTests/InteractionTests/testCheffoSignInEntryAndBack', '-destination', 'platform=iOS Simulator,id=' + udid, '-parallel-testing-enabled', 'NO', '-derivedDataPath', temp + '/DerivedData', 'CODE_SIGNING_ALLOWED=NO'], timeout=600)
        assert result.returncode == 0, 'Interaction test run failed; inspect individual test results'
    finally:
        subprocess.run(['xcrun', 'simctl', 'shutdown', udid], capture_output=True, timeout=90)
