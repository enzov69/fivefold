/** Hands files to the share sheet (Save to Files on iPhone), or downloads them where sharing isn't available. */

export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

const REVOKE_AFTER_MS = 10_000;

export async function shareFiles(files: File[], title: string): Promise<ShareResult> {
  if (navigator.share && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // Otherwise fall back to downloading.
    }
  }
  for (const file of files) download(file);
  return 'downloaded';
}

function download(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}
