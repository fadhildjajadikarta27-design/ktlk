# Asset provenance

| Asset | Origin |
| --- | --- |
| Isometric terrain, décor, characters, furnishings, buildings, animation frames | Original geometry, colors and texture code authored for Kotaloka in `src/game/art.ts` |
| Map layouts and terrain editor sheet | Original seeded layouts in `scripts/maps.mjs`, exported to `public/maps/` |
| Wordmark tile, minimap, product illustrations and dummy QRIS pattern | Original in-project UI artwork in `public/mark.svg` and `src/ui.tsx` |
| UI icons | Lucide React under ISC with MIT-licensed Feather portions. Both notices ship with the pinned npm package. |
| Sound | Original synthesized cues in `src/game/audio.ts` |
| Typography | System-provided typefaces. The app distributes no font files. |

Store and product names, packaging illustrations, stock, shipment terms and QRIS graphic are fictional demo fixtures.

The static build includes `dist/licenses.md` with packaged runtime dependency notices.
