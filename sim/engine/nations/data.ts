/** Die großen Länder: [Kürzel, Name, Region, Einwohner in Mio. (2025), Regierung, Lager, Militär 0..100, Kachel x, y]. */
export type Gov = 'democracy' | 'autocracy' | 'monarchy';
export type Bloc = 'west' | 'east' | 'free';
export const NATIONS: [string, string, string, number, Gov, Bloc, number, number, number][] = [
  ['CA', 'Kanada', 'northAmerica', 40, 'democracy', 'west', 35, 1, 0], ['US', 'USA', 'northAmerica', 342, 'democracy', 'west', 100, 1, 1], ['MX', 'Mexiko', 'latinAmerica', 131, 'democracy', 'free', 20, 1, 2],
  ['BR', 'Brasilien', 'latinAmerica', 212, 'democracy', 'free', 35, 2, 3], ['AR', 'Argentinien', 'latinAmerica', 46, 'democracy', 'free', 18, 2, 4],
  ['GB', 'Großbritannien', 'europe', 69, 'democracy', 'west', 62, 3, 0], ['SE', 'Schweden', 'europe', 11, 'democracy', 'west', 25, 5, 0], ['FR', 'Frankreich', 'europe', 68, 'democracy', 'west', 63, 3, 1],
  ['DE', 'Deutschland', 'europe', 84, 'democracy', 'west', 45, 4, 1], ['PL', 'Polen', 'europe', 37, 'democracy', 'west', 42, 5, 1], ['RU', 'Russland', 'europe', 144, 'autocracy', 'east', 82, 6, 0],
  ['ES', 'Spanien', 'europe', 49, 'democracy', 'west', 34, 3, 2], ['IT', 'Italien', 'europe', 59, 'democracy', 'west', 40, 4, 2], ['UA', 'Ukraine', 'europe', 38, 'democracy', 'west', 48, 6, 1],
  ['TR', 'Türkei', 'mena', 85, 'autocracy', 'free', 52, 5, 2], ['IR', 'Iran', 'mena', 91, 'autocracy', 'east', 45, 6, 2], ['SA', 'Saudi-Arabien', 'mena', 34, 'monarchy', 'free', 42, 5, 3],
  ['EG', 'Ägypten', 'mena', 116, 'autocracy', 'free', 40, 4, 3], ['IL', 'Israel', 'mena', 10, 'democracy', 'west', 55, 3, 3], ['NG', 'Nigeria', 'subSaharanAfrica', 232, 'democracy', 'free', 18, 4, 4], ['ZA', 'Südafrika', 'subSaharanAfrica', 64, 'democracy', 'free', 16, 4, 5],
  ['PK', 'Pakistan', 'southAsia', 251, 'democracy', 'free', 48, 7, 2], ['IN', 'Indien', 'southAsia', 1450, 'democracy', 'free', 70, 7, 3], ['CN', 'China', 'eastAsia', 1410, 'autocracy', 'east', 92, 8, 1],
  ['KP', 'Nordkorea', 'eastAsia', 26, 'autocracy', 'east', 40, 9, 0], ['KR', 'Südkorea', 'eastAsia', 52, 'democracy', 'west', 50, 9, 1], ['JP', 'Japan', 'eastAsia', 123, 'democracy', 'west', 48, 10, 1],
  ['ID', 'Indonesien', 'southeastAsia', 283, 'democracy', 'free', 30, 9, 4], ['AU', 'Australien', 'oceania', 27, 'democracy', 'west', 30, 10, 5],
];
export const LEADERS = ['Alvarez', 'Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Haddad', 'Kowalski', 'Mensah', 'Petrow', 'Rahman', 'Silva', 'Novak', 'Brandt', 'Chen', 'Dlamini', 'Ferrari', 'Yildiz', 'Park', 'Castillo', 'Sharma', 'Walker', 'Nasser', 'Vidal', 'Orlow'];
