# Haven SpaceTool logical aggregation — v0.6.171

This release corrects the logical-building comparison pass introduced in v0.6.170. Registered collider components are grouped under their logical root for inter-building comparisons, with the root object's bounds preferred when available. Parent/child and same-root component comparisons are suppressed. Building feature and required-registration findings are emitted once per logical root rather than once per collider mesh.

This avoids treating a building's walls, roof and root as multiple independent buildings. Railway/spaceport and settlement/railway checks also compare logical representatives where a registered root exists. Coverage remains registered-object-only and broad-phase AABB.
