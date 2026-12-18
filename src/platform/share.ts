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

export type TextShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Shares plain text through the share sheet, or copies it where sharing isn't available. */
export async function shareText(text: string, title: string): Promise<TextShareResult> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // Otherwise fall back to the clipboard.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
