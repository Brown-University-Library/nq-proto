"""Convert Hugo's published joined_data.json into a GeoJSON asset for Leaflet."""

from __future__ import annotations

import json
import sys
from pathlib import Path

# Resolve paths relative to the project root (one level up from scripts/)
PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_INPUT_PATH = PROJECT_ROOT / "public" / "joined_data.json"
DEFAULT_OUTPUT_PATH = PROJECT_ROOT / "assets" / "data" / "markers.geojson"


def parse_coordinate(value: object) -> float | None:
    """Safely parse a string or numeric coordinate into a float."""
    if value is None:
        return None
    cleaned = str(value).strip()
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def convert_joined_data_to_geojson(
    input_path: Path = DEFAULT_INPUT_PATH,
    output_path: Path = DEFAULT_OUTPUT_PATH,
) -> None:
    if not input_path.is_file():
        print(
            f"Error: Input file not found at {input_path}. Run 'hugo' first to generate it.",
            file=sys.stderr,
        )
        sys.exit(1)

    with input_path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    features = []

    for person in data:
        # Extract person-level metadata
        standardname = person.get("name in standard form", "")
        author_id = person.get("authorId", "")
        gender = person.get("gender", "")
        birth_year = person.get("birth year", "")
        death_year = person.get("death year", "")

        # Process nested articles
        for article in person.get("articles", []):
            lat = parse_coordinate(article.get("latitude"))
            lon = parse_coordinate(article.get("longitude"))

            # Only create a GeoJSON feature if valid coordinates exist
            if lat is None or lon is None:
                continue

            feature = {
                "type": "Feature",
                "geometry": {
                    "type": "Point",
                    "coordinates": [lon, lat],  # GeoJSON standard is [longitude, latitude]
                },
                "properties": {
                    "standardname": standardname,
                    "authorId": author_id,
                    "gender": gender,
                    "birth_year": birth_year,
                    "death_year": death_year,
                    "town": article.get("town", ""),
                    "county": article.get("county", ""),
                    "country": article.get("country", ""),
                },
            }
            features.append(feature)

    geojson_data = {
        "type": "FeatureCollection",
        "features": features,
    }

    # Ensure assets/data/ exists on fresh CI checkouts before writing
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8") as f:
        json.dump(geojson_data, f, ensure_ascii=False, indent=2)

    print(f"Successfully converted {len(features)} articles to {output_path}")


if __name__ == "__main__":
    convert_joined_data_to_geojson()