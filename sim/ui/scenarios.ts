/** Fertige Ausgangslagen. Der Text läuft durch dieselbe Erkennung wie eigener Text. */
export interface Scenario { id: string; name: string; teaser: string; people: string; text: string }
export const SCENARIOS: Scenario[] = [
  {
    id: 'klasse', name: 'Die 10b', teaser: 'Ein Mobber, ein Außenseiter und eine Lehrerin, die zu lange wegsieht.', people: '5 Menschen',
    text: `Viktor Brandt ist 16, Schüler, sehr beliebt und der Anführer der Klasse. Er ist selbstbewusst, impulsiv und gemein zu Schwächeren. Er hat viel Macht in der Klasse. Intelligenz 50.
Jonas Weber ist 15, Schüler, ein schüchterner und einsamer Außenseiter. Er ist sehr intelligent, fleißig und hat kaum Selbstwertgefühl. Viktor mobbt Jonas. Jonas hat Angst vor Viktor.
Mara Yilmaz ist 16, Schülerin, mutig, gerecht und einfühlsam. Mara ist mit Jonas befreundet. Sie kann Viktor nicht leiden.
Lena Hoffmann ist 16, Schülerin, ehrgeizig, hübsch und unsicher. Lena ist mit Viktor befreundet und die beste Freundin von Mara.
Frau Petra Seidel ist 52, Lehrerin von Viktor und Jonas. Sie ist erschöpft, konfliktscheu, aber im Grunde fürsorglich.`,
  },
  {
    id: 'firma', name: 'Nordlicht GmbH', teaser: 'Ein Chef will alles kontrollieren. Seine Leute überlegen, wie sie damit leben.', people: '5 Menschen',
    text: `Richard Kern ist 54, Geschäftsführer der Firma Nordlicht GmbH, machthungrig, charismatisch, reich und skrupellos. Er hat sehr viel Macht und duldet keinen Widerspruch.
Selin Aydin ist 34, Ingenieurin, hochintelligent, ehrlich und ehrgeizig. Richard ist der Chef von Selin. Sie misstraut ihm.
Thomas Berg ist 47, Buchhalter, ängstlich, gewissenhaft und verschuldet. Richard ist der Chef von Thomas. Thomas hat Angst vor Richard. Er weiß von gefälschten Zahlen.
Nina Wolff ist 29, Assistentin, charmant, manipulativ und ehrgeizig. Richard ist der Chef von Nina. Nina ist die Rivalin von Selin.
Emil Krause ist 41, Betriebsrat, mutig, gerecht und stur. Emil ist ein Kollege von Selin und mit Thomas befreundet. Er kann Richard nicht leiden.`,
  },
  {
    id: 'familie', name: 'Familie Lindner', teaser: 'Alle spüren, dass etwas nicht stimmt. Nur einer weiß, was.', people: '5 Menschen',
    text: `Martin Lindner ist 46, Ingenieur, verschlossen, pflichtbewusst und hat ein Geheimnis: Er hat heimlich hohe Schulden. Er steht unter großem Stress.
Claudia Lindner ist 44, Krankenschwester, warmherzig, misstrauisch und überarbeitet. Claudia ist mit Martin verheiratet.
Sophie Lindner ist 17, Schülerin, klug, neugierig und rebellisch. Sie ist die Tochter von Martin und Claudia.
Ben Lindner ist 12, Schüler, verträumt, kreativ und sensibel. Er ist der Sohn von Martin und Claudia und der Bruder von Sophie.
Ingrid Lindner ist 73, Rentnerin, streng, traditionell und vermögend. Ingrid ist die Mutter von Martin. Sie mag Claudia nicht.`,
  },
  {
    id: 'reich', name: 'Das Reich Averon', teaser: 'Ein König ohne Grenzen, ein Berater mit Plänen, ein Volk mit wenig Geduld.', people: '5 Menschen',
    text: `König Aldric ist 49 und absolutistischer Herrscher des Königreichs Averon. Er hat unfassbar viel Macht, niemand kontrolliert ihn. Er ist stolz, misstrauisch, grausam und sehr reich.
Königin Isolde ist 41, klug, geduldig und einfühlsam. Isolde ist mit Aldric verheiratet. Sie fürchtet ihren Mann.
Kasimir ist 45, Berater des Königs, hochintelligent, manipulativ und machthungrig. Aldric ist der Herrscher von Kasimir. Kasimir will den König stürzen.
Elsbeth ist 28, Bäuerin, arm, mutig, gerecht und voller Groll. Sie hat kaum Macht. Aldric ist der Herrscher von Elsbeth. Sie hasst den König.
Ruben ist 33, Hauptmann der Wache, loyal, ehrlich und diszipliniert. Aldric ist der Herrscher von Ruben. Ruben ist der Bruder von Elsbeth.`,
  },
  {
    id: 'wg', name: 'WG am Kanal', teaser: 'Vier Freunde, eine Küche, sehr verschiedene Pläne.', people: '4 Menschen',
    text: `Mila Sommer ist 23, Studentin, offen, chaotisch und herzlich. Sie will Künstlerin werden und hat wenig Geld.
Deniz Kaya ist 25, Koch, lustig, impulsiv und großzügig. Deniz ist der beste Freund von Mila. Er ist heimlich in Mila verliebt.
Paul Richter ist 24, Student, ehrgeizig, ordentlich und etwas arrogant. Er kommt aus einer reichen Familie. Paul ist mit Deniz befreundet.
Hanna Vogt ist 26, Krankenschwester, verantwortungsvoll, ruhig und oft erschöpft. Hanna ist mit Mila befreundet. Paul geht ihr auf die Nerven.`,
  },
];
export const EXAMPLE_TEXT = 'Mara ist 16, sehr mutig, aber in der Schule eher schwach. Ihr Vater Viktor ist 45, Chef einer Baufirma, reich und herrisch. Mara hat Angst vor ihm.';
