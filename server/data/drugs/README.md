# Registered medicines of Bangladesh

`dgda.tsv.gz`: 39,110 finished drug products from the DGDA drug registry, read on 2026-12-15 from the national
terminology server of DGHS (https://tr.ocl.dghs.gov.bd, source MoHFW/DGDA-Drugs, version v2.0.0), which is the
terminology service named in the Bangladesh Core FHIR guide
(https://fhir.dghs.gov.bd/core/CodeSystem-dgda-drug-registry.html).

Columns (tab separated, no header): DAR number, trade name, dosage form, generic content, company, quality flag.

Drug registration data: Directorate General of Drug Administration (DGDA), Government of Bangladesh. Curated by DGHS.
The app uses it only to match a brand name to its generic name. It is imported once by `src/seed/seed-meds.ts`.
