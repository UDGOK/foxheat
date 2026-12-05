// This small head script decides before the homepage is painted.
(function () {
  if (location.pathname !== '/' || location.hash ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    if (sessionStorage.getItem('fox-arrival-seen')) return;
  } catch {}
  const root = document.documentElement;
  root.dataset.foxArrival = 'pending';
  // A failed or delayed application bundle must still leave a usable page.
  setTimeout(function () {
    if (root.dataset.foxArrival === 'pending') delete root.dataset.foxArrival;
  }, 4200);
})();
