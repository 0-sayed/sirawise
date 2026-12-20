import type { FeatureCollection, MultiPoint } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import { geoCentroid, geoEqualEarth, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import { countryIds, smallCountryCenters } from "./country-codes";

const width = 760;
const height = 280;
const topology = world as unknown as Topology<{ countries: GeometryCollection }>;
const land: FeatureCollection = feature(topology, topology.objects.countries);
const centroids = new Map(land.features.map((shape) => [shape.id, geoCentroid(shape)]));

function focusBounds(points: [number, number][]): FeatureCollection | MultiPoint {
	if (!points.length) return land;
	const lons = points.map(([lon]) => lon);
	const lats = points.map(([, lat]) => lat);
	const span = (values: number[], padding: number, minimum: number) => {
		const min = Math.min(...values) - padding;
		const max = Math.max(...values) + padding;
		const extra = Math.max(0, minimum - (max - min)) / 2;
		return [min - extra, max + extra] as const;
	};
	const [west, east] = span(lons, 11, 51);
	const [south, north] = span(lats, 8, 26);
	if (west < -180 || east > 180 || east - west > 210) return land;
	return {
		type: "MultiPoint" as const,
		coordinates: [
			[west, Math.max(-85, south)],
			[east, Math.max(-85, south)],
			[west, Math.min(85, north)],
			[east, Math.min(85, north)],
		],
	};
}

export function buildMap(countries: ReadonlyArray<{ code: string | null; count: number }>) {
	const known = countries.flatMap(({ code, count }) => {
		const point = code ? (centroids.get(countryIds[code]) ?? smallCountryCenters[code]) : undefined;
		return code && count > 0 && point ? [{ code, count, point }] : [];
	});
	const projection = geoEqualEarth().fitExtent(
		[
			[15, 15],
			[width - 15, height - 15],
		],
		focusBounds(known.map(({ point }) => point)),
	);
	projection.clipExtent([
		[0, 0],
		[width, height],
	]);
	const draw = geoPath(projection).digits(1);
	const largest = Math.max(1, ...known.map(({ count }) => count));
	return {
		viewBox: `0 0 ${width} ${height}`,
		land: draw(land) ?? "",
		markers: known
			.flatMap(({ code, count, point }) => {
				const projected = projection(point);
				return projected
					? [
							{
								code,
								x: projected[0],
								y: projected[1],
								count,
								radius: (known.length > 15 ? 3 : 6) + 8 * Math.sqrt(count / Math.max(largest, 4)),
							},
						]
					: [];
			})
			.sort((a, b) => b.radius - a.radius),
	};
}
