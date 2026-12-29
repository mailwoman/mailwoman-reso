# mailwoman-reso

Zero-dependency TypeScript mapper that converts [Mailwoman](https://mailwoman.post) `POST /parse`, `POST /geocode`, `POST /reverse`, and raw `Component[]` outputs directly into **RESO Data Dictionary 2.0 `Property`** address fields for PropTech and MLS pipelines.

## Installation

```bash
npm install mailwoman-reso
```

Requires Node.js 20+ (or any modern ESM runtime with standard `fetch`).

## Quick start

### Map a Mailwoman `POST /parse` or `POST /geocode` response

```ts
import { toRESOPropertyAddress } from "mailwoman-reso"

const reso = toRESOPropertyAddress({
	input: "1600 Pennsylvania Ave NW, Washington, DC 20500-0005",
	lat: 38.897676,
	lon: -77.03653,
	countryCode: "US",
	components: {
		house_number: "1600",
		street: "Pennsylvania",
		street_suffix: "Ave NW",
		locality: "Washington",
		region: "DC",
		postcode: "20500-0005",
	},
	hierarchy: [
		{ tag: "locality", value: "Washington", name: "Washington" },
		{ tag: "subregion", value: "District of Columbia", name: "District of Columbia" },
		{ tag: "region", value: "DC", name: "District of Columbia" },
	],
})

/*
{
  StreetNumber: "1600",
  StreetNumberNumeric: 1600,
  StreetName: "Pennsylvania",
  StreetSuffix: "Ave",
  StreetDirSuffix: "NW",
  City: "Washington",
  CountyOrParish: "District of Columbia",
  StateOrProvince: "DC",
  PostalCode: "20500",
  PostalCodePlus4: "0005",
  Country: "US",
  UnparsedAddress: "1600 Pennsylvania Ave NW, Washington, DC 20500-0005",
  Latitude: 38.897676,
  Longitude: -77.03653
}
*/
```

### Geocode or parse directly over HTTP

```ts
import { geocodeToRESO, parseToRESO } from "mailwoman-reso"

const property = await geocodeToRESO("290 Bremner Blvd Unit 1802, Toronto, ON M5V 3L9, Canada", {
	baseUrl: "http://localhost:8787", // self-hosted or hosted Mailwoman API
	apiKey: process.env.MAILWOMAN_API_KEY,
})

const parsedOnly = await parseToRESO("6220 SE Salmon St, Portland, OR 97215", {
	baseUrl: "http://localhost:8787",
})
```

## Canonical `ComponentTag` to RESO 2.0 `Property` mapping

Mailwoman's canonical 26-tag `ComponentTag` schema (`docs/engineering/reference/SCHEMA.mdx`) maps to RESO Data Dictionary 2.0 `Property` fields as follows:

| Mailwoman source                                                                                                                          | RESO 2.0 `Property` field(s)                              | Notes                                                                                                                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `house_number` (fallback: `building_number`)                                                                                              | `StreetNumber`, `StreetNumberNumeric`                     | Preserves alphanumeric/fractional values (`"350A"`, `"104 1/2"`) in `StreetNumber` and extracts the leading integer (`350`, `104`) into `StreetNumberNumeric`.                                                                                  |
| `street_prefix`                                                                                                                           | `StreetDirPrefix` or `StreetName`                         | Compass directionals (`SE`, `North`, `N.W.`, `Ouest`, etc.) map to `StreetDirPrefix`; non-directional prefixes (`Rue`) prepend to `StreetName`.                                                                                                 |
| `street_prefix_particle`, `street`                                                                                                        | `StreetName`                                              | Joined with any non-directional `street_prefix` (e.g. `Rue de la Paix`).                                                                                                                                                                        |
| `intersection_a`, `intersection_b`                                                                                                        | `StreetName`                                              | Joined as `"<intersection_a> & <intersection_b>"` when `street` is absent.                                                                                                                                                                      |
| `street_suffix`                                                                                                                           | `StreetSuffix`, `StreetSuffixModifier`, `StreetDirSuffix` | Splits Mailwoman's combined suffix + post-directional (e.g. `"Ave NW"` -> `StreetSuffix: "Ave"`, `StreetDirSuffix: "NW"`) and suffix modifiers (`"Rd Ext NW"` -> `StreetSuffix: "Rd"`, `StreetSuffixModifier: "Ext"`, `StreetDirSuffix: "NW"`). |
| `unit`                                                                                                                                    | `UnitNumber`                                              | Strips generic unit designators by default (`"Apt 4B"` -> `"4B"`, `"Suite 200"` -> `"200"`, `"#12"` -> `"12"`). Set `{ preserveUnitDesignator: true }` to keep `"Apt 4B"`.                                                                      |
| `locality` (fallback: `municipality`, `hierarchy` locality/localadmin, `dependent_locality`, `district`)                                  | `City`                                                    | Primary municipal city.                                                                                                                                                                                                                         |
| `standardized.components.locality` or distinct `rooftop.locality`                                                                         | `PostalCity`                                              | Official postal city when supplied by Mailwoman standardization or differing rooftop metadata.                                                                                                                                                  |
| `subregion` (fallback: `hierarchy` `subregion`/`county`)                                                                                  | `CountyOrParish`                                          | County, parish, or equivalent subregion.                                                                                                                                                                                                        |
| `region` (fallback: `prefecture`, `hierarchy` `region`)                                                                                   | `StateOrProvince`                                         | State, province, or prefecture.                                                                                                                                                                                                                 |
| `postcode` (fallback: `hierarchy` `postcode`/`postalcode`)                                                                                | `PostalCode`, `PostalCodePlus4`                           | Splits US ZIP+4 (`"10118-0110"` -> `PostalCode: "10118"`, `PostalCodePlus4: "0110"`). Preserves Canadian (`"M5V 3L9"`), UK (`"SW1A 1AA"`), and international postcodes intact.                                                                  |
| `countryCode` (fallback: `country`, `hierarchy` country)                                                                                  | `Country`                                                 | Normalized to ISO 3166-1 alpha-2 (`"USA"` -> `"US"`, `"UK"` -> `"GB"`, `"Canada"` -> `"CA"`) unless `{ normalizeCountry: false }`.                                                                                                              |
| `po_box`, `venue`, `building_name`, `attention`, `cedex`, `block`, `sub_block`, `locality_unit`, distinct `dependent_locality`/`district` | `StreetAdditionalInfo`                                    | Deduplicated and joined with `", "`.                                                                                                                                                                                                            |
| `standardized.single_line` (when `useStandardized: true`), `input`, `tree.raw`, `formatted`, or synthesized                               | `UnparsedAddress`                                         | Preserves original input string when available, or assembles a clean single-line address from components.                                                                                                                                       |
| `lat`, `lon`                                                                                                                              | `Latitude`, `Longitude`                                   | Populated only when finite numeric coordinates are present on the response.                                                                                                                                                                     |

## Options

`toRESOPropertyAddress(input, options?)` accepts:

- `useStandardized?: boolean` (default `false`): prefer `standardized.components` and `standardized.single_line` when present on a `POST /geocode` response.
- `preserveUnitDesignator?: boolean` (default `false`): keep leading designators such as `"Apt 4B"` in `UnitNumber`.
- `normalizeCountry?: boolean` (default `true`): normalize common country names and ISO alpha-3 codes to ISO 3166-1 alpha-2 per RESO Data Dictionary 2.0.

## License

MIT — Copyright (c) 2026 Teffen Ellis.
