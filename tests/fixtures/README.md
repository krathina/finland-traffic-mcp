# Test fixtures

Frozen API responses, so the tests run offline and always give the same result.

## digitraffic/

Recorded from the Fintraffic Digitraffic Road API on 2026-12-09 around 14:15 Finnish time.
Source: Fintraffic / digitraffic.fi, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| File | Endpoint | Trimmed to |
|---|---|---|
| `tms-stations.json` | `/api/tms/v1/stations` | Stations in the Espoo–Helsinki area (lon 24.60–24.98, lat 60.15–60.26), plus station 89 (removed, to test filtering) |
| `tms-sensor-constants.json` | `/api/tms/v1/stations/sensor-constants` | The same stations |
| `tms-data.json` | `/api/tms/v1/stations/data` | The same stations; only the 5-minute average speed and volume sensors |

## routes/

`espoo-helsinki-routes.json`: two driving routes from Espoon keskus to Helsinki centre, recorded on 2026-12-09
from the public Valhalla router (decoded to GeoJSON LineStrings). Route data © OpenStreetMap contributors,
[ODbL](https://www.openstreetmap.org/copyright).

| id | Via |
|---|---|
| A | Turunväylä → Kehä I → Länsiväylä |
| B | Turunväylä → Huopalahdentie |
