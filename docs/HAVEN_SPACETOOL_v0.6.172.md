# Haven SpaceTool comparison correction — v0.6.172

Corrects the building/building broad-phase comparison to treat its two logical-root lists as one unordered set. This prevents mirrored A/B and B/A reports when independently prepared arrays are compared. The logical-root filtering and per-root finding behavior from v0.6.171 are retained.
