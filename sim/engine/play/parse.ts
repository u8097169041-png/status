/** Eingabe der gesteuerten Person zerlegen: Rede oder Handlung, Absicht der Rede, Art der Handlung. */
export interface Seg { kind: 'say' | 'act'; text: string }

const MARKED = /\*([^*]+)\*|„([^“”"]+)[“”"]|"([^"]+)"|«([^»]+)»|»([^«]+)«/g;
const SAY_PREFIX = /^(?:ich\s+(?:sage|sag|frage|frag|rufe|ruf|flüstere|antworte|erkläre)(?:\s+[^:,]{1,30})?\s*:|(?:sage|sag|frage|frag)\s*:|sagen\s*:)\s*/i;
const ACT_PREFIX = /^(?:tun|tat|handlung)\s*:\s*/i;

/** Tätigkeitsstämme am Anfang (nach „ich“) oder als Infinitiv am Ende. */
const VERB = '(umarm|drück|küss|schlag|ohrfeig|tret|trete|prügl|verprügel|box|töt|bring|erschie|ermord|vernicht|auslösch|lösch|eliminier|geh|lauf|renn|fahr|flieg|verlass|verschwind|hau ab|helf|hilf|unterstütz|rette|gebe|geb|schenk|überweis|leihe|kündig|lern|studier|lese|les|üb|arbeit|trainier|jogg|schick|entsend|lass|befehl|befehle|angreif|greif|überfall|attackier|herrsch|erlass|ordne|verbiete|übernehm|übernimm|unterwerf|zaubr|zauber|heil|benutz|nutz|setz|stehl|klau|bestehl|schlaf|leg|ruh|trink|bewerb|spar|koch|spiel|mal|sing|tanz|weine|wein|lächl|wink|nick|schweig|ignorier|dreh|setze|stell|schau|seh|blick|nehm|nimm|hol|ruf|schreib|melde|zeig|besuch|treff|kauf|verkauf|investier|tröst|bedroh|droh|kontrollier|beschütz|schütz|flieh|fliehe|verrat|tätschel|streich|halte|halt|reich|werf|zerstör|öffne|schließ|rauch|meditier|bete|packe|pack)';
const FIRST = new RegExp(`^ich\\s+(?:\\w+\\s+){0,2}?${VERB}\\w*`, 'i');
const BARE = new RegExp(`^${VERB}\\w*(?:e|t)\\b`, 'i');
const INFINITIVE = /(?:\b|^)(\w*(?:en|ln|rn))[.!]?$/i;
const PHYSICAL = /\b(umarme|küsse|ohrfeige|schlage|trete|lächle|winke|nicke|drücke)\b/i;
const NOT_ACT = /\b(ich\s+(bin|habe|hab|war|will|möchte|kann|muss|darf|soll|würde|werde|finde|glaube|denke|meine|weiß|liebe|hasse|mag|hoffe|schwöre|verspreche|brauche)|gehe davon aus|als\s+\w+$)\b/i;
const YOU = /\b(du|dich|dir|dein\w*|ihr|euch|euer\w*|sie bitte)\b/i;

/** „Ich versuche, …“ und ähnliche Vorhaben sind immer Handlungen. */
const TRY = /^ich\s+(versuch|probier|überred|schleich|versteck|sabotier|hack|schalte|durchsuch|such|belausch|knack|öffne|kletter|reparier|plane|organisier|senke|erhöhe|verdoppel|halbier|streiche|kürze|verbiete|verteil|baue|finanzier|versorg|überwach|zensier|erlaube|führe|halte|spreche|wende|löse|verhafte)/i;
function isAct(s: string): boolean {
  if (/\?\s*$/.test(s) || NOT_ACT.test(s)) return false;
  if (TRY.test(s)) return true;
  if (YOU.test(s)) return /^ich\s/i.test(s) && PHYSICAL.test(s) && !/\b(gleich|sonst|werde|wenn)\b/i.test(s);
  if (FIRST.test(s)) return true;
  if (/!\s*$/.test(s) || /\b(mir|mich)\b/i.test(s)) return false;
  if (BARE.test(s)) return true;
  const inf = INFINITIVE.exec(s);
  return !!inf && s.split(/\s+/).length <= 7 && new RegExp(`^(?:\\w*?)${VERB}`, 'i').test(inf[1]!);
}

export function parseInput(input: string): Seg[] {
  const text = input.replace(/\s+/g, ' ').trim().slice(0, 600);
  if (!text) return [];
  const segs: Seg[] = [];
  let rest = text;
  let marked = false;
  let quoted = false;
  rest = rest.replace(MARKED, (_m, act: string | undefined, ...q: (string | undefined)[]) => {
    marked = true;
    const s = (act ?? q.slice(0, 4).find(Boolean) ?? '').trim();
    if (!act) quoted = true;
    if (s) segs.push({ kind: act ? 'act' : 'say', text: s });
    return '\u0000';
  });
  if (marked) {
    // Was außerhalb der Zeichen steht: neben wörtlicher Rede Handlung, neben *Handlung* Rede (außer es liest sich als Handlung)
    const order: Seg[] = [];
    let i = 0;
    for (const [k, part] of rest.split('\u0000').entries()) {
      const s = part.replace(SAY_PREFIX, '').replace(/^[\s,:;–-]+|[\s,:;–-]+$/g, '');
      const isLead = /^(ich\s+)?(sag|sage|frag|frage|rufe?|flüstere|antworte)\b(\s+\w+){0,2}$/i.test(s);
      if (s && !isLead && /\p{L}/u.test(s)) order.push({ kind: quoted || isAct(s) ? 'act' : 'say', text: s });
      if (k < segs.length) order.push(segs[i++]!);
    }
    return order;
  }
  if (ACT_PREFIX.test(rest)) return [{ kind: 'act', text: rest.replace(ACT_PREFIX, '') }];
  if (SAY_PREFIX.test(rest)) {
    const lead = SAY_PREFIX.exec(rest)![0];
    const to = /^ich\s+\w+\s+([^:,]{1,30})\s*:/i.exec(lead)?.[1];
    const said = rest.slice(lead.length);
    return [{ kind: 'say', text: to ? `${to.replace(/^zu\s+/i, '')}, ${said}` : said }];
  }
  return [{ kind: isAct(rest) ? 'act' : 'say', text: rest }];
}

export type Intent =
  | 'greet' | 'bye' | 'howAreYou' | 'opinion' | 'work' | 'plans' | 'loveQ' | 'trustQ' | 'fearQ' | 'angryQ' | 'likeQ' | 'age' | 'doing' | 'question'
  | 'plea' | 'praise' | 'thanks' | 'insult' | 'threat' | 'apology' | 'request' | 'command' | 'flirt' | 'love' | 'confession' | 'claim' | 'offer' | 'comfort' | 'news' | 'statement' | 'goodnews' | 'badnews' | 'where';

const INTENTS: [Intent, RegExp][] = [
  ['threat', /(bring\w* (dich|euch) um|(töte|kill\w*) (dich|euch)|mach\w* (dich|euch) fertig|(wirst|werdet) (du|ihr )?\s*(es |das )?(noch )?bereuen|sonst (passiert|knallt|setzt)|pass bloß auf|wehe\b|ich (warne|vernichte|zerstöre) (dich|euch)|du bist (so gut wie )?tot|(schlag\w*) (dich|euch)|dich (gleich )?(schlagen|fertigmachen))/i],
  ['insult', /\b(idiot\w*|dumm\w*|blöd\w*|arsch\w*|versager\w*|hässlich|nutzlos|erbärmlich|widerlich|feigling|lügner\w*|halt('s| die) (maul|klappe|mund)|ich hasse (dich|euch)|du nervst|peinlich|du (bist|warst) (so |echt |voll |total )?(gemein|fies|doof|unfair|nervig|mies|kalt|egoistisch|falsch zu mir)|schwachkopf|depp|trottel|miststück|(du bist|ihr seid) (ein |eine )?(schlecht\w*|nichts|niemand))\b/i],
  ['plea', /(du machst mir (so |echt |wirklich |große )?angst|\bhör\w* (bitte |endlich |sofort )?(auf|damit auf)\b|lass\w* (mich|uns|ihn|sie|das) (bitte |endlich )?(in ruhe|los|gehen|sein)|tu\w* (mir|uns|ihm|ihr) (bitte )?nichts|bitte nicht|verschone? (mich|uns)|das geht (zu weit|so nicht))/i],
  ['apology', /\b(entschuldig\w*|es tut mir (so |wirklich |echt )?leid|tut mir leid|sorry|verzeih\w*|das war (falsch|dumm|gemein) von mir|mein fehler)\b/i],
  ['love', /\b(ich brauche (dich|euch)|ich liebe (dich|euch)|ich hab(e)? (dich|euch) (so |sehr )?lieb|du bist mir (sehr )?wichtig|ich vermisse (dich|euch))\b/i],
  ['flirt', /(du siehst (heute |echt |wirklich )?(gut|toll|schön|umwerfend|hübsch) aus|\bdu bist (so )?(schön|hübsch|süß)\b|willst du mit mir (ausgehen|essen gehen|gehen)|gehst du mit mir aus|schöne augen|ich (habe mich|bin) (in dich )?verliebt|heirate mich|willst du mich heiraten|\bdate\b)/i],
  ['confession', /(ich (muss|will) dir (etwas |was )?(gestehen|beichten)|ich gestehe|ich (habe|hab) dich (belogen|angelogen|betrogen|hintergangen|bestohlen)|ich war's|das war ich\b|ich habe einen fehler gemacht)/i],
  ['comfort', /\b(alles wird gut|ich bin (für dich )?da|mach dir keine sorgen|das wird schon|kopf hoch|du schaffst das|nicht weinen)\b/i],
  ['loveQ', /\b(liebst du mich|bist du (noch )?in mich verliebt)\b/i],
  ['trustQ', /\b(vertraust du mir|glaubst du mir)\b/i],
  ['fearQ', /\b((hast|habt) (du|ihr) (etwa )?angst|fürchtest du)\b/i],
  ['angryQ', /\b(bist du (mir |auf mich )?(noch )?(böse|sauer|wütend)|was hast du gegen mich|ist alles okay zwischen uns)\b/i],
  ['likeQ', /\b(magst du mich|bin ich dir egal|sind wir (noch )?freunde|was hältst du von mir)\b/i],
  ['where', /\bwo (ist|steckt|bleibt)\b/i],
  ['opinion', /\b((was (hältst|denkst) du (von|über)|wie findest du|magst du|was ist mit|wie (ist|läuft es mit)))\b/i],
  ['howAreYou', /\b(wie geht(’|'| )?s|wie geht es|wie fühlst du|alles (gut|okay|klar|in ordnung)\s*(bei dir)?\s*\?|was ist los|geht es dir)\b/i],
  ['plans', /\b(was hast du (denn )?(noch )?vor|was planst du|deine? (pläne|ziele?)|was willst du (eigentlich|vom leben|machen|tun|werden)|was wünschst du)\b/i],
  ['work', /\b(arbeit|job|beruf|schule|noten?|studium|ausbildung|chef|lehrer\w*)\b[^.!]*\?/i],
  ['doing', /\b(was (machst|tust) du|was treibst du|wo warst du|was gibt('s| es) neues)\b/i],
  ['age', /\bwie alt bist du\b/i],
  ['thanks', /\b(danke\w*|vielen dank)\b/i],
  ['praise', /(\b(super|toll|großartig|klasse|spitze|wunderbar|beeindruckend|genial|mutig|klug|stark) (gemacht|von dir|bist du)|\bgut gemacht|du bist (so |echt |wirklich )?(toll|klug|stark|gut|großartig|klasse|wunderbar|die beste|der beste|mutig)|ich bin stolz auf (dich|euch)|respekt\b|das hast du (gut|toll|super))/i],
  ['offer', /(\b(soll ich|kann ich dir|ich kann dir|ich helfe dir|ich (gebe|schenke|lade|biete|zahle|bezahle) (dir|euch)|möchtest du|willst du (etwas|was|ein\w*)|brauchst du))/i],
  ['request', /\b(kannst du|könntest du|würdest du|hilf mir|hilfst du|bitte\b|darf ich|hast du (kurz )?zeit|kommst du( mit)?|leihst du|erklär mir|verrat mir|sag mir)\b/i],
  ['command', /\bauf die knie|^(?:[\p{L}]+, )?(geh|komm|mach|gib|bring|hol|tu|sei|hör|verschwinde|raus|lass|setz|steh|knie|gehorche|schweig|sprich|erzähl|arbeite|lern|räum|warte|halt)\b[^?]*!?$|\b(du (wirst|musst|sollst) (jetzt|sofort|ab)|ich befehle|das ist ein befehl)\b/iu],
  ['greet', /^(hallo|hi|hey|guten (morgen|tag|abend)|moin|servus|grüß \w+|na)\b/i],
  ['bye', /\b(tschüss|tschau|ciao|auf wiedersehen|bis (bald|später|dann|morgen)|mach's gut|gute nacht|ich muss (jetzt )?los)\b/i],
  ['claim', /\b(glaub(e)? mir|ich schwöre|ehrlich|ich verspreche|versprochen|ich (habe|hab) (damit )?nichts|das war ich nicht|vertrau mir)\b/i],
  ['news', /\b(ich (habe|hab|bin|werde|kriege|bekomme|gehe|ziehe|muss)\b)/i],
];
const BAD_NEWS = /(?<!\p{L})(ich|mein\p{L}*) [^.!]*(?<!\p{L})(fünf|sechs|durchgefallen|verloren|gekündigt|entlassen|krank|gestorben|kaputt|verkackt|versaut|traurig|einsam|nicht geschafft|angst)(?!\p{L})/iu;
const GOOD_NEWS = /(?<!\p{L})(ich|mein\p{L}*) [^.!]*(?<!\p{L})(eine eins|eine zwei|bestanden|gewonnen|befördert|geschafft|zusage|glücklich|stelle bekommen|job bekommen)(?!\p{L})/iu;
export function intentOf(text: string): Intent {
  const hit = INTENTS.find(([, re]) => re.test(text))?.[0];
  if (hit === 'greet' && /\?/.test(text) && text.length > 25) return 'question';
  if (!/\?/.test(text) && (!hit || hit === 'news')) {
    if (BAD_NEWS.test(text)) return 'badnews';
    if (GOOD_NEWS.test(text)) return 'goodnews';
  }
  if (hit && !(hit === 'news' && /\?/.test(text))) return hit;
  return /\?\s*$/.test(text) ? 'question' : 'statement';
}

export type DeedKey =
  | 'hug' | 'kiss' | 'gesture' | 'comfort' | 'hit' | 'kill' | 'attack' | 'threaten' | 'forces' | 'powers' | 'rule' | 'leave' | 'approach'
  | 'help' | 'money' | 'gift' | 'quit' | 'apply' | 'learn' | 'work' | 'train' | 'rest' | 'drink' | 'doctor' | 'therapy' | 'create' | 'steal'
  | 'sabotage' | 'protect' | 'control' | 'flee' | 'report' | 'revolt' | 'ignore' | 'cry' | 'apologize' | 'volunteer' | 'vacation' | 'gamble' | 'breakup' | 'other';

const DEEDS: [DeedKey, RegExp][] = [
  ['sabotage', /(?<!\p{L})(sabotier\p{L}*|hacke?n?|deaktivier\p{L}*|abschalt\p{L}*|abzuschalten|ausschalt\p{L}*|auszuschalten|lahmleg\p{L}*|lahmzulegen|entmacht\p{L}*|entzieh\p{L}* [^.]*(macht|kräfte)|(schalte?|lege?|stelle?) [^.]*(?<!\p{L})(ab|aus|lahm))(?!\p{L})/iu],
  ['powers', /\b(zaub\w+|magie|magisch\w*|kräfte|superkr\w+|telekinese|teleport\w*|gedanken (lese|lesen|kontroll\w*)|lasse? (\w+ ){0,3}(schweben|explodieren|verschwinden|brennen)|fliege (hoch|davon|los|über)|fliegen und)\b/i],
  ['forces', /\b((schick\w*|entsend\w*|befehl\w*|lass\w*|kommandier\w*|aktivier\w*|setz\w*)\b[^.]*\b(roboter\w*|truppen|armee|soldaten|drohnen|garde|leute|männer|wachen|maschinen|anhänger|polizei)|(roboter|truppen|armee|drohnen)[^.]*\b(angreifen|losschlagen|marschieren|einsetzen|schicken))/i],
  ['kill', /\b(töte\w*|bring\w* [^.]*\bum\b|umbringen|erschieß\w*|erschiesse?|ermord\w*|vernicht\w*|auslösch\w*|lösche? [^.]*\baus\b|eliminier\w*)\b/i],
  ['attack', /\b(angreif\w*|greife? [^.]*\ban\b|überfall\w*|attackier\w*|zerstör\w*|erober\w*|bombardier\w*)\b/i],
  ['rule', /\b(herrsch\w*|regier\w*|erlass\w*|ordne [^.]*\ban\b|anordnen|verbiete\w*|verbieten|macht (über\w+|an mich reißen)|übern(ehme|imm) [^.]*(macht|herrschaft|kontrolle|welt|land|stadt)|unterwerf\w*|zum herrscher|gesetz)\b/i],
  ['breakup', /\b(trenne mich|mache? schluss|schluss machen|verlasse? dich)\b/i],
  ['kiss', /\b(küss\w*)\b/i],
  ['hug', /\b(umarm\w*|in den arm|drücke? [^.]*an mich|halte? [^.]*(hand|fest))\b/i],
  ['comfort', /\b(tröst\w*)\b/i],
  ['threaten', /\b((be)?droh\w*|einschüchter\w*|baue mich [^.]*auf|balle? [^.]*faust)\b/i],
  ['hit', /\b(schlage?(?! [^.]*\bvor\b)|schlägt|schlagen|ohrfeig\w*|trete?|tritt|boxe?n?|verprügel\w*|prügl\w*|schubs\w*|stoße? [^.]*(weg|um))\b/i],
  ['quit', /\b(kündig\w*)\b/i],
  ['apply', /\b(bewerb\w*|bewirb\w*)\b/i],
  ['steal', /\b(stehl\w*|klau\w*|bestehl\w*)\b/i],
  ['money', /\b((gebe?|schenk\w*|überweis\w*|leih\w*|stecke?)\b[^.]*(geld|€|euro|schein)|geld (geben|leihen|überweisen))\b/i],
  ['gift', /\b(schenk\w*|geschenk|blumen)\b/i],
  ['help', /\b(helf\w*|hilf\w*|helfen|unterstütz\w*|rette\w*)\b/i],
  ['protect', /\b(beschütz\w*|schütze?\w*|stelle mich (schützend|vor))\b/i],
  ['control', /\b(kontrollier\w*|überwach\w*)\b/i],
  ['flee', /\b(flieh\w*|fliehe\w*|flüchte\w*|abhauen und nie)\b/i],
  ['report', /\b(zeige? [^.]*\ban\b|anzeigen|zur polizei|melde [^.]*(polizei|amt))\b/i],
  ['revolt', /\b(rebellier\w*|aufstand|widerstand|revolution|protestier\w*)\b/i],
  ['apologize', /\b(entschuldig\w*)\b/i],
  ['volunteer', /\b(ehrenamt\w*|spende\w*|freiwillig)\b/i],
  ['doctor', /\b(arzt|ärztin|krankenhaus|untersuchen lassen)\b/i],
  ['therapy', /\b(therap\w*)\b/i],
  ['vacation', /\b(urlaub|verreise\w*)\b/i],
  ['gamble', /\b(casino|wette\w*|glücksspiel|lotto|zocke\w*)\b/i],
  ['drink', /\b(trinke?\w* [^.]*(alkohol|bier|wein|schnaps)|betrink\w*|besauf\w*|saufe?\w*)\b/i],
  ['learn', /\b(lern\w*|studier\w*|lese?n?|liest|übe|üben|büffel\w*|hausaufgaben)\b/i],
  ['train', /\b(trainier\w*|sport|jogg\w*|fitness|laufen|schwimm\w*|kraftraum)\b/i],
  ['work', /\b(arbeit\w*|schufte\w*|überstunden|zur (arbeit|schicht))\b/i],
  ['create', /\b(male|malen|schreibe? (ein\w*|an)|komponier\w*|bastl\w*|baue? ein\w*|singe?n?|musizier\w*)\b/i],
  ['rest', /\b(schlaf\w*|ausruh\w*|ruhe? mich|lege? mich|entspann\w*|meditier\w*)\b/i],
  ['cry', /\b(weine?n?|heule?n?)\b/i],
  ['ignore', /\b(ignorier\w*|schweig\w*|drehe? mich (weg|ab)|sage? nichts)\b/i],
  ['leave', /\b((gehe?n?|geht|laufe?n?|renne?n?|fahre?n?) (\w+ )?(weg|raus|fort|davon|los|heim|nach hause)|verlass\w*|verschwind\w*|hau\w* ab)\b/i],
  ['approach', /\b((gehe?n?|geht|laufe?n?|fahre?n?) (\w+ )?(zu|zur|zum)|besuch\w*|treffe?n?)\b/i],
  ['gesture', /\b(lächl\w*|lache?n?|wink\w*|nick\w*|zwinker\w*|seufz\w*|schau\w*|seh\w*|blick\w*|setze? mich|stehe? auf|zucke?)\b/i],
];
export function deedOf(text: string): DeedKey {
  if (/\b(nicht|nie|keine?n?)\b/i.test(text) && !/nichts/i.test(text)) return 'other';
  return DEEDS.find(([, re]) => re.test(text))?.[0] ?? 'other';
}

/** Ziel einer Massenhandlung: Anzahl Menschen, oder null, wenn einzelne Personen gemeint sind. */
export function massOf(text: string, population: number): number | null {
  const s = text.toLowerCase();
  const m = /(\d[\d.,]*)\s*(milliarden|mrd|millionen|mio|tausend)?\s*(menschen|leute|soldaten|zivilisten|einwohner)/.exec(s);
  if (m) {
    const n = Number(m[1]!.replace(/\./g, '').replace(',', '.'));
    const f = m[2]?.startsWith('m') ? (/mrd|milliard/.test(m[2]) ? 1e9 : 1e6) : m[2] ? 1000 : 1;
    const v = n * f;
    return v >= 20 ? Math.min(v, population) : null;
  }
  if (/hälfte der (menschheit|welt)|halbe (menschheit|welt)/.test(s)) return population / 2;
  if (/(menschheit|alle menschen|jeden menschen|die ganze welt|weltbevölkerung|die welt\b)/.test(s)) return population;
  if (/(millionen)/.test(s)) return Math.min(5e6, population);
  if (/\b(das (ganze )?land|die nation|den staat)\b/.test(s)) return Math.min(8e7, population);
  if (/\b(die (ganze )?stadt)\b/.test(s)) return Math.min(2e5, population);
  if (/\b(das (ganze )?dorf|die menge|die masse|tausende)\b/.test(s)) return Math.min(2000, population);
  return null;
}

const BANNED = /suizid|selbstmord|selbsttötung|selbstverletz|ritze mich|(mich|sich) (selbst )?(umbring|töte|erschie|erhäng)\w*|bringe? mich (selbst )?um|vergewaltig|\bsex\w*|nackt|ausziehen und|intim\w*/i;
export const isBanned = (s: string) => BANNED.test(s);
