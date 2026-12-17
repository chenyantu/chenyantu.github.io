# Kitty Express: No Overtime!

Open `index.html` in a modern browser (keeping the `assets/` folder beside it), or open the standalone single-file `Kitty-Express.html`. Both editions work 100% offline with zero dependencies.

## What's Inside

- **5-Day Story Workweek (Mon–Fri)**: Progressive campaign introducing Bulk ×3 bundles, Heart stickers, Rescuable Cats, Heavy ×2 crates, Express fast overtaking parcels, Mislabelled Flip boxes, 6 Boss Mails, and a Friday 5-arrow Final Parcel showdown.
- **4 Shift Modes**:
  - **Story (5-Day Week)**: Unlock days Mon–Fri, earn S/A/B/C grade stamps on your Pay Slip.
  - **Sprint (30s · Fair)**: Fixed 30-box sequence with real-time PB Pace tracker (`PB +...`).
  - **Daily Shift (Daily Seed)**: Deterministic 40-box seeded shift per calendar date with shareable Emoji Pay Slip copy.
  - **Endless (Roguelite)**: Escalating truck waves with a **3-card workplace perk draft** every 30 seconds (12 stackable cards).
- **Break Room Locker (Meta-Progression)**:
  - Earn **Fish Coins (🐟)** from every Pay Slip.
  - Buy & equip up to **2 Desk Perks** (Grip Pads, Catnip Espresso, Excuse Slip, Overtime Pay, Tuna Magnet, Steel Stamp; automatically disabled in Fair modes).
  - Unlock **4 Ginger Outfits** rendered live in SVG (Courier Cap, Top Cat Crown, Tuna Chef, Sunset Shades).
  - Discover **8 Collectible Cats** in the **Cat-alog** and earn **8 Employee Badges**.
- **Game Feel, Audio & Polish**:
  - Forgiving **EARLY save zone** (pressing the right bin slightly early keeps your heart and combo).
  - Crisp `3-2-1` clock-in countdown & safe resume buffer after Pause, Boss Mail, and Card Drafts.
  - Procedural Web Audio **lo-fi warehouse BGM** with dynamic **Fever** layer (`combo >= 15`), hitstop punch, and independent BGM/SFX volume sliders.
  - Full **English / 中文** instant language toggle, distinct colorblind-friendly parcel silhouettes, and cleaned-up mobile portrait HUD with inline mute.

## Development

- `meta.js`: Campaign days, perks, outfits, Cat-alog, badges, roguelite cards, seeded PRNG, bilingual i18n, grading & localStorage persistence.
- `audio.js`: Procedural Web Audio BGM sequencer & SFX synth.
- `shift.js`: Pure DOM-independent shift simulation.
- `art.js`: Distinct silhouette SVG parcel renderer.
- `crew.js`: Animated SVG characters (Ginger with outfits & Fever aura + Mr. Whiskers).
- `app.js`: Input, rendering, modals, Locker, and audio integration.
- Run `node checks.cjs` for automated simulation checks and `node pack.js` to rebuild `Kitty-Express.html`.
