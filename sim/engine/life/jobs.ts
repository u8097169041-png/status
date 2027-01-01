/**
 * Berufsdatenbank. Gehälter: netto €/Monat in heutiger Kaufkraft, Vollzeit mit einigen Jahren Erfahrung.
 * power/prestige 0..100. cog 0..1 = wie stark Intelligenz die Leistung bestimmt.
 */
import { isOld } from '../core';
import type { EducationLevel, Person, Skill, World } from '../types';
import { eduRank, flag, gw, qualifies } from './util';

export interface JobDef {
  key: string; m: string; f: string; d: string; field: string; level: number; edu: EducationLevel; net: number; prestige: number; power: number; cog: number;
  skills: Skill[]; alias: string[];
  /** Studienfach (Schlüssel aus STUDIES), das zwingend nötig ist */
  study: string[];
  /** nicht über normale Bewerbung/Beförderung erreichbar */
  special: boolean;
  /** kaum kündbar (öffentlicher Dienst) */
  secure: boolean;
  /** typischerweise selbstständig */
  own: boolean;
  hours: number;
}
type Opt = Partial<Pick<JobDef, 'study' | 'special' | 'secure' | 'own' | 'hours'>>;
const E: Record<string, EducationLevel> = { n: 'none', l: 'lower', m: 'middle', v: 'vocational', u: 'upper', b: 'bachelor', M: 'master', D: 'doctorate' };
const S: Record<string, Skill> = { a: 'academic', s: 'social', p: 'practical', c: 'creative', l: 'leadership', b: 'business', w: 'streetwise' };
/** Felder: Titel m | f ('+' = mit -in), Feld, Level, Bildung, Netto, Prestige, Macht, Kognition, Fertigkeiten, Suchwörter */
const J = (key: string, m: string, f: string, field: string, level: number, edu: string, net: number, prestige: number, power: number, cog: number, sk: string, alias = '', o: Opt = {}): JobDef => {
  const ff = f === '+' ? `${m}in` : f;
  return {
    key, m, f: ff, d: m === ff ? m : f === '+' ? `${m}:in` : `${m}/${ff}`, field, level, edu: E[edu]!, net, prestige, power, cog, skills: [...sk].map((x) => S[x]!),
    alias: alias ? alias.split(',') : [], study: [], special: false, secure: false, own: false, hours: 39, ...o,
  };
};
const SP = { special: true };
export const JOBS: readonly JobDef[] = [
  // ungelernt / angelernt
  J('cleaner', 'Reinigungskraft', 'Reinigungskraft', 'service', 0, 'n', 1350, 18, 2, 0.1, 'p', 'putzfrau,putzmann,putzkraft,reinigung,gebäudereiniger'),
  J('warehouse', 'Lagerarbeiter', '+', 'transport', 0, 'n', 1650, 22, 3, 0.15, 'p', 'lager,lagerist,packer,fabrikarbeiter,arbeiter,hilfsarbeiter,fließband'),
  J('courier', 'Paketzusteller', '+', 'transport', 0, 'n', 1600, 22, 2, 0.1, 'pw', 'paketbote,paketbotin,postbote,postbotin,briefträger,kurier,lieferant,lieferfahrer,fahrradkurier,zeitungsausträger'),
  J('kitchenhand', 'Küchenhilfe', 'Küchenhilfe', 'gastro', 0, 'n', 1300, 17, 1, 0.1, 'p', 'spülkraft,tellerwäscher,aushilfe,imbiss'),
  J('cashier', 'Kassierer', '+', 'trade', 0, 'n', 1450, 24, 2, 0.15, 's', 'kasse,supermarkt'),
  J('guard', 'Sicherheitskraft', 'Sicherheitskraft', 'security', 0, 'n', 1700, 27, 10, 0.2, 'wp', 'türsteher,wachmann,wachfrau,security,bodyguard,leibwächter,personenschützer'),
  J('taxi', 'Taxifahrer', '+', 'transport', 0, 'n', 1500, 25, 2, 0.15, 'ws', 'taxi,chauffeur,fahrer', { hours: 45 }),
  J('callcenter', 'Callcenter-Agent', '+', 'office', 0, 'l', 1550, 24, 2, 0.25, 's', 'callcenter,call center,telefonist'),
  J('farmhand', 'Erntehelfer', '+', 'agri', 0, 'n', 1350, 20, 1, 0.05, 'p', 'knecht,magd,stallbursche,tagelöhner'),
  // Ausbildung: Handwerk, Bau, Technik
  J('carpenter', 'Tischler', '+', 'craft', 2, 'v', 2050, 45, 6, 0.3, 'pc', 'schreiner,zimmermann,zimmerin,zimmerer,holz'),
  J('electrician', 'Elektroniker', '+', 'craft', 2, 'v', 2250, 46, 6, 0.45, 'p', 'elektriker'),
  J('plumber', 'Anlagenmechaniker', '+', 'craft', 2, 'v', 2200, 43, 6, 0.35, 'p', 'klempner,installateur,heizungsbauer,heizung'),
  J('mechanic', 'Kfz-Mechatroniker', '+', 'craft', 2, 'v', 2050, 42, 5, 0.35, 'p', 'automechaniker,mechaniker,kfz,mechatroniker,schlosser,schrauber'),
  J('painter', 'Maler', '+', 'construction', 2, 'v', 1950, 36, 4, 0.2, 'p', 'lackierer,anstreicher'),
  J('mason', 'Maurer', '+', 'construction', 2, 'v', 2150, 37, 5, 0.25, 'p', 'bauarbeiter,dachdecker,fliesenleger,bau'),
  J('foreman', 'Polier', '+', 'construction', 3, 'v', 2900, 50, 20, 0.45, 'pl', 'vorarbeiter,bauleiter', { hours: 43 }),
  J('master', 'Handwerksmeister', '+', 'craft', 3, 'v', 2950, 56, 20, 0.45, 'pbl', 'meister,werkstattleiter'),
  J('industrial', 'Industriemechaniker', '+', 'tech', 2, 'v', 2400, 44, 5, 0.4, 'p', 'maschinenführer,anlagenführer,dreher,facharbeiter'),
  J('hairdresser', 'Friseur', '+', 'service', 1, 'v', 1500, 32, 4, 0.2, 'cs', 'friseuse,barbier,kosmetiker'),
  J('florist', 'Florist', '+', 'trade', 1, 'v', 1500, 33, 3, 0.2, 'cp', 'blumen'),
  J('gardener', 'Gärtner', '+', 'agri', 1, 'v', 1750, 35, 3, 0.2, 'p', 'landschaftsgärtner'),
  J('farmer', 'Landwirt', '+', 'agri', 2, 'v', 2300, 45, 14, 0.35, 'pb', 'bauer,bäuerin,winzer,hof', { own: true, hours: 55 }),
  J('baker', 'Bäcker', '+', 'gastro', 1, 'v', 1750, 40, 3, 0.2, 'pc', 'konditor,metzger,fleischer'),
  // Gastro, Handel, Verkehr, Büro
  J('waiter', 'Restaurantfachkraft', 'Restaurantfachkraft', 'gastro', 1, 'l', 1600, 28, 3, 0.2, 's', 'kellner,bedienung,barkeeper,barista,servicekraft'),
  J('cook', 'Koch', 'Köchin', 'gastro', 2, 'v', 1900, 40, 5, 0.25, 'pc', 'sternekoch,sterneköchin'),
  J('chef', 'Küchenchef', '+', 'gastro', 3, 'v', 2700, 52, 24, 0.35, 'plc', 'chefkoch', { hours: 48 }),
  J('innkeeper', 'Gastwirt', '+', 'gastro', 3, 'l', 2500, 45, 20, 0.35, 'bs', 'wirt,wirtin,restaurantbesitzer,cafébesitzer,barbesitzer,gastronom', { own: true, hours: 52 }),
  J('sales', 'Verkäufer', '+', 'trade', 1, 'v', 1650, 32, 4, 0.25, 's', 'einzelhandelskaufmann,einzelhandelskauffrau,einzelhandel,verkauf'),
  J('storemanager', 'Filialleiter', '+', 'trade', 3, 'v', 2700, 46, 26, 0.4, 'lbs', 'marktleiter,ladenbesitzer'),
  J('agentsales', 'Vertriebler', '+', 'trade', 2, 'v', 2800, 40, 10, 0.4, 'sb', 'vertrieb,vertreter,außendienst,autoverkäufer,versicherungsvertreter'),
  J('realtor', 'Immobilienmakler', '+', 'finance', 2, 'v', 3000, 36, 14, 0.35, 'bs', 'makler', { own: true }),
  J('trucker', 'Berufskraftfahrer', '+', 'transport', 1, 'l', 2050, 32, 3, 0.2, 'p', 'lkw,busfahrer,lokführer,straßenbahnfahrer', { hours: 46 }),
  J('flightattendant', 'Flugbegleiter', '+', 'transport', 1, 'm', 2050, 45, 4, 0.3, 's', 'stewardess,steward'),
  J('pilot', 'Pilot', '+', 'transport', 3, 'u', 5200, 78, 18, 0.7, 'ap', 'kapitän', { special: true }),
  J('clerk', 'Kaufmann für Büromanagement', 'Kauffrau für Büromanagement', 'office', 1, 'v', 2050, 40, 5, 0.4, 'ba', 'sekretär,assistent,bürokraft,bürokauffrau,bürokaufmann,büroangestellter,büroangestellte,büro,angestellte,angestellter,sachbearbeiter,empfang'),
  J('logistics', 'Logistikkaufmann', 'Logistikkauffrau', 'transport', 2, 'v', 2250, 40, 7, 0.4, 'b', 'speditionskaufmann,speditionskauffrau,disponent'),
  J('hr', 'Personalreferent', '+', 'office', 2, 'b', 2800, 52, 22, 0.55, 'sb', 'personaler,recruiter,hr'),
  J('marketing', 'Marketingmanager', '+', 'office', 2, 'b', 2850, 52, 14, 0.55, 'cb', 'marketing,werbung,pr'),
  J('projectlead', 'Projektleiter', '+', 'office', 3, 'v', 3500, 58, 32, 0.6, 'lb', 'projektmanager,teamleiter,gruppenleiter,referatsleiter', { hours: 43 }),
  J('manager', 'Abteilungsleiter', '+', 'office', 4, 'b', 4700, 68, 48, 0.65, 'lb', 'manager,bereichsleiter,chef,chefin,boss,führungskraft,vorgesetzte,vorgesetzter', { hours: 46 }),
  J('ceo', 'Geschäftsführer', '+', 'office', 5, 'b', 7800, 78, 66, 0.7, 'lb', 'ceo,direktor,vorstand,firmenchef,vorstandsvorsitzender,vorstandsvorsitzende,konzernchef', { hours: 54 }),
  J('founder', 'Unternehmer', '+', 'business', 4, 'n', 4200, 66, 45, 0.55, 'bl', 'gründer,selbstständig,selbständig,firmeninhaber,geschäftsmann,geschäftsfrau,startup,start-up,inhaber', { own: true, special: true, hours: 52 }),
  J('tycoon', 'Großunternehmer', '+', 'business', 5, 'n', 45000, 84, 84, 0.65, 'bl', 'milliardär,oligarch,tycoon,konzernbesitzer,magnat,millionär,medienmogul', { own: true, special: true, hours: 55 }),
  J('freelancer', 'Freiberufler', '+', 'business', 2, 'n', 2500, 45, 8, 0.5, 'cb', 'freelancer,berater,coach', { own: true, special: true }),
  // Finanzen, Recht
  J('banker', 'Bankkaufmann', 'Bankkauffrau', 'finance', 2, 'v', 2600, 50, 14, 0.5, 'bs', 'bankangestellter,bankangestellte,bankberater,bank'),
  J('accountant', 'Buchhalter', '+', 'finance', 2, 'v', 2500, 46, 8, 0.5, 'ba', 'buchhaltung'),
  J('taxadvisor', 'Steuerberater', '+', 'finance', 3, 'b', 4300, 66, 24, 0.7, 'ba', 'wirtschaftsprüfer', { hours: 45 }),
  J('investmentbanker', 'Investmentbanker', '+', 'finance', 4, 'b', 7000, 62, 46, 0.75, 'ba', 'börsenmakler,trader,hedgefonds,broker,finanzchef', { hours: 62 }),
  J('paralegal', 'Rechtsanwaltsfachangestellter', 'Rechtsanwaltsfachangestellte', 'law', 1, 'v', 1900, 40, 5, 0.4, 'a', 'notarfachangestellte,justizfachangestellte'),
  J('lawyer', 'Rechtsanwalt', 'Rechtsanwältin', 'law', 3, 'M', 4000, 74, 38, 0.75, 'as', 'anwalt,anwältin,jurist,strafverteidiger,notar', { study: ['law'], hours: 48 }),
  J('judge', 'Richter', '+', 'law', 4, 'M', 4600, 84, 62, 0.8, 'a', 'staatsanwalt,staatsanwältin', { study: ['law'], secure: true }),
  // Gesundheit, Soziales, Bildung
  J('caregiver', 'Pflegehelfer', '+', 'health', 0, 'n', 1700, 38, 3, 0.2, 'sp', 'altenpflegehelfer'),
  J('nurse', 'Pflegefachmann', 'Pflegefachfrau', 'health', 2, 'v', 2500, 62, 8, 0.45, 'sp', 'krankenschwester,krankenpfleger,pfleger,altenpfleger,pflegekraft,pflegefachkraft,hebamme', { hours: 40 }),
  J('wardlead', 'Stationsleitung', 'Stationsleitung', 'health', 3, 'v', 3000, 66, 28, 0.5, 'sl', 'pflegedienstleitung', { hours: 42 }),
  J('mfa', 'Medizinischer Fachangestellter', 'Medizinische Fachangestellte', 'health', 1, 'v', 1850, 45, 3, 0.35, 's', 'arzthelfer,sprechstundenhilfe,zahnarzthelferin'),
  J('physio', 'Physiotherapeut', '+', 'health', 2, 'v', 2150, 54, 5, 0.4, 'sp', 'ergotherapeut,logopäde,logopädin,masseur'),
  J('paramedic', 'Notfallsanitäter', '+', 'health', 2, 'v', 2500, 68, 10, 0.45, 'p', 'sanitäter,rettungssanitäter,rettungsdienst'),
  J('doctor', 'Arzt', 'Ärztin', 'health', 3, 'M', 4800, 90, 36, 0.8, 'asp', 'chirurg,kinderarzt,kinderärztin,hausarzt,hausärztin,mediziner,zahnarzt,zahnärztin,psychiater,tierarzt,tierärztin', { study: ['medicine'], hours: 50 }),
  J('chiefdoctor', 'Chefarzt', 'Chefärztin', 'health', 5, 'M', 9500, 93, 62, 0.8, 'asl', 'klinikleiter,klinikdirektor', { study: ['medicine'], hours: 55 }),
  J('psychotherapist', 'Psychotherapeut', '+', 'health', 3, 'M', 3700, 76, 20, 0.7, 'sa', 'psychologe,psychologin,therapeut', { study: ['psychology'] }),
  J('pharmacist', 'Apotheker', '+', 'health', 3, 'M', 3400, 76, 14, 0.7, 'ab', 'apotheke', { study: ['science', 'medicine'] }),
  J('educator', 'Erzieher', '+', 'education', 2, 'v', 2300, 56, 8, 0.35, 'sc', 'kindergärtner,kita,kindergarten,tagesmutter', { secure: true }),
  J('teacher', 'Lehrer', '+', 'education', 3, 'M', 3500, 72, 30, 0.65, 'as', 'grundschullehrer,mathelehrer,sportlehrer,lehrkraft,pädagoge,pädagogin,gymnasiallehrer', { study: ['teaching'], secure: true, hours: 42 }),
  J('principal', 'Schulleiter', '+', 'education', 4, 'M', 4500, 76, 50, 0.65, 'ls', 'rektor,schuldirektor,direktor der schule,konrektor', { study: ['teaching'], secure: true, hours: 46 }),
  J('socialworker', 'Sozialarbeiter', '+', 'social', 2, 'b', 2550, 56, 16, 0.5, 'sw', 'sozialpädagoge,sozialpädagogin,streetworker,jugendamt', { study: ['social', 'teaching', 'psychology'] }),
  J('sociallead', 'Einrichtungsleitung', 'Einrichtungsleitung', 'social', 4, 'b', 3600, 62, 36, 0.55, 'ls', 'heimleiter,heimleitung'),
  J('priest', 'Pfarrer', '+', 'religion', 3, 'M', 3500, 66, 32, 0.6, 'sa', 'priester,pastor,imam,rabbi,mönch,nonne', { study: ['humanities'], secure: true }),
  J('bishop', 'Bischof', 'Bischöfin', 'religion', 5, 'M', 7000, 80, 62, 0.65, 'las', 'kardinal,papst,erzbischof', SP),
  J('cultleader', 'Sektenführer', '+', 'religion', 5, 'n', 6000, 20, 68, 0.4, 'sl', 'sekte,guru', SP),
  // Technik, IT, Wissenschaft
  J('itadmin', 'Fachinformatiker', '+', 'it', 2, 'v', 2700, 54, 12, 0.6, 'ap', 'systemadministrator,it-techniker,admin,informatiker,it'),
  J('developer', 'Softwareentwickler', '+', 'it', 3, 'b', 3700, 66, 14, 0.75, 'a', 'programmierer,entwickler,hacker,data scientist,gamedesigner,spieleentwickler'),
  J('itlead', 'IT-Leiter', '+', 'it', 4, 'b', 5200, 68, 40, 0.7, 'al', 'cto', { hours: 45 }),
  J('draftsman', 'Technischer Zeichner', 'Technische Zeichnerin', 'tech', 1, 'v', 2200, 46, 4, 0.5, 'pc', 'produktdesigner'),
  J('engineer', 'Ingenieur', '+', 'tech', 3, 'b', 3900, 74, 18, 0.75, 'ap', 'maschinenbauer,bauingenieur,techniker', { study: ['engineering', 'it', 'science', 'architecture'] }),
  J('techlead', 'Entwicklungsleiter', '+', 'tech', 4, 'b', 5400, 74, 42, 0.75, 'al', 'produktionsleiter,werksleiter', { study: ['engineering', 'it', 'science'], hours: 46 }),
  J('architect', 'Architekt', '+', 'construction', 3, 'b', 3100, 74, 16, 0.65, 'ca', '', { study: ['architecture'], hours: 45 }),
  J('labtech', 'Laborant', '+', 'science', 2, 'v', 2350, 48, 4, 0.5, 'ap', 'labor,chemikant'),
  J('scientist', 'Wissenschaftler', '+', 'science', 3, 'M', 3200, 80, 14, 0.85, 'a', 'forscher,physiker,chemiker,biologe,biologin,mathematiker,historiker,archäologe,archäologin,astronaut'),
  J('professor', 'Professor', '+', 'science', 5, 'D', 5400, 90, 46, 0.85, 'asl', 'dozent,hochschullehrer', { secure: true, hours: 48 }),
  // Sicherheit, Staat
  J('police', 'Polizist', '+', 'security', 2, 'm', 2750, 64, 34, 0.45, 'pws', 'polizei,zollbeamter,zollbeamtin,bundespolizist', { secure: true, hours: 41 }),
  J('inspector', 'Kriminalkommissar', '+', 'security', 3, 'b', 3300, 70, 44, 0.6, 'wa', 'kommissar,detektiv,ermittler,agent,geheimagent,spion', { secure: true, hours: 44 }),
  J('policechief', 'Polizeipräsident', '+', 'security', 5, 'b', 6200, 78, 68, 0.65, 'lw', 'polizeichef,geheimdienstchef', { secure: true }),
  J('firefighter', 'Feuerwehrmann', 'Feuerwehrfrau', 'security', 2, 'v', 2700, 82, 14, 0.35, 'p', 'feuerwehr', { secure: true, hours: 48 }),
  J('soldier', 'Soldat', '+', 'security', 1, 'l', 2350, 46, 18, 0.3, 'pw', 'bundeswehr,söldner,ritter,krieger', { secure: true, hours: 41 }),
  J('officer', 'Offizier', '+', 'security', 4, 'u', 3700, 66, 50, 0.55, 'lp', 'hauptmann,oberst,kommandant,kommandeur', { secure: true, hours: 44 }),
  J('general', 'General', '+', 'security', 5, 'u', 7200, 78, 78, 0.65, 'l', 'feldherr,admiral', SP),
  J('jailer', 'Justizvollzugsbeamter', 'Justizvollzugsbeamtin', 'security', 1, 'm', 2450, 42, 28, 0.3, 'w', 'gefängniswärter,wärter', { secure: true }),
  J('civilservant', 'Verwaltungsangestellter', 'Verwaltungsangestellte', 'administration', 2, 'v', 2450, 50, 18, 0.45, 'a', 'beamter,beamtin,verwaltung,finanzbeamter,finanzbeamtin,behörde,rathaus,standesbeamter', { secure: true }),
  J('officehead', 'Amtsleiter', '+', 'administration', 4, 'b', 4300, 62, 48, 0.6, 'la', 'behördenleiter', { secure: true }),
  // Medien, Kunst, Sport
  J('journalist', 'Journalist', '+', 'media', 2, 'b', 2700, 54, 34, 0.65, 'ca', 'redakteur,reporter,blogger'),
  J('editorinchief', 'Chefredakteur', '+', 'media', 4, 'b', 5200, 68, 62, 0.7, 'lc', 'intendant'),
  J('mediadesigner', 'Mediengestalter', '+', 'media', 1, 'v', 2050, 46, 4, 0.4, 'c', 'grafiker,designer,fotograf,kameramann,tontechniker'),
  J('influencer', 'Influencer', '+', 'media', 3, 'n', 3200, 42, 36, 0.35, 'csb', 'youtuber,streamer,tiktoker,content creator,model', { own: true, special: true }),
  J('tvhost', 'Moderator', '+', 'media', 4, 'n', 5500, 60, 44, 0.45, 'sc', 'fernsehmoderator,showmaster', SP),
  J('musician', 'Musiker', '+', 'art', 2, 'n', 1700, 52, 8, 0.35, 'c', 'sänger,rapper,dj,pianist,geiger,komponist', { own: true, special: true }),
  J('artist', 'Künstler', '+', 'art', 2, 'n', 1500, 52, 7, 0.35, 'c', 'kunstmaler,bildhauer,tänzer,tätowierer,clown,zauberer', { own: true, special: true }),
  J('writer', 'Schriftsteller', '+', 'art', 2, 'n', 1600, 62, 16, 0.6, 'ca', 'autor,autorin,dichter,drehbuchautor', { own: true, special: true }),
  J('actor', 'Schauspieler', '+', 'art', 2, 'n', 2000, 56, 10, 0.35, 'cs', 'komiker,comedian', { own: true, special: true }),
  J('star', 'Star', 'Star', 'art', 5, 'n', 30000, 78, 56, 0.35, 'cs', 'popstar,rockstar,filmstar,berühmtheit,promi,superstar,hollywood', { own: true, special: true }),
  J('athlete', 'Profisportler', '+', 'sport', 3, 'n', 5500, 70, 24, 0.2, 'p', 'fußballer,fußballprofi,boxer,sportler,leistungssportler,tennisspieler,kampfsportler', SP),
  J('trainer', 'Trainer', '+', 'sport', 1, 'l', 1900, 46, 10, 0.3, 'sp', 'fitnesstrainer,fußballtrainer,tanzlehrer,yogalehrer,fahrlehrer'),
  // Politik
  J('councillor', 'Stadtrat', 'Stadträtin', 'politics', 2, 'n', 2600, 54, 38, 0.5, 'sl', 'gemeinderat,lokalpolitiker,kommunalpolitiker,ratsmitglied', SP),
  J('head', 'Regierungschef', '+', 'politics', 5, 'n', 25000, 82, 85, 0.5, 'ls', 'bundeskanzler,bundeskanzlerin,kanzler,kanzlerin,premierminister,premierministerin,staatschef,staatschefin,staatspräsident,staatspräsidentin,präsident,präsidentin', { special: true, hours: 60 }),
  J('mayor', 'Bürgermeister', '+', 'politics', 3, 'n', 4900, 68, 58, 0.55, 'ls', 'oberbürgermeister,landrat,landrätin', { special: true, hours: 52 }),
  J('mp', 'Abgeordneter', 'Abgeordnete', 'politics', 4, 'n', 6800, 62, 64, 0.6, 'ls', 'politiker,bundestagsabgeordneter,bundestagsabgeordnete,senator,parteichef,parteivorsitzende,parteivorsitzender', { special: true, hours: 56 }),
  J('minister', 'Minister', '+', 'politics', 5, 'n', 10500, 66, 78, 0.65, 'ls', 'ministerpräsident,staatssekretär', { special: true, hours: 62 }),
  J('chancellor', 'Bundeskanzler', '+', 'politics', 5, 'n', 15000, 74, 91, 0.7, 'ls', 'kanzler,präsident,staatschef,regierungschef,premierminister', { special: true, hours: 68 }),
  J('lobbyist', 'Lobbyist', '+', 'politics', 3, 'b', 4800, 34, 46, 0.6, 'sb', 'lobby', SP),
  // Herrschaft
  J('king', 'König', '+', 'rule', 5, 'n', 40000, 88, 95, 0.4, 'l', 'weltherrscher,weltherrscherin,monarch,kaiser,sultan,zar,zarin,pharao,emir,herrscher,thron,alleinherrscher', SP),
  J('dictator', 'Diktator', '+', 'rule', 5, 'n', 60000, 45, 98, 0.45, 'lw', 'tyrann,despot,machthaber,führer,autokrat', SP),
  J('noble', 'Fürst', '+', 'rule', 4, 'n', 15000, 72, 72, 0.35, 'l', 'herzog,graf,gräfin,baron,prinz,prinzessin,adliger,adlige,lord,lady,statthalter,häuptling', SP),
  // Eigene Machtmittel: wer über Armeen, Maschinen oder Kräfte verfügt, sucht keine Anstellung
  J('overlord', 'Machthaber', '+', 'independent', 3, 'n', 60000, 45, 90, 0.4, 'lw', 'warlord', SP),
  J('benefactor', 'Wohltäter', '+', 'independent', 3, 'n', 20000, 85, 75, 0.4, 'sl', 'beschützer', SP),
  J('recluse', 'Privatier', 'Privatière', 'independent', 3, 'n', 15000, 40, 50, 0.3, 'w', 'einsiedler', SP),
  // Kriminalität
  J('pettycriminal', 'Kleinkrimineller', 'Kleinkriminelle', 'crime', 0, 'n', 1200, 6, 8, 0.25, 'w', 'dieb,diebin,einbrecher,taschendieb,gangster,verbrecher,krimineller,kriminelle,betrüger,fälscher', SP),
  J('dealer', 'Drogendealer', '+', 'crime', 2, 'n', 3200, 7, 28, 0.3, 'wb', 'dealer,schmuggler,hehler,erpresser,zuhälter', SP),
  J('gangmember', 'Bandenmitglied', 'Bandenmitglied', 'crime', 1, 'n', 1900, 8, 22, 0.25, 'w', 'schläger,auftragskiller,mafioso,clanmitglied,geldeintreiber', SP),
  J('ganglieutenant', 'Rechte Hand des Bosses', 'Rechte Hand des Bosses', 'crime', 4, 'n', 7500, 14, 58, 0.45, 'wl', 'unterboss,vollstrecker', SP),
  J('mafiaboss', 'Mafiaboss', 'Mafiaboss', 'crime', 5, 'n', 26000, 22, 86, 0.5, 'wlb', 'mafiaboss,mafia,clanchef,clanoberhaupt,pate,patin,drogenboss,kartellchef,bandenchef,gangboss,anführer der bande,unterweltboss,unterweltkönig', SP),
];
/** Berufe, die es in einer vormodernen Welt gibt, mit damaligem Namen. */
const OLD_NAMES: Record<string, string> = {
  cleaner: 'Wäscher,Wäscherin', warehouse: 'Tagelöhner,Tagelöhnerin', farmhand: 'Knecht,Magd', kitchenhand: 'Küchenjunge,Küchenmagd', guard: 'Wächter,Wächterin',
  carpenter: 'Zimmermann,Zimmerin', mason: 'Maurer,Maurerin', painter: 'Maler,Malerin', mechanic: 'Schmied,Schmiedin', industrial: 'Weber,Weberin', master: 'Handwerksmeister,Handwerksmeisterin',
  farmer: 'Bauer,Bäuerin', gardener: 'Gärtner,Gärtnerin', baker: 'Bäcker,Bäckerin', hairdresser: 'Barbier,Baderin', courier: 'Bote,Botin', taxi: 'Fuhrmann,Fuhrfrau',
  waiter: 'Schankknecht,Schankmagd', cook: 'Koch,Köchin', chef: 'Küchenmeister,Küchenmeisterin', innkeeper: 'Wirt,Wirtin', sales: 'Krämer,Krämerin', founder: 'Kaufmann,Kauffrau', tycoon: 'Handelsherr,Handelsherrin',
  nurse: 'Heilkundiger,Heilkundige', doctor: 'Medicus,Medica', priest: 'Priester,Priesterin', bishop: 'Bischof,Bischöfin', clerk: 'Schreiber,Schreiberin', civilservant: 'Verwalter,Verwalterin', officehead: 'Kanzleivorsteher,Kanzleivorsteherin',
  soldier: 'Soldat,Soldatin', officer: 'Hauptmann,Hauptfrau', general: 'Feldherr,Feldherrin', jailer: 'Kerkermeister,Kerkermeisterin', judge: 'Richter,Richterin', teacher: 'Lehrmeister,Lehrmeisterin',
  artist: 'Künstler,Künstlerin', musician: 'Spielmann,Spielfrau', writer: 'Chronist,Chronistin', actor: 'Gaukler,Gauklerin', scientist: 'Gelehrter,Gelehrte',
  pettycriminal: 'Dieb,Diebin', dealer: 'Schmuggler,Schmugglerin', gangmember: 'Bandit,Banditin', ganglieutenant: 'Rechte Hand des Räuberhauptmanns,Rechte Hand des Räuberhauptmanns', mafiaboss: 'Räuberhauptmann,Räuberhauptfrau',
  overlord: 'Machthaber,Machthaberin', benefactor: 'Wohltäter,Wohltäterin', recluse: 'Einsiedler,Einsiedlerin', king: 'König,Königin', noble: 'Fürst,Fürstin', councillor: 'Ratsherr,Ratsfrau', mayor: 'Schultheiß,Schultheißin', minister: 'Kanzler,Kanzlerin',
};
/** Gibt es den Beruf in dieser Epoche? */
export const inEra = (w: World, d: JobDef) => !isOld(w) || d.key in OLD_NAMES;
const BY_KEY = new Map(JOBS.map((j) => [j.key, j]));
export const jobByKey = (k: string) => BY_KEY.get(k)!;
export const titleOf = (d: JobDef, p: Person, w?: World) => {
  const old = w && isOld(w) ? OLD_NAMES[d.key]?.split(',') : undefined;
  return old ? gw(p, old[1]!, old[0]!, `${old[0]}:in`) : gw(p, d.f, d.m, d.d);
};

const norm = (s: string) => s.toLowerCase().replace(/[:*_/](in(nen)?)\b/g, '').replace(/\(.*?\)/g, ' ').replace(/[^a-zäöüß0-9 -]/g, ' ').replace(/\s+/g, ' ').trim();
const TERMS: { t: string; d: JobDef }[] = JOBS.flatMap((d) => [d.m, d.f, ...d.alias, ...d.alias.filter((a) => /(er|ant|ent|ist|eur|iker|or|log|at)$/.test(a)).map((a) => `${a}in`)].map((t) => ({ t: norm(t), d })));
const CACHE = new Map<string, JobDef | null>();
const MIN_PART = 4; // kürzere Suchwörter müssen ganze Wörter sein
/** Freitext einem Beruf zuordnen; null, wenn nichts passt. Das längste passende Suchwort gewinnt, Wortenden zählen mehr ("Krankenhausarzt"). */
export function matchJob(title: string | null | undefined): JobDef | null {
  if (!title) return null;
  const hit = CACHE.get(title);
  if (hit !== undefined) return hit;
  const s = norm(title);
  let best: JobDef | null = null;
  let score = 0;
  for (const { t, d } of TERMS) {
    if (!t) continue;
    const i = s.lastIndexOf(t);
    if (i < 0) continue;
    const startOk = i === 0 || s[i - 1] === ' ' || s[i - 1] === '-';
    const endOk = i + t.length === s.length || s[i + t.length] === ' ' || s[i + t.length] === '-';
    if (!(startOk && endOk) && (t.length < MIN_PART || (!endOk && !startOk))) continue;
    const v = t.length + (endOk ? 3 : 0) + (startOk ? 1 : 0) + (s === t ? 50 : 0);
    if (v > score) { score = v; best = d; }
  }
  if (CACHE.size > 2000) CACHE.clear();
  CACHE.set(title, best);
  return best;
}
/** Berufsdefinition zur aktuellen Stelle (Freitexttitel bleiben erhalten); sonst eine allgemeine Stelle. */
export const jobDef = (p: Person): JobDef | null => (p.job ? (matchJob(p.job.title) ?? JOBS.find((j) => j.field === p.job!.field && j.level === p.job!.level) ?? jobByKey('clerk')) : null);
/** Machtbeitrag der Stelle, 0..100 (ohne basePower, Geld, Ansehen) */
export function jobPower(p: Person): number {
  const d = jobDef(p);
  return d && p.occupation !== 'apprentice' && p.occupation !== 'prisoner' ? d.power + Math.max(0, (p.job!.level - d.level) * 6) : 0;
}
export const jobPrestige = (p: Person) => jobDef(p)?.prestige ?? (p.occupation === 'student' ? 45 : p.occupation === 'unemployed' ? 15 : 35);

// ---------- Studium ----------
export interface StudyDef { key: string; name: string; field: string; nc: number; demand: number; state: boolean; fit: (p: Person) => number; aliases: string[] }
const st = (key: string, name: string, field: string, nc: number, demand: number, state: boolean, aliases: string, fit: StudyDef['fit']): StudyDef => ({ key, name, field, nc, demand, state, fit, aliases: aliases.split(',') });
/** nc = Numerus clausus, demand = Strenge (Notenaufschlag), state = Staatsexamen/Lehramt (durchgehend bis Master-Niveau) */
export const STUDIES: readonly StudyDef[] = [
  st('medicine', 'Medizin', 'health', 1.7, 0.1, true, 'medizin,zahnmedizin', (p) => p.skills.academic * 0.5 + p.values.benevolence * 0.4 + p.traits.conscientiousness * 0.3 - 8),
  st('law', 'Jura', 'law', 2.6, 0.2, true, 'jura,rechtswissenschaft', (p) => p.values.fairness * 0.3 + p.values.power * 0.35 + p.traits.ambition * 0.4),
  st('teaching', 'Lehramt', 'education', 3.2, -0.1, true, 'lehramt,pädagogik', (p) => p.skills.social * 0.5 + p.values.safety * 0.25 + p.values.benevolence * 0.3 + 3),
  st('it', 'Informatik', 'it', 4, 0.25, false, 'informatik', (p) => p.skills.academic * 0.4 + p.skills.practical * 0.3 + p.traits.intelligence * 0.35 + (50 - p.traits.extraversion) * 0.1),
  st('engineering', 'Maschinenbau', 'tech', 4, 0.3, false, 'maschinenbau,elektrotechnik,ingenieur', (p) => p.skills.practical * 0.6 + p.traits.intelligence * 0.3 + p.values.achievement * 0.15),
  st('science', 'Naturwissenschaften', 'science', 3.5, 0.3, false, 'physik,chemie,biologie,mathematik,mathe,pharmazie', (p) => p.skills.academic * 0.6 + p.traits.openness * 0.35),
  st('business', 'Betriebswirtschaft', 'office', 3.1, 0, false, 'bwl,betriebswirtschaft,wirtschaft,vwl', (p) => p.skills.business * 0.6 + p.traits.ambition * 0.35 + 6),
  st('psychology', 'Psychologie', 'health', 1.8, 0.1, false, 'psychologie', (p) => p.traits.empathy * 0.55 + p.traits.openness * 0.45),
  st('social', 'Soziale Arbeit', 'social', 3.1, -0.15, false, 'soziale arbeit,sozialpädagogik', (p) => p.traits.empathy * 0.45 + p.values.benevolence * 0.45 + p.skills.social * 0.1),
  st('humanities', 'Geisteswissenschaften', 'media', 4, 0, false, 'germanistik,geschichte,philosophie,theologie,anglistik,literatur', (p) => p.traits.openness * 0.55 + p.skills.creative * 0.35),
  st('media', 'Medien und Kommunikation', 'media', 2.8, -0.05, false, 'journalismus,medien,design,kunst,musik', (p) => p.skills.creative * 0.6 + p.traits.extraversion * 0.3),
  st('architecture', 'Architektur', 'construction', 2.9, 0.1, false, 'architektur', (p) => p.skills.creative * 0.5 + p.skills.practical * 0.4),
  st('politics', 'Politikwissenschaft', 'administration', 3.2, 0, false, 'politik,politikwissenschaft,verwaltung', (p) => p.values.power * 0.35 + p.values.fairness * 0.35 + p.skills.leadership * 0.25),
];
export const studyOf = (field: string | null): StudyDef | null => {
  if (!field) return null;
  const s = field.toLowerCase();
  return STUDIES.find((x) => x.name.toLowerCase() === s) ?? STUDIES.find((x) => x.aliases.some((a) => s.includes(a))) ?? null;
};
/** zusätzliche Berufsfelder, in denen ein Studienfach gern gesehen ist */
const RELATED: Record<string, string[]> = {
  business: ['finance', 'trade', 'office'], politics: ['administration', 'office', 'media'], humanities: ['media', 'religion', 'education', 'office'], it: ['it', 'tech'], engineering: ['tech', 'it'],
  science: ['science', 'tech', 'health', 'it'], law: ['law', 'administration', 'finance'], psychology: ['health', 'social', 'office'], media: ['media', 'office'], social: ['social'], teaching: ['education', 'social'],
  architecture: ['construction', 'tech'], medicine: ['health', 'science'],
};
export const meanSkill = (p: Person, d: JobDef) => d.skills.reduce((a, k) => a + p.skills[k], 0) / Math.max(1, d.skills.length);
/** Darf die Person diese Stelle fachlich überhaupt antreten? */
export function eligible(p: Person, d: JobDef): boolean {
  if (!qualifies(p, d.edu)) return false;
  if (!d.study.length) return true;
  const s = studyOf(p.education.field);
  return !!s && d.study.includes(s.key) || p.flags[`life.held.${d.key}`] !== undefined;
}
/** Wie gut passt die Stelle zu Ausbildung, Erfahrung, Stärken? 0..~3 als Auswahlgewicht */
export function fitWeight(p: Person, d: JobDef): number {
  const study = studyOf(p.education.field);
  const learned = matchJob(p.education.field);
  let v = 0.25 + Math.max(0, meanSkill(p, d) - 25) / 60;
  if (study && eduRank(p.education.level) >= 6) v *= study.field === d.field ? 4 : RELATED[study.key]?.includes(d.field) ? 2.2 : d.edu === 'vocational' ? 0.08 : 0.35;
  else if (learned) v *= learned.key === d.key ? 7 : learned.field === d.field ? 2.5 : d.edu === 'vocational' ? 0.15 : 0.5;
  else if (d.edu === 'vocational') v *= 0.3;
  if (flag(p, `life.exp.${d.field}`) > 2) v *= 2;
  return v;
}
/** Ausbildungsberuf nach Stärken, Werten und Schulabschluss */
export function apprenticeshipWeight(p: Person, d: JobDef): number {
  if (d.edu !== 'vocational' || d.level > 2 || d.special) return 0;
  const cogGap = (p.traits.intelligence - (22 + d.cog * 62)) / 26; // zu leicht oder zu schwer: unpassend
  const fit = Math.exp(-cogGap * cogGap) * Math.pow(Math.max(10, meanSkill(p, d)) / 50, 2);
  const care = d.field === 'health' || d.field === 'education' ? 0.4 + (p.traits.empathy + p.values.benevolence) / 90 : 1;
  const art = d.skills.includes('creative') ? 0.6 + p.traits.openness / 110 : 1;
  const tradition = (d.field === 'craft' || d.field === 'construction' || d.field === 'tech') ? gw(p, '0.35', '1.5', '0.8') : d.field === 'health' || d.field === 'education' ? gw(p, '1.5', '0.5', '1') : '1';
  const under = p.traits.intelligence - (22 + d.cog * 62) > 28 && p.education.grade < 3 ? 0.08 : 1; // Kluge mit guten Noten unterfordern sich nicht
  return fit * care * art * under * Number(tradition);
}
