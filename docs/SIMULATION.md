# Parallelleben – Simulationskern

Der Nutzer beschreibt Menschen in freiem Text, legt Beziehungen fest und lässt sie eigenständig leben. Niemand wird gesteuert:
Jede Person entscheidet jede Woche selbst, aus Persönlichkeit, Lage, Bedürfnissen, Erinnerungen und Beziehungen.
Der Nutzer kann jederzeit eingreifen. Die Simulation läuft beliebig lange.

## Leitidee
Text → Werte → Lage → Entscheidung → Folge → veränderte Lage. Jede Entscheidung ist begründbar („Warum?“).

## Psychologisches Modell (verbindlich)
- **Intelligenz** 50 = Durchschnitt (IQ = 100 + (x−50)·0,9). Noten folgen aus Intelligenz (≈55 %), Gewissenhaftigkeit (≈25 %),
  Förderung zu Hause, Stress, Motivation, Zufall. Intelligenz 50 bei mittlerem Fleiß → Note etwa 3,0–3,3; 85 → 1,3–2,0; 20 → 4,3–5,2.
  Intelligenz verbessert auch Planungshorizont und Strategiewahl: Kluge Schwache suchen Bündnisse, Bildung und Beweise; weniger Kluge fliehen, resignieren oder schlagen zu.
- **Macht enthemmt:** Hohe Macht senkt Empathie im Verhalten, steigert Risikofreude und `entitlement`. Wie stark, hängt ab von Ehrlichkeit, Verträglichkeit,
  Gerechtigkeits-/Fürsorgewerten und äußerer Kontrolle (`Org.oversight`, Gegenmacht, Presse, Gericht). Die MEISTEN Mächtigen nutzen Macht irgendwie aus,
  graduell von Bevorzugung über Kontrolle bis Ausbeutung; ehrliche, empathische Mächtige nutzen sie zum Schutz anderer und brauchen lange, bis sie korrumpieren – manche nie.
  Missbrauch erzeugt Furcht, Groll, Widerstand, Bündnisse, Enthüllung, Sturz – oder stabile Unterdrückung, wenn die Kontrolle fehlt.
- **Ohnmacht sucht Auswege:** Unterwerfung, Anpassung, Schmeicheln, Bündnis, Bildung/Aufstieg, Flucht, heimlicher Widerstand, offene Rebellion, Hilfe holen, Resignation.
  Auswahl nach Intelligenz, Mut, Selbstwert, Groll, Unterstützung, Verträglichkeit, Chancen. Dauerhafte Aussichtslosigkeit führt zu erlernter Hilflosigkeit.
- **Gefühle** sind Bewertungen von Ereignissen, kehren zum persönlichen Grundniveau zurück (hedonische Anpassung), schwere Verluste brauchen 1–2 Jahre.
- **Beziehungen** sind gerichtet und asymmetrisch. Gegenseitigkeit, Ähnlichkeit, Nähe, Verletzung, Verzeihen, Eifersucht, Gerüchte.
- **Gewohnheiten und Werte** driften langsam durch Erfahrung. Persönlichkeit bleibt weitgehend stabil.
- **Realismus vor Drama:** Die meisten Wochen sind Alltag. Wendepunkte sind selten und haben Ursachen. Raten orientieren sich an Deutschland
  (Lebenserwartung ~79/83, Scheidungsrate ~35–40 % der Ehen, Arbeitslosigkeit ~6 %, Kinder ~1,4 je Frau, Erstheirat Anfang 30, Studium ~50 % eines Jahrgangs).
  Nicht-moderne Szenarien (König, Diktator) laufen über Org.kind 'realm' und niedrige oversight.

## Machtzahl und Welt
- `power` (0..100) ist soziale Macht im Umfeld. `might` ist die **Machtzahl**: gegen wie viele Durchschnittsmenschen könnte sich diese Person mit allem, was ihr gehorcht, durchsetzen?
  Ein Durchschnittserwachsener = 1, Kind < 1, Kampfsportler 2–4, Polizeichefin Hunderte, Präsident einer Großmacht Hunderte Millionen, Roboterarmee je nach Größe,
  gottgleiche Wesen über der Weltbevölkerung, unbegrenzt = UNLIMITED_MIGHT. Immer gegen die aktuelle Weltbevölkerung eingeordnet.
- `globe` simuliert die ganze Menschheit statistisch (Regionen, Geburten, Tode, Kriege, Pandemien, Technik, Klima). UN-nahe Basis: 2025 ≈ 8,2 Mrd., 2050 ≈ 9,6 Mrd., Höhepunkt ≈ 10,3 Mrd. um 2084; abweichend je nach Ereignissen.
- Übernatürliches ist erlaubt, wenn der Nutzer es beschreibt (`powers`); von selbst entsteht es nicht.

## Selbst spielen
- Jede Person kann jederzeit übernommen und wieder freigegeben werden. Gesteuerte Personen entscheiden nicht selbst, altern und erleben aber weiter.
- Antworten sind KURZ: je reagierende Person höchstens ein Satz Reaktion ('act') und ein Satz Rede ('say'). Keine Romane. Rede kräftig, Beschreibung gedämpft.

## Grenzen
Keine sexuellen Inhalte. Keine romantische/attraktive Kante zwischen Minderjährigen und Erwachsenen (Alter < 18 mit ≥ 18); Jugendliche nur harmlose Schwärmerei/Beziehung untereinander.
Gewalt und Missbrauch nur sachlich benannt. Suizid und Selbstverletzung werden nicht simuliert. Fiktive Personen.

## Regeln für den Code
- Vertrag: `sim/engine/types.ts`, `core.ts`, `actions.ts`, `sim.ts`, `setup.ts`, `interventions.ts` (nur die Koordination ändert sie; Wünsche melden).
- Reines TypeScript ohne neue Abhängigkeiten. Engine ohne DOM, `Date`, `Math.random` – nur `c.rng`. Gleicher Seed = gleicher Verlauf.
- Leistung: 30 Personen × 52 Wochen < 400 ms. Keine quadratischen Suchen über `events`.
- Zahlen in benannten Konstanten am Dateianfang, mit kurzem Kommentar. Dateien < 500 Zeilen. Texte abwechslungsreich (Varianten), grammatisch richtig, du-frei, dritte Person Präsens.
- Jede Datei `*.ts` gehört genau einem Modul. Fremde Module nur über deren `index.ts` benutzen.
- Flags-Präfixe: `mind.`, `life.`, `social.`, `iv.`.

## Zuständigkeiten zwischen Modulen
- `mind`: Bedürfnisse, Gefühle, Machtpsychologie, Ziele, Gewohnheiten, Traitdrift, Entscheidung (Softmax), Machtableitung; Handlungen: Bewältigung, Macht ausüben (bevorzugen, kontrollieren, ausbeuten, schützen), Auswege Schwacher (Bündnis, Beschwerde, Flucht, Rebellion, Unterwerfung), Selbstreflexion.
- `life`: Schule/Studium/Ausbildung, Beruf, Geld, Konjunktur, Gesundheit, Altern, Tod, Schwangerschaft/Geburt, Gefängnis; Handlungen: lernen, schwänzen, arbeiten, kündigen, bewerben, gründen, sparen, Sport, Arzt/Therapie, Straftaten ohne Opferperson.
- `social`: Beziehungen, Freundschaft, Liebe, Ehe, Trennung, Familie, Konflikt, Mobbing, Gerüchte, Neue von außen; Handlungen: reden, helfen, streiten, bloßstellen, lästern, sich verlieben, heiraten, versöhnen, rächen.

## Volk in Gruppen (`sim/engine/folk`)

Die ganze Menschheit steckt in Gebieten (10 Weltregionen, dazu beherrschte Länder und eroberte Gebiete) zu je fünf
Gruppen mit eigener Zustimmung, Angst, Stimmung und Wut. Herrschende legen Steuern, Versorgung, Kontrolle und
Propaganda fest; daraus folgen Proteste, Aufstände und Wahlen. Gerechnet wird alle vier Wochen.

Nebenfiguren (nicht aus dem eigenen Text, weder herrschend noch deren Partner) entscheiden nur jede zweite Woche.

## Länder und Weltgeschehen (`sim/engine/nations`)

Rund 30 große Länder mit Regierung, Lager, Zustimmung, Stabilität und Wirtschaft. Alle vier Wochen: Diplomatie,
Kriege, Wahlen, Umstürze und mehrstufige Geschichten. Eigener Zufallsstrom, damit sich die Personen dadurch nicht
anders entscheiden. Die KI-Weltregie (`sim/ai/director.ts`) läuft nur auf Knopfdruck; ihre Antwort wird geprüft und
begrenzt, bevor sie wirkt.
