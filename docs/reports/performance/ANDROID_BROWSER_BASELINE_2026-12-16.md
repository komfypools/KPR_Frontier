# KEPLER REACH Android Browser Performance Baseline — 2026-12-16

## Status

**Phone baseline capture milestone: PASS.**  
**Performance diagnosis / optimization milestone: OPEN.**

Four 30-second foreground requestAnimationFrame captures were supplied from the live CyTube room on runtime **0.6.194**, using a Qualcomm Adreno 730 graphics renderer. Two captures were taken with SpaceTool collapsed and two with it expanded. The world entity count remained **1,791** before and after every capture, and every capture reported zero page errors.

This establishes a repeatable device-specific baseline and a useful collapsed-versus-expanded comparison. It does not identify the source of long frames or constitute a full CPU/GPU profiler.

## Test environment

- Target: `https://cytu.be/r/Kepler-Frontier`
- Runtime: `0.6.194`
- Browser UA: Chromium 159 on Linux ARM64-compatible platform string (`Linux armv81`)
- Reported hardware concurrency: 8
- Reported device memory: 8 GB
- Graphics: Google Inc. (Qualcomm), ANGLE / Qualcomm Adreno 730 / OpenGL ES 3.2
- Screen: 832 × 384; viewport: 980 × 387; DPR: 2.8125; landscape
- Sample: 3-second warm-up followed by 30 seconds of foreground RAF sampling
- World count: 1,791 at both ends of all four captures

The user agent does not reliably identify the specific Android browser brand, so this report records the browser as Chromium-based rather than asserting Brave or another brand.

## Original RAF baseline results

| Metric | Collapsed 1 | Collapsed 2 | Expanded 1 | Expanded 2 |
|---|---:|---:|---:|---:|
| Average FPS | 48.19 | 47.92 | 47.85 | 48.13 |
| Median frame interval | 16.7 ms | 16.7 ms | 16.7 ms | 16.7 ms |
| p95 frame interval | 66.6 ms | 66.6 ms | 58.3 ms | 66.6 ms |
| p99 frame interval | 66.7 ms | 66.7 ms | 66.7 ms | 66.7 ms |
| Frames >16.7 ms | 580 | 530 | 472 | 537 |
| Frames >33.3 ms | 120 | 120 | 134 | 118 |
| Frames >50 ms | 111 | 114 | 79 | 113 |
| Frames >100 ms | 1 | 0 | 2 | 1 |
| Used JS heap | 136.7 MB | 192.1 MB | 106.5 MB | 146.9 MB |
| Total JS heap | 163.8 MB | 207.4 MB | 130.1 MB | 161.8 MB |
| World entities before/after | 1,791 / 1,791 | 1,791 / 1,791 | 1,791 / 1,791 | 1,791 / 1,791 |
| Page errors | 0 | 0 | 0 | 0 |

## Original aggregated comparison

| Metric | Collapsed mean | Expanded mean |
|---|---:|---:|
| Average FPS | 48.055 | 47.990 |
| Frames >50 ms per 30-second sample | 112.5 | 96.0 |
| Frames >100 ms per 30-second sample | 0.5 | 1.5 |
| Used JS heap at sample end | 164.4 MB | 126.7 MB |

Average FPS differs by only **0.065 FPS** between states. This is too small to support a claim that expanding SpaceTool materially reduces average frame rate. The expanded samples also do not show a consistent worsening in long-frame counts: one is notably better than the collapsed captures, while the second is similar.

All four captures show a p99 frame interval of approximately 66.7 ms. The repeated long-frame tail is therefore a more useful next investigation target than average FPS. The median is 16.7 ms, indicating that the high tail is intermittent rather than every frame being slow.

## Long Tasks diagnostic follow-up

A passive Long Tasks API diagnostic was then run on the same live runtime and device profile. This follow-up is the authoritative paired collapsed-versus-expanded comparison because the user explicitly confirmed that the SpaceTool panel was visibly expanded throughout both included expanded captures.

Two additional expanded captures were excluded from this comparison because the user could not confirm that the panel was open during those runs.

### Accepted diagnostic captures

| Metric | Collapsed diagnostic 1 | Collapsed diagnostic 2 | Expanded diagnostic 3 | Expanded diagnostic 4 |
|---|---:|---:|---:|---:|
| Average FPS | 48.41 | 48.36 | 47.56 | 48.33 |
| Frames | 1,453 | 1,451 | 1,427 | 1,450 |
| Median frame interval | 16.7 ms | 16.7 ms | 16.7 ms | 16.7 ms |
| p95 frame interval | 66.6 ms | 66.6 ms | 66.6 ms | 66.6 ms |
| p99 frame interval | 66.7 ms | 66.7 ms | 66.7 ms | 66.7 ms |
| Used JS heap | 118.9 MB | 144.0 MB | 146.7 MB | 80.8 MB |
| World entities before/after | 1,791 / 1,791 | 1,791 / 1,791 | 1,791 / 1,791 | 1,791 / 1,791 |
| Page errors | 0 | 0 | 0 | 0 |

All four diagnostic captures reported runtime `0.6.194`, the same Chromium 159 UA, Adreno 730 renderer, 832 × 384 screen, 980 × 387 viewport, DPR 2.8125, landscape orientation, 8 logical cores, and 8 GB reported device memory.

### Diagnostic aggregate

| Metric | Collapsed mean | Confirmed expanded mean |
|---|---:|---:|
| Average FPS | 48.385 | 47.945 |
| Difference | — | **−0.440 FPS (−0.91%)** |
| Median frame interval | 16.7 ms | 16.7 ms |
| p95 frame interval | 66.6 ms | 66.6 ms |
| p99 frame interval | 66.7 ms | 66.7 ms |

The confirmed expanded state averaged approximately **0.44 FPS (0.91%)** below the collapsed state. This is a small difference and does not establish a meaningful SpaceTool expansion penalty. The median, p95, and p99 frame intervals were identical across the two state groups.

### Long-task observations and limitations

The diagnostic's returned excerpts contain Long Tasks entries with durations in the approximate 66–76 ms range. The attribution records shown in the supplied excerpts identify the containing context as a window, but the task name is `unknown` and container name/ID are null.

The user-provided JSON excerpts were truncated around the sample's overflow/Long Tasks summary. Consequently, the complete long-task count, total duration, maximum, p95, and full entry list cannot be independently calculated from the supplied text. Do not infer these aggregate values from the few visible entries.

The diagnostic confirms that long main-thread tasks occur, but it does not identify their source. It is not a CPU/GPU profiler and does not measure input latency or directly attribute frame stalls to a game subsystem.

### Diagnostic decision

Do not rewrite SpaceTool, reduce One World entities, or remove world objects based on these results. The confirmed paired diagnostic comparison does not show a meaningful average-frame-rate or frame-time-tail penalty from expanding SpaceTool. Entity count remained stable and no page errors were observed.

The recurring long-frame tail remains the next investigation target. A future diagnostic should preserve the full Long Tasks summary and entries, and use a browser profiler or narrowly scoped instrumentation if source attribution is needed. Any profiling should remain passive and should compare equivalent gameplay conditions.

## Findings

1. **SpaceTool expansion is not currently implicated.** The original and follow-up comparisons both show very similar average FPS between collapsed and expanded states. The confirmed diagnostic difference is only 0.44 FPS (0.91%).
2. **Long-frame behavior is repeatable.** The original captures show p99 near 66.7 ms. The accepted diagnostic captures show identical median, p95, and p99 frame intervals in both states.
3. **Long Tasks are observed but unattributed.** Visible entries are approximately 66–76 ms, with `unknown` task attribution. Truncated report excerpts prevent calculation of complete Long Tasks aggregates.
4. **No observed entity growth.** The One World count remained exactly 1,791 in every original and accepted diagnostic capture.
5. **No page errors were observed.**
6. **Heap endpoint readings vary substantially.** Original used heap ranged from 106.5 MB to 192.1 MB; accepted diagnostic readings ranged from 80.8 MB to 146.7 MB. These are single endpoint readings, not a time series; they cannot establish a leak or memory pressure. Browser garbage collection and heap resizing may affect them.
7. **The probe has important limits.** RAF cadence measures delivered animation-frame intervals, not CPU utilization, GPU utilization, input latency, rendering cost, or the specific code responsible for a stall. It can also reflect display refresh behavior, browser scheduling, thermal/power management, and other foreground-device conditions.

## Decision

Do not reduce the One World entity count, remove world objects, or rewrite SpaceTool based on these captures. There is no evidence that entity growth or the expanded Surveyor explains the observed behavior.

The next diagnostic step should focus on source attribution for the recurring long tasks, ideally using a browser performance profile or narrowly scoped instrumentation. A full performance acceptance milestone remains open until the source of the long-frame behavior is better characterized and representative gameplay/input responsiveness is tested. This baseline is evidence, not a pass for overall gameplay performance.

## Source captures

The original four RAF reports were supplied directly by the user in the project conversation on 2026-12-16:

- `collapsed`: 00:54:39.135Z – 00:55:15.480Z
- `collapsed 2`: 00:58:30.607Z – 00:59:05.799Z
- `expanded`: 00:59:59.956Z – 01:00:33.736Z
- `expanded 2`: 01:01:10.154Z – 01:01:41.728Z

The four accepted diagnostic reports were supplied directly by the user in the project conversation on 2026-12-16:

- `collapsed-diagnostic-1`: 01:12:25.704Z – 01:12:57.348Z
- `collapsed-diagnostic-2`: 01:14:11.312Z – 01:14:43.131Z
- `expanded-diagnostic-3` (user confirmed panel visibly expanded): 01:20:07.894Z – 01:20:39.801Z
- `expanded-diagnostic-4` (user confirmed panel visibly expanded): 01:22:46.552Z – 01:23:17.688Z

Two other expanded diagnostic runs were excluded because the user was unsure whether the panel was open:

- `expanded-diagnostic-1`: 01:16:16.369Z – 01:16:48.109Z
- `expanded-diagnostic-2`: 01:18:10.980Z – 01:18:42.343Z

All supplied samples reported runtime `0.6.194`.
