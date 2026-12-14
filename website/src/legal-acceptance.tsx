import { useState, type FormEvent } from 'react';
import legal from '../legal.config.json';
import { supabase, errorText } from './client';
import './legal-acceptance.css';

export const termsVersion = legal.termsVersion;
// This is a user acknowledgment, not a signature or proof of age/ownership.
export function LegalAcceptance({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const accept = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const result = await supabase.auth.updateUser({ data: { terms_version: termsVersion } });
      if (result.error) throw result.error;
      onDone();
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  return <main className="auth-page legal-acceptance" data-private><div className="auth-box">
    <h1>Before you continue</h1>
    <p>Please review Coverlane’s terms and how we use your information.</p>
    <form onSubmit={event => void accept(event)}>
      <label className="checkbox-label"><input type="checkbox" required /><span>I am at least 13. I agree to the <a href="/terms/" target="_blank" rel="noreferrer">Terms</a> and have read the <a href="/privacy/" target="_blank" rel="noreferrer">Privacy Policy</a>. If I am below the age of majority where I live, my parent or guardian has reviewed and accepted the Terms with me.</span></label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Agree and continue'}</button>
      <button type="button" disabled={busy} onClick={() => void supabase.auth.signOut().then(result => { if (result.error) setError(result.error.message); else location.assign('/'); }).catch(e => setError(errorText(e)))}>Sign out</button>
    </form>
  </div></main>;
}
