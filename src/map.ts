import {
  cleanText,
  extractStreetNumberNumeric,
  extractUnitNumber,
  isDirectionalToken,
  normalizeCountryCode,
  splitPostalCode,
  splitStreetSuffix,
} from "./parse-helpers.js"
import {
  COMPONENT_TAGS,
  type ComponentTag,
  type MailwomanComponent,
  type MailwomanComponentMap,
  type MailwomanGeocodeResponse,
  type MailwomanHierarchyEntry,
  type MailwomanParseResponse,
  type MailwomanRESOInput,
  type MailwomanReverseResponse,
  type RESOPropertyAddress,
  type ToRESOOptions,
} from "./types.js"

const KNOWN_COMPONENT_TAGS = new Set<string>(COMPONENT_TAGS)

const MULTI_VALUE_INFO_TAGS = new Set<ComponentTag>([
  "po_box",
  "venue",
  "building_name",
  "attention",
  "cedex",
  "block",
  "sub_block",
  "locality_unit",
])

interface ExtractedInput {
  readonly tags: Partial<Record<ComponentTag, string>>
  readonly infoItems: string[]
  readonly rawInput?: string
  readonly standardizedSingleLine?: string
  readonly postalCityCandidate?: string
  readonly countryCode?: string
  readonly hierarchy?: readonly MailwomanHierarchyEntry[]
  readonly lat?: number
  readonly lon?: number
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function addUnique(list: string[], value: string | undefined): void {
  if (!value) {
    return
  }
  const lower = value.toLowerCase()
  if (!list.some((existing) => existing.toLowerCase() === lower)) {
    list.push(value)
  }
}

function recordTagValue(
  tags: Partial<Record<ComponentTag, string>>,
  infoItems: string[],
  rawTag: string,
  rawValue: string | null | undefined,
): void {
  const value = cleanText(rawValue)
  if (!value || !KNOWN_COMPONENT_TAGS.has(rawTag)) {
    return
  }
  const tag = rawTag as ComponentTag
  if (MULTI_VALUE_INFO_TAGS.has(tag)) {
    addUnique(infoItems, value)
  }
  if (tags[tag] === undefined) {
    tags[tag] = value
  }
}

function ingestComponentList(
  tags: Partial<Record<ComponentTag, string>>,
  infoItems: string[],
  components: readonly MailwomanComponent[],
): void {
  for (const item of components) {
    if (item && typeof item.tag === "string") {
      recordTagValue(tags, infoItems, item.tag, item.value)
    }
  }
}

function ingestComponentMap(
  tags: Partial<Record<ComponentTag, string>>,
  infoItems: string[],
  map: MailwomanComponentMap,
): void {
  for (const tag of COMPONENT_TAGS) {
    const val = map[tag]
    if (typeof val === "string") {
      recordTagValue(tags, infoItems, tag, val)
    }
  }
}

function isResponseEnvelope(input: Record<string, unknown>): boolean {
  return (
    "components" in input ||
    "hierarchy" in input ||
    "input" in input ||
    "lat" in input ||
    "lon" in input ||
    "standardized" in input ||
    "tree" in input ||
    "countryCode" in input ||
    "rooftop" in input ||
    "formatted" in input
  )
}

function extractInput(input: MailwomanRESOInput, useStandardized: boolean): ExtractedInput {
  const tags: Partial<Record<ComponentTag, string>> = {}
  const infoItems: string[] = []

  if (Array.isArray(input)) {
    ingestComponentList(tags, infoItems, input)
    return { tags, infoItems }
  }

  if (!isObjectRecord(input)) {
    return { tags, infoItems }
  }

  if (!isResponseEnvelope(input)) {
    ingestComponentMap(tags, infoItems, input as MailwomanComponentMap)
    return { tags, infoItems }
  }

  const envelope = input as MailwomanGeocodeResponse & MailwomanParseResponse & MailwomanReverseResponse

  if (useStandardized && envelope.standardized?.components) {
    ingestComponentMap(tags, infoItems, envelope.standardized.components)
  }

  if (Array.isArray(envelope.components)) {
    ingestComponentList(tags, infoItems, envelope.components)
  } else if (isObjectRecord(envelope.components)) {
    ingestComponentMap(tags, infoItems, envelope.components as MailwomanComponentMap)
  }

  // Fallback to top-level flat fields on MailwomanGeocodeResponse when not present in `components`.
  // Note: `GeocodeResult.street` is a reassembled string (prefix + street + suffix), so only use it
  // when `components` provided no street-family spans.
  const hasSplitStreet =
    tags.street !== undefined ||
    tags.street_prefix !== undefined ||
    tags.street_prefix_particle !== undefined ||
    tags.street_suffix !== undefined

  recordTagValue(tags, infoItems, "house_number", envelope.house_number)
  if (!hasSplitStreet) {
    recordTagValue(tags, infoItems, "street", envelope.street)
  }
  recordTagValue(tags, infoItems, "unit", envelope.unit)
  recordTagValue(tags, infoItems, "venue", envelope.venue)
  recordTagValue(tags, infoItems, "dependent_locality", envelope.dependent_locality)
  recordTagValue(tags, infoItems, "locality", envelope.locality)
  recordTagValue(tags, infoItems, "region", envelope.region)
  recordTagValue(tags, infoItems, "postcode", envelope.postcode)

  const rawInput = cleanText(envelope.input) ?? cleanText(envelope.tree?.raw) ?? cleanText(envelope.formatted)
  const standardizedSingleLine = cleanText(envelope.standardized?.single_line)

  const postalCityCandidate =
    cleanText(envelope.standardized?.components?.locality) ?? cleanText(envelope.rooftop?.locality)

  const countryCode = cleanText(envelope.countryCode) ?? cleanText(envelope.tree?.country)

  const lat = typeof envelope.lat === "number" && Number.isFinite(envelope.lat) ? envelope.lat : undefined
  const lon = typeof envelope.lon === "number" && Number.isFinite(envelope.lon) ? envelope.lon : undefined

  return {
    tags,
    infoItems,
    ...(rawInput !== undefined ? { rawInput } : {}),
    ...(standardizedSingleLine !== undefined ? { standardizedSingleLine } : {}),
    ...(postalCityCandidate !== undefined ? { postalCityCandidate } : {}),
    ...(countryCode !== undefined ? { countryCode } : {}),
    ...(Array.isArray(envelope.hierarchy) ? { hierarchy: envelope.hierarchy } : {}),
    ...(lat !== undefined ? { lat } : {}),
    ...(lon !== undefined ? { lon } : {}),
  }
}

function findHierarchyName(
  hierarchy: readonly MailwomanHierarchyEntry[] | undefined,
  predicate: (entry: MailwomanHierarchyEntry) => boolean,
): string | undefined {
  if (!hierarchy) {
    return undefined
  }
  for (const entry of hierarchy) {
    if (predicate(entry)) {
      const candidate = cleanText(entry.name) ?? cleanText(entry.value)
      if (candidate) {
        return candidate
      }
    }
  }
  return undefined
}

function findHierarchyCountryCode(hierarchy: readonly MailwomanHierarchyEntry[] | undefined): string | undefined {
  if (!hierarchy) {
    return undefined
  }
  for (const entry of hierarchy) {
    const code = cleanText(entry.country)
    if (code) {
      return code
    }
  }
  return findHierarchyName(hierarchy, (e) => e.tag === "country" || e.placetype === "country")
}

function assembleUnparsedAddress(
  result: RESOPropertyAddress,
  rawUnit: string | undefined,
  poBox: string | undefined,
): string | undefined {
  const streetParts = [
    result.StreetNumber,
    result.StreetDirPrefix,
    result.StreetName,
    result.StreetSuffix,
    result.StreetSuffixModifier,
    result.StreetDirSuffix,
  ].filter((part): part is string => part !== undefined)

  let line1 = streetParts.length > 0 ? streetParts.join(" ") : undefined
  if (line1 && rawUnit) {
    line1 = `${line1} ${rawUnit}`
  } else if (!line1 && poBox) {
    line1 = poBox
  }

  const postalFull =
    result.PostalCode && result.PostalCodePlus4
      ? `${result.PostalCode}-${result.PostalCodePlus4}`
      : result.PostalCode

  const regionPostal = [result.StateOrProvince, postalFull].filter((p): p is string => p !== undefined).join(" ")

  const segments = [
    line1,
    result.City,
    regionPostal.length > 0 ? regionPostal : undefined,
    result.Country,
  ].filter((seg): seg is string => seg !== undefined)

  return segments.length > 0 ? segments.join(", ") : undefined
}

/**
 * Map a Mailwoman parse response, geocode response, reverse-geocode response,
 * flat component map, or raw `Component[]` array into RESO Data Dictionary 2.0 `Property` address fields.
 */
export function toRESOPropertyAddress(
  input: MailwomanRESOInput,
  options: ToRESOOptions = {},
): RESOPropertyAddress {
  const useStandardized = options.useStandardized ?? false
  const preserveUnitDesignator = options.preserveUnitDesignator ?? false
  const normalizeCountry = options.normalizeCountry ?? true

  const extracted = extractInput(input, useStandardized)
  const { tags, infoItems, hierarchy } = extracted
  const out: RESOPropertyAddress = {}

  // 1. StreetNumber & StreetNumberNumeric
  const streetNumber = tags.house_number ?? tags.building_number
  if (streetNumber !== undefined) {
    out.StreetNumber = streetNumber
    const numeric = extractStreetNumberNumeric(streetNumber)
    if (numeric !== undefined) {
      out.StreetNumberNumeric = numeric
    }
  }

  // 2. StreetDirPrefix & StreetName
  let nonDirectionalPrefix: string | undefined
  if (tags.street_prefix !== undefined) {
    if (isDirectionalToken(tags.street_prefix)) {
      out.StreetDirPrefix = tags.street_prefix
    } else {
      nonDirectionalPrefix = tags.street_prefix
    }
  }

  const streetNameParts = [nonDirectionalPrefix, tags.street_prefix_particle, tags.street].filter(
    (part): part is string => part !== undefined,
  )
  if (streetNameParts.length > 0) {
    out.StreetName = streetNameParts.join(" ")
  } else if (tags.intersection_a !== undefined && tags.intersection_b !== undefined) {
    out.StreetName = `${tags.intersection_a} & ${tags.intersection_b}`
  }

  // 3. StreetSuffix, StreetSuffixModifier, StreetDirSuffix
  if (tags.street_suffix !== undefined) {
    const split = splitStreetSuffix(tags.street_suffix)
    if (split.suffix !== undefined) {
      out.StreetSuffix = split.suffix
    }
    if (split.modifier !== undefined) {
      out.StreetSuffixModifier = split.modifier
    }
    if (split.dirSuffix !== undefined) {
      out.StreetDirSuffix = split.dirSuffix
    }
  }

  // 4. UnitNumber
  if (tags.unit !== undefined) {
    const unitNumber = extractUnitNumber(tags.unit, preserveUnitDesignator)
    if (unitNumber !== undefined) {
      out.UnitNumber = unitNumber
    }
  }

  // 5. City & PostalCity
  const city =
    tags.locality ??
    tags.municipality ??
    findHierarchyName(hierarchy, (e) => e.tag === "locality" || e.placetype === "locality") ??
    findHierarchyName(hierarchy, (e) => e.placetype === "localadmin") ??
    tags.dependent_locality ??
    tags.district

  if (city !== undefined) {
    out.City = city
  }

  if (extracted.postalCityCandidate !== undefined) {
    if (
      extracted.standardizedSingleLine !== undefined ||
      out.City === undefined ||
      extracted.postalCityCandidate.toLowerCase() !== out.City.toLowerCase()
    ) {
      out.PostalCity = extracted.postalCityCandidate
    }
  }

  // 6. CountyOrParish
  const county =
    tags.subregion ??
    findHierarchyName(hierarchy, (e) => e.tag === "subregion" || e.placetype === "county")
  if (county !== undefined) {
    out.CountyOrParish = county
  }

  // 7. StateOrProvince
  const state =
    tags.region ??
    tags.prefecture ??
    findHierarchyName(hierarchy, (e) => e.tag === "region" || e.placetype === "region")
  if (state !== undefined) {
    out.StateOrProvince = state
  }

  // 8. Country (resolved before PostalCode so ZIP+4 heuristic knows US context)
  const rawCountry = extracted.countryCode ?? tags.country ?? findHierarchyCountryCode(hierarchy)
  if (rawCountry !== undefined) {
    const normalizedCountry = normalizeCountryCode(rawCountry, normalizeCountry)
    if (normalizedCountry !== undefined) {
      out.Country = normalizedCountry
    }
  }

  // 9. PostalCode & PostalCodePlus4
  const rawPostcode =
    tags.postcode ?? findHierarchyName(hierarchy, (e) => e.tag === "postcode" || e.placetype === "postalcode")
  if (rawPostcode !== undefined) {
    const split = splitPostalCode(rawPostcode, out.Country)
    if (split.postalCode !== undefined) {
      out.PostalCode = split.postalCode
    }
    if (split.postalCodePlus4 !== undefined) {
      out.PostalCodePlus4 = split.postalCodePlus4
    }
  }

  // 10. StreetAdditionalInfo (PO Box, venue, building_name, attention, cedex, JP/CN sub-units, or distinct dependent_locality/district)
  const additionalInfo = [...infoItems]
  if (tags.dependent_locality !== undefined && tags.dependent_locality !== out.City) {
    addUnique(additionalInfo, tags.dependent_locality)
  }
  if (tags.district !== undefined && tags.district !== out.City) {
    addUnique(additionalInfo, tags.district)
  }
  if (additionalInfo.length > 0) {
    out.StreetAdditionalInfo = additionalInfo.join(", ")
  }

  // 11. UnparsedAddress
  const unparsed =
    (useStandardized ? extracted.standardizedSingleLine : undefined) ??
    extracted.rawInput ??
    assembleUnparsedAddress(out, tags.unit, tags.po_box)
  if (unparsed !== undefined) {
    out.UnparsedAddress = unparsed
  }

  // 12. Latitude & Longitude
  if (extracted.lat !== undefined) {
    out.Latitude = extracted.lat
  }
  if (extracted.lon !== undefined) {
    out.Longitude = extracted.lon
  }

  return out
}
