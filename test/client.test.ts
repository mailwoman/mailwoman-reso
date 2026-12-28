import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { geocodeToRESO, MailwomanRESOError, parseToRESO } from "../src/index.js"

describe("Mailwoman HTTP helpers", () => {
  it("geocodeToRESO posts to /geocode with Bearer auth and maps the response to RESO 2.0", async () => {
    let capturedUrl = ""
    let capturedMethod = ""
    let capturedHeaders: Record<string, string> = {}
    let capturedBody = ""

    const mockFetch: typeof globalThis.fetch = async (input, init) => {
      capturedUrl = String(input)
      capturedMethod = init?.method ?? ""
      capturedHeaders = {}
      new Headers(init?.headers).forEach((value, key) => {
        capturedHeaders[key] = value
      })
      capturedBody = String(init?.body ?? "")

      return new Response(
        JSON.stringify({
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
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      )
    }

    const result = await geocodeToRESO("1600 Pennsylvania Ave NW, Washington, DC 20500-0005", {
      baseUrl: "http://localhost:8787/",
      apiKey: "mw_test_key",
      request: { include_standardized: true },
      fetch: mockFetch,
    })

    assert.strictEqual(capturedUrl, "http://localhost:8787/geocode")
    assert.strictEqual(capturedMethod, "POST")
    assert.strictEqual(capturedHeaders["authorization"], "Bearer mw_test_key")
    assert.strictEqual(capturedHeaders["content-type"], "application/json")
    assert.deepStrictEqual(JSON.parse(capturedBody), {
      include_standardized: true,
      address: "1600 Pennsylvania Ave NW, Washington, DC 20500-0005",
    })

    assert.deepStrictEqual(result, {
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
      Longitude: -77.03653,
    })
  })

  it("parseToRESO posts to /parse and forwards mapping options", async () => {
    let capturedUrl = ""

    const mockFetch: typeof globalThis.fetch = async (input) => {
      capturedUrl = String(input)
      return new Response(
        JSON.stringify({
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
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      )
    }

    const result = await parseToRESO("742 Evergreen Terrace Apt 4B, Springfield, IL 62704", {
      baseUrl: "https://api.mailwoman.post",
      mapping: { preserveUnitDesignator: true },
      fetch: mockFetch,
    })

    assert.strictEqual(capturedUrl, "https://api.mailwoman.post/parse")
    assert.strictEqual(result.UnitNumber, "Apt 4B")
    assert.strictEqual(result.StreetNumberNumeric, 742)
    assert.strictEqual("Latitude" in result, false)
  })

  it("throws MailwomanRESOError with status, url, and body on non-2xx responses", async () => {
    const mockFetch: typeof globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: "Geocoder unavailable" }), { status: 503 })

    await assert.rejects(
      () =>
        geocodeToRESO("1600 Pennsylvania Ave NW", {
          baseUrl: "http://127.0.0.1:8787",
          fetch: mockFetch,
        }),
      (err: unknown) => {
        assert.ok(err instanceof MailwomanRESOError)
        assert.strictEqual(err.status, 503)
        assert.strictEqual(err.url, "http://127.0.0.1:8787/geocode")
        assert.match(err.body, /Geocoder unavailable/)
        return true
      },
    )
  })
})
