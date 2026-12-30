# Datasets (later): like Hugging Face, for map data

People upload map data that others can download, preview and build on: GeoJSON, GeoParquet, Cloud-Optimized GeoTIFFs, PMTiles, and CSV with coordinates.

## What a dataset is
- **A page** with a dataset card (README): what it is, source, licence (required), coverage area, dates, columns, how it was made, and known problems.
- **Versions:** each upload is an immutable version (`v1`, `v2`…), and its files are identified by content hash. Old versions stay downloadable, so anything that cites one keeps working.
- **Preview:** a map of the coverage, the first 100 rows, and a column summary.
- **Access:**
  - download buttons;
  - stable URLs (`/d/@mapfolk/bay-parcels/v2/data.parquet`);
  - HTTP range requests, so DuckDB, GDAL and QGIS can read only the parts they need without downloading everything;
  - an API and the MCP server, so Claude and GPT can use datasets.
- **Social:** likes, saves into collections, "used in" links from maps, and discussions on the dataset page.

## Where it lives
- **Files:** R2, as a multipart upload straight from the browser. Up to 5 GB per file in v1; bigger through the CLI.
- **Records:** Neon tables `datasets`, `dataset_versions`, `dataset_files` and `dataset_downloads`.
- **Jobs:** validate the format, read the schema and bounds, make a preview (PMTiles or a thumbnail), and scan for personal data (columns that look like names, phone numbers, emails or home addresses).

## Rules
- Only Cartographer level and above can upload. A licence and a source are required, as for maps.
- No personal data about private people, and no exact locations of sensitive sites (the same rules as maps).
- Free to download. Later, creators can sell access through creator pages.

## Why R2 matters here
Datasets are downloaded far more often than they are uploaded. R2 charges nothing for downloads, so popular free datasets don't turn into a large bill.
