import "server-only";
import { geoEqualEarth, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import { NUMERIC_TO_ALPHA2 } from "./countries.generated";

export const MAP_WIDTH = 960;
export const MAP_HEIGHT = 470;

export interface CountryShape {
  /** ISO 3166-1 alpha-2, or null for shapes without an ISO code (disputed areas). */
  code: string | null;
  path: string;
}

let cache: CountryShape[] | null = null;

/** SVG paths for every country (Natural Earth 1:110m via world-atlas), computed once per server instance. */
export function worldShapes(): CountryShape[] {
  if (cache) return cache;
  const topology = world as unknown as Topology<{ countries: GeometryCollection }>;
  const collection = feature(topology, topology.objects.countries);
  const projection = geoEqualEarth().fitSize([MAP_WIDTH, MAP_HEIGHT], collection);
  const toPath = geoPath(projection);
  cache = collection.features
    .filter((f) => f.id !== "010") // Antarctica only adds empty space
    .map((f) => ({ code: NUMERIC_TO_ALPHA2[String(f.id).padStart(3, "0")] ?? null, path: toPath(f) ?? "" }))
    .filter((s) => s.path);
  return cache;
}
