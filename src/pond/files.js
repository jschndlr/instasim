// Handing a file to the person. On claude.ai the page has to ask the app around it; elsewhere a link works.
const bridge = () => window.claude?.use?.('downloads');
export const inApp = () => !!window.claude?.use;

const WHY = { declined: 'Not saved', rate_limited: 'Another save is still open. Try again in a moment', host_unavailable: 'This app can’t save files. Open the page in a browser on a computer' };

// Resolves when the file was handed over; throws an Error with a readable message otherwise.
export async function saveFile(blob, filename) {
  if (inApp()) {
    const downloads = await bridge();
    if (!downloads) throw new Error('Saving files is not available here. Open the page on claude.ai in a browser');
    try {
      await downloads.save({ filename, data: blob });
    } catch (e) {
      throw new Error(WHY[e?.code] ?? 'The file could not be saved. Try again');
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
bridge()?.catch?.(() => {}); // ask early, so it is ready by the first click
