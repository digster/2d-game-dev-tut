// ===================================
// PAGE BEHAVIOUR shared by every page: the "back to top" button
// ===================================

(function () {
    const button = document.getElementById('scrollToTop');
    if (!button) return;

    const update = () => button.classList.toggle('visible', window.scrollY > 300);
    window.addEventListener('scroll', update, { passive: true });
    // How the page scrolls (smooth or instant) is decided in styles.css, which
    // respects the "reduce motion" setting.
    button.addEventListener('click', () => window.scrollTo({ top: 0 }));
    update();
})();
