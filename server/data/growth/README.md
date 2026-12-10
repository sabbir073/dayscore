# Child growth reference data (M32)

Imported once by `server/src/seed/seed-p3.ts` (`phase3Kids`) into `GrowthStandard`. After that a medical reviewer
approves the import in Admin > Kids (until then the app shows the "pending review" note on charts).

| File | What | Source | Licence |
|---|---|---|---|
| who-growth.json.gz `standards` | WHO Child Growth Standards 2006, 0-5 years: weight-for-age, length/height-for-age, head circumference-for-age, BMI-for-age (daily LMS), weight-for-length (45-110 cm) and weight-for-height (65-120 cm), both sexes | WHO, https://www.who.int/tools/child-growth-standards ; LMS values as bundled in the npm package `who-growth-standards` 1.0.1 (MIT code, WHO data, generated from the WHO expanded tables) | WHO data, reproduced for computation with attribution; not endorsed by WHO |
| who-growth.json.gz `reference` | WHO Growth Reference 2007, 5-19 years: height-for-age and BMI-for-age (61-228 months), weight-for-age (61-120 months), monthly LMS | WHO, https://www.who.int/tools/growth-reference-data-for-5to19-years ; WHO expanded tables as shipped in the npm package `who-growth` 1.7.0 | As above |
| who-check.json | 40 values from the WHO published percentile tables (P3/P15/P50/P85/P97), used only by the tests | WHO percentile tables (tab_*_p_*.xlsx) | As above |

The vaccine schedule follows the Bangladesh EPI schedule (DGHS) and must be checked row by row by a reviewer before it
is shown as reviewed. Development milestones are written in plain words from the public CDC "Learn the Signs. Act Early."
(2022) and WHO milestone lists.
