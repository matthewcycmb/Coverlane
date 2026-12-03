// @ts-check
(() => {
  const root = document.documentElement;
  root.dataset.inputMode = 'pointer';
  document.addEventListener('pointerdown', () => { root.dataset.inputMode = 'pointer'; }, true);
  document.addEventListener('keydown', event => {
    if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) root.dataset.inputMode = 'keyboard';
  }, true);
})();
