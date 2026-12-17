/**
 * Bangladesh district towns with coordinates, so prayer times, qibla and sunrise follow the city on the person's
 * profile instead of always Dhaka. Sylhet's Maghrib is about 8 minutes before Dhaka's, Jessore's about 6 after.
 * Pure data; a saved lat/lng in the profile settings (or a trip's destination) still wins.
 */
export type BdPlace = { en: string; bn: string; alt?: string[]; lat: number; lng: number };

export const BD_PLACES: BdPlace[] = [
  // Dhaka division
  { en: 'Dhaka', bn: 'ঢাকা', lat: 23.8103, lng: 90.4125 },
  { en: 'Gazipur', bn: 'গাজীপুর', lat: 23.9999, lng: 90.4203 },
  { en: 'Narayanganj', bn: 'নারায়ণগঞ্জ', lat: 23.6238, lng: 90.5 },
  { en: 'Narsingdi', bn: 'নরসিংদী', lat: 23.9322, lng: 90.7154 },
  { en: 'Munshiganj', bn: 'মুন্সিগঞ্জ', lat: 23.5422, lng: 90.5305 },
  { en: 'Manikganj', bn: 'মানিকগঞ্জ', lat: 23.8644, lng: 90.0047 },
  { en: 'Tangail', bn: 'টাঙ্গাইল', lat: 24.2513, lng: 89.9167 },
  { en: 'Kishoreganj', bn: 'কিশোরগঞ্জ', lat: 24.4449, lng: 90.7766 },
  { en: 'Faridpur', bn: 'ফরিদপুর', lat: 23.607, lng: 89.8429 },
  { en: 'Gopalganj', bn: 'গোপালগঞ্জ', lat: 23.0051, lng: 89.8266 },
  { en: 'Madaripur', bn: 'মাদারীপুর', lat: 23.1641, lng: 90.1897 },
  { en: 'Rajbari', bn: 'রাজবাড়ী', lat: 23.7574, lng: 89.6445 },
  { en: 'Shariatpur', bn: 'শরীয়তপুর', lat: 23.2423, lng: 90.4348 },
  // Mymensingh division
  { en: 'Mymensingh', bn: 'ময়মনসিংহ', lat: 24.7471, lng: 90.4203 },
  { en: 'Jamalpur', bn: 'জামালপুর', lat: 24.9375, lng: 89.9378 },
  { en: 'Netrokona', bn: 'নেত্রকোনা', alt: ['netrakona'], lat: 24.8835, lng: 90.7279 },
  { en: 'Sherpur', bn: 'শেরপুর', lat: 25.0205, lng: 90.0153 },
  // Chattogram division
  { en: 'Chattogram', bn: 'চট্টগ্রাম', alt: ['chittagong', 'ctg'], lat: 22.3569, lng: 91.7832 },
  { en: "Cox's Bazar", bn: 'কক্সবাজার', alt: ['coxs bazar', 'cox bazar', 'coxsbazar'], lat: 21.4272, lng: 92.0058 },
  { en: 'Cumilla', bn: 'কুমিল্লা', alt: ['comilla'], lat: 23.4607, lng: 91.1809 },
  { en: 'Feni', bn: 'ফেনী', lat: 23.0159, lng: 91.3976 },
  { en: 'Noakhali', bn: 'নোয়াখালী', lat: 22.8696, lng: 91.0995 },
  { en: 'Lakshmipur', bn: 'লক্ষ্মীপুর', lat: 22.9447, lng: 90.8282 },
  { en: 'Chandpur', bn: 'চাঁদপুর', lat: 23.2333, lng: 90.6713 },
  { en: 'Brahmanbaria', bn: 'ব্রাহ্মণবাড়িয়া', lat: 23.9571, lng: 91.1119 },
  { en: 'Rangamati', bn: 'রাঙ্গামাটি', lat: 22.6533, lng: 92.1755 },
  { en: 'Khagrachhari', bn: 'খাগড়াছড়ি', alt: ['khagrachari'], lat: 23.1193, lng: 91.9847 },
  { en: 'Bandarban', bn: 'বান্দরবান', lat: 22.1953, lng: 92.2184 },
  // Sylhet division
  { en: 'Sylhet', bn: 'সিলেট', lat: 24.8949, lng: 91.8687 },
  { en: 'Moulvibazar', bn: 'মৌলভীবাজার', alt: ['sreemangal', 'srimangal', 'শ্রীমঙ্গল'], lat: 24.4829, lng: 91.7774 },
  { en: 'Habiganj', bn: 'হবিগঞ্জ', lat: 24.3749, lng: 91.4155 },
  { en: 'Sunamganj', bn: 'সুনামগঞ্জ', lat: 25.0658, lng: 91.395 },
  // Rajshahi division
  { en: 'Rajshahi', bn: 'রাজশাহী', lat: 24.3745, lng: 88.6042 },
  { en: 'Bogura', bn: 'বগুড়া', alt: ['bogra'], lat: 24.8465, lng: 89.3773 },
  { en: 'Pabna', bn: 'পাবনা', lat: 24.0064, lng: 89.2372 },
  { en: 'Sirajganj', bn: 'সিরাজগঞ্জ', lat: 24.4534, lng: 89.7007 },
  { en: 'Natore', bn: 'নাটোর', lat: 24.4206, lng: 89.0003 },
  { en: 'Naogaon', bn: 'নওগাঁ', lat: 24.8135, lng: 88.9336 },
  { en: 'Chapainawabganj', bn: 'চাঁপাইনবাবগঞ্জ', alt: ['chapai nawabganj', 'nawabganj'], lat: 24.5965, lng: 88.2775 },
  { en: 'Joypurhat', bn: 'জয়পুরহাট', lat: 25.0968, lng: 89.0227 },
  // Rangpur division
  { en: 'Rangpur', bn: 'রংপুর', lat: 25.7439, lng: 89.2752 },
  { en: 'Dinajpur', bn: 'দিনাজপুর', lat: 25.6217, lng: 88.6354 },
  { en: 'Thakurgaon', bn: 'ঠাকুরগাঁও', lat: 26.0336, lng: 88.4616 },
  { en: 'Panchagarh', bn: 'পঞ্চগড়', lat: 26.3354, lng: 88.5517 },
  { en: 'Nilphamari', bn: 'নীলফামারী', alt: ['saidpur', 'সৈয়দপুর'], lat: 25.931, lng: 88.856 },
  { en: 'Lalmonirhat', bn: 'লালমনিরহাট', lat: 25.9923, lng: 89.2847 },
  { en: 'Kurigram', bn: 'কুড়িগ্রাম', lat: 25.8054, lng: 89.6362 },
  { en: 'Gaibandha', bn: 'গাইবান্ধা', lat: 25.3288, lng: 89.5285 },
  // Khulna division
  { en: 'Khulna', bn: 'খুলনা', lat: 22.8456, lng: 89.5403 },
  { en: 'Jashore', bn: 'যশোর', alt: ['jessore'], lat: 23.1664, lng: 89.2081 },
  { en: 'Satkhira', bn: 'সাতক্ষীরা', lat: 22.7185, lng: 89.0705 },
  { en: 'Bagerhat', bn: 'বাগেরহাট', lat: 22.6516, lng: 89.7859 },
  { en: 'Kushtia', bn: 'কুষ্টিয়া', lat: 23.9013, lng: 89.1205 },
  { en: 'Jhenaidah', bn: 'ঝিনাইদহ', lat: 23.5448, lng: 89.1539 },
  { en: 'Magura', bn: 'মাগুরা', lat: 23.4855, lng: 89.4198 },
  { en: 'Narail', bn: 'নড়াইল', lat: 23.1725, lng: 89.5127 },
  { en: 'Chuadanga', bn: 'চুয়াডাঙ্গা', lat: 23.6402, lng: 88.8418 },
  { en: 'Meherpur', bn: 'মেহেরপুর', lat: 23.7622, lng: 88.6318 },
  // Barishal division
  { en: 'Barishal', bn: 'বরিশাল', alt: ['barisal'], lat: 22.701, lng: 90.3535 },
  { en: 'Bhola', bn: 'ভোলা', lat: 22.6859, lng: 90.6482 },
  { en: 'Patuakhali', bn: 'পটুয়াখালী', alt: ['kuakata', 'কুয়াকাটা'], lat: 22.3596, lng: 90.3299 },
  { en: 'Pirojpur', bn: 'পিরোজপুর', lat: 22.5841, lng: 89.972 },
  { en: 'Jhalokati', bn: 'ঝালকাঠি', alt: ['jhalokathi'], lat: 22.6406, lng: 90.1987 },
  { en: 'Barguna', bn: 'বরগুনা', lat: 22.1591, lng: 90.1255 },
];

const norm = (s: string) => s.toLowerCase().normalize('NFC').replace(/[’'`.]/g, '').replace(/\s+/g, ' ').trim();
const INDEX = new Map<string, BdPlace>();
for (const p of BD_PLACES) for (const k of [p.en, p.bn, ...(p.alt ?? [])]) INDEX.set(norm(k), p);

/** The place for a city name as people type it (English or Bangla, old or new spelling); null when unknown. */
export function bdPlace(city?: string | null): BdPlace | null {
  if (!city) return null;
  const k = norm(city);
  if (INDEX.has(k)) return INDEX.get(k)!;
  // "Mirpur, Dhaka" or "Dhaka city": the first known word wins.
  for (const part of k.split(/[,\s]+/)) if (INDEX.has(part)) return INDEX.get(part)!;
  return null;
}

/** Coordinates for prayer times: saved settings first, then the profile city, then Dhaka. */
export function coordsFor(settings: { lat?: unknown; lng?: unknown } | null | undefined, city?: string | null): { lat: number; lng: number } {
  const lat = Number(settings?.lat), lng = Number(settings?.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && settings?.lat != null && settings?.lng != null) return { lat, lng };
  const p = bdPlace(city) ?? BD_PLACES[0];
  return { lat: p.lat, lng: p.lng };
}
