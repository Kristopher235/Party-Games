// The site's name, in one place. To rename the site, change it here: the tab title, the logo on the
// home, join and Spotlight screens, and the home page line all read from this.
// The logo is two words stacked (or side by side in Spotlight): word1 on top in the first color, word2 under it.
window.BRAND = {
  name: 'Party Games',
  word1: 'PARTY',
  word2: 'GAMES',
  tagline: 'Pick a game. Everyone plays from their phone.'
};
(function () {
  const B = window.BRAND;
  B.logoHtml = () => '<span class="l1">' + PG.esc(B.word1) + '</span><span class="l2">' + PG.esc(B.word2) + '</span>';
  function apply() {
    document.querySelectorAll('[data-brand="logo"]').forEach((el) => { el.innerHTML = B.logoHtml(); el.setAttribute('aria-label', B.name); });
    document.querySelectorAll('[data-brand="tagline"]').forEach((el) => { el.textContent = B.tagline; });
    if (document.body && document.body.dataset.brandTitle !== 'off') document.title = B.name;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
})();
