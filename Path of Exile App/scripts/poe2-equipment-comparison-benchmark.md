# Equipment comparison benchmark

Run from the app directory on Node 22.18+ with the checked-in renderer catalogs. The script reads local JSON and prints to stdout. It needs no server, browser, build, live profile or report directory.

```powershell
node --experimental-strip-types scripts/poe2-equipment-comparison-benchmark.mjs --check
node --experimental-strip-types scripts/poe2-equipment-comparison-benchmark.mjs
```

Use the first command for assertions alone. For timing, close other heavy jobs and run the second command in a fresh process. Compare like environments and the printed input fingerprint. The benchmark imposes no latency thresholds.

## Work per sample

The two interactive cases use the supported Doctor fixture with both rings, protection enabled, enemy 0 and campaign penalty −30. Goals are 3,069 Life and 75% each for fire, cold and lightning. The structured level 82 Iron Ring has +120 Life, +28 Strength and +31% cold resistance.

- **select** calls `compareAllWithProtection` once. Both destinations reach 3,074 Life. The first misses fire and lightning, the second misses cold. The implementation shares one baseline across two destination evaluations.
- **rolls** measures the extra work after selecting ring two. Like CompareSlots, it calls `resistanceRollThreshold` for fire, cold, lightning and chaos. Chaos exits without a goal. Only cold returns a threshold. It checks the original plus five rolls (31–35), each through a separate protected comparison. Effective cold rises from 71% to 75% in steps of one percentage point. Only 35 meets all goals.
- **rank-N** calls `rankEquipmentLife` once on a separate research workload. Remove ring one, set penalty and enemy to zero, then supply N independent copies of a level 82 Iron Ring with minimum IncreasedLife1 and distinct IDs. One baseline plus N replacements produce stable ties at 2,902 Life (+11). All candidates proceed through evaluation.

These call counts follow the source at the stated revision. No instrumentation runs inside the public APIs. An untimed mixed batch checks that a gain sorts ahead of an unchanged 2,891 Life result and an illegal level requirement is denied. Missing campaign rewards are checked separately. Both denials require matching reasons and no rank or delta. The script compares serialized inputs before and after the run and checks control inputs separately.

## Local observation

Base `b3f74b6cb9a09a9fae6f7c3dafd9a54350418573`, Windows x64 10.0.26300, AMD Ryzen 7 7700X (16 logical CPUs), 31 GiB reported RAM, Node 22.22.0, V8 12.4.254.21-node.33. Input SHA-256 `e651184fdf47b9ec07cb90e46f3591ad3f8cd27e0d721b2d9d105aac27f50c54`.

After loading fixtures and one correctness pass, each case gets five warm-ups and 30 measured calls. The starting case rotates each round. Each interval covers the synchronous API workload only. Assertions follow each call outside the timer. Median averages the middle pair, p95 uses nearest rank (29th of 30), variance uses the sample denominator (29).

| Case | Median ms | p95 ms | Min ms | Max ms | Variance ms² |
| --- | ---: | ---: | ---: | ---: | ---: |
| select | 34.36 | 51.51 | 29.51 | 59.69 | 42.60 |
| rolls | 668.25 | 739.96 | 609.57 | 788.43 | 1,816.96 |
| rank-1 | 20.77 | 28.99 | 18.21 | 32.67 | 12.45 |
| rank-10 | 116.30 | 174.43 | 105.00 | 203.63 | 456.34 |
| rank-100 | 1,071.16 | 1,419.40 | 992.32 | 1,424.11 | 16,257.22 |

## Interpretation and limits

In this run the optional roll request took about 19.4 times the median selection time. Three catalog parses and six protected comparisons occur in that request. Profile those operations separately before attributing the cost. The ranker is a different workload and its timings do not predict UI response time.

In [rank-equipment.ts](../renderer/src/features/poe2/optimization/rank-equipment.ts) lines 54–64, both catalog arrays pass through a record filter and an ID filter per valid candidate. All 1,892 bases and 498 uniques are records here. That gives 2 × (1,892 + 498) = 4,780 predicate visits per candidate, or 47,800 and 478,000 for the larger batches. This is a source-derived count for these inputs. It does not isolate elapsed time from full build evaluation or establish a benefit from indexing.

One warm process, one build and repeated tied candidates limit generalization. Runtime compilation, garbage collection and other machine activity can affect the tail. No forced GC, CPU isolation, React rendering, browser events, cold startup or production recommendations are included. Repeat across processes and representative builds before drawing broader conclusions.
