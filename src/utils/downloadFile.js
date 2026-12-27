import { isIosApp } from './installedApp';

// Saves something made in the browser as a file. `parts` as for new Blob().
// The installed iPhone app has no downloads, so there it opens the share sheet
// ("Save to Files").
export function downloadFile(parts, name, type) {
  if (isIosApp()) {
    const file = new File(parts, name, { type });
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch(() => {}); // closed without saving
      return;
    }
  }
  const url = URL.createObjectURL(new Blob(parts, { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
