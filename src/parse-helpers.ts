const DIRECTIONAL_TOKENS = new Set<string>([
  "n",
  "s",
  "e",
  "w",
  "ne",
  "nw",
  "se",
  "sw",
  "north",
  "south",
  "east",
  "west",
  "northeast",
  "northwest",
  "southeast",
  "southwest",
  "nord",
  "sud",
  "est",
  "ouest",
  "nord-est",
  "nord-ouest",
  "sud-est",
  "sud-ouest",
  "n-e",
  "n-o",
  "s-e",
  "s-o",
])

const SUFFIX_MODIFIER_TOKENS = new Set<string>([
  "ext",
  "extn",
  "extension",
  "alt",
  "alternate",
  "bus",
  "business",
  "byp",
  "bypass",
  "conn",
  "connector",
  "spur",
  "ramp",
  "old",
  "new",
  "upper",
  "lower",
  "access",
  "service",
  "frontage",
])

const UNIT_DESIGNATOR_RE =
  /^(?:apt|apartment|ste|suite|unit|flat|app|appartement|rm|room|spc|space|lot|trlr|trailer|ofc|office|dept|department|no|num|number)\.?[\s#:-]+(.+)$/i

const HASH_UNIT_RE = /^#\s*(.+)$/

const US_TERRITORY_CODES = new Set<string>(["US", "PR", "VI", "GU", "AS", "MP", "UM"])

const COUNTRY_ALPHA2_MAP: Readonly<Record<string, string>> = {
  us: "US",
  usa: "US",
  "united states": "US",
  "united states of america": "US",
  ca: "CA",
  can: "CA",
  canada: "CA",
  gb: "GB",
  gbr: "GB",
  uk: "GB",
  "united kingdom": "GB",
  "great britain": "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  "northern ireland": "GB",
  mx: "MX",
  mex: "MX",
  mexico: "MX",
  "méxico": "MX",
  fr: "FR",
  fra: "FR",
  france: "FR",
  de: "DE",
  deu: "DE",
  germany: "DE",
  deutschland: "DE",
  jp: "JP",
  jpn: "JP",
  japan: "JP",
  "日本": "JP",
  au: "AU",
  aus: "AU",
  australia: "AU",
  nz: "NZ",
  nzl: "NZ",
  "new zealand": "NZ",
  ie: "IE",
  irl: "IE",
  ireland: "IE",
  es: "ES",
  esp: "ES",
  spain: "ES",
  "españa": "ES",
  it: "IT",
  ita: "IT",
  italy: "IT",
  italia: "IT",
  nl: "NL",
  nld: "NL",
  netherlands: "NL",
  "the netherlands": "NL",
  be: "BE",
  bel: "BE",
  belgium: "BE",
  ch: "CH",
  che: "CH",
  switzerland: "CH",
  at: "AT",
  aut: "AT",
  austria: "AT",
  se: "SE",
  swe: "SE",
  sweden: "SE",
  no: "NO",
  nor: "NO",
  norway: "NO",
  dk: "DK",
  dnk: "DK",
  denmark: "DK",
  fi: "FI",
  fin: "FI",
  finland: "FI",
  pt: "PT",
  prt: "PT",
  portugal: "PT",
  pl: "PL",
  pol: "PL",
  poland: "PL",
  br: "BR",
  bra: "BR",
  brazil: "BR",
  brasil: "BR",
  cn: "CN",
  chn: "CN",
  china: "CN",
  "中国": "CN",
  kr: "KR",
  kor: "KR",
  "south korea": "KR",
  in: "IN",
  ind: "IN",
  india: "IN",
  sg: "SG",
  sgp: "SG",
  singapore: "SG",
  hk: "HK",
  hkg: "HK",
  "hong kong": "HK",
  tw: "TW",
  twn: "TW",
  taiwan: "TW",
  pr: "PR",
  pri: "PR",
  "puerto rico": "PR",
}

/**
 * Clean a string value by trimming outer whitespace and collapsing runs of internal whitespace.
 */
export function cleanText(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") {
    return undefined
  }
  const normalized = value.trim().replace(/\s+/g, " ")
  return normalized.length > 0 ? normalized : undefined
}

/**
 * Return `true` when `token` is a compass directional prefix or suffix (English or Canadian French).
 */
export function isDirectionalToken(token: string): boolean {
  const canonical = token.trim().replace(/\.+/g, "").toLowerCase()
  return DIRECTIONAL_TOKENS.has(canonical)
}

function isSuffixModifierToken(token: string): boolean {
  const canonical = token.trim().replace(/\.+/g, "").toLowerCase()
  return SUFFIX_MODIFIER_TOKENS.has(canonical)
}

/**
 * Extract the leading integer portion of a street number for RESO `StreetNumberNumeric`.
 *
 * Examples: `"1600"` -> `1600`, `"350A"` -> `350`, `"123-B"` -> `123`, `"104 1/2"` -> `104`, `"One"` -> `undefined`.
 */
export function extractStreetNumberNumeric(streetNumber: string): number | undefined {
  const match = /^\s*(\d+)/.exec(streetNumber)
  if (!match?.[1]) {
    return undefined
  }
  const parsed = Number.parseInt(match[1], 10)
  return Number.isSafeInteger(parsed) ? parsed : undefined
}

export interface SplitStreetSuffixResult {
  readonly suffix?: string
  readonly modifier?: string
  readonly dirSuffix?: string
}

/**
 * Split a Mailwoman `street_suffix` span into RESO `StreetSuffix`, `StreetSuffixModifier`, and `StreetDirSuffix`.
 *
 * Per Mailwoman's canonical US street schema (`SCHEMA.mdx`), trailing post-directionals join `street_suffix`
 * (e.g. `"Ave NW"` -> `{ suffix: "Ave", dirSuffix: "NW" }`).
 */
export function splitStreetSuffix(rawSuffix: string): SplitStreetSuffixResult {
  const cleaned = cleanText(rawSuffix)
  if (!cleaned) {
    return {}
  }

  const tokens = cleaned.split(" ")
  let dirSuffix: string | undefined
  let modifier: string | undefined

  const last = tokens.at(-1)
  if (last && isDirectionalToken(last)) {
    dirSuffix = tokens.pop()
  }

  if (tokens.length >= 2) {
    const tail = tokens.at(-1)
    if (tail && isSuffixModifierToken(tail)) {
      modifier = tokens.pop()
    }
  }

  const suffix = tokens.length > 0 ? tokens.join(" ") : undefined

  return {
    ...(suffix !== undefined ? { suffix } : {}),
    ...(modifier !== undefined ? { modifier } : {}),
    ...(dirSuffix !== undefined ? { dirSuffix } : {}),
  }
}

/**
 * Extract the unit identifier for RESO `UnitNumber` from a Mailwoman `unit` span.
 *
 * Strips generic leading designators (`Apt`, `Suite`, `Unit`, `Flat`, `#`, etc.) unless `preserveDesignator` is true,
 * while preserving standalone tier descriptors such as `"Penthouse"` or `"PH 2"`.
 */
export function extractUnitNumber(rawUnit: string, preserveDesignator = false): string | undefined {
  const cleaned = cleanText(rawUnit)
  if (!cleaned) {
    return undefined
  }
  if (preserveDesignator) {
    return cleaned
  }

  const hashMatch = HASH_UNIT_RE.exec(cleaned)
  if (hashMatch?.[1]) {
    const inner = cleanText(hashMatch[1])
    if (inner) {
      return inner
    }
  }

  const designatorMatch = UNIT_DESIGNATOR_RE.exec(cleaned)
  if (designatorMatch?.[1]) {
    const inner = cleanText(designatorMatch[1].replace(/^#\s*/, ""))
    if (inner) {
      return inner
    }
  }

  return cleaned
}

export interface SplitPostalCodeResult {
  readonly postalCode?: string
  readonly postalCodePlus4?: string
}

/**
 * Split a postal code into RESO `PostalCode` and optional `PostalCodePlus4`.
 *
 * Splits US ZIP+4 codes (`"10118-0110"`, `"10118 0110"`, or 9-digit US `"101180110"`)
 * while preserving Canadian (`"M5V 3L9"`), UK (`"SW1A 1AA"`), and international postcodes intact.
 */
export function splitPostalCode(rawPostcode: string, countryCode?: string): SplitPostalCodeResult {
  const cleaned = cleanText(rawPostcode)
  if (!cleaned) {
    return {}
  }

  const separatedZipPlus4 = /^(\d{5})[-\s](\d{4})$/.exec(cleaned)
  if (separatedZipPlus4?.[1] && separatedZipPlus4[2]) {
    return {
      postalCode: separatedZipPlus4[1],
      postalCodePlus4: separatedZipPlus4[2],
    }
  }

  if (countryCode === undefined || US_TERRITORY_CODES.has(countryCode.toUpperCase())) {
    const compactZipPlus4 = /^(\d{5})(\d{4})$/.exec(cleaned)
    if (compactZipPlus4?.[1] && compactZipPlus4[2]) {
      return {
        postalCode: compactZipPlus4[1],
        postalCodePlus4: compactZipPlus4[2],
      }
    }
  }

  return { postalCode: cleaned }
}

/**
 * Normalize a country name or code to ISO 3166-1 alpha-2 per RESO Data Dictionary 2.0 `Country`.
 */
export function normalizeCountryCode(rawCountry: string, normalize = true): string | undefined {
  const cleaned = cleanText(rawCountry)
  if (!cleaned) {
    return undefined
  }
  if (!normalize) {
    return cleaned
  }

  const lookupKey = cleaned.replace(/\./g, "").toLowerCase()
  const mapped = COUNTRY_ALPHA2_MAP[lookupKey]
  if (mapped) {
    return mapped
  }

  if (/^[A-Za-z]{2}$/.test(cleaned)) {
    return cleaned.toUpperCase()
  }

  return cleaned
}
