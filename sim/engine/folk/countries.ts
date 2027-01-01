/** Länder, die im Text vorkommen können: Bevölkerung und Weltregion (gerundet, Stand 2025). */
const LANDS: [name: string, match: RegExp, population: number, region: string][] = [
  ['Deutschland', /deutschland|deutsche[rsn]?(?!\p{L})|bundeskanzler|bundesrepublik/iu, 84e6, 'europe'], ['Österreich', /österreich/i, 9.2e6, 'europe'], ['die Schweiz', /schweiz/i, 9e6, 'europe'],
  ['Frankreich', /frankreich|französisch/i, 68e6, 'europe'], ['Großbritannien', /großbritannien|england|britisch|vereinigte\p{L}* königreich/iu, 69e6, 'europe'], ['Italien', /italien/i, 59e6, 'europe'],
  ['Spanien', /spanien|spanisch/i, 49e6, 'europe'], ['Polen', /(?<!\p{L})polen(?!\p{L})|polnisch/iu, 37e6, 'europe'], ['die Ukraine', /ukrain/i, 38e6, 'europe'], ['Russland', /russland|russisch/i, 144e6, 'europe'],
  ['die Niederlande', /niederlande|holland/i, 18e6, 'europe'], ['Griechenland', /griechenland/i, 10e6, 'europe'], ['Schweden', /schweden/i, 10.6e6, 'europe'],
  ['die USA', /(?<!\p{L})usa(?!\p{L})|vereinigte\p{L}* staaten|amerikanisch|(?<!\p{L}|-)amerika(?!\p{L})/iu, 342e6, 'northAmerica'], ['Kanada', /kanada/i, 40e6, 'northAmerica'], ['Mexiko', /mexik/i, 131e6, 'latinAmerica'],
  ['Brasilien', /brasili/i, 212e6, 'latinAmerica'], ['Argentinien', /argentini/i, 46e6, 'latinAmerica'], ['China', /china|chinesisch/i, 1.41e9, 'eastAsia'], ['Japan', /japan/i, 123e6, 'eastAsia'],
  ['Nordkorea', /nordkorea/i, 26e6, 'eastAsia'], ['Südkorea', /südkorea/i, 52e6, 'eastAsia'], ['Indien', /(?<!\p{L})indien|indisch/iu, 1.45e9, 'southAsia'], ['Pakistan', /pakistan/i, 251e6, 'southAsia'],
  ['Indonesien', /indonesi/i, 283e6, 'southeastAsia'], ['die Türkei', /türkei|türkisch/i, 85e6, 'mena'], ['Iran', /(?<!\p{L})iran/iu, 91e6, 'mena'], ['Ägypten', /ägypt/i, 116e6, 'mena'], ['Saudi-Arabien', /saudi/i, 34e6, 'mena'],
  ['Nigeria', /nigeria/i, 232e6, 'subSaharanAfrica'], ['Südafrika', /südafrika/i, 64e6, 'subSaharanAfrica'], ['Australien', /australi/i, 27e6, 'oceania'],
];
const DEFAULT_MODERN = 80e6;
const DEFAULT_OLD = 2e6;
export function findCountry(text: string, old: boolean): { name: string; population: number; region: string; known: boolean } {
  const hit = old ? undefined : LANDS.find(([, re]) => re.test(text));
  if (hit) return { name: hit[0], population: hit[2], region: hit[3], known: true };
  return { name: 'Das Land', population: old ? DEFAULT_OLD : DEFAULT_MODERN, region: 'europe', known: false };
}
