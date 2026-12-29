// SPDX-FileCopyrightText: Sister Software
// SPDX-License-Identifier: MIT

export {
	geocodeToRESO,
	MailwomanRESOError,
	parseToRESO,
	type GeocodeToRESOOptions,
	type MailwomanClientOptions,
	type ParseToRESOOptions,
} from "./client.js"

export { toRESOPropertyAddress } from "./map.js"

export {
	extractStreetNumberNumeric,
	extractUnitNumber,
	isDirectionalToken,
	normalizeCountryCode,
	splitPostalCode,
	splitStreetSuffix,
	type SplitPostalCodeResult,
	type SplitStreetSuffixResult,
} from "./parse-helpers.js"

export {
	COMPONENT_TAGS,
	type ComponentTag,
	type MailwomanAddressNode,
	type MailwomanAddressTree,
	type MailwomanComponent,
	type MailwomanComponentMap,
	type MailwomanGeocodeResponse,
	type MailwomanHierarchyEntry,
	type MailwomanParseResponse,
	type MailwomanRESOInput,
	type MailwomanReverseResponse,
	type MailwomanRooftop,
	type MailwomanStandardizedProjection,
	type RESOPropertyAddress,
	type ToRESOOptions,
} from "./types.js"
