.PHONY: build serve clean

build:
	hugo --minify
	python3 scripts/convert_to_geojson.py
	hugo --minify

serve:
	hugo --minify
	python3 scripts/convert_to_geojson.py
	hugo server

clean:
	rm -rf public assets/data/markers.geojson