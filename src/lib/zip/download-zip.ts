import JSZip from 'jszip';
import type { ProcessedItem } from '../metadata/types';
import { getCleanedFilename } from '../utils/format';

export interface ZipEntryItem {
  name: string;
  blob: Blob;
}

/**
 * Shared ZIP archive generator with filename deduplication and Blob URL cleanup.
 */
export async function downloadEntriesAsZip(
  entries: ZipEntryItem[],
  zipFilenamePrefix: string,
  onProgress?: (percent: number) => void,
  compression: 'STORE' | 'DEFLATE' = 'DEFLATE'
): Promise<void> {
  if (entries.length === 0) {
    throw new Error('No cleaned files available to download.');
  }

  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const entry of entries) {
    let targetName = getCleanedFilename(entry.name);
    if (usedNames.has(targetName)) {
      const dotIndex = targetName.lastIndexOf('.');
      const base = dotIndex !== -1 ? targetName.substring(0, dotIndex) : targetName;
      const ext = dotIndex !== -1 ? targetName.substring(dotIndex) : '';
      let counter = 1;
      while (usedNames.has(`${base}-${counter}${ext}`)) {
        counter++;
      }
      targetName = `${base}-${counter}${ext}`;
    }

    usedNames.add(targetName);
    zip.file(targetName, entry.blob);
  }

  const content = await zip.generateAsync(
    {
      type: 'blob',
      compression,
      ...(compression === 'DEFLATE' ? { compressionOptions: { level: 6 } } : {})
    },
    (metadata) => {
      onProgress?.(Math.round(metadata.percent));
    }
  );

  const downloadUrl = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = `${zipFilenamePrefix}-${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => {
    URL.revokeObjectURL(downloadUrl);
  }, 1500);
}

/**
 * Bundles all successfully processed images into a ZIP archive and triggers download.
 */
export async function downloadAllAsZip(
  items: ProcessedItem[],
  onProgress?: (percent: number) => void
): Promise<void> {
  const entries = items
    .filter((item) => item.status === 'verified_success' && item.cleanedBlob)
    .map((item) => ({ name: item.name, blob: item.cleanedBlob! }));

  if (entries.length === 0) {
    throw new Error('No successfully cleaned images available to download.');
  }

  return downloadEntriesAsZip(entries, 'exif-cleaned-photos', onProgress, 'DEFLATE');
}
