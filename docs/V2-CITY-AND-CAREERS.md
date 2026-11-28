# KOTALOKA V2

Visual target: warm hand-painted 2D isometric Indonesian city, based on the supplied cinematic reference. The video is a reference, not a game asset.

## City
192×192 target tile grid; chunk-rendered terrain and objects, spatial index, map-bound camera and pinch zoom. Preserve stable portal IDs and migrate existing saved coordinates before replacing the district. Districts: housing, employment, park, culinary, city center, brand retail, UMKM, mall, expansion. Merchant plots use stable IDs and server-owned configuration. No real brands are implied to have signed up. No real payment in the demo.

## Career system
- Cleaning Service: 30000 KC / 120 seconds; Cleaning
- Security: 40000 KC / 180 seconds; Security
- Petani: 45000 KC / 180 seconds; Farming
- Nelayan: 50000 KC / 180 seconds; Fishing
- Kasir: 55000 KC / 180 seconds; Cashier
- Kurir: 60000 KC / 240 seconds; Logistics
- Barista: 65000 KC / 240 seconds; Brewing
- Shopkeeper: 75000 KC / 240 seconds; Retail
- Ojek Online: 80000 KC / 300 seconds; Driving
- Chef: 90000 KC / 300 seconds; Cooking

Rank progression: 1–4 Trainee, 5–9 Junior, 10–19 Senior, 20–34 Supervisor, 35–49 Manager, 50+ Expert. 100 XP per level; multipliers 1, 1.2, 1.5, 1.8, 2.2, 2.5. Preserve global rolling wage cap. All ten careers have implemented task loops in the development branch: nine public workplaces and the original shopkeeper route. Each public job has three stations and server-validated task order. Browser playtesting of every career and native Telegram performance remain release checks.

## Interaction
Portal entry/exit uses existing server-validated enter command directly, without confirmation. Payments still require explicit confirmation. Update browser regression tests before release.
