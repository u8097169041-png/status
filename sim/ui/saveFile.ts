/** Datei anbieten: in Claude über dessen Speicherdialog, sonst als normaler Download. false = nicht gespeichert. */
interface Downloads { save(f: { filename: string; data: Blob }): Promise<unknown> }

export async function saveFile(filename: string, text: string): Promise<boolean> {
  const data = new Blob([text], { type: 'application/json' });
  const claude = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
  if (typeof claude?.use === 'function') {
    try {
      const downloads = (await claude.use('downloads')) as Downloads | null;
      if (!downloads) return false;
      await downloads.save({ filename, data });
      return true;
    } catch { return false; }
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
