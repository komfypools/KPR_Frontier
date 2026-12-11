# Haven SpaceTool logical-building inspection — v0.6.170

## Logical building identity
- Haven's two walk-up storefronts now publish stable world identities as logical building roots, with feature inventories for walls, roof, floor, doors, windows and interior.
- Whizz's Dance House publishes its own stable building identity and records its open-front design explicitly.
- The inspector follows object ancestry to inherit logical structure names, categories and feature metadata for collider meshes.
- Collision and walkable registration are checked across the logical root and its descendants.
- AABB comparisons ignore parent/child and same-building component pairs, preventing a building from being reported as overlapping itself.

## Current findings and limits
The storefronts are currently represented as incomplete billboard structures: their feature metadata records absent walls, floor, doors, windows and interior. This is evidence from the construction code, not a mesh-level visual inspection. The audit still uses registered entities/colliders and broad-phase AABBs; it does not inspect arbitrary unregistered scene geometry or perform triangle-level penetration tests.

## API
KeplerReach.spatialInspection.inspect(), audit(), analyze(entries), exportJSON().
