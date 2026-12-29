// SPDX-FileCopyrightText: Sister Software
// SPDX-License-Identifier: MIT

/**
 * Canonical Mailwoman `ComponentTag` vocabulary, matching `docs/engineering/reference/SCHEMA.mdx`.
 */
export const COMPONENT_TAGS = [
	// Universal
	"country",
	"region",
	"locality",
	"dependent_locality",
	"postcode",
	"subregion",
	// Street-level
	"house_number",
	"street",
	"street_prefix",
	"street_prefix_particle",
	"street_suffix",
	"intersection_a",
	"intersection_b",
	"unit",
	// Venue-level
	"venue",
	"attention",
	"po_box",
	// FR-specific
	"cedex",
	// JP-specific
	"prefecture",
	"municipality",
	"district",
	"block",
	"sub_block",
	"building_number",
	"building_name",
	// CN-specific
	"locality_unit",
] as const

/**
 * Union of every canonical Mailwoman address component tag.
 */
export type ComponentTag = (typeof COMPONENT_TAGS)[number]

/**
 * One parsed address component emitted by Mailwoman `POST /parse`.
 */
export interface MailwomanComponent {
	readonly tag: ComponentTag | (string & {})
	readonly value: string
}

/**
 * Flat tag-to-value map emitted by Mailwoman `POST /geocode` (`components`) and `decodeAsJSON`.
 */
export type MailwomanComponentMap = Partial<Record<ComponentTag, string>>

/**
 * Node inside a decoded Mailwoman `AddressTree`.
 */
export interface MailwomanAddressNode {
	readonly tag: ComponentTag | (string & {})
	readonly value: string
	readonly children?: readonly MailwomanAddressNode[]
	readonly lat?: number
	readonly lon?: number
}

/**
 * Decoded address tree returned by `POST /parse` or `POST /geocode` (when `include_tree` is true).
 */
export interface MailwomanAddressTree {
	readonly raw: string
	readonly roots: readonly MailwomanAddressNode[]
	readonly country?: string | null
}

/**
 * Response body returned by Mailwoman `POST /parse`.
 */
export interface MailwomanParseResponse {
	readonly input: string
	readonly components: readonly MailwomanComponent[]
	readonly tree?: MailwomanAddressTree | null
	readonly debug?: string | null
}

/**
 * One administrative hierarchy entry returned by `POST /geocode` or `POST /reverse`.
 */
export interface MailwomanHierarchyEntry {
	readonly tag?: string
	readonly value?: string
	readonly name: string
	readonly placetype?: string
	readonly country?: string | null
	readonly lat?: number | null
	readonly lon?: number | null
	readonly placeID?: string | null
}

/**
 * Matched address-point rooftop metadata returned by `POST /geocode`.
 */
export interface MailwomanRooftop {
	readonly locality?: string | null
	readonly postcode?: string | null
}

/**
 * Opt-in standardized address projection returned by `POST /geocode` when `include_standardized` is true.
 */
export interface MailwomanStandardizedProjection {
	readonly components?: MailwomanComponentMap
	readonly formatted?: string
	readonly single_line?: string
	readonly lines?: readonly string[]
	readonly standard?: string
}

/**
 * Response body returned by Mailwoman `POST /geocode`.
 */
export interface MailwomanGeocodeResponse {
	readonly input?: string
	readonly components?: MailwomanComponentMap | readonly MailwomanComponent[]
	readonly lat?: number | null
	readonly lon?: number | null
	readonly locality?: string | null
	readonly region?: string | null
	readonly postcode?: string | null
	readonly house_number?: string | null
	readonly street?: string | null
	readonly venue?: string | null
	readonly dependent_locality?: string | null
	readonly unit?: string | null
	readonly countryCode?: string | null
	readonly hierarchy?: readonly MailwomanHierarchyEntry[]
	readonly rooftop?: MailwomanRooftop | null
	readonly standardized?: MailwomanStandardizedProjection | null
	readonly tree?: MailwomanAddressTree | null
}

/**
 * Response body returned by Mailwoman `POST /reverse`.
 */
export interface MailwomanReverseResponse {
	readonly lat: number
	readonly lon: number
	readonly hierarchy: readonly MailwomanHierarchyEntry[]
	readonly formatted?: string | null
}

/**
 * Accepted inputs for {@link toRESOPropertyAddress}.
 */
export type MailwomanRESOInput =
	| readonly MailwomanComponent[]
	| MailwomanParseResponse
	| MailwomanGeocodeResponse
	| MailwomanReverseResponse
	| MailwomanComponentMap

/**
 * RESO Data Dictionary 2.0 `Property` resource address fields.
 *
 * Omitted fields are left absent rather than populated with empty strings or nulls.
 */
export interface RESOPropertyAddress {
	/**
	 * Street number portion of the property address (may include alphanumeric or fractional characters, e.g. `"350A"`,
	 * `"104 1/2"`).
	 */
	StreetNumber?: string
	/**
	 * Integer portion of `StreetNumber` stored as a number (e.g. `350` for `"350A"`).
	 */
	StreetNumberNumeric?: number
	/**
	 * Directional indicator preceding the street name (e.g. `"SE"`, `"North"`).
	 */
	StreetDirPrefix?: string
	/**
	 * Core name of the street without directional prefix, suffix, or post-directional.
	 */
	StreetName?: string
	/**
	 * Street type suffix designator (e.g. `"St"`, `"Ave"`, `"Blvd"`).
	 */
	StreetSuffix?: string
	/**
	 * Modifier extending the street suffix (e.g. `"Ext"`, `"Bypass"`, `"Spur"`).
	 */
	StreetSuffixModifier?: string
	/**
	 * Directional indicator following the street name or suffix (e.g. `"NW"`, `"South"`).
	 */
	StreetDirSuffix?: string
	/**
	 * Additional street-level or premise information (e.g. PO Box, venue, building name, attention, CEDEX, or
	 * sub-locality).
	 */
	StreetAdditionalInfo?: string
	/**
	 * Unit, apartment, suite, or space identifier (e.g. `"4B"`, `"200"`).
	 */
	UnitNumber?: string
	/**
	 * City, town, or municipality name.
	 */
	City?: string
	/**
	 * Official city recognized by the postal authority when supplied by standardization or rooftop metadata.
	 */
	PostalCity?: string
	/**
	 * County, parish, or equivalent subregion administrative authority.
	 */
	CountyOrParish?: string
	/**
	 * State, province, or first-level administrative division.
	 */
	StateOrProvince?: string
	/**
	 * Primary postal code (5-digit ZIP for US, full postcode for CA/UK/international).
	 */
	PostalCode?: string
	/**
	 * 4-digit US ZIP+4 extension when present (e.g. `"0110"` for `"10118-0110"`).
	 */
	PostalCodePlus4?: string
	/**
	 * Country code (ISO 3166-1 alpha-2 when resolvable, e.g. `"US"`, `"CA"`, `"GB"`).
	 */
	Country?: string
	/**
	 * Full unparsed single-string representation of the property address.
	 */
	UnparsedAddress?: string
	/**
	 * WGS-84 latitude in decimal degrees when geocoded.
	 */
	Latitude?: number
	/**
	 * WGS-84 longitude in decimal degrees when geocoded.
	 */
	Longitude?: number
}

/**
 * Configuration options for {@link toRESOPropertyAddress}.
 */
export interface ToRESOOptions {
	/**
	 * Prefer Mailwoman's `standardized.components` and `standardized.single_line` when present on a geocode response.
	 *
	 * @default false
	 */
	readonly useStandardized?: boolean
	/**
	 * Keep leading unit designators (e.g. `"Apt 4B"` instead of `"4B"`).
	 *
	 * @default false
	 */
	readonly preserveUnitDesignator?: boolean
	/**
	 * Normalize known country names and ISO alpha-3 codes (e.g. `"USA"`, `"United Kingdom"`) to ISO 3166-1 alpha-2
	 * (`"US"`, `"GB"`).
	 *
	 * @default true
	 */
	readonly normalizeCountry?: boolean
}
