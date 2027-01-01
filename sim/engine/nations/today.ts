/**
 * Ausgangslage Januar 2027 (Regierungen und Wahltermine recherchiert bzw. Stand Ende 2026; ohne Gewähr).
 * [Kürzel, Regierung an der Spitze, Ausrichtung -2 links … 2 rechts, nächste nationale Wahl in Wochen ab Januar 2027 (null: keine freie)].
 * Zustimmungswerte sind Schätzungen, keine Messdaten.
 */
export const TODAY: [string, string, number, number | null, number][] = [
  ['CA', 'Premierminister Mark Carney (Liberale)', 0, 146, 55], ['US', 'Präsident Donald Trump (Republikaner), Kongress: Demokraten', 2, 96, 40], ['MX', 'Präsidentin Claudia Sheinbaum (Morena)', -1, 179, 66],
  ['BR', 'Präsident Lula da Silva (Arbeiterpartei)', -1, 196, 47], ['AR', 'Präsident Javier Milei', 2, 42, 42], ['GB', 'Premierminister Andy Burnham (Labour)', -1, 130, 44],
  ['SE', 'Ministerpräsident Ulf Kristersson (Minderheitsregierung)', 1, 193, 42], ['FR', 'Präsident Emmanuel Macron, Premier Sébastien Lecornu', 0, 16, 25], ['DE', 'Kanzler Friedrich Merz (CDU/CSU und SPD)', 1, 110, 28],
  ['PL', 'Ministerpräsident Donald Tusk (Koalition)', 0, 42, 40], ['RU', 'Präsident Wladimir Putin', 1, null, 65], ['ES', 'Ministerpräsident Pedro Sánchez (Sozialisten)', -1, 30, 38],
  ['IT', 'Ministerpräsidentin Giorgia Meloni', 2, 46, 42], ['UA', 'Präsident Wolodymyr Selenskyj (Wahlen im Krieg ausgesetzt)', 0, null, 55], ['TR', 'Präsident Recep Tayyip Erdoğan', 1, 70, 38],
  ['IR', 'Oberster Führer Modschtaba Chamenei, Präsident Peseschkian', 2, null, 30], ['SA', 'Kronprinz Mohammed bin Salman', 1, null, 65], ['EG', 'Präsident Abdel Fattah as-Sisi', 1, null, 40],
  ['IL', 'Ministerpräsident Gadi Eisenkot (Minderheitsregierung)', 0, 199, 50], ['NG', 'Präsident Bola Tinubu', 0, 3, 32], ['ZA', 'Präsident Cyril Ramaphosa (Koalition)', 0, 120, 40],
  ['PK', 'Premierminister Shehbaz Sharif', 0, 110, 35], ['IN', 'Premierminister Narendra Modi (BJP)', 2, 122, 64], ['CN', 'Staatspräsident Xi Jinping (Kommunistische Partei)', -1, null, 70],
  ['KP', 'Kim Jong Un', 0, null, 50], ['KR', 'Präsident Lee Jae-myung', -1, 166, 55], ['JP', 'Premierministerin Sanae Takaichi (LDP)', 2, 160, 60],
  ['ID', 'Präsident Prabowo Subianto', 1, 111, 62], ['AU', 'Premierminister Anthony Albanese (Labor)', -1, 70, 47],
];
