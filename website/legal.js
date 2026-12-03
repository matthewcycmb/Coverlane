// @ts-check
(async () => {
  const configElement = document.querySelector('#legal-config');
  if (!configElement) return;
  /** @type {{ email: string, catalogUrl: string }} */
  const config = JSON.parse(configElement.textContent || '{}');
  const query = new URLSearchParams(window.location.search);
  const username = query.get('artist');
  if (!username || !/^[a-zA-Z0-9._]{1,30}$/.test(username)) return;
  /** @type {{ username: string, name: string, tracks: {id: string, title: string, sourceUrl: string}[] }} */
  let artist;
  try {
    const response = await fetch(config.catalogUrl + '/api/playlists/' + encodeURIComponent(username), { signal: AbortSignal.timeout(12000) });
    if (!response.ok) return;
    artist = await response.json();
  } catch { return; }
  const track = artist.tracks.find(item => item.id === query.get('track'));
  if (query.get('track') && !track) return;
  const context = document.querySelector('#report-context');
  const title = document.querySelector('#report-title');
  const contentLink = document.querySelector('#report-content-link');
  if (!(context instanceof HTMLElement) || !title || !(contentLink instanceof HTMLAnchorElement)) return;
  const contentUrl = new URL(`/artist/${artist.username}/`, window.location.origin);
  if (track) contentUrl.searchParams.set('track', track.id);
  const label = track ? `${track.title} · ${artist.name}` : `${artist.name} artist profile`;
  title.textContent = label;
  contentLink.href = contentUrl.href;
  context.hidden = false;
  const subject = 'Coverlane copyright report';
  const body = `Your name and contact email:\nRights owner / authority to act:\n\nContent: ${label}\nCoverlane URL: ${contentUrl.href}\nOriginal source: ${track?.sourceUrl || ''}\n\nWork or rights concerned:\nWhy this use is unauthorized:\nRequested action:\nSupporting links or documentation:\n\nPlease confirm your good-faith belief that the use is not authorized by the owner, an authorized agent, or law, and that the information provided is accurate to the best of your knowledge.\n\nTyped or signed name:\n`;
  const mailto = `mailto:${config.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  for (const id of ['#copyright-email', '#report-email-button']) {
    const link = document.querySelector(id);
    if (link instanceof HTMLAnchorElement) link.href = mailto;
  }
})();
