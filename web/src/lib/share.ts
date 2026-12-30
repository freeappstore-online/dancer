/** Offers a file to the phone's own share sheet, or saves it where there is none. */
export async function handOver(file: File): Promise<'shared' | 'saved' | 'cancelled'> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'saved';
}
