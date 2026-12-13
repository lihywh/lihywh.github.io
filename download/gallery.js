(() => {
  const gallery = document.querySelector('.gallery');
  if (!gallery) return;
  const track = gallery.querySelector('.posters');
  const rail = gallery.querySelector('.picks');
  const items = [...rail.children];
  const [back, next] = gallery.querySelectorAll('button');
  const count = gallery.querySelector('output');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  function select(i) {
    items[current].removeAttribute('aria-current');
    current = i;
    const item = items[i];
    item.setAttribute('aria-current', 'true');
    count.value = String(i + 1).padStart(2, '0') + ' / ' + items.length;
    const a = item.getBoundingClientRect(), b = rail.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) rail.scrollLeft += a.left - b.left - 5;
  }
  function go(index) {
    const i = (index + items.length) % items.length;
    track.scrollTo({left:i * track.clientWidth, behavior:motion.matches || Math.abs(current - i) > 1 ? 'instant' : 'smooth'});
  }
  items.forEach((link, i) => link.addEventListener('click', e => {
    e.preventDefault();
    go(i);
  }));
  back.hidden = next.hidden = false;
  back.onclick = () => go(current - 1);
  next.onclick = () => go(current + 1);
  gallery.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = (current + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    if (track.contains(e.target)) track.children[i].focus({preventScroll:true});
    go(i);
  });
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    if (items[i] && i !== current) select(i);
  });
  select(0);
})();
