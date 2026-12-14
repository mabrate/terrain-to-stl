# Terrain to STL

Generate a printable relief model from coordinates or a Google Maps link. Elevations load from USGS or Mapzen. Your browser builds the STL locally.

Open [index.html](index.html) in a browser and choose **Load terrain**. Try Mount Rainier first or paste a coordinate pair. For a [Google Maps URL](https://developers.google.com/maps/documentation/urls/get-started), check the reported center before printing. The app prefers a recognized pin, then coordinate query, then the @ camera center, which can differ from the intended feature. Short links and addresses need manual coordinates.

## Frame a model

1. Paste coordinates, choose a width from 250 m to 100 km and select **Show map**. The north-up shaded relief covers twice the width of the print. Drag a feature into the white square or focus the map and use arrow keys. Use + and − to step through widths. Recenter returns to the pasted location.
2. Choose a mesh and press **Load terrain**. Draft, Standard and Fine divide each side into 64, 128 or 256 intervals. Fine samples a 1 km square every 3.91 m. That spacing describes the output grid, not the surveyed detail. Start on Standard and compare Fine before exporting.
3. Inspect the source, relief and dimensions. Adjust print width and exaggeration locally. Changes to framing, data source or mesh require loading again.

## Elevations

Auto tries [USGS 3DEP](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) within approximate US bounds. It requests a floating-point elevation raster via [Export Image](https://developers.arcgis.com/rest/services-reference/enterprise/export-image.htm). Coverage and resolution vary. Choose USGS only to prevent fallback. The larger framing map and the print area are separate requests and may use different sources near coverage edges.

Outside those bounds or when USGS cannot supply a complete grid, Auto uses [Mapzen elevation tiles on AWS](https://registry.opendata.aws/terrain-tiles/) and decodes [Terrarium RGB elevations](https://github.com/tilezen/joerd/blob/master/docs/formats.md). See [source credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The square uses approximate ground scale at the center. Smaller areas may show limited detail. The 3 mm base starts below the lowest sample. At 1× the vertical and horizontal scales match. Check total height in your slicer when exaggerating relief.

[Mount Rainier sample](mount-rainier.stl) · 46.8523, -121.7603 · 15 km across · 100 mm wide · 1×. The sample can be opened offline. From this directory run `python3 check_stl.py mount-rainier.stl` to check face normals, paired edges, topology and dimensions.

Chrome trial passed for the full pin URL, changing exaggeration, export and rejecting a shortened link. Next compare this sample against a low-relief area in a slicer and physical print. Consider a stepped contour mode for a classroom lesson on contour intervals.

## Original Mapzen low-relief trial · Badlands

Auto is the default. It keeps true scale when the sampled elevation range is at least 12% of the map width. Otherwise it exaggerates the vertical dimension to target that ratio, capped at 12×. Select 1× for true scale. The base always stays 3 mm thick.

At 43.8445855375814, -102.33543580403013 the original 15 km model had 1.25 mm of relief at 100 mm wide. Auto produced 12 mm of relief in all three [compared previews](badlands-comparison.png), left to right [15 km](badlands-15km.stl), [5 km](badlands-5km.stl), [2 km](badlands-2km.stl). All passed check_stl.py. No physical print yet.

## USGS trial

[5 km Fine STL](badlands-5km-usgs-fine.stl) · [Browser preview](badlands-usgs-preview.png). Same Badlands coordinates, 100 mm print, 12 mm relief over a 3 mm base. The 250 m Draft, 1 km Standard and 5 km Fine exports passed mesh checks. The terrain service can be slow or reject individual requests. Use Show map to retry the framing view or choose Auto for fallback.

Run `node test.cjs` with Playwright, Chromium, Python 3 and internet access. Set PLAYWRIGHT_MODULE and CHROME_PATH for existing installations if needed. The test makes live requests and simulates a USGS outage for fallback checks.
