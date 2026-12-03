// @ts-check
(() => {
  const menu = /** @type {HTMLDialogElement} */ (document.querySelector('#menu-dialog'));
  const openMenu = /** @type {HTMLButtonElement} */ (document.querySelector('#menu-open'));
  const closeMenu = /** @type {HTMLButtonElement} */ (document.querySelector('#menu-close'));
  const carousel = /** @type {HTMLElement} */ (document.querySelector('#track-carousel'));
  const previous = /** @type {HTMLButtonElement} */ (document.querySelector('#previous-track'));
  const next = /** @type {HTMLButtonElement} */ (document.querySelector('#next-track'));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const config = JSON.parse(document.querySelector('#landing-config')?.textContent || '{}');
  const sharedTrack = new URLSearchParams(window.location.search).get('track');
  // Keep profile links shared before the home page was added working.
  if (sharedTrack && /^[\w-]+$/.test(sharedTrack)) window.location.replace(`${config.profilePath}?track=${encodeURIComponent(sharedTrack)}`);

  openMenu.addEventListener('click', () => {
    menu.showModal();
    openMenu.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  });
  closeMenu.addEventListener('click', () => menu.close());
  menu.addEventListener('close', () => {
    openMenu.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    openMenu.focus({ preventScroll: true });
  });
  menu.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('a')) menu.close();
    if (event.target === menu) {
      const box = menu.getBoundingClientRect();
      if (event.clientY > box.bottom || event.clientY < box.top || event.clientX < box.left || event.clientX > box.right) menu.close();
    }
  });

  function updateCarousel() {
    previous.disabled = carousel.scrollLeft <= 2;
    next.disabled = carousel.scrollLeft >= carousel.scrollWidth - carousel.clientWidth - 2;
  }
  /** @param {number} direction */
  function moveCarousel(direction) {
    const card = carousel.querySelector('.spotlight-track');
    carousel.scrollBy({ left: direction * ((card?.getBoundingClientRect().width || 280) + 16), behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }
  previous.addEventListener('click', () => moveCarousel(-1));
  next.addEventListener('click', () => moveCarousel(1));
  carousel.addEventListener('scroll', updateCarousel, { passive: true });
  window.addEventListener('resize', updateCarousel);
  updateCarousel();
})();
