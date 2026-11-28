# UBUTUMIRE PLUS — Rwandan Heritage Theme

The visual identity uses a warm, editorial palette and original geometric motifs inspired by Rwandan imigongo painting, agaseke basket weaving and traditional textile banding. Motifs are decorative geometry only; they are not copies of sacred or culturally specific symbols.

## Palette (CSS variables)

| Token | Value | Use |
| --- | --- | --- |
| `--color-cream` | `#FAF5E9` | Main public background, homepage hero |
| `--color-ivory` | `#FAF8F2` | Secondary surfaces, cards |
| `--color-white` | `#FFFFFF` | Cards and clean dashboard surfaces |
| `--color-navy` | `#172554` | Headings, primary actions, footer |
| `--color-gold` | `#D4AF37` | Highlights, borders, dividers |
| `--color-text` | `#1F2937` | Body text |
| `--color-muted` | `#6B7280` | Supporting text |

Tailwind equivalents are exposed as `brand-*` tokens in `@theme` (`bg-brand-cream`, `text-brand-navy`, `border-brand-hairline`, etc.).

## Typography

- Headings: **Playfair Display** (`type-hero`, `type-section`, `type-page`, `font-serif`).
- Body: **Inter** (default sans font stack).

## Reusable decorative components

`src/components/heritage/HeritageMotifs.tsx` exports:

- `HeritagePattern` — repeatable imigongo, agaseke or textile geometry.
- `HeritageBand` — thin horizontal band for hero/footer edges and invitations.
- `HeritageDivider` — subtle section separator.
- `HeritageMark` / `HeritageCorner` — small ornaments for hero artwork and invitation covers.
- `CategoryMotif` / `resolveCategoryMotif` — category-card corner accents.

All motifs inherit `currentColor` and accept low opacity so they never dominate content. They are applied only to the homepage hero, section separators, footer edges, invitation template decorations and event-category illustrations.

## Notes

- Existing authentication, API routes, MariaDB/SQLite data, RSVP/QR flows and dashboard behavior are unchanged.
- Decorations are inline SVG with unique pattern IDs, so multiple instances on one page do not collide.
- `prefers-reduced-motion` and print styles remain respected.
