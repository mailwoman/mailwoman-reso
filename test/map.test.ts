import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  COMPONENT_TAGS,
  extractStreetNumberNumeric,
  extractUnitNumber,
  splitPostalCode,
  splitStreetSuffix,
  toRESOPropertyAddress,
  type MailwomanComponent,
  type MailwomanGeocodeResponse,
  type MailwomanParseResponse,
  type MailwomanReverseResponse,
} from "../src/index.js"

describe("toRESOPropertyAddress", () => {
  it("maps a standard US parse response with predirectional and suffix", () => {
    const parseResponse: MailwomanParseResponse = {
      input: "6220 SE Salmon St, Portland, OR 97215",
      components: [
        { tag: "house_number", value: "6220" },
        { tag: "street_prefix", value: "SE" },
        { tag: "street", value: "Salmon" },
        { tag: "street_suffix", value: "St" },
        { tag: "locality", value: "Portland" },
        { tag: "region", value: "OR" },
        { tag: "postcode", value: "97215" },
      ],
    }

    assert.deepStrictEqual(toRESOPropertyAddress(parseResponse), {
      StreetNumber: "6220",
      StreetNumberNumeric: 6220,
      StreetDirPrefix: "SE",
      StreetName: "Salmon",
      StreetSuffix: "St",
      City: "Portland",
      StateOrProvince: "OR",
      PostalCode: "97215",
      UnparsedAddress: "6220 SE Salmon St, Portland, OR 97215",
    })
  })

  it("splits Mailwoman combined street_suffix + postdirectional (1600 Pennsylvania Ave NW)", () => {
    const parseResponse: MailwomanParseResponse = {
      input: "1600 Pennsylvania Ave NW, Washington, DC 20500",
      components: [
        { tag: "house_number", value: "1600" },
        { tag: "street", value: "Pennsylvania" },
        { tag: "street_suffix", value: "Ave NW" },
        { tag: "locality", value: "Washington" },
        { tag: "region", value: "DC" },
        { tag: "postcode", value: "20500" },
      ],
    }

    assert.deepStrictEqual(toRESOPropertyAddress(parseResponse), {
      StreetNumber: "1600",
      StreetNumberNumeric: 1600,
      StreetName: "Pennsylvania",
      StreetSuffix: "Ave",
      StreetDirSuffix: "NW",
      City: "Washington",
      StateOrProvince: "DC",
      PostalCode: "20500",
      UnparsedAddress: "1600 Pennsylvania Ave NW, Washington, DC 20500",
    })
  })

  it("splits US ZIP+4 into PostalCode and PostalCodePlus4 (10118-0110)", () => {
    const result = toRESOPropertyAddress({
      input: "350 5th Ave, New York, NY 10118-0110, USA",
      components: [
        { tag: "house_number", value: "350" },
        { tag: "street", value: "5th" },
        { tag: "street_suffix", value: "Ave" },
        { tag: "locality", value: "New York" },
        { tag: "region", value: "NY" },
        { tag: "postcode", value: "10118-0110" },
        { tag: "country", value: "USA" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetNumber: "350",
      StreetNumberNumeric: 350,
      StreetName: "5th",
      StreetSuffix: "Ave",
      City: "New York",
      StateOrProvince: "NY",
      PostalCode: "10118",
      PostalCodePlus4: "0110",
      Country: "US",
      UnparsedAddress: "350 5th Ave, New York, NY 10118-0110, USA",
    })
  })

  it("handles space-separated and compact 9-digit US ZIP+4 postcodes", () => {
    assert.deepStrictEqual(splitPostalCode("94107 1234", "US"), {
      postalCode: "94107",
      postalCodePlus4: "1234",
    })
    assert.deepStrictEqual(splitPostalCode("941071234", "US"), {
      postalCode: "94107",
      postalCodePlus4: "1234",
    })
    assert.deepStrictEqual(splitPostalCode("941071234", "FR"), {
      postalCode: "941071234",
    })
  })

  it("extracts StreetNumberNumeric cleanly for alphanumeric and fractional house numbers", () => {
    const result = toRESOPropertyAddress([
      { tag: "house_number", value: "350A" },
      { tag: "street", value: "Main" },
      { tag: "street_suffix", value: "St" },
      { tag: "locality", value: "Austin" },
      { tag: "region", value: "TX" },
      { tag: "postcode", value: "78701" },
    ])

    assert.strictEqual(result.StreetNumber, "350A")
    assert.strictEqual(result.StreetNumberNumeric, 350)
    assert.strictEqual(result.UnparsedAddress, "350A Main St, Austin, TX 78701")

    assert.strictEqual(extractStreetNumberNumeric("123-B"), 123)
    assert.strictEqual(extractStreetNumberNumeric("104 1/2"), 104)
    assert.strictEqual(extractStreetNumberNumeric("0042"), 42)
    assert.strictEqual(extractStreetNumberNumeric("12bis"), 12)
    assert.strictEqual(extractStreetNumberNumeric("One"), undefined)
  })

  it("extracts UnitNumber from Apt/Suite/Unit/# spans and supports preserveUnitDesignator", () => {
    const input: MailwomanParseResponse = {
      input: "742 Evergreen Terrace Apt 4B, Springfield, IL 62704",
      components: [
        { tag: "house_number", value: "742" },
        { tag: "street", value: "Evergreen" },
        { tag: "street_suffix", value: "Terrace" },
        { tag: "unit", value: "Apt 4B" },
        { tag: "locality", value: "Springfield" },
        { tag: "region", value: "IL" },
        { tag: "postcode", value: "62704" },
      ],
    }

    const stripped = toRESOPropertyAddress(input)
    assert.strictEqual(stripped.UnitNumber, "4B")

    const preserved = toRESOPropertyAddress(input, { preserveUnitDesignator: true })
    assert.strictEqual(preserved.UnitNumber, "Apt 4B")

    assert.strictEqual(extractUnitNumber("Suite 200"), "200")
    assert.strictEqual(extractUnitNumber("Ste. #305-B"), "305-B")
    assert.strictEqual(extractUnitNumber("#12"), "12")
    assert.strictEqual(extractUnitNumber("Unit 3-C"), "3-C")
    assert.strictEqual(extractUnitNumber("Flat 2A"), "2A")
    assert.strictEqual(extractUnitNumber("Penthouse"), "Penthouse")
    assert.strictEqual(extractUnitNumber("PH 2"), "PH 2")
  })

  it("extracts StreetSuffixModifier and StreetDirSuffix from multi-token suffixes", () => {
    assert.deepStrictEqual(splitStreetSuffix("Rd Ext"), {
      suffix: "Rd",
      modifier: "Ext",
    })
    assert.deepStrictEqual(splitStreetSuffix("Rd Ext NW"), {
      suffix: "Rd",
      modifier: "Ext",
      dirSuffix: "NW",
    })
    assert.deepStrictEqual(splitStreetSuffix("Blvd Bypass S"), {
      suffix: "Blvd",
      modifier: "Bypass",
      dirSuffix: "S",
    })
    assert.deepStrictEqual(splitStreetSuffix("NW"), {
      dirSuffix: "NW",
    })

    const mapped = toRESOPropertyAddress([
      { tag: "house_number", value: "410" },
      { tag: "street", value: "River" },
      { tag: "street_suffix", value: "Rd Ext NW" },
      { tag: "locality", value: "Atlanta" },
      { tag: "region", value: "GA" },
    ])

    assert.strictEqual(mapped.StreetSuffix, "Rd")
    assert.strictEqual(mapped.StreetSuffixModifier, "Ext")
    assert.strictEqual(mapped.StreetDirSuffix, "NW")
  })

  it("maps Canadian MLS addresses with alphanumeric postal codes (Toronto)", () => {
    const result = toRESOPropertyAddress({
      input: "290 Bremner Blvd Unit 1802, Toronto, ON M5V 3L9, Canada",
      components: [
        { tag: "house_number", value: "290" },
        { tag: "street", value: "Bremner" },
        { tag: "street_suffix", value: "Blvd" },
        { tag: "unit", value: "Unit 1802" },
        { tag: "locality", value: "Toronto" },
        { tag: "region", value: "ON" },
        { tag: "postcode", value: "M5V 3L9" },
        { tag: "country", value: "Canada" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetNumber: "290",
      StreetNumberNumeric: 290,
      StreetName: "Bremner",
      StreetSuffix: "Blvd",
      UnitNumber: "1802",
      City: "Toronto",
      StateOrProvince: "ON",
      PostalCode: "M5V 3L9",
      Country: "CA",
      UnparsedAddress: "290 Bremner Blvd Unit 1802, Toronto, ON M5V 3L9, Canada",
    })
    assert.strictEqual("PostalCodePlus4" in result, false)
  })

  it("maps Quebec French street prefixes and French Canadian directional suffixes", () => {
    const result = toRESOPropertyAddress({
      input: "1000 Rue Sainte-Catherine Ouest, Montréal, QC H3B 1E5, Canada",
      components: [
        { tag: "house_number", value: "1000" },
        { tag: "street_prefix", value: "Rue" },
        { tag: "street", value: "Sainte-Catherine" },
        { tag: "street_suffix", value: "Ouest" },
        { tag: "locality", value: "Montréal" },
        { tag: "region", value: "QC" },
        { tag: "postcode", value: "H3B 1E5" },
        { tag: "country", value: "Canada" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetNumber: "1000",
      StreetNumberNumeric: 1000,
      StreetName: "Rue Sainte-Catherine",
      StreetDirSuffix: "Ouest",
      City: "Montréal",
      StateOrProvince: "QC",
      PostalCode: "H3B 1E5",
      Country: "CA",
      UnparsedAddress: "1000 Rue Sainte-Catherine Ouest, Montréal, QC H3B 1E5, Canada",
    })
  })

  it("maps UK addresses with postcode, dependent_locality, subregion, and UK->GB normalization", () => {
    const result = toRESOPropertyAddress({
      input: "34 Coldharbour Rd, Redland, Avon, Bristol BS6 7NA, UK",
      components: [
        { tag: "house_number", value: "34" },
        { tag: "street", value: "Coldharbour" },
        { tag: "street_suffix", value: "Rd" },
        { tag: "dependent_locality", value: "Redland" },
        { tag: "subregion", value: "Avon" },
        { tag: "locality", value: "Bristol" },
        { tag: "postcode", value: "BS6 7NA" },
        { tag: "country", value: "UK" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetNumber: "34",
      StreetNumberNumeric: 34,
      StreetName: "Coldharbour",
      StreetSuffix: "Rd",
      StreetAdditionalInfo: "Redland",
      City: "Bristol",
      CountyOrParish: "Avon",
      PostalCode: "BS6 7NA",
      Country: "GB",
      UnparsedAddress: "34 Coldharbour Rd, Redland, Avon, Bristol BS6 7NA, UK",
    })
  })

  it("maps UK London flat address cleanly", () => {
    const result = toRESOPropertyAddress([
      { tag: "unit", value: "Flat 3" },
      { tag: "house_number", value: "221B" },
      { tag: "street", value: "Baker" },
      { tag: "street_suffix", value: "Street" },
      { tag: "locality", value: "London" },
      { tag: "postcode", value: "NW1 6XE" },
      { tag: "country", value: "United Kingdom" },
    ])

    assert.deepStrictEqual(result, {
      StreetNumber: "221B",
      StreetNumberNumeric: 221,
      StreetName: "Baker",
      StreetSuffix: "Street",
      UnitNumber: "3",
      City: "London",
      PostalCode: "NW1 6XE",
      Country: "GB",
      UnparsedAddress: "221B Baker Street Flat 3, London, NW1 6XE, GB",
    })
  })

  it("maps PO Box addresses into StreetAdditionalInfo and UnparsedAddress", () => {
    const result = toRESOPropertyAddress({
      input: "PO Box 1234, Portland, OR 97201",
      components: [
        { tag: "po_box", value: "PO Box 1234" },
        { tag: "locality", value: "Portland" },
        { tag: "region", value: "OR" },
        { tag: "postcode", value: "97201" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetAdditionalInfo: "PO Box 1234",
      City: "Portland",
      StateOrProvince: "OR",
      PostalCode: "97201",
      UnparsedAddress: "PO Box 1234, Portland, OR 97201",
    })
    assert.strictEqual("StreetNumber" in result, false)
    assert.strictEqual("StreetName" in result, false)
  })

  it("synthesizes UnparsedAddress cleanly when raw Component[] contains a PO Box", () => {
    const components: MailwomanComponent[] = [
      { tag: "po_box", value: "PO Box 42" },
      { tag: "locality", value: "Bend" },
      { tag: "region", value: "OR" },
      { tag: "postcode", value: "97709" },
    ]
    const result = toRESOPropertyAddress(components)
    assert.strictEqual(result.StreetAdditionalInfo, "PO Box 42")
    assert.strictEqual(result.UnparsedAddress, "PO Box 42, Bend, OR 97709")
  })

  it("maps a full Mailwoman POST /geocode response with coordinates, countryCode, county hierarchy, and rooftop PostalCity", () => {
    const geocodeResponse: MailwomanGeocodeResponse = {
      input: "6220 SE Salmon St, Portland, OR 97215",
      lat: 45.51348,
      lon: -122.59942,
      countryCode: "US",
      house_number: "6220",
      street: "SE Salmon St",
      locality: "Portland",
      region: "OR",
      postcode: "97215",
      components: {
        house_number: "6220",
        street_prefix: "SE",
        street: "Salmon",
        street_suffix: "St",
        locality: "Portland",
        region: "OR",
        postcode: "97215",
      },
      hierarchy: [
        { tag: "locality", value: "Portland", name: "Portland" },
        { tag: "subregion", value: "Multnomah County", name: "Multnomah County" },
        { tag: "region", value: "OR", name: "Oregon" },
        { tag: "country", value: "US", name: "United States" },
      ],
      rooftop: {
        locality: "PORTLAND",
        postcode: "97215",
      },
    }

    assert.deepStrictEqual(toRESOPropertyAddress(geocodeResponse), {
      StreetNumber: "6220",
      StreetNumberNumeric: 6220,
      StreetDirPrefix: "SE",
      StreetName: "Salmon",
      StreetSuffix: "St",
      City: "Portland",
      CountyOrParish: "Multnomah County",
      StateOrProvince: "OR",
      PostalCode: "97215",
      Country: "US",
      UnparsedAddress: "6220 SE Salmon St, Portland, OR 97215",
      Latitude: 45.51348,
      Longitude: -122.59942,
    })
  })

  it("populates PostalCity when rooftop locality differs from municipal City or when standardized is present", () => {
    const geocodeResponse: MailwomanGeocodeResponse = {
      input: "90210 Wilshire Blvd, Beverly Hills, CA 90210",
      lat: 34.0673,
      lon: -118.4004,
      countryCode: "US",
      components: {
        house_number: "90210",
        street: "Wilshire",
        street_suffix: "Blvd",
        locality: "Los Angeles",
        region: "CA",
        postcode: "90210",
      },
      rooftop: {
        locality: "Beverly Hills",
        postcode: "90210",
      },
    }

    const mapped = toRESOPropertyAddress(geocodeResponse)
    assert.strictEqual(mapped.City, "Los Angeles")
    assert.strictEqual(mapped.PostalCity, "Beverly Hills")
  })

  it("supports useStandardized option on MailwomanGeocodeResponse", () => {
    const geocodeResponse: MailwomanGeocodeResponse = {
      input: "1600 pennsylvania ave nw washington dc 20500",
      lat: 38.897676,
      lon: -77.03653,
      countryCode: "US",
      components: {
        house_number: "1600",
        street: "pennsylvania",
        street_suffix: "ave nw",
        locality: "washington",
        region: "dc",
        postcode: "20500",
      },
      standardized: {
        standard: "usps-pub28",
        single_line: "1600 PENNSYLVANIA AVE NW, WASHINGTON DC 20500-0005",
        components: {
          house_number: "1600",
          street: "PENNSYLVANIA",
          street_suffix: "AVE NW",
          locality: "WASHINGTON",
          region: "DC",
          postcode: "20500-0005",
        },
      },
    }

    const raw = toRESOPropertyAddress(geocodeResponse)
    assert.strictEqual(raw.StreetName, "pennsylvania")
    assert.strictEqual(raw.PostalCode, "20500")
    assert.strictEqual(raw.PostalCity, "WASHINGTON")
    assert.strictEqual(raw.UnparsedAddress, "1600 pennsylvania ave nw washington dc 20500")

    const standardized = toRESOPropertyAddress(geocodeResponse, { useStandardized: true })
    assert.deepStrictEqual(standardized, {
      StreetNumber: "1600",
      StreetNumberNumeric: 1600,
      StreetName: "PENNSYLVANIA",
      StreetSuffix: "AVE",
      StreetDirSuffix: "NW",
      City: "WASHINGTON",
      PostalCity: "WASHINGTON",
      StateOrProvince: "DC",
      PostalCode: "20500",
      PostalCodePlus4: "0005",
      Country: "US",
      UnparsedAddress: "1600 PENNSYLVANIA AVE NW, WASHINGTON DC 20500-0005",
      Latitude: 38.897676,
      Longitude: -77.03653,
    })
  })

  it("omits Latitude and Longitude when geocode coordinates are null", () => {
    const unresolved: MailwomanGeocodeResponse = {
      input: "99999 Nonexistent Way, Nowhere, ZZ",
      lat: null,
      lon: null,
      components: {
        house_number: "99999",
        street: "Nonexistent",
        street_suffix: "Way",
        locality: "Nowhere",
        region: "ZZ",
      },
    }

    const mapped = toRESOPropertyAddress(unresolved)
    assert.strictEqual("Latitude" in mapped, false)
    assert.strictEqual("Longitude" in mapped, false)
    assert.strictEqual(mapped.StreetNumber, "99999")
    assert.strictEqual(mapped.StreetNumberNumeric, 99999)
  })

  it("maps a Mailwoman POST /reverse response hierarchy to City, CountyOrParish, StateOrProvince, Country, and coordinates", () => {
    const reverseResponse: MailwomanReverseResponse = {
      lat: 45.5152,
      lon: -122.6784,
      formatted: "Portland, Multnomah County, Oregon, US",
      hierarchy: [
        { name: "Portland", placetype: "locality", country: "US" },
        { name: "Multnomah County", placetype: "county", country: "US" },
        { name: "Oregon", placetype: "region", country: "US" },
        { name: "United States", placetype: "country", country: "US" },
      ],
    }

    assert.deepStrictEqual(toRESOPropertyAddress(reverseResponse), {
      City: "Portland",
      CountyOrParish: "Multnomah County",
      StateOrProvince: "Oregon",
      Country: "US",
      UnparsedAddress: "Portland, Multnomah County, Oregon, US",
      Latitude: 45.5152,
      Longitude: -122.6784,
    })
  })

  it("maps French street_prefix_particle and cedex cleanly", () => {
    const result = toRESOPropertyAddress({
      input: "10 Rue de la Paix, 75002 Paris CEDEX 02, France",
      components: [
        { tag: "house_number", value: "10" },
        { tag: "street_prefix", value: "Rue" },
        { tag: "street_prefix_particle", value: "de la" },
        { tag: "street", value: "Paix" },
        { tag: "postcode", value: "75002" },
        { tag: "locality", value: "Paris" },
        { tag: "cedex", value: "CEDEX 02" },
        { tag: "country", value: "France" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetNumber: "10",
      StreetNumberNumeric: 10,
      StreetName: "Rue de la Paix",
      StreetAdditionalInfo: "CEDEX 02",
      City: "Paris",
      PostalCode: "75002",
      Country: "FR",
      UnparsedAddress: "10 Rue de la Paix, 75002 Paris CEDEX 02, France",
    })
  })

  it("maps US numbered highway addresses with directional prefix", () => {
    const result = toRESOPropertyAddress([
      { tag: "house_number", value: "17722" },
      { tag: "street_prefix", value: "West" },
      { tag: "street", value: "Highway 70" },
      { tag: "locality", value: "Ruidoso" },
      { tag: "region", value: "NM" },
      { tag: "postcode", value: "88345" },
    ])

    assert.deepStrictEqual(result, {
      StreetNumber: "17722",
      StreetNumberNumeric: 17722,
      StreetDirPrefix: "West",
      StreetName: "Highway 70",
      City: "Ruidoso",
      StateOrProvince: "NM",
      PostalCode: "88345",
      UnparsedAddress: "17722 West Highway 70, Ruidoso, NM 88345",
    })
  })

  it("maps intersection queries into StreetName", () => {
    const result = toRESOPropertyAddress({
      input: "5th Ave & 42nd St, New York, NY",
      components: [
        { tag: "intersection_a", value: "5th Ave" },
        { tag: "intersection_b", value: "42nd St" },
        { tag: "locality", value: "New York" },
        { tag: "region", value: "NY" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetName: "5th Ave & 42nd St",
      City: "New York",
      StateOrProvince: "NY",
      UnparsedAddress: "5th Ave & 42nd St, New York, NY",
    })
  })

  it("maps venue and attention spans into StreetAdditionalInfo without duplicates", () => {
    const result = toRESOPropertyAddress({
      input: "c/o Jane Doe, Empire State Building, 350 5th Ave, New York, NY 10118",
      components: [
        { tag: "attention", value: "c/o Jane Doe" },
        { tag: "venue", value: "Empire State Building" },
        { tag: "house_number", value: "350" },
        { tag: "street", value: "5th" },
        { tag: "street_suffix", value: "Ave" },
        { tag: "locality", value: "New York" },
        { tag: "region", value: "NY" },
        { tag: "postcode", value: "10118" },
      ],
    })

    assert.strictEqual(result.StreetAdditionalInfo, "c/o Jane Doe, Empire State Building")
    assert.strictEqual(result.StreetNumber, "350")
    assert.strictEqual(result.StreetName, "5th")
    assert.strictEqual(result.StreetSuffix, "Ave")
  })

  it("maps Japanese prefecture, municipality, district, block, sub_block, building_number, and building_name", () => {
    const result = toRESOPropertyAddress({
      input: "〒100-0005 東京都千代田区丸の内1丁目1番地1号 Tokyo Building",
      components: [
        { tag: "postcode", value: "100-0005" },
        { tag: "prefecture", value: "東京都" },
        { tag: "municipality", value: "千代田区" },
        { tag: "district", value: "丸の内" },
        { tag: "block", value: "1丁目" },
        { tag: "sub_block", value: "1番地" },
        { tag: "building_number", value: "1号" },
        { tag: "building_name", value: "Tokyo Building" },
        { tag: "country", value: "日本" },
      ],
    })

    assert.deepStrictEqual(result, {
      StreetNumber: "1号",
      StreetNumberNumeric: 1,
      StreetAdditionalInfo: "1丁目, 1番地, Tokyo Building, 丸の内",
      City: "千代田区",
      StateOrProvince: "東京都",
      PostalCode: "100-0005",
      Country: "JP",
      UnparsedAddress: "〒100-0005 東京都千代田区丸の内1丁目1番地1号 Tokyo Building",
    })
  })

  it("maps Chinese rural locality_unit alongside dependent_locality", () => {
    const result = toRESOPropertyAddress([
      { tag: "region", value: "云南省" },
      { tag: "locality", value: "临沧市" },
      { tag: "dependent_locality", value: "孟定农场" },
      { tag: "locality_unit", value: "三分场八队" },
      { tag: "house_number", value: "6号" },
      { tag: "country", value: "中国" },
    ])

    assert.strictEqual(result.StateOrProvince, "云南省")
    assert.strictEqual(result.City, "临沧市")
    assert.strictEqual(result.StreetNumber, "6号")
    assert.strictEqual(result.StreetNumberNumeric, 6)
    assert.strictEqual(result.StreetAdditionalInfo, "三分场八队, 孟定农场")
    assert.strictEqual(result.Country, "CN")
  })

  it("accepts a direct flat ComponentMap (decodeAsJSON shape) and supports normalizeCountry: false", () => {
    const result = toRESOPropertyAddress(
      {
        house_number: "1",
        street: "Infinite",
        street_suffix: "Loop",
        locality: "Cupertino",
        region: "CA",
        postcode: "95014",
        country: "United States",
      },
      { normalizeCountry: false },
    )

    assert.deepStrictEqual(result, {
      StreetNumber: "1",
      StreetNumberNumeric: 1,
      StreetName: "Infinite",
      StreetSuffix: "Loop",
      City: "Cupertino",
      StateOrProvince: "CA",
      PostalCode: "95014",
      Country: "United States",
      UnparsedAddress: "1 Infinite Loop, Cupertino, CA 95014, United States",
    })
  })

  it("handles empty inputs and whitespace-only spans gracefully without emitting empty fields", () => {
    assert.deepStrictEqual(toRESOPropertyAddress([]), {})
    assert.deepStrictEqual(
      toRESOPropertyAddress([
        { tag: "house_number", value: "   " },
        { tag: "street", value: "\t" },
        { tag: "unknown_future_tag", value: "ignored" },
      ]),
      {},
    )
    assert.strictEqual(COMPONENT_TAGS.length, 26)
  })
})
