"""Private, bounded, CPU-only CLAP worker. It never plays audio or sees users.
Embeddings stay in shadow mode until a reviewed catalog benchmark passes.
CLAP similarity is not a probability and must not become a language label.
"""
import os, sys, json, urllib.request, tempfile, subprocess, time, datetime
MODEL = 'laion/clap-htsat-unfused'
REVISION = '8fa0f1c6d0433df6e97c127f64b2a1d6c0dcda8a'

def request(url, data=None, token=None):
    headers = {'Content-Type': 'application/json'}
    if token: headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None, headers=headers)
    with urllib.request.urlopen(req, timeout=45) as response: return json.load(response)

def budget():
    # Fail closed. Leave free-credit headroom for the existing import worker.
    value = request('https://api.apify.com/v2/users/me/usage/monthly', token=os.environ['APIFY_TOKEN'])['data']
    return float(value['totalUsageCreditsUsdAfterVolumeDiscount']) < 4.00

def model():
    import torch
    from transformers import ClapModel, ClapProcessor
    torch.set_num_threads(2)
    return torch, ClapModel.from_pretrained(MODEL, revision=REVISION).eval(), ClapProcessor.from_pretrained(MODEL, revision=REVISION)

if '--download' in sys.argv:
    model()
    sys.exit(0)
if not budget():
    print('Free-credit headroom reached; catalog metadata recommendations remain available.')
    sys.exit(0)
import numpy as np
torch, encoder, processor = model()
url, token = os.environ['COVERLANE_MUSIC_URL'], os.environ['COVERLANE_MUSIC_WORKER_TOKEN']
started = time.monotonic()
completed = 0
# At most eight recordings per run. Signed media stays only in a temporary file.
for job in request(url, {'action': 'claim'}, token)['jobs']:
    if time.monotonic() - started > 600 or not budget(): break
    result = None
    try:
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 'source.m4a')
            with urllib.request.urlopen(job['url'], timeout=30) as source, open(path, 'wb') as out:
                total = 0
                while True:
                    chunk = source.read(65536)
                    if not chunk: break
                    total += len(chunk)
                    if total > 40 * 1024 * 1024: raise ValueError('Audio exceeds analysis limit')
                    out.write(chunk)
            duration = float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',path], timeout=30))
            vectors = []
            for offset in sorted(set([0, max(0, min(duration/2, duration-10))])):
                pcm = subprocess.check_output(['ffmpeg','-nostdin','-v','error','-ss',str(offset),'-i',path,'-t','10','-vn','-ac','1','-ar','48000','-f','f32le','pipe:1'], timeout=30)
                audio = np.frombuffer(pcm, dtype='<f4').copy()
                if len(audio) < 48000 or not np.isfinite(audio).all() or np.sqrt(np.mean(audio**2)) < .0001: continue
                inputs = processor(audio=audio, sampling_rate=48000, return_tensors='pt')
                with torch.inference_mode(): v = encoder.get_audio_features(**inputs).cpu().numpy()[0]
                vectors.append(v / max(float(np.linalg.norm(v)), 1e-9))
            if not vectors: raise ValueError('No usable audio')
            vector = np.mean(vectors, axis=0); vector /= max(float(np.linalg.norm(vector)), 1e-9)
            result = {**job['profile'], 'embedding': {'model': f'clap-{REVISION[:12]}', 'values': [round(float(x), 6) for x in vector]}, 'analyzedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()}
    except Exception as exc:
        # No signed URLs, tokens, captions or listener data enter logs.
        print(json.dumps({'song': job['username']+'/'+job['trackId'], 'error': type(exc).__name__}))
    accepted = request(url, {'action':'finish', 'username':job['username'], 'trackId':job['trackId'], 'lease':job['lease'], 'profile':result}, token)['accepted']
    completed += int(accepted and result is not None)
print(json.dumps({'analyzed':completed, 'seconds':round(time.monotonic()-started,1), 'mode':'shadow'}))
