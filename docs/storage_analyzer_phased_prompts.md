# [RETIRED] Phased AI Agent Prompts: Fixing "Inside the Data Volume" Categorization, UI & Space Management

> **Status: RETIRED & SUPERSEDED**
>
> This document has been retired. All architectural findings, data models, snapshot management patterns, and interactive storage features have been merged into and superseded by the canonical plan:
>
> 👉 **[docs/maclean/STORAGE-IMPROVEMENT-PLAN.md](./maclean/STORAGE-IMPROVEMENT-PLAN.md)** (Mac Clean — Storage Improvement Plan v2)
>
> All 8 phases of the Storage Improvement Plan have been fully implemented across Stackroost:
>
> 1. **Phase 1**: Safety & Correctness Bugs (residual math fix, physical block measurement, bundle ID ghost detection, protected path enforcement).
> 2. **Phase 2**: Execution Hygiene & Guard Hardening (APFS snapshot enumeration, timeout gates, mutation confirmations).
> 3. **Phase 3**: Unified APFS-Aware Scanner (`StorageIndex` with hardlink deduplication, clone detection, fast multi-threaded hierarchy).
> 4. **Phase 4**: Interactive Space Explorer (`SpaceExplorer` miller-column tree, sorting, drilldowns, breadcrumbs).
> 5. **Phase 5**: Developer Catalog Expansion (`storage_engines` shared extraction for Ollama, VS Code, pnpm, uv; container & VM coverage; toolchains).
> 6. **Phase 6**: Growth Tracking ("What ate my disk?", daily and hourly dual-ring trend snapshots, threshold alerts).
> 7. **Phase 7**: Large Files, Duplicates, Native Trash (`NSFileManager.trashItem` with Put Back support, APFS clone & hardlink deduplication, full app uninstaller with bundle artifact discovery).
> 8. **Phase 8**: Cleanup UX (grouped by `SafetyClass`, pre-clean impact analysis, live open-app graceful termination via `osascript`, cross-links).
