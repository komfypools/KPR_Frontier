# Haven SpaceTool runtime inspection fix — v0.6.173

Fixes a runtime ReferenceError in the live spatial inspector. The inspector now constructs an ancestry chain within the object-add scope before deriving logical building roots, inherited metadata, ancestor IDs, and descendant collider/walkable registrations. A regression test executes the inspector function against a representative registered building root and child collider.

The fix restores the inspector's ability to produce a meaningful registered-object report; it does not establish complete live-scene coverage or mesh-level collision correctness. See [the saved physical-world inspection report](audits/PHYSICAL_WORLD_INSPECTION_v0.6.173.md) and [the running findings register](PHYSICAL_WORLD_FINDINGS_REGISTER.md).
