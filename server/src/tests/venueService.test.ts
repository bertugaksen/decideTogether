import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VenueService,
  isValidCoordinate,
  findNearestDistrict,
  mapPriceLevel,
  categorizeVenue,
  balanceDeckDiversity,
  fetchGooglePlacesNearby,
} from '../services/venueService.js';
import {
  cleanTurkishVenueName,
  classifyCuisineText,
  getSmartFoodPhoto,
  CATEGORY_FOOD_PHOTOS,
} from '@decidetogether/shared';
import { MOCK_DISTRICTS, MOCK_VENUES } from '../services/mockVenues.js';

test('isValidCoordinate - validates lat and lng ranges strictly (T-02-04)', () => {
  // Valid Istanbul coordinates
  assert.strictEqual(isValidCoordinate(40.9856, 29.0270), true);
  assert.strictEqual(isValidCoordinate(0, 0), true);
  assert.strictEqual(isValidCoordinate(-90, -180), true);
  assert.strictEqual(isValidCoordinate(90, 180), true);

  // Invalid ranges
  assert.strictEqual(isValidCoordinate(90.1, 29.0), false);
  assert.strictEqual(isValidCoordinate(-91, 29.0), false);
  assert.strictEqual(isValidCoordinate(40.0, 180.1), false);
  assert.strictEqual(isValidCoordinate(40.0, -180.1), false);

  // Non-finite / invalid types
  assert.strictEqual(isValidCoordinate(NaN, 29.0), false);
  assert.strictEqual(isValidCoordinate(40.0, Infinity), false);
  assert.strictEqual(isValidCoordinate(undefined, 29.0), false);
  assert.strictEqual(isValidCoordinate(40.0, undefined), false);
});

test('findNearestDistrict - accurately resolves nearest district for GPS points', () => {
  // Moda coordinates
  const nearModa = findNearestDistrict(40.9860, 29.0265);
  assert.strictEqual(nearModa.id, 'kadikoy-moda');

  // Beşiktaş coordinates
  const nearBesiktas = findNearestDistrict(41.0425, 29.0080);
  assert.strictEqual(nearBesiktas.id, 'besiktas-carsi');

  // Caddebostan coordinates
  const nearCadde = findNearestDistrict(40.9630, 29.0620);
  assert.strictEqual(nearCadde.id, 'kadikoy-caddebostan');

  // Nişantaşı coordinates
  const nearNisantasi = findNearestDistrict(41.0520, 28.9950);
  assert.strictEqual(nearNisantasi.id, 'sisli-nisantasi');
});

test('mapPriceLevel - translates Google Places price levels', () => {
  assert.strictEqual(mapPriceLevel('PRICE_LEVEL_INEXPENSIVE'), 1);
  assert.strictEqual(mapPriceLevel('PRICE_LEVEL_MODERATE'), 2);
  assert.strictEqual(mapPriceLevel('PRICE_LEVEL_EXPENSIVE'), 3);
  assert.strictEqual(mapPriceLevel('PRICE_LEVEL_VERY_EXPENSIVE'), 4);
  assert.strictEqual(mapPriceLevel(undefined), 2);
  assert.strictEqual(mapPriceLevel('OTHER'), 2);
});

test('VenueService - offline fallback returns 15 100% organic venues with zero sponsors when no API key', async () => {
  const service = new VenueService(undefined); // No API key
  const deck = await service.getVenuesForDistrict('kadikoy-moda');

  assert.strictEqual(deck.length, 15);
  // Zero sponsored entries across the entire deck
  for (const venue of deck) {
    assert.strictEqual(venue.isSponsored, undefined);
    assert.strictEqual(venue.sponsorBadge, undefined);
    assert.ok(venue.name.length > 0);
    assert.ok(venue.rating > 0);
    assert.ok(venue.photoUrl.length > 0);
  }
});

test('VenueService - resolveLocationAndVenues handles valid district ID', async () => {
  const service = new VenueService(undefined);
  const result = await service.resolveLocationAndVenues('besiktas-carsi');

  assert.strictEqual(result.location.districtId, 'besiktas-carsi');
  assert.strictEqual(result.location.label, 'Beşiktaş, Çarşı');
  assert.strictEqual(result.location.isGps, false);
  assert.strictEqual(result.venues.length, 15);
  assert.strictEqual(result.venues[1].isSponsored, undefined);
});

test('VenueService - resolveLocationAndVenues handles GPS coordinates', async () => {
  const service = new VenueService(undefined);
  const result = await service.resolveLocationAndVenues(undefined, {
    lat: 41.0526,
    lng: 28.9945, // Nişantaşı coords
  });

  assert.strictEqual(result.location.districtId, 'sisli-nisantasi');
  assert.strictEqual(result.location.isGps, true);
  assert.strictEqual(result.venues.length, 15);
  assert.strictEqual(result.venues[1].isSponsored, undefined);
});

test('VenueService - caches results in-memory avoiding recalculation', async () => {
  const service = new VenueService(undefined);
  const deck1 = await service.getVenuesForDistrict('kadikoy-moda');
  const deck2 = await service.getVenuesForDistrict('kadikoy-moda');

  // Exact same array reference returned from in-memory cache
  assert.strictEqual(deck1, deck2);
});

test('balanceDeckDiversity - alternates culinary categories and eliminates consecutive same-type cards', () => {
  const clusteredVenues = [
    { id: '1', name: 'Kebapçı Hasan', category: 'Kebab Shop', rating: 4.8, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '2', name: 'Ciğerci Mehmet', category: 'Kebab Shop', rating: 4.7, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '3', name: 'Burger Lab', category: 'Fast Food Restaurant', rating: 4.6, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '4', name: 'Zırh Kebap', category: 'Kebab Shop', rating: 4.5, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '5', name: 'Moda Pizza', category: 'Italian Restaurant', rating: 4.7, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '6', name: 'Asuman Çikolata', category: 'Chocolate Shop', rating: 4.9, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '7', name: 'Çiya Sofrası', category: 'Turkish Restaurant', rating: 4.6, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '8', name: 'McDonalds', category: 'Fast Food Restaurant', rating: 4.0, reviewCount: 100, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
  ];

  const balanced = balanceDeckDiversity(clusteredVenues, 8);
  assert.strictEqual(balanced.length, 8);

  // Check that the first two items do NOT have the same category
  const cat0 = categorizeVenue(balanced[0]);
  const cat1 = categorizeVenue(balanced[1]);
  assert.notStrictEqual(cat0, cat1, 'First two cards must have distinct culinary categories');
});

test('cleanTurkishVenueName - normalizes all-caps and ASCII typos to proper Turkish orthography', () => {
  assert.strictEqual(cleanTurkishVenueName('uzum resturan'), 'Üzüm Restoran');
  assert.strictEqual(cleanTurkishVenueName('BİRBİÇER KEBAP'), 'Birbiçer Kebap');
  assert.strictEqual(cleanTurkishVenueName('Sirdanci Bedo'), 'Şırdancı Bedo');
  assert.strictEqual(cleanTurkishVenueName('CİGERCİ MEMET USTA'), 'Ciğerci Memet Usta');
  assert.strictEqual(cleanTurkishVenueName('Borekci Riza'), 'Börekçi Rıza');
  assert.strictEqual(cleanTurkishVenueName('KAZANCILAR CARSISI'), 'Kazancılar Çarşısı');
  assert.strictEqual(cleanTurkishVenueName("McDonald's Adana Galleria"), "McDonald's Adana Galleria");
  assert.strictEqual(cleanTurkishVenueName('KFC Kadıköy'), 'KFC Kadıköy');
  assert.strictEqual(cleanTurkishVenueName('ASUMAN ÇİKOLATA VE KAHVE'), 'Asuman Çikolata ve Kahve');
});

test('classifyCuisineText & getSmartFoodPhoto - maps categories deterministically and avoids false ital match', () => {
  assert.strictEqual(classifyCuisineText('Fırın', 'Börekçi Rıza'), 'cafe_tatli');
  assert.strictEqual(classifyCuisineText('Fast food lokantası', "McDonald's Adana"), 'burger_fast');
  assert.strictEqual(classifyCuisineText('İtalyan Restoranı', 'Moda Pizza'), 'pizza_italyan');
  assert.strictEqual(classifyCuisineText('Kebap Restoranı', 'Yeşil Kapı Kebap'), 'kebap_et');
  // Must not false-match "ital" inside "dijital" or "vital"
  assert.strictEqual(classifyCuisineText('Restoran', 'Dijital Mutfak'), 'dunya_diger');
  assert.strictEqual(classifyCuisineText('Restoran', 'Vital Bowl'), 'dunya_diger');

  const photoA1 = getSmartFoodPhoto('Fırın', 'Börekçi Rıza', 'place_1');
  const photoA2 = getSmartFoodPhoto('Fırın', 'Börekçi Rıza', 'place_1');
  assert.strictEqual(photoA1, photoA2);
  assert.ok(CATEGORY_FOOD_PHOTOS.cafe_tatli.includes(photoA1));

  const burgerPhoto = getSmartFoodPhoto('Fast food', "McDonald's", 'place_2');
  assert.ok(CATEGORY_FOOD_PHOTOS.burger_fast.includes(burgerPhoto));
});

test('balanceDeckDiversity - excludes AVM, supermarket, and non-food venues', () => {
  const mixed = [
    { id: '1', name: 'Çetinkaya', category: 'Alışveriş merkezi', rating: 3.9, reviewCount: 7900, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '2', name: 'Börekçi Rıza', category: 'Fırın', rating: 4.2, reviewCount: 2800, priceLevel: 1 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '3', name: 'Migros', category: 'Süpermarket', rating: 4.0, reviewCount: 500, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
    { id: '4', name: 'Yeşil Kapı Kebap', category: 'Kebap Restoranı', rating: 4.7, reviewCount: 6200, priceLevel: 2 as const, address: 'X', location: { lat: 0, lng: 0 }, photoUrl: 'x' },
  ];

  const balanced = balanceDeckDiversity(mixed, 10);
  assert.strictEqual(balanced.length, 2);
  assert.ok(balanced.every((v) => v.name !== 'Çetinkaya' && v.name !== 'Migros'));
});

test('fetchGooglePlacesNearby - requests places.primaryType in field mask and filters non-food primary types', async () => {
  const originalFetch = globalThis.fetch;
  let capturedFieldMask = '';

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const headers = (init?.headers || {}) as Record<string, string>;
    capturedFieldMask = headers['X-Goog-FieldMask'] || '';
    return new Response(
      JSON.stringify({
        places: [
          {
            id: 'dept_1',
            displayName: { text: 'Çetinkaya' },
            primaryType: 'department_store',
            primaryTypeDisplayName: { text: 'Department Store' },
            formattedAddress: 'Seyhan, Adana',
            location: { latitude: 36.99, longitude: 35.32 },
            rating: 3.9,
            userRatingCount: 7900,
          },
          {
            id: 'bakery_1',
            displayName: { text: 'Börekçi Rıza' },
            primaryType: 'bakery',
            primaryTypeDisplayName: { text: 'Bakery' },
            formattedAddress: 'Seyhan, Adana',
            location: { latitude: 36.991, longitude: 35.321 },
            rating: 4.2,
            userRatingCount: 2800,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const venues = await fetchGooglePlacesNearby(36.99, 35.32, 'fake-api-key');
    assert.ok(capturedFieldMask.split(',').includes('places.primaryType'));
    assert.strictEqual(venues.length, 1);
    assert.strictEqual(venues[0].name, 'Börekçi Rıza');
    assert.ok(CATEGORY_FOOD_PHOTOS.cafe_tatli.includes(venues[0].photoUrl));
  } finally {
    globalThis.fetch = originalFetch;
  }
});


