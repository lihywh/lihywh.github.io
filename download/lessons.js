// Native playback and the external watch link both work without JavaScript.
(() => {
  if (!['http:', 'https:'].includes(location.protocol)) return;
  const hl = {'en': 'en', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW'}[document.documentElement.lang];
  if (!hl) return;
  for (const box of document.querySelectorAll('.lesson-player')) {
    const button = box.querySelector('button[data-youtube]');
    const video = box.querySelector('video');
    if (!button || !video || !/^[A-Za-z0-9_-]{11}$/.test(button.dataset.youtube)) continue;
    const loadLabel = button.textContent;
    let frame;
    button.hidden = false;
    button.addEventListener('click', () => {
      if (frame) {
        frame.remove();
        frame = null;
        video.hidden = false;
        button.textContent = loadLabel;
        video.focus();
        return;
      }
      if (box.clientWidth < 200) return;
      video.pause();
      video.hidden = true;
      frame = document.createElement('iframe');
      frame.title = 'YouTube · ' + document.title;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allowFullscreen = true;
      frame.src = 'https://www.youtube-nocookie.com/embed/' + button.dataset.youtube + '?playsinline=1&hl=' + hl;
      video.after(frame);
      button.textContent = button.dataset.local;
      frame.focus();
    });
  }
})();
