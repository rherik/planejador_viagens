// Search vocabulary only: no model years, trims or technical specifications are inferred.
export type VehicleClass = "car" | "motorcycle";
export const normalizeVehicleName = (value: string): string => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const aliases: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:roial|royel|royal|royall)\s*(?:enfiel[dt]?|enfield|enfild|enfied)\b/g, "royal enfield"],
  [/\b(?:yamaga|yamha|yammaha|yamaha)\b/g, "yamaha"],
  [/\b(?:hombda|honda|hoda|hondaa|homda)\b/g, "honda"],
  [/\b(?:mmax|nmax|n\s+max)\b/g, "nmax"],
  [/\b(?:x\s+max|xmax)\b/g, "xmax"],
  [/\b(?:mottu|motu)\b/g, "mottu"],
  [/\b(?:volkswagem|volkswagen|vw)\b/g, "volkswagen"],
  [/\b(?:chevolet|chevrolet|chevrole)\b/g, "chevrolet"],
  [/\b(?:toyotta|toyota)\b/g, "toyota"],
  [/\b(?:bmw|b\s+m\s+w)\b/g, "bmw"],
];
export function canonicalSearchText(value: string): string {
  let text = normalizeVehicleName(value.slice(0, 120)).replace(/([a-z])(\d)/g, "$1 $2").replace(/(\d)([a-z])/g, "$1 $2");
  for (const [pattern, replacement] of aliases) text = text.replace(pattern, replacement);
  return text.replace(/([a-z])(\d)/g, "$1 $2").replace(/(\d)([a-z])/g, "$1 $2");
}
// Small, maintainable seed for Brazilian searches. Names are suggestions, not verified trims.
const models: Record<VehicleClass, readonly string[]> = {
  motorcycle: ["Royal Enfield Hunter 350", "Royal Enfield Meteor 350", "Royal Enfield Classic 350", "Royal Enfield Himalayan 450", "Royal Enfield Himalayan 411", "Royal Enfield Interceptor 650", "Royal Enfield Continental GT 650", "Royal Enfield Super Meteor 650", "Royal Enfield Guerrilla 450", "Yamaha NMAX 160", "Yamaha XMAX 250", "Yamaha Fazer 250", "Yamaha FZ25", "Yamaha FZ15", "Yamaha Factor 150", "Yamaha Crosser 150", "Yamaha Lander 250", "Yamaha MT-03", "Yamaha MT-07", "Honda CG 160", "Honda Biz 125", "Honda Pop 110i", "Honda PCX 160", "Honda ADV 160", "Honda CB 300F", "Honda XRE 300", "Honda Sahara 300", "Honda Bros 160", "Honda CB 500X", "Honda NX 500", "Mottu Sport 110", "Mottu E", "BMW G 310 GS", "BMW R 1250 GS", "Suzuki V-Strom 650", "Kawasaki Ninja 400", "Triumph Speed 400", "Bajaj Dominar 400"],
  car: ["Honda Civic", "Honda City", "Honda Fit", "Honda HR-V", "Toyota Corolla", "Toyota Corolla Cross", "Toyota Yaris", "Toyota Hilux", "Volkswagen Gol", "Volkswagen Polo", "Volkswagen T-Cross", "Volkswagen Nivus", "Chevrolet Onix", "Chevrolet Tracker", "Chevrolet Prisma", "Fiat Uno", "Fiat Argo", "Fiat Strada", "Fiat Pulse", "Hyundai HB20", "Hyundai Creta", "Renault Kwid", "Renault Duster", "Jeep Renegade", "Jeep Compass", "Ford Ka", "Ford Ranger", "Nissan Kicks", "Peugeot 208", "Citroën C3"],
};
export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(row[j - 1] + 1, previous[j] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
    previous = row;
  }
  return previous[b.length];
}
function tokenScore(query: string, candidate: string): number {
  if (query === candidate) return 4;
  // Never fuzzy-match displacements, model codes or years numerically.
  if (/\d/.test(query) || /\d/.test(candidate)) return 0;
  if (query.length >= 3 && candidate.startsWith(query)) return 2;
  if (query.length < 4 || candidate.length < 4) return 0;
  const max = Math.min(2, Math.floor(Math.max(query.length, candidate.length) / 4));
  return editDistance(query, candidate) <= max ? 1 : 0;
}
export function suggestVehicleNames(value: string, vehicleClass: VehicleClass, limit = 5): string[] {
  const query = canonicalSearchText(value);
  if (query.length < 3) return [];
  const tokens = query.split(" ");
  // Years and unknown trims stay in the user's input. Suggestions never auto-select.
  const exact = models[vehicleClass].some(name => canonicalSearchText(name) === query && normalizeVehicleName(name) === normalizeVehicleName(value));
  if (exact) return [];
  const matches = models[vehicleClass].flatMap(name => {
    const candidate = canonicalSearchText(name).split(" ");
    const scores = tokens.map(token => Math.max(...candidate.map(part => tokenScore(token, part))));
    if (scores.some(score => !score)) return [];
    return [{ name, score: scores.reduce((a, b) => a + b, 0) - Math.max(0, candidate.length - tokens.length) * 0.15 }];
  }).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "pt-BR")).slice(0, Math.max(0, Math.min(limit, 10))).map(item => item.name);
  if (matches.length || limit <= 0) return matches;
  // For a full name containing a trim outside the seed, offer a spelling-only
  // correction, preserving the trim, punctuation and numbers exactly as entered.
  // This is not a catalog match and must still be confirmed by the user.
  const display: Record<string, string> = { "royal enfield": "Royal Enfield", yamaha: "Yamaha", honda: "Honda", nmax: "NMAX", xmax: "XMAX", mottu: "Mottu", volkswagen: "Volkswagen", chevrolet: "Chevrolet", toyota: "Toyota", bmw: "BMW" };
  let corrected = value.trim().slice(0, 80);
  for (const [pattern, replacement] of aliases) {
    corrected = corrected.replace(new RegExp(pattern.source.replace(/\\b$/, "(?=\\b|\\d)"), "gi"), match => normalizeVehicleName(match) === replacement ? match : display[replacement]);
  }
  if (normalizeVehicleName(corrected) !== normalizeVehicleName(value) && tokens.length >= 2) return [corrected];
  return [];

}
