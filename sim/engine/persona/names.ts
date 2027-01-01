/** Vornamen nach Generation, Nachnamen und Wörter, die nie Namen sind. */
import type { Gender } from '../types';

const W = (s: string) => s.trim().split(/\s+/);
/** F/M je Generation: alt (ab etwa 62), mittel (35–61), jung (unter 35), zeitlos (Reich), international/selten (nur Erkennung). */
const F = {
  old: W('Helga Ursula Ingrid Renate Gisela Christa Karin Hannelore Gerda Erika Elfriede Brigitte Monika Waltraud Irmgard Ilse Edith Hildegard Margarete Rosemarie Marianne Elke Heidemarie Anneliese Sigrid Barbara Jutta Doris Gudrun Bärbel Lieselotte Käthe Hedwig Gertrud Frieda Roswitha'),
  mid: W('Sabine Susanne Petra Andrea Claudia Martina Birgit Heike Silke Anja Nicole Stefanie Katja Tanja Sandra Kerstin Daniela Katrin Melanie Simone Britta Ulrike Christine Angelika Bettina Cornelia Gabriele Anke Sonja Yvonne Nadine Michaela Iris Manuela Carola Beate Regina Annette Ute Maren Dagmar Meike Antje Astrid Silvia Marion Alexandra Christina Diana Bianca'),
  young: W('Mara Lena Anna Lea Hannah Mia Emma Sophie Marie Laura Julia Sarah Lisa Lara Leonie Emilia Lina Clara Nele Johanna Paula Ida Charlotte Maja Amelie Luisa Jana Nina Pia Greta Frieda Mila Ella Selin Aylin Elif Zoe Merle Finja Svenja Vanessa Jasmin Annika Franziska Carla Helena Isabell Marlene Romy Theresa Vivien Jule Franka'),
  timeless: W('Isolde Adelheid Mathilde Kunigunde Elsbeth Eleonore Theodora Gisela Hedwig Agnes Beatrix Cäcilia Rosalind Walburga'),
  other: W(`Alice Alina Alisa Aleyna Alma Amanda Amira Amy Anastasia Angela Angelina Anita Annabell Anne Antonia Anni Aurora Ava Ayse Ayşe Barbara Berta Betty Carina Carmen Carolin Caroline Celina Chantal Chiara Chloe Cindy Conny
   Corinna Daria Denise Dilara Dina Dora Ebru Elena Eleni Elisa Elisabeth Elizabeth Elise Ellen Elsa Else Elvira Emily Emine Esma Esra Esther Eva Evelyn Fatima Fatma Fenja Fiona Flora Frida Friederike Gina Gloria Hanna Hannes Hatice Henriette Hilde Ines Inga
   Inge Irene Irina Isabel Isabella Isabelle Ivana Jacqueline Jane Janina Jennifer Jenny Jessica Jessy Joana Josefine Josephine Joyce Judith Juliane Julie Karla Karolina Kate Katharina Kathrin Katarina Katie Khadija Kiara Kira Klara Kristin Kristina Larissa Layla Leila Leyla Lia
   Liane Lilli Lilly Lily Linda Linh Liv Lola Lotta Lotte Lucia Lucy Luise Luna Lydia Lynn Madeleine Magdalena Magda Maike Malin Mandy Margot Maria Mariam Marina Marla Marta Martha Mary Maryam Mathilda Maya Melina Melissa Mercedes Meryem Michelle Mina Mira Miriam Molly Nadia Nadja Natalia Natalie
   Natascha Nathalie Nelly Nicola Nika Noemi Nora Nour Olga Olivia Patricia Pauline Petra Rachel Ramona Rebecca Rebekka Ronja Rosa Rosalie Rosi Ruth Sabrina Samira Saskia Selina Selma Senta Sibel Sina Sofia Sofie Sonia Stella Stephanie Susi Susan Suse Svetlana Swantje Sylvia Tamara Tatjana Tessa Thea Tina Tilda Trixi
   Uschi Valentina Valeria Vera Verena Veronika Victoria Viktoria Viola Wiebke Wilma Yara Yasmin Yildiz Zara Zehra Zeynep Zoey Birte Dorothea Freya Josefa Kimberly Lieselotte Maren Mirjam Nala Ottilie Philippa Rike Sigrun Tabea Undine Vivian Xenia Cersei Arya Hermine Hermione Amara Aisha Chi Mei Priya Yuki`),
};
const M = {
  old: W('Klaus Günter Hans Heinz Werner Horst Manfred Dieter Helmut Gerhard Wolfgang Karl Siegfried Rolf Heinrich Egon Erwin Herbert Kurt Walter Otto Hermann Wilhelm Ernst Rudolf Friedrich Gustav Reinhard Ewald Eberhard Hartmut Volker Jürgen Dietmar Bernhard Alfred Willi Lothar'),
  mid: W('Thomas Michael Andreas Stefan Frank Martin Markus Peter Bernd Uwe Ralf Jörg Torsten Dirk Matthias Christian Oliver Sven Holger Olaf Carsten Marco Jens Lars Kai Mario Rainer Guido Ingo Axel Norbert Detlef Heiko Richard Robert Ulrich Joachim Harald Armin Arne Björn Daniel Alexander Sascha Timo Marcel Rene Steffen Achim Roland'),
  young: W('Jonas Ben Paul Leon Finn Luis Lukas Felix Maximilian Elias Noah Tim Max Jan Tom Niklas Julian David Philipp Moritz Jakob Emil Anton Oskar Theo Henry Fabian Simon Nico Jannik Lennart Linus Mats Deniz Emre Mehmet Yusuf Ali Milan Luca Till Ole Hannes Johannes Tobias Dennis Kevin Florian Sebastian Patrick Erik Vincent Konstantin'),
  timeless: W('Aldric Leopold Konrad Lothar Kasimir Theobald Albrecht Gregor Balthasar Waldemar Roderick Ruben Anselm Gottfried Sigismund Falk'),
  other: W(`Aaron Abdul Adam Adrian Adolf Ahmed Ahmet Alan Albert Alessandro Alex Amir Andre André Andy Angelo Anthony Antonio Arda Arnold Artur Arthur August Bastian Benedikt Benjamin Benno Berat Bert Bill Björn Bob Boris Bruno Burak Can Carl Carlo Carlos Carlsten Casper Cem Chris Christoph Christopher Claus Clemens Collin Cornelius Damian Danny Dave
   Denis Dietrich Dimitri Dominic Dominik Domenic Edgar Eddie Eduard Edward Elia Elliot Emanuel Emilio Enrico Eric Erich Eugen Fabio Ferdinand Fiete Filip Francesco Franz Fred Freddy Fritz Gabriel George Georg Gerald Gerd Giovanni Götz Hakan Hamza Harry Hasan Heiner Hendrik Henning Henri Henrik Hubert Hugo Ibrahim Igor Ismail Ivan Jack
   Jacob James Janis Janne Jannis Jason Jasper Jerome Jim Joe Joel Joey John Johann Jonah Jonathan Joris Josef Joseph Joshua Josh Juan Justin Justus Karim Karsten Kasper Kenan Kerem Kilian Kian Klemens Knut Korbinian Lasse Laurenz Laurin Lenny Lennox Leo Leonard Leonhard Leonardo Levi Liam Lorenz Louis Lucas Ludwig Luke Lutz Magnus Malik Malte Manuel
   Marc Marek Marius Mark Marlon Marvin Mathias Mattheo Matteo Maurice Mika Mike Mikail Milo Mirko Mohamed Mohammed Muhammad Murat Mustafa Nathan Nick Nicolas Nikita Nikolai Nikolaus Nikolas Nils Oscar Omar Ömer Oleg Ottmar Otis Paolo Pascal Pedro Phil Philip Piet Pietro Pablo Quentin Rafael Raphael Ramon Raik Rayan Reiner Ricardo Rico Robin Rocco Roger Roman Ron Ronny
   Rudi Said Sam Samir Samuel Serkan Sergej Sergio Severin Silas Silvio Sönke Sören Stephan Steve Steven Tarik Taylor Thilo Theodor Thorben Thorsten Tibor Tilo Titus Tjark Tobi Toni Tony Torben Tristan Tyler Udo Urs Valentin Veit Victor Viktor Wilfried William Winfried Wladimir Vladimir Xaver Yannick Yannik Yasin York Zacharias
   Dumbledore Ragnar Ivar Odin Thor Hannibal Cäsar Caesar Napoleon Bjarne Gandalf Hiroshi Kenji Wei Raj Arjun Kwame`),
};
const NEUTRAL = W('Alex Kim Robin Sam Charlie Jules Noa Sascha Luca Mika Toni Jamie Kai Andrea Chris Nikita Quinn Taylor Jordan Casey Deniz Eike');

const GENDER = new Map<string, Gender | 'any'>();
for (const g of Object.values(F)) for (const n of g) GENDER.set(n.toLowerCase(), 'female');
for (const g of Object.values(M)) for (const n of g) GENDER.set(n.toLowerCase(), 'male');
GENDER.set('andrea', 'female');
const ANY = new Set(NEUTRAL.map((n) => n.toLowerCase()).filter((n) => !['deniz', 'andrea', 'kai', 'luca', 'mika', 'toni', 'sascha', 'chris'].includes(n)));

/** Vornamen, die klein geschrieben auch gewöhnliche Wörter sind. */
const AMBIGUOUS_LOWER = new Set(W('mark ernst rose viola may will wolf iris jo art bill rich can sam linda leo elf regina august robin ron bob jack chi mei wei nick berat raj said alma gloria august kai falk linh love else phil rosa flora stella jim'));

export const isFirstName = (t: string) => GENDER.has(t) || ANY.has(t);
export const isSafeLowerName = (t: string) => isFirstName(t) && !AMBIGUOUS_LOWER.has(t);
/** Geschlecht eines Vornamens; unbekannte Namen nach Endung oder null. */
export function nameGender(first: string): Gender | null {
  const t = first.toLowerCase();
  if (ANY.has(t)) return null;
  const g = GENDER.get(t) ?? GENDER.get(t.split('-')[0]);
  if (g && g !== 'any') return g;
  if (/(a|ia|ine|ina|elle|ette|lyn|eth|ild|e)$/.test(t) && !/(uwe|ole|arne|helge|ike|sche|ke|oshua|luca|mika|ilja|nikita)$/.test(t)) return 'female';
  if (/(us|o|or|er|ert|an|en|ich|ik|ric|on|ald|ulf|mir)$/.test(t)) return 'male';
  return null;
}

export const SURNAMES = W(`Müller Schmidt Schneider Fischer Weber Meyer Wagner Becker Schulz Hoffmann Koch Richter Klein Wolf Schröder Neumann Schwarz Zimmermann Braun Krüger Hofmann Hartmann Lange Krause Lehmann Maier Köhler Herrmann König Walter Mayer Huber Kaiser
  Fuchs Peters Lang Scholz Möller Weiß Jung Hahn Vogel Friedrich Keller Günther Berger Winkler Roth Beck Lorenz Baumann Franke Albrecht Ludwig Winter Kraus Martin Schumacher Krämer Vogt Stein Jäger Otto Sommer Groß Seidel Heinrich Brandt Haas Schreiber Graf Dietrich Ziegler Kuhn Kühn Pohl
  Engel Horn Busch Bergmann Thomas Voigt Sauer Arnold Wolff Pfeiffer Yilmaz Kaya Demir Aydin Öztürk Nowak Kowalski Petrov Nguyen Rossi Lindner Kern Berg Ebert Reuter`);
const SURNAME_SET = new Set(SURNAMES.map((s) => s.toLowerCase()));
export const isSurname = (t: string) => SURNAME_SET.has(t);
/** Nachnamen, die für erfundene Personen nicht missverständlich sind (kein „Peter König“). */
const SAFE_SURNAMES = SURNAMES.filter((s) => !/^(König|Kaiser|Richter|Graf|Koch|Martin|Thomas|Otto|Walter|Arnold|Jung|Klein|Groß|Müller|Fischer|Weber|Schneider|Jäger|Bauer)$/.test(s) && !isFirstName(s.toLowerCase()));

export interface Pick { pick<T>(a: readonly T[]): T }
export function makeFirstName(r: Pick, g: Gender, age: number, realm: boolean, used: Set<string>): string {
  const src = g === 'male' ? M : g === 'female' ? F : null;
  const pool = src ? (realm ? src.timeless : age >= 62 ? src.old : age >= 35 ? src.mid : src.young) : NEUTRAL;
  for (let i = 0; i < 40; i++) { const n = r.pick(pool); if (!used.has(n.toLowerCase())) return n; }
  const rest = [...(src ? [...src.mid, ...src.young, ...src.other] : NEUTRAL)].filter((n) => !used.has(n.toLowerCase()));
  return rest[0] ?? r.pick(pool);
}
export const makeSurname = (r: Pick) => r.pick(SAFE_SURNAMES);

/** Großgeschriebene Wörter, die keine Namen sind. Zusammensetzungen mit diesen Endungen zählen ebenfalls nicht. */
const NOUNS = new Set(W(`macht geld intelligenz kraft stärke schwäche mut angst liebe hass wut neid gier ehrgeiz ehre ruhm glück pech leben tod arbeit beruf job schule klasse uni universität firma unternehmen betrieb konzern bande gang mafia reich königreich land dorf stadt volk welt haus wohnung familie
  eltern kinder geschwister freunde feinde leute menschen mensch person personen charakter figur figuren alter jahre jahr monat woche tag tage zeit zukunft vergangenheit problem probleme schulden vermögen gehalt lohn noten note mathe deutsch englisch sport fußball musik kunst kultur politik partei regierung staat gesetz gericht
  polizei gefängnis krankheit krebs depression depressionen sucht alkohol drogen herz kopf hand auge augen haare körper seele geist verstand iq werte wert punkte punkt prozent name namen geschlecht beziehung beziehungen ziel ziele traum träume wunsch plan idee geschichte szenario simulation ausgangslage beschreibung eigenschaften
  stimmung stress energie gesundheit fitness aussehen selbstwert selbstbewusstsein selbstvertrauen empathie mitgefühl geduld disziplin fleiß humor charme charisma ehrlichkeit vertrauen respekt ansehen ruf einfluss kontrolle gewalt krieg frieden berlin hamburg münchen köln frankfurt deutschland österreich schweiz europa amerika türkei
  montag dienstag mittwoch donnerstag freitag samstag sonntag morgen abend nacht sommer winter frühling herbst januar februar märz april mai juni juli september oktober november dezember euro dollar million millionen milliarden tausend beispiel leider eigentlich außerdem trotzdem deshalb deswegen dadurch seitdem danach dann dort hier heute
  gestern früher später manchmal oft immer nie niemals niemand jeder jede alle alles beide viele einige manche nichts etwas jemand jetzt seit weil wenn wenn aber und oder doch denn als wie was wer wo warum trotz zusammen gemeinsam insgesamt vielleicht natürlich besonders ebenfalls auch nur noch schon sehr nicht kein keine ich du er sie es wir ihr sich
  mein meine dein sein seine ihre unser der die das den dem des ein eine einen einem einer eines zu im in an am auf aus bei mit nach von vor für gegen über unter durch ohne um bis ist hat war wird kann will soll muss mag geht zwei drei vier fünf sechs hobby hobbys hund katze auto baby team abteilung büro chefetage straße
  the a an he she they it his her their my is was has had there this that when while because but and or if in on at with from for after before his power money intelligence school company people person name age job work life friend friends family mother father both everyone nobody
  rolle stand herkunft bildung ausbildung studium abitur abi schulabschluss abschluss erfolg karriere chancen chance druck schuld rache zufall handy internet youtube instagram tiktok computer spiele bücher buch film essen trinken sex religion gott kirche islam
  stufe schuljahr semester jahrgang hierarchie ordnung boden baufirma gmbh ag kg klassenfahrt pause mobbing opfer täter zeuge außenseiter verein club crew geheimnis lüge lügen wahrheit gerechtigkeit freiheit sicherheit anfang mitte ende ersten zweite erstens zweitens kurz insbesondere seitens hallo bitte danke erstelle erstell erzeuge mach simuliere simulier stell
  eigentum grundstück schloss burg thron krone armee heer wache steuern hunger armut reichtum elend mutter vater könig königin herrscher kollegen mitarbeiter schüler lehrer chef chefin boss frau mann junge mädchen interessen stärken schwächen besonderheiten ängste motivation temperament verhältnis innerlich äußerlich privat beruflich ansonsten sonst einerseits andererseits
  obwohl während sobald solange bevor nachdem falls dabei dazu darum daher damit dafür dagegen darauf davon stattdessen allerdings jedoch dennoch sogar selbst keiner keins wegen laut angeblich anscheinend offenbar plötzlich endlich meist meistens ständig täglich anders ganz eher ziemlich total extrem richtig geboren verheiratet ledig single geschieden
  bruder schwester sohn tochter oma opa onkel tante cousin cousine kind nachbar nachbarin lehrerin schülerin hallo ihn ihm ihnen ihrem ihren ihrer seinem seinen seiner meiner deine unsere welche welcher dieser diese dieses jener jene sowie sowohl weder entweder kaum wenig mehr viel weniger fast halt also naja okay ok ja nein lieber
  fakten überblick hintergrund kindheit jugend vorgeschichte teenager rentner rentnerin arbeitslosigkeit chemie physik biologie medizin jura bwl informatik psychologie geige klavier gitarre tennis basketball schach kunde kunden wein bier tiere natur reisen mode autos fleisch kaffee ruhe ärger streit spaß`).map((x) => x.toLowerCase()));
const NOUN_TAIL = /(ung|heit|keit|schaft|tion|tät|ismus|ment|nis|tum|ling|arbeit|schule|firma|klasse|macht|geld|haus|stadt|dorf|land|reich|leben|zeit|kraft|angst|gefühl|wesen|recht|werk|laden|geschäft|lehrer|lehrerin|chef|chefin|besitzer|meister|leiter|führer|händler|mann|frau|kind|freund|freundin|platz|problem|note|wert|sucht|krank|stück|zimmer|welt|spiel|spieler|spielerin|lust|mut|ing)$/;
export function isNounWord(t: string): boolean {
  if (isFirstName(t)) return false;
  return NOUNS.has(t) || (t.length > 5 && NOUN_TAIL.test(t));
}
/** Genitiv: „Maras“, „Viktors“, „Jonas'“ → Grundform oder null. */
export function genitiveBase(t: string): string | null {
  if (/'s?$/.test(t)) return t.replace(/'s?$/, '');
  return t.length > 2 && t.endsWith('s') ? t.slice(0, -1) : null;
}
