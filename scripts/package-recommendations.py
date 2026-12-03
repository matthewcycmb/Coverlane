"""Sign the EAS-compiled build with existing local distribution credentials.
No signing key is exported. Does not upload or submit the build for review.
"""
from pathlib import Path
import hashlib, json, plistlib, shutil, subprocess, zipfile
root=Path.cwd(); target=root/'.data/recommendations/distribution'
archive=root/'.data/recommendations/Coverlane-17-unsigned.ipa'
assert archive.is_file()
assert not target.exists(), 'Refusing to overwrite a signed artifact'
target.mkdir()
with zipfile.ZipFile(archive) as z:
    assert all('..' not in Path(f.filename).parts and not Path(f.filename).is_absolute() for f in z.infolist())
    z.extractall(target)
app=target/'Payload/Coverlane.app'; info=plistlib.loads((app/'Info.plist').read_bytes())
assert info['CFBundleIdentifier']=='com.songify.prototype'
original_number=info['CFBundleVersion']
# The custom unsigned cloud workflow leaves app.json's number in the plist.
# Assign the reserved EAS release number before signing.
info['CFBundleVersion']='17'
(app/'Info.plist').write_bytes(plistlib.dumps(info,fmt=plistlib.FMT_BINARY))
assert info['CFBundleShortVersionString']=='1.0.0'
bundle=app/'main.jsbundle'; before=hashlib.sha256(bundle.read_bytes()).hexdigest()
assert b'coverlane.taste.v1' in bundle.read_bytes()
assert b'Music preferences could not synchronize.' in bundle.read_bytes()
assert b'10.0.0.30:8787' not in bundle.read_bytes()
profile=root/'.data/onboarding-refinement/testflight/CoverlaneStore.mobileprovision'
def run(*args): return subprocess.check_output(args,stderr=subprocess.PIPE)
provision=plistlib.loads(run('security','cms','-D','-i',str(profile)))
entitlements=provision['Entitlements']
assert not entitlements['get-task-allow']
assert entitlements['com.apple.developer.applesignin']==['Default']
assert entitlements['aps-environment']=='production'
assert entitlements['application-identifier']=='JBTFJ7JD4R.com.songify.prototype'
assert not provision.get('ProvisionedDevices')
shutil.copy2(profile,app/'embedded.mobileprovision')
efile=target/'distribution-entitlements.plist';efile.write_bytes(plistlib.dumps(entitlements))
identity='9E9FE610DC11AD192A4EF28F1965538D0EEBC892'
nested=sorted([p for p in app.rglob('*') if p.suffix in {'.framework','.dylib','.appex'}],key=lambda p:len(p.parts),reverse=True)
assert not any(p.suffix=='.appex' for p in nested)
for p in nested: run('codesign','--force','--sign',identity,str(p))
run('codesign','--force','--sign',identity,'--entitlements',str(efile),str(app))
run('codesign','--verify','--deep','--strict',str(app))
assert plistlib.loads(run('codesign','-d','--entitlements',':-',str(app)))==entitlements
assert hashlib.sha256(bundle.read_bytes()).hexdigest()==before
ipa=target/'Coverlane-1.0.0-17.ipa'
run('ditto','-c','-k','--sequesterRsrc','--keepParent',str(target/'Payload'),str(ipa))
report={'version':'1.0.0','build':'17','compiledPlistBuildNumber':original_number,'easBuildId':'95fc68f6-9b41-4157-a2d2-8d2ad621623c','signatureVerified':True,'hostedBackend':True,'recommendationsPresent':True,'bundleSha256':before,'ipa':str(ipa),'ipaSha256':hashlib.sha256(ipa.read_bytes()).hexdigest(),'uploaded':False,'installed':False}
(root/'.data/recommendations/package-verification.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
