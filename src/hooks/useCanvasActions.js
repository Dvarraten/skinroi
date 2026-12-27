// Save, copy or share a canvas as a PNG (the recap pictures). `copy` and
// `share` are null where the browser can't do them. Each answers true when done.
import { useFeedback } from '../components/feedback';

const toBlob = (canvas) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/png');
});

// Phones have a share sheet that takes files; computers mostly copy.
const canShareFiles = () => {
  try { return !!navigator.canShare?.({ files: [new File([''], 'a.png', { type: 'image/png' })] }); } catch { return false; }
};
const canCopy = () => typeof window.ClipboardItem === 'function' && !!navigator.clipboard?.write;

export function useCanvasActions(canvasRef, fileName) {
  const { toast } = useFeedback();
  const run = (action) => async () => {
    try {
      await action();
      return true;
    } catch (e) {
      if (e.name !== 'AbortError') toast({ message: "Couldn't make the image. Try Download instead.", tone: 'error' });
      return false;
    }
  };

  const download = async () => {
    const url = URL.createObjectURL(await toBlob(canvasRef.current));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Image saved');
  };
  const copy = async () => {
    // The promise goes into ClipboardItem unawaited: Safari only allows
    // copying straight from the click.
    await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': toBlob(canvasRef.current) })]);
    toast('Image copied');
  };
  const share = async () => {
    const file = new File([await toBlob(canvasRef.current)], fileName, { type: 'image/png' });
    await navigator.share({ files: [file] });
  };

  return { download: run(download), copy: canCopy() ? run(copy) : null, share: canShareFiles() ? run(share) : null };
}
