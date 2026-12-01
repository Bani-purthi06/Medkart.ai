# Price anomaly detector evaluation

3000 generated listings, 289 planted anomalies (above ceiling, deep discount, overpriced).

| Method | Precision | Recall | F1 | False positive rate |
|---|---|---|---|---|
| Isolation Forest + ceiling rule (what the app uses) | 0.993 | 1.000 | 0.997 | 0.001 |
| Ceiling rule alone | 1.000 | 0.661 | 0.796 | 0.000 |
| Isolation Forest alone (below-ceiling flags) | 0.980 | 0.339 | 0.504 | 0.001 |
| Baseline: more than 35% from median | 0.992 | 0.848 | 0.914 | 0.001 |

**Reading this:** the ceiling rule catches regulatory breaches; the model adds the unusual prices below the ceiling.

**Limitation:** the listings and labels are generated, so these numbers show the method works as designed.
They say nothing about accuracy on real pharmacy data; that needs a labelled set of real listings.
