/**
 * Merkmalslexikon. Zeile: Muster => Feld Zielwert, Feld Zielwert …
 * Zielwert gilt für die schlichte Aussage („ist klug“); Verstärker, Abschwächer und Verneinung verschieben ihn.
 * Erstes Feld ist die Kernaussage, weitere sind Nebenbedeutungen mit geringerem Gewicht.
 * Felder: Trait- und Zustandsnamen, power, reputation, v.<Wert>, s.<Fähigkeit>.
 */
import { rx } from './text';

export interface Entry { re: RegExp; fx: { field: string; target: number; w: number }[]; noun: boolean }

/** Gewicht der Nebenbedeutungen gegenüber der Kernaussage. */
const SIDE_WEIGHT = 0.45;

const ADJ = `
(hoch|super|über|mega|ober|blitz|grund)?(intelligent|klug|schlau|clever|gescheit)~|klüg~|klüger|schläu~ => intelligence 75, s.academic 62
blitzgescheit~|hochintelligent~|superschlau~|messerscharf~|brillant~|genial~|geniale~ => intelligence 90, s.academic 76
hochbegabt~|genie|wunderkind|superhirn|mastermind => intelligence 94, openness 68, s.academic 80
begabt~|talentiert~|gifted|talented => intelligence 72, s.creative 62
smart~|bright|brainy => intelligence 75
weise|weiser|weisen|weises|weisheit|wise => intelligence 72, resilience 65, agreeableness 60
gerissen~|durchtrieben~|ausgefuchst~|verschlagen~|cunning|sly|hinterlistig~|hinterhältig~|heimtückisch~ => honesty 18, intelligence 66, empathy 32, s.streetwise 70
gebildet~|belesen~|educated|well-read => intelligence 68, openness 65, s.academic 72
bücherwurm|streber|streberin|nerd|nerdig~|bookworm => intelligence 72, conscientiousness 70, extraversion 34, s.academic 74
dumm~|dümmer|dümmst~|doof~|blöd~|dämlich~|strohdumm~|saudumm~|stupid|dumb => intelligence 24, s.academic 26
einfältig~|begriffsstutzig~|unterbelichtet~|beschränkt~|minderbemittelt~|dimwitted => intelligence 24
ungebildet~|uneducated|analphabet~ => s.academic 20, intelligence 38
langsam im denken|schwer von begriff|nicht die hellste|nicht der hellste|nicht gerade die hellste|nicht gerade der hellste => intelligence 28
naiv~|leichtgläubig~|gutgläubig~|naive|gullible => intelligence 42, honesty 66, s.streetwise 22
lernbehindert~|lernschwach~|lernschwäche => intelligence 24, s.academic 22
(lernt|begreift|versteht) (sehr |alles |ziemlich |echt )?(schnell|leicht)|schnelle auffassungsgabe|quick learner => intelligence 72
(lernt|begreift|versteht) (sehr |alles |ziemlich |echt |nur )?(schwer|langsam)|tut sich (sehr )?schwer|slow learner => intelligence 30
(sehr gute|super|beste|top|ausgezeichnete|hervorragende|nur) noten|einserschüler*|einser-schüler*|klassenbeste~|klassenbester|jahrgangsbeste~|musterschüler*|nur einsen|straight-a => intelligence 76, conscientiousness 74, s.academic 80
gute noten|gute~ schüler*|gut in der schule|gut in mathe*|good grades => intelligence 65, conscientiousness 62, s.academic 66
(schlechte|miese|miserable|katastrophale) noten|schlechte~ schüler*|schlecht in der schule|schwach in der schule|schulversager*|sitzengeblieben|sitzen geblieben|schlecht in mathe*|bad grades|fünfen und sechsen => intelligence 34, conscientiousness 36, s.academic 28
in der schule (eher |sehr |ziemlich |total |etwas )?(schwach|schlecht|mies)|schulisch (eher |sehr )?(schwach|schlecht) => intelligence 34, s.academic 28
in der schule (eher |sehr |ziemlich |richtig )?(gut|stark|top) => intelligence 68, s.academic 68
ist schlecht in allem|kann nichts|zu nichts zu gebrauchen|nichtsnutz* => intelligence 34, selfEsteem 30, reputation 28
durchschnittlich (intelligent|klug|begabt)~|mittelmäßige~ schüler*|normal intelligent|of average intelligence => intelligence 50
strategisch~|strateg*|vorausschauend~|weitsichtig~|strategic => intelligence 72, conscientiousness 62, impulsivity 30
logisch~|analytisch~|rational~|analytical => intelligence 70, impulsivity 34
neugierig~|wissbegierig~|wissensdurstig~|curious|interessiert sich für alles => openness 74, intelligence 60
kreativ~|einfallsreich~|fantasievoll~|phantasievoll~|ideenreich~|creative|imaginative => openness 76, s.creative 78
künstlerisch~|musikalisch~|artistic|musical => openness 72, s.creative 76
(malt|zeichnet|dichtet|musiziert|singt|tanzt|schreibt gedichte|schreibt songs|spielt (gitarre|klavier|geige)) => openness 66, s.creative 70
verträumt~|träumer|träumerin|dreamy|dreamer|tagträum* => openness 68, conscientiousness 38, s.creative 62
offen~|aufgeschlossen~|weltoffen~|tolerant~|open-minded => openness 70, agreeableness 60
unkonventionell~|exzentrisch~|verrückt~|schräg~|freigeist|eccentric|crazy => openness 74, conscientiousness 40, v.freedom 72
abenteuerlustig~|abenteurer*|adventurous|reiselustig~|weltenbummler* => openness 74, courage 68, v.freedom 72
konservativ~|traditionell~|traditionsbewusst~|altmodisch~|conservative|traditional => v.tradition 78, openness 32
engstirnig~|intolerant~|verbohrt~|spießig~|narrow-minded|rassist*|rassistisch~ => openness 22, v.tradition 68, empathy 32
(streng |tief |sehr )?(gläubig~|religiös~|fromm~)|religious|devout => v.tradition 80, v.benevolence 58
langweilig~|boring => openness 32, charisma 30
fleißig~|strebsam~|arbeitsam~|hardworking|hard-working|diligent|lernt viel|arbeitet hart => conscientiousness 76, ambition 62
diszipliniert~|selbstdiszipliniert~|disciplined|eiserne disziplin => conscientiousness 80, impulsivity 26
ordentlich~|organisiert~|strukturiert~|penibel|penible~|pedantisch~|perfektionist*|perfektionistisch~|organized|tidy|perfectionist => conscientiousness 78, neuroticism 55
gewissenhaft~|pflichtbewusst~|gründlich~|sorgfältig~|conscientious|dutiful => conscientiousness 78, honesty 64
zuverlässig~|verlässlich~|verantwortungsvoll~|verantwortungsbewusst~|reliable|responsible|dependable => conscientiousness 74, honesty 66, agreeableness 58
pünktlich~|punctual => conscientiousness 68
faul~|stinkfaul~|träge|träger|bequem~|arbeitsscheu~|lazy|faulenzer*|faulpelz|couchpotato => conscientiousness 22, ambition 28, fitness 36
unzuverlässig~|schlampig~|nachlässig~|unreliable|sloppy => conscientiousness 24
chaotisch~|unordentlich~|unorganisiert~|verpeilt~|vergesslich~|chaot|chaotin|messy|chaotic|disorganized => conscientiousness 26, openness 58
verantwortungslos~|irresponsible => conscientiousness 22, empathy 35
schwänzt|schulschwänzer* => conscientiousness 24, s.academic 32
extrovertiert~|extravertiert~|kontaktfreudig~|gesellig~|outgoing|extroverted|extravert~|sociable => extraversion 78, s.social 70, loneliness 24
redselig~|gesprächig~|quasselstrippe|plappert|talkative|quatscht viel|redet (sehr |zu )?viel => extraversion 74
laut~|loud|partygänger*|feiert gern|feiert viel|partygirl|stimmungskanone|klassenclown => extraversion 76, conscientiousness 38, impulsivity 62
lustig~|witzig~|humorvoll~|funny|humorous|komiker* => charisma 64, extraversion 64, s.social 64
introvertiert~|in sich gekehrt~|zurückgezogen~|einzelgänger*|introverted|withdrawn|loner|eigenbrötler* => extraversion 22, loneliness 52
schüchtern~|scheu~|gehemmt~|zurückhaltend~|shy|timid|traut sich nichts|traut sich nicht => extraversion 24, courage 32, selfEsteem 36, s.social 34
null bock auf schule|kein(en)? bock auf schule|keine lust auf schule => conscientiousness 24, s.academic 30, ambition 32
verschlossen~|wortkarg~|schweigsam~|still~|ruhig~|quiet|leise|redet (sehr |eher |nur )?wenig => extraversion 32, impulsivity 38
ausgeglichen~|gelassen~|entspannt~|gechillt~|calm|relaxed|in sich ruhend~ => neuroticism 26, impulsivity 32, stress 22
nett~|freundlich~|lieb|liebe|lieber|liebes|lieben kerl|sympathisch~|kind-hearted|friendly|nice|höflich~|polite => agreeableness 72, empathy 62
gütig~|gütige~|herzlich~|warmherzig~|gutherzig~|gutmütig~|großherzig~|warm-hearted|warmhearted|goodhearted|herzensgut~|gutes herz|herz aus gold|liebevoll~|loving => agreeableness 80, empathy 78, v.benevolence 76
hilfsbereit~|helpful|hilft (gern|gerne|anderen|allen|immer|jedem)|selbstlos~|aufopfernd~|altruistisch~|selfless => agreeableness 78, empathy 74, v.benevolence 82
fürsorglich~|caring|kümmert sich um (alle|andere) => empathy 78, agreeableness 72, v.benevolence 80
großzügig~|generous|freigiebig~ => agreeableness 72, v.benevolence 74, honesty 62
verständnisvoll~|einfühlsam~|empathisch~|mitfühlend~|feinfühlig~|empathetic|compassionate|sensitive to others => empathy 82, agreeableness 68, s.social 66
geduldig~|patient mit|patient with|nachsichtig~ => agreeableness 68, impulsivity 26
harmoniebedürftig~|konfliktscheu~|people pleaser|ja-sager*|jasager* => agreeableness 74, courage 30, v.safety 66
loyal~|treu~|faithful => honesty 70, agreeableness 62, v.tradition 58
vergebend~|verzeiht (schnell|leicht|alles)|forgiving => agreeableness 76, resentment 5
unfreundlich~|unhöflich~|patzig~|grob~|ruppig~|rude|mürrisch~|grumpy|griesgrämig~|zickig~ => agreeableness 26, mood 42
gemein|gemeine|gemeiner|gemeines|gemeinen|fies~|boshaft~|bösartig~|mean|nasty|hundsgemein~|ein arsch|arschloch|mistkerl|asshole|bastard => agreeableness 18, empathy 24, honesty 32
böse|böser|bösen|böses|evil|niederträchtig~|ruchlos~|wicked|teuflisch~|schurke|bösewicht => agreeableness 12, empathy 14, honesty 16, v.benevolence 14
brutal~|gewalttätig~|violent|schlägertyp*|schläger|prügelt (sich|gern|oft)|schlägt (schnell )?zu => agreeableness 14, empathy 18, honesty 30, impulsivity 72, courage 64, v.benevolence 22
grausam~|sadistisch~|sadist*|blutrünstig~|cruel|unmenschlich~|erbarmungslos~|gnadenlos~|ruthless|merciless|unbarmherzig~ => empathy 8, agreeableness 12, v.benevolence 10, honesty 28
tyrannisch~|tyrann*|despot*|despotisch~|diktatorisch~|tyrant|tyrannical => empathy 16, agreeableness 14, v.power 92, entitlement 78
skrupellos~|gewissenlos~|unscrupulous|geht über leichen|rücksichtslos~|kennt keine skrupel|ohne skrupel|ohne gewissen|kein gewissen => honesty 14, empathy 16, v.fairness 14, v.power 76
kalt|kalte|kalter|kaltherzig~|eiskalt~|gefühlskalt~|herzlos~|gefühllos~|cold-hearted|heartless|kaltblütig~|berechnend~|cold => empathy 16, agreeableness 26, impulsivity 28
psychopath*|soziopath*|psychopathisch~|sociopath => empathy 5, honesty 10, neuroticism 24, charisma 62
narziss*|narzisst*|narzisstisch~|narcissist* => entitlement 78, empathy 20, honesty 18, selfEsteem 72, agreeableness 22
egoistisch~|selbstsüchtig~|eigennützig~|egoist|egoistin|selfish|denkt nur an sich|ichbezogen~|selbstverliebt~ => agreeableness 24, empathy 28, honesty 30, v.benevolence 22
arrogant~|überheblich~|hochnäsig~|eingebildet~|hochmütig~|herablassend~|eitel|eitle|eitler|stuck-up|snob|conceited|hält sich für (etwas besseres|was besseres|den größten|die größte|den besten|die beste|unantastbar|einen gott) => entitlement 64, agreeableness 30, honesty 30, selfEsteem 68
angeberisch~|angeber|angeberin|prahlt|protzig~|protzt|großkotzig~|boastful => honesty 30, extraversion 66, entitlement 52
manipulativ~|manipuliert|intrigant~|intrigiert|manipulative|falsche schlange|spielt spielchen => honesty 14, empathy 34, s.social 70, intelligence 62
ehrlich~|aufrichtig~|anständig~|integer|integre~|rechtschaffen~|honest|sincere|gutes gewissen|lügt nie => honesty 80, v.fairness 70
bescheiden~|demütig~|bodenständig~|humble|modest|down-to-earth => honesty 74, entitlement 6, agreeableness 62
gerecht~|gerechtigkeitssinn|fair~|unparteiisch~|unbestechlich~|just ruler => v.fairness 84, honesty 74
verlogen~|unehrlich~|lügt|lügner|lügnerin|dishonest|liar|lies a lot|notorische~ lügner*|betrügerisch~|hochstapler*|falsch und|scheinheilig~|heuchler* => honesty 18, agreeableness 36
korrupt~|bestechlich~|corrupt => honesty 12, v.fairness 14, v.power 66
gierig~|geldgierig~|habgierig~|raffgierig~|greedy|nie genug kriegen => honesty 22, v.achievement 72, v.benevolence 24, ambition 72
geizig~|geizhals|sparsam~|knauserig~|stingy|frugal|knickerig~ => conscientiousness 62, v.safety 68
verschwenderisch~|wirft mit geld um sich|kaufsüchtig~|spendthrift => impulsivity 70, conscientiousness 32, v.pleasure 74
misstrauisch~|argwöhnisch~|paranoid~|suspicious|distrustful|traut niemandem|vertraut niemandem|trusts no one => neuroticism 64, agreeableness 32
streitsüchtig~|streitlustig~|provokant~|provoziert|zänkisch~|quarrelsome|legt sich mit jedem an => agreeableness 22, impulsivity 68
stur~|dickköpfig~|starrköpfig~|eigensinnig~|stubborn => agreeableness 36, resilience 62, openness 38
streng~|strict => conscientiousness 66, agreeableness 38
autoritär~|herrisch~|dominant~|bestimmerisch~|bossy|domineering|kontrollsüchtig~|kontrollfreak|controlling|duldet keinen widerspruch|will alles kontrollieren|befehlshaberisch~ => v.power 82, agreeableness 26, ambition 70, entitlement 56
machthungrig~|machtgierig~|machtbesessen~|machtgeil~|herrschsüchtig~|power-hungry|will macht|strebt nach macht|liebt (es )?(die )?machtbesitz|größenwahnsinnig~|größenwahn => v.power 92, ambition 84, honesty 26, entitlement 58
unterwürfig~|devot~|gehorsam~|fügsam~|submissive|obedient|meek|lässt alles mit sich machen|lässt sich alles gefallen|ordnet sich unter => courage 22, selfEsteem 28, agreeableness 70
ehrgeizig~|ambitioniert~|zielstrebig~|karrieregeil~|karriereorientiert~|ambitious|driven|erfolgshungrig~|will nach oben|will ganz nach oben|hat (große|viele) ziele => ambition 80, conscientiousness 64, v.achievement 80
ziellos~|antriebslos~|unmotiviert~|unambitious|unmotivated|ohne ziel|keinen plan vom leben|ohne ehrgeiz => ambition 22, conscientiousness 34, energy 42
wettbewerbsorientiert~|kompetitiv~|competitive|will immer gewinnen|schlechte~ verlierer* => ambition 74, agreeableness 38, v.achievement 76
nervös~|unruhig~|angespannt~|nervous|tense|zappelig~|hibbelig~ => neuroticism 68, stress 60
ängstlich~|furchtsam~|anxious|fearful|hat (oft |ständig |immer |vor allem )?angst(?! vor ‹)|angsthase|sorgt sich|besorgt~|bange => neuroticism 74, courage 22, selfEsteem 36
sensibel|sensible~|empfindlich~|verletzlich~|zart besaitet|dünnhäutig~|sensitive|feinsinnig~|hochsensibel|hochsensible~ => neuroticism 68, empathy 66, resilience 34
labil~|instabil~|unstable|launisch~|moody|stimmungsschwankungen|hysterisch~|dramatisch~|dramaqueen|drama queen => neuroticism 78, impulsivity 66, resilience 28
unsicher~|selbstzweifel|insecure|zweifelt an sich|minderwertigkeitskomplex*|low self-esteem|wenig selbstwertgefühl => selfEsteem 28, neuroticism 66, courage 36
selbstbewusst~|selbstsicher~|selbstbewußt~|confident|self-confident|weiß was (er|sie) will|von sich überzeugt => selfEsteem 76, courage 66, extraversion 62
verzweifelt~|hoffnungslos~|desperate|hopeless|am ende|am boden|keine hoffnung => mood 16, stress 76, resilience 34
traurig~|unglücklich~|niedergeschlagen~|bedrückt~|melancholisch~|deprimiert~|sad|unhappy|miserable|weint (oft|viel|jede nacht) => mood 24, neuroticism 62
depressiv~|depressed => mood 14, neuroticism 72, energy 26, selfEsteem 30
glücklich~|fröhlich~|lebensfroh~|happy|cheerful|zufrieden~|heiter~|gut gelaunt~|lebenslustig~|sonnenschein => mood 78, neuroticism 32, extraversion 60
optimistisch~|optimist*|positiv denkend~|optimistic|hoffnungsvoll~ => mood 68, resilience 68, neuroticism 34
pessimistisch~|pessimist*|pessimistic|zynisch~|cynical|verbittert~|bitter|bitterer|bittere => mood 30, neuroticism 62, resentment 52, agreeableness 34
gestresst~|überlastet~|überarbeitet~|überfordert~|stressed|overworked|unter (großem |viel |enormem |starkem )?(stress|druck) => stress 76, energy 32
erschöpft~|müde|müder|ausgebrannt~|kaputt~|ausgelaugt~|exhausted|tired|burned out|burnt out|schläft (kaum|schlecht) => energy 20, stress 68
energiegeladen~|energisch~|voller energie|energetic|power-frau|powerfrau => energy 82, extraversion 64
einsam~|lonely|hat keine freunde|keine freunde|niemand mag (ihn|sie)|hat niemanden|ganz allein|allein auf der welt|isoliert~|no friends => loneliness 82, extraversion 34, mood 34
viele freunde|großen freundeskreis|großer freundeskreis|many friends|überall beliebt => loneliness 14, extraversion 70, s.social 70, reputation 66
außenseiter*|outsider|misfit|ausgegrenzt~|ausgeschlossen~|outcast => loneliness 76, reputation 24, selfEsteem 32, power 20
hass auf (alle|alles|die welt|die reichen|das system)|voller (hass|groll|wut|zorn)|hasserfüllt~|nachtragend~|resentful|groll|sinnt auf rache|rachsüchtig~|vengeful|verbitterung => resentment 74, agreeableness 30, mood 32
wütend~|zornig~|angry|aufgebracht~ => resentment 54, mood 32, impulsivity 62
aggressiv~|jähzornig~|cholerisch~|choleriker*|reizbar~|aufbrausend~|hitzköpfig~|hot-tempered|aggressive|wird schnell wütend|rastet (schnell |oft |leicht )?aus|short temper|unbeherrscht~ => impulsivity 80, agreeableness 24, neuroticism 66
impulsiv~|spontan~|impulsive|unüberlegt~|hitzig~|unberechenbar~|handelt ohne nachzudenken|leichtsinnig~|waghalsig~|draufgänger*|reckless|risikofreudig~ => impulsivity 78, courage 64, conscientiousness 36
beherrscht|beherrschte~|kontrolliert~|besonnen~|bedacht~|vorsichtig~|bedächtig~|cautious|careful|überlegt genau => impulsivity 22, conscientiousness 64, v.safety 62
mutig~|tapfer~|furchtlos~|heldenhaft~|kühn~|unerschrocken~|brave|courageous|fearless|held|heldin|angstfrei~|wagemutig~|lässt sich nichts gefallen|wehrt sich|stellt sich (jedem|allen) => courage 80, selfEsteem 60, resilience 64
feige|feiger|feigling|hasenfuß|memme|weichei|coward|cowardly|wehrt sich (nie|nicht)|mutlos~ => courage 18, selfEsteem 34
stark|starke|starker|starken|kräftig~|muskulös~|strong|muscular|bärenstark~|durchtrainiert~|hünenhaft~ => fitness 76, resilience 62, power 46
sportlich~|athletisch~|trainiert~|fit|athletic|sportler|sportlerin|macht (viel )?sport|geht (viel |oft |täglich )?(ins gym|ins fitnessstudio|joggen|laufen) => fitness 76, health 74, conscientiousness 56
unsportlich~|unfit|dick|dicke|dicker|übergewichtig~|fett~|overweight|bewegt sich kaum => fitness 24, health 48
(körperlich |sehr |ganz |so |ziemlich |eher |zu )?schwach|schwache|schwacher|schwächlich~|weak|kraftlos~|gebrechlich~|hilflos~|helpless|wehrlos~ => power 16, fitness 32, courage 36, resilience 34
zäh~|belastbar~|widerstandsfähig~|resilient|unverwüstlich~|kämpfernatur|kämpfer|kämpferin|stehaufmännchen|gibt nie auf|never gives up|willensstark~|unbeugsam~|innerlich stark|tough => resilience 80, courage 66, neuroticism 34
gebrochen~|am zerbrechen|broken|traumatisiert~|traumatized => resilience 24, mood 26, neuroticism 72
charismatisch~|charismatic|mitreißend~|geborene anführerin|geborener anführer|natural leader|begnadete~ redner*|zieht alle in (seinen|ihren) bann => charisma 84, s.leadership 74, extraversion 68
charmant~|charming|charmeur|verführerisch~|schmeichler*|redegewandt~|eloquent~|wortgewandt~ => charisma 76, s.social 74
beliebt~|angesagt~|popular|everybody loves|alle mögen (ihn|sie)|angehimmelt~|cool|coole|cooler => charisma 68, reputation 72, s.social 66, loneliness 22
angesehen~|respektiert~|geachtet~|geschätzt~|well-respected|respected|ehrenwert~|hochgeschätzt~|einen guten ruf|guter ruf => reputation 78, power 50
berühmt~|prominent~|famous|weltberühmt~|promi|celebrity|superstar|star => reputation 88, power 60, charisma 68
unbeliebt~|unpopular|keiner mag|verhasst~|gehasst|hated|einen schlechten ruf|schlechter ruf|verrufen~|berüchtigt~|notorious|gefürchtet~|feared => reputation 18, charisma 38
unscheinbar~|unauffällig~|farblos~|mauerblümchen|inconspicuous|niemand beachtet => charisma 24, reputation 40, attractiveness 42
schön|schöne|schöner|schönen|schönes|schönste~|hübsch~|attraktiv~|gutaussehend~|gut aussehend~|sieht (sehr |echt |unfassbar |verdammt )?gut aus|beautiful|pretty|handsome|attractive|bildhübsch~|wunderschön~|hot|heiß => attractiveness 80, selfEsteem 58
hässlich~|unattraktiv~|ugly|entstellt~|unansehnlich~ => attractiveness 18, selfEsteem 36
mächtig~|einflussreich~|powerful|influential|allmächtig~|übermächtig~|einen großen einfluss => power 82, reputation 60
machtlos~|ohnmächtig~|powerless|rechtlos~|hat nichts zu sagen|nichts zu melden|ganz unten|unterste~|ausgeliefert~ => power 9, selfEsteem 36
untergeordnet~|einflusslos~ => power 18
absolutistisch~|uneingeschränkt~|unumschränkt~|absolute~ herrscher*|absolute ruler|alleinherrscher*|hat das sagen|bestimmt (alles|über alle|wo es langgeht)|herrscht|regiert|niemand widerspricht|alle hören auf|alle gehorchen => power 88, v.power 76, entitlement 54
korrumpiert~|abgehoben~|größenwahnsinnig~|unantastbar~|machtberauscht~|steht über dem gesetz|power-drunk => entitlement 82, v.fairness 22
freiheitsliebend~|unabhängig~|eigenständig~|autonom~|independent|free-spirited => v.freedom 82, courage 60
rebellisch~|aufmüpfig~|aufsässig~|rebell|rebellin|rebellious|widerspenstig~|gegen alle regeln|hält sich nicht an regeln|trotzig~ => v.freedom 80, agreeableness 32, courage 68, conscientiousness 36
idealistisch~|idealist*|weltverbesserer*|weltverbessererin|idealistic|aktivist* => v.fairness 82, v.benevolence 74, openness 66
ängstlich auf sicherheit|sicherheitsbedürftig~ => v.safety 82, courage 34
genusssüchtig~|genießer*|lebemann|hedonist*|hedonistisch~|genießt das leben => v.pleasure 82, conscientiousness 38
eifersüchtig~|jealous|besitzergreifend~|possessive|klammert => neuroticism 68, agreeableness 36, selfEsteem 38
neidisch~|missgünstig~|envious => agreeableness 30, resentment 44, selfEsteem 36
geschickt~|handwerklich (begabt|geschickt)|praktisch veranlagt~|skilled|handy => s.practical 74
geschäftstüchtig~|geschäftssinn|unternehmerisch~|businesslike|verhandlungsgeschick => s.business 78, ambition 66
führungsstark~|führungsqualitäten|führungstalent|leadership skills|anführer|anführerin|wortführer*|alphatier|alpha|rädelsführer* => s.leadership 76, power 62, v.power 66, extraversion 64
straßenschlau~|streetwise|street-smart|abgebrüht~|hartgesotten~|auf der straße (aufgewachsen|groß geworden) => s.streetwise 80, resilience 62
technisch begabt~|hacker|hackerin|computerfreak|programmiert => intelligence 68, s.practical 64
süchtig~|addicted|abhängig von (alkohol|drogen|heroin|kokain|tabletten)|drogenabhängig~|alkoholabhängig~|junkie|alkoholiker*|säufer|trinker|trinkerin|trinkt (zu |sehr |ziemlich |extrem )?viel|alcoholic|nimmt (viele |oft |harte |regelmäßig )?drogen|kokst|kifft (viel|täglich|ständig)|spielsüchtig~|drug addict => addiction 68, health 42, impulsivity 64, conscientiousness 34
(kifft|raucht|trinkt gern|trinkt ab und zu) => addiction 22
gesund~|kerngesund~|healthy => health 84, fitness 60
(schwer|tod|chronisch|unheilbar|sehr) ?krank~|todkrank~|sterbenskrank~|terminally ill|seriously ill => health 18, energy 28, mood 34
krank|kranke|kranker|kränklich~|sick|ill|sickly => health 36, energy 40
erfolgreich~|successful|hat alles erreicht => ambition 66, reputation 68, conscientiousness 62, v.achievement 70
gescheitert~|erfolglos~|loser|versager|versagerin|failure|verlierertyp => selfEsteem 28, reputation 32, ambition 40
verwöhnt~|spoiled|verzogen~|bekommt immer alles => entitlement 54, conscientiousness 34, resilience 34
kindisch~|unreif~|immature|childish => conscientiousness 32, impulsivity 66
reif|reife|reifer|erwachsen für|mature|vernünftig~ => conscientiousness 66, impulsivity 32
gefährlich~|dangerous|bedrohlich~|einschüchternd~ => power 62, agreeableness 24, s.streetwise 64
kriminell~|criminal|straffällig~|dealt|verkauft drogen|klaut|stiehlt => honesty 22, s.streetwise 74, v.fairness 26
geplagt von schuldgefühlen|schuldgefühle => neuroticism 66, mood 32, empathy 62
entschlossen~|determined|durchsetzungsstark~|durchsetzungsfähig~|assertive|setzt sich durch => courage 70, ambition 70, s.leadership 64
anpassungsfähig~|anpasser*|opportunist*|opportunistisch~|mitläufer* => honesty 34, agreeableness 56, courage 32
ungeliebt~|vernachlässigt~|neglected|unloved => loneliness 70, selfEsteem 30
oberflächlich~|superficial => openness 34, empathy 38
fordernd~|anspruchsvoll~|demanding => agreeableness 36, v.achievement 66
verwirrt~|dement|demenz => intelligence 30, health 40
unzufrieden~|frustriert~|frustrated => mood 30, resentment 44
verspielt~|playful => openness 62, impulsivity 60
ernst|ernste|ernster|ernsthaft~|serious => extraversion 36, conscientiousness 62
zynisch => agreeableness 34
hat (es )?(im leben )?(nie |nicht )leicht|schwere kindheit|harte kindheit|schlimme kindheit|rough childhood|im heim aufgewachsen|heimkind|schwere zeiten => resilience 58, neuroticism 62, s.streetwise 60, resentment 34
behütet~|wohlbehütet~ => s.streetwise 26, neuroticism 42, v.safety 60
`;

/** Hauptwörter, die erst durch viel/wenig/kein oder ein Eigenschaftswort Bedeutung erhalten. */
const NOUN = `
machtbesitz|machtfülle|einfluss|influence => power 74
intelligenz|grips|verstand|hirn|intellekt|intelligence|brains => intelligence 70
empathie|mitgefühl|einfühlungsvermögen|mitleid|empathy|compassion => empathy 74, agreeableness 62
mut|courage|rückgrat|schneid => courage 74
ehrgeiz|ambition|ambitionen|ambitions => ambition 74, v.achievement 70
charisma|ausstrahlung|charme|charm => charisma 74
selbstbewusstsein|selbstwertgefühl|selbstwert|selbstvertrauen|self-esteem|confidence|self-confidence => selfEsteem 70, courage 58
disziplin|selbstdisziplin|fleiß|discipline|arbeitsmoral => conscientiousness 74
geduld|patience => impulsivity 28, agreeableness 62
selbstbeherrschung|selbstkontrolle|impulskontrolle|self-control => impulsivity 24
stress|druck|pressure => stress 70
energie|energy => energy 72
fantasie|phantasie|kreativität|creativity|imagination => openness 72, s.creative 72
ansehen|prestige => reputation 72
humor => charisma 62, s.social 60
ehre|anstand|moral|gewissen|skrupel|integrity => honesty 72, v.fairness 68
ehrlichkeit|honesty => honesty 74
bildung|education => s.academic 68
durchhaltevermögen|ausdauer|resilienz|willenskraft|willpower => resilience 74
respekt vor regeln => v.tradition 66, conscientiousness 62
verantwortung => conscientiousness 62, stress 52, power 54
temperament => impulsivity 68, extraversion 64
führungserfahrung => s.leadership 70
lust auf schule|bock auf schule|lust auf arbeit => conscientiousness 62, ambition 58
`;

function parse(table: string, noun: boolean): Entry[] {
  return table.trim().split('\n').map((line) => {
    const [pat, fx] = line.split(' => ');
    return {
      re: rx(pat.trim(), 'g'), noun,
      fx: fx.split(',').map((f, i) => { const [field, v] = f.trim().split(' '); return { field, target: Number(v), w: i === 0 ? 1 : SIDE_WEIGHT }; }),
    };
  });
}
export const LEXICON: Entry[] = [...parse(ADJ, false), ...parse(NOUN, true)];

/** Verstärker und Abschwächer: Faktor auf den Abstand vom Durchschnitt. */
export const BOOST: [RegExp, number][] = ([
  ['unfassbar*|unglaublich*|extrem*|unendlich*|absolut*|maximal*|grenzenlos*|unermesslich*|wahnsinnig*|insane|insanely|incredibly|extremely|enorm*|gigantisch*|übermenschlich*|über alle maßen|uneingeschränkt*|immens*|überragend*|unvorstellbar*|abartig*|brutal', 1.75],
  ['sehr|total|mega|super|richtig|äußerst|verdammt|besonders|zutiefst|hoch|höchst|überaus|ungemein|stark|very|really|so|voll|krass*|echt|riesig*|massiv*|unheimlich|völlig|schrecklich|furchtbar|ausgesprochen|zu|too|überdurchschnittlich*|ganz schön|durch und durch', 1.4],
  ['ziemlich|recht|quite|pretty|durchaus|relativ|fairly', 1.1],
  ['etwas|ein bisschen|bisschen|leicht|ein wenig|eher|manchmal|gelegentlich|slightly|somewhat|a bit|a little|ab und zu|teilweise|halbwegs|einigermaßen|mäßig|im grunde', 0.55],
] as [string, number][]).map(([p, f]) => [rx(p), f]);
export const NEGATION = rx('nicht|nie|niemals|kein*|weder|not|never|no|isn\'t|keineswegs|alles andere als|null|ohne|without|gar nicht|isnt|doesn\'t|kaum|hardly');
export const SOFT_NEGATION = rx('nicht (gerade |so |unbedingt |immer |ganz |allzu |sonderlich |besonders |wirklich |sehr )|nicht (besonders|sonderlich|gerade)|not (very|really|particularly|that)|kein* (besonders|sehr|wirklich)|kaum|hardly|weniger|wenig');
/** Mengen vor Hauptwörtern. */
export const MUCH = rx('viel|große~|hohe~|hoch|viele|lots of|a lot of|much|great|starke~|enorme~|ordentlich|jede menge|high|strong|riesige~|volle~|unmengen|unfassbar*|extrem*|absolute~|grenzenlose~|gute~');
export const LITTLE = rx('wenig|weniger|kaum|geringe~|gering|niedrige~|niedrig|schlechte~|schwache~|mangelnde~|fehlende~|zu wenig|little|low|lack of|mangel an|lacks|hardly any|minimal~|nicht viel|nicht so viel|nicht genug|nicht besonders viel');
export const NONE = rx('kein*|null|ohne|no|without|keinerlei|zero|überhaupt kein*|fehlt|verloren');
export const MIDDLE = rx('durchschnittlich*|normale~|mittlere~|mittelmäßig*|average|normal');
