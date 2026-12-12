// The page only copies the printed question and downloads a fixed, fictional example.
(() => {
  const area = document.querySelector('[data-example]');
  const text = area.querySelector('#rows').textContent;
  const question = area.querySelector('#question').textContent;
  const result = area.querySelector('#result');
  area.querySelector('#copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(question + '\n\n' + text);
      result.textContent = result.dataset.ok;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(area.querySelector('.prompt'));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      result.textContent = result.dataset.fail;
    }
  });
  area.querySelector('#download').addEventListener('click', () => {
    const file = new Blob([text.replaceAll('\n', '\r\n') + '\r\n'], {type: 'text/csv;charset=utf-8'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = 'workout-trace-sample-' + area.dataset.example + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
  area.querySelector('.actions').hidden = false;
})();
