/** Nachsichtiges Lesen von Modell-JSON: Vorrede, Codezäune, Kommas am Ende, rohe Zeilenumbrüche, unmaskierte Anführungszeichen, abgeschnittenes Ende. */
export interface ParsedJson { value: unknown; /** Ende fehlte und wurde ergänzt */ cut: boolean }

/** Beendet das Anführungszeichen an Stelle i die Zeichenkette, oder gehört es zum Inhalt („so")? */
function closesString(s: string, i: number): boolean {
  const rest = /^\s*(.?)\s*(.?)/s.exec(s.slice(i + 1, i + 40))!;
  const [, next, after] = rest;
  if (!next || next === ':' || next === '}' || next === ']') return true;
  return next === ',' && (!after || /["{[\]}\d\-tfn]/.test(after));
}

export function parseLoose(raw: string): ParsedJson | null {
  const start = raw.search(/[{[]/);
  if (start < 0) return null;
  const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
  if (end > start) {
    try { return { value: JSON.parse(raw.slice(start, end + 1)), cut: false }; } catch { /* unten reparieren */ }
  }
  let out = '';
  let inString = false;
  const stack: string[] = [];
  /** letzte Stelle, an der alles davor vollständig ist, samt offenen Klammern */
  let safe: { len: number; stack: string } | null = null;
  const mark = () => { safe = { len: out.length, stack: stack.join('') }; };
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i]!;
    if (inString) {
      if (ch === '\\') { out += ch + (raw[i + 1] ?? ''); i++; }
      else if (ch === '"') {
        if (closesString(raw, i)) { inString = false; out += ch; } else out += '\\"';
      } else out += ch < ' ' ? (ch === '\n' ? '\\n' : ' ') : ch;
      continue;
    }
    if (ch === '"') { inString = true; out += ch; }
    else if (ch === '{' || ch === '[') { stack.push(ch === '{' ? '}' : ']'); out += ch; mark(); }
    else if (ch === '}' || ch === ']') {
      out = out.replace(/,\s*$/, '') + ch;
      stack.pop();
      if (!stack.length) break;
      mark();
    } else if (ch === ',') { mark(); out += ch; } else out += ch;
  }
  const cut = stack.length > 0;
  const point = safe as { len: number; stack: string } | null;
  const fixed = cut && point ? out.slice(0, point.len) + [...point.stack].reverse().join('') : out;
  try { return { value: JSON.parse(fixed), cut }; } catch { return null; }
}
