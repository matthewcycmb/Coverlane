const analyticsChoice = document.querySelector('#analytics-choice');
if (analyticsChoice instanceof HTMLButtonElement) {
  try {
    const optedOut = localStorage.getItem('coverlane-analytics-opt-out') === '1';
    analyticsChoice.textContent = optedOut ? 'Allow analytics on this browser' : 'Turn off analytics on this browser';
    analyticsChoice.addEventListener('click', () => {
      localStorage.setItem('coverlane-analytics-opt-out', optedOut ? '0' : '1');
      if (!optedOut) for (const key of Object.keys(localStorage)) if (/^ph_/.test(key)) localStorage.removeItem(key);
      location.reload();
    });
  } catch { analyticsChoice.textContent = 'Analytics is off because browser storage is unavailable.'; analyticsChoice.disabled = true; }
}
