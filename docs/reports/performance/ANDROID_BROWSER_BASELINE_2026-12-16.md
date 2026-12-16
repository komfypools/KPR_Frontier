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

## Raw results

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

## Aggregated comparison

| Metric | Collapsed mean | Expanded mean |
|---|---:|---:|
| Average FPS | 48.055 | 47.990 |
| Frames >50 ms per 30-second sample | 112.5 | 96.0 |
| Frames >100 ms per 30-second sample | 0.5 | 1.5 |
| Used JS heap at sample end | 164.4 MB | 126.7 MB |

Average FPS differs by only **0.065 FPS** between states. This is too small to support a claim that expanding SpaceTool materially reduces average frame rate. The expanded samples also do not show a consistent worsening in long-frame counts: one is notably better than the collapsed captures, while the second is similar.

All four captures show a p99 frame interval of approximately 66.7 ms. The repeated long-frame tail is therefore a more useful next investigation target than average FPS. The median is 16.7 ms, indicating that the high tail is intermittent rather than every frame being slow.

## Findings

1. **SpaceTool expansion is not currently implicated.** Collapsed and expanded average FPS are effectively identical under these conditions.
2. **Long-frame behavior is repeatable.** Each capture has a p99 near 66.7 ms; 79–114 frames per sample exceeded 50 ms.
3. **No observed entity growth.** The One World count remained exactly 1,791 in every capture.
4. **No page errors were observed.**
5. **Heap endpoint readings vary substantially.** Used heap ranged from 106.5 MB to 192.1 MB. These are single endpoint readings, not a time series; they cannot establish a leak or memory pressure. Browser garbage collection and heap resizing may affect them.
6. **The probe has important limits.** RAF cadence measures delivered animation-frame intervals, not CPU utilization, GPU utilization, input latency, rendering cost, or the specific code responsible for a stall. It can also reflect display refresh behavior, browser scheduling, thermal/power management, and other foreground-device conditions.

## Decision

Do not reduce the One World entity count, remove world objects, or rewrite SpaceTool based on these captures. There is no evidence that entity growth or the expanded Surveyor explains the observed behavior.

The next diagnostic step should add passive Long Tasks API observation (where supported), recording long-task count, durations, and attribution metadata alongside the RAF sample. It should also record whether the API is supported, so unsupported browsers do not produce misleading zero counts. A follow-up paired test should use the same location, camera, browser, network, and foreground conditions.

A full performance acceptance milestone remains open until the source of the long-frame behavior is better characterized and representative gameplay/input responsiveness is tested. This baseline is evidence, not a pass for overall gameplay performance.

## Source captures

The four source JSON reports were supplied directly by the user in the project conversation on 2026-12-16:

- `collapsed`: 00:54:39.135Z – 00:55:15.480Z
- `collapsed 2`: 00:58:30.607Z – 00:59:05.799Z
- `expanded`: 00:59:59.956Z – 01:00:33.736Z
- `expanded 2`: 01:01:10.154Z – 01:01:41.728Z

All samples reported runtime `0.6.194`.
