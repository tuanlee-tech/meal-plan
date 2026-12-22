# Apply macro scaling as an explicit command instead of a read-time transform

Because Phase 2 lets users directly edit **Menu Plans**, **Meals**, and **Meal Entries**, scaling a **Menu Plan** to match a **Macro Target** runs as an explicit user-triggered command (with live preview and undo) that writes concrete quantities into the active **Menu Plan** using each **Food Item**'s macro role, rather than mutating quantities silently when displaying the menu.

## Considered Options

- **Implicit read-time scaling on top of user-edited menus**: keeps a single base menu, but creates dual-truth confusion where manual edits to a **Meal Entry** appear altered or immediately overridden whenever the **Macro Target** changes.

## Consequences

- Manual edits to **Meal Entries** always stay exact until the user chooses to re-scale.
- Changing a **Macro Target** immediately updates target comparisons and offers a one-tap scaling preview without altering saved meal quantities.
- User-created **Food Items** participate in macro scaling through their assigned macro role rather than hardcoded item identifiers.
