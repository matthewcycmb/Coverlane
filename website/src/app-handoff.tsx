import { useEffect, useState } from 'react';
import { contentAppURL, contentWebURL, parseContentLink } from '../shared/content-links';
import { boot } from './types';
import { Modal } from './components';

export function AppHandoff({ route }: { route: string }) {
  const destination = parseContentLink(`https://coverlane.app${route}`);
  const contentURL = destination ? contentWebURL(destination) : '';
  const appURL = destination ? contentAppURL(destination) : 'coverlane:///';
  const [open, setOpen] = useState(false), [copyFailed, setCopyFailed] = useState(false), [busy, setBusy] = useState(false);
  const installURL = boot.config.installUrl || boot.config.appStoreUrl || 'https://apps.apple.com/app/id6840829973';
  const beta = installURL.startsWith('https://testflight.apple.com/');
  useEffect(() => {
    const hidden = () => { if (document.hidden) setOpen(false); };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, []);
  const install = async () => {
    if (busy) return;
    setBusy(true); setCopyFailed(false);
    try {
      // Copy only this public content URL, during the user's explicit gesture.
      // Never read the clipboard or send a device fingerprint to a server.
      if (contentURL) await navigator.clipboard.writeText(contentURL);
      window.location.assign(installURL);
    } catch { setCopyFailed(true); }
    finally { setBusy(false); }
  };
  return <>
    <a className="app-coming-soon app-open-link" href={appURL} onClick={() => { setCopyFailed(false); setOpen(true); }}>App Coming Soon</a>
    {open && <Modal title="Open in Coverlane" onClose={() => setOpen(false)} className="app-handoff">
      <p>{destination?.kind === 'song' ? 'Open this song in Coverlane.' : destination ? 'Open this playlist in Coverlane.' : 'Listen in the Coverlane iPhone app.'}</p>
      <a className="outline handoff-action" href={appURL}>Open installed app</a>
      <p>Don’t have Coverlane yet? {contentURL ? 'Save this link when you install, then tap Paste under “Open shared music” on your first launch.' : 'Get the app to start listening.'}</p>
      {beta && <p className="muted">Coverlane is currently available through TestFlight while its App Store release is being reviewed.</p>}
      <button className="primary handoff-action" disabled={busy} onClick={() => void install()}>{busy ? 'Saving link…' : contentURL ? (beta ? 'Copy link & get the beta' : 'Copy link & get Coverlane') : beta ? 'Get the Coverlane beta' : 'Get Coverlane'}</button>
      {copyFailed && <div role="alert" className="handoff-copy-help"><p>Your browser couldn’t copy the link. Press and hold it to copy, then continue installing.</p><input aria-label="Shared music link" readOnly value={contentURL} onFocus={event => event.currentTarget.select()} /><a className="outline handoff-action" href={installURL}>Continue to {beta ? 'TestFlight' : 'the App Store'}</a></div>}
      {/Instagram|FBAN|FBAV/i.test(navigator.userAgent) && <p className="muted">If Instagram keeps you here, tap its ⋯ menu, choose “Open in browser,” then tap “App Coming Soon.”</p>}
    </Modal>}
  </>;
}
