// SPDX-FileCopyrightText: Sister Software
// SPDX-License-Identifier: MIT

import { toRESOPropertyAddress } from "./map.js"
import type { MailwomanGeocodeResponse, MailwomanParseResponse, RESOPropertyAddress, ToRESOOptions } from "./types.js"

const DEFAULT_BASE_URL = "https://api.mailwoman.post"

/**
 * Error thrown when a Mailwoman HTTP endpoint returns a non-2xx response.
 */
export class MailwomanRESOError extends Error {
	readonly status: number
	readonly url: string
	readonly body: string

	constructor(status: number, url: string, body: string) {
		const detail = body.trim().length ? `: ${body.trim().slice(0, 200)}` : ""
		super(`Mailwoman request to ${url} failed with HTTP ${status}${detail}`)
		this.name = "MailwomanRESOError"
		this.status = status
		this.url = url
		this.body = body
	}
}

/**
 * Shared options for Mailwoman HTTP helper functions.
 */
export interface MailwomanClientOptions {
	/**
	 * Base URL of the Mailwoman API server (defaults to `"https://api.mailwoman.post"`).
	 */
	readonly baseUrl?: string
	/**
	 * Optional API key sent as `Authorization: Bearer <apiKey>`.
	 */
	readonly apiKey?: string
	/**
	 * Additional HTTP headers merged into the request.
	 */
	readonly headers?: Readonly<Record<string, string>>
	/**
	 * Optional `AbortSignal` to cancel the request.
	 */
	readonly signal?: AbortSignal
	/**
	 * Custom `fetch` implementation (defaults to global `fetch`).
	 */
	readonly fetch?: typeof globalThis.fetch
	/**
	 * Options forwarded to {@link toRESOPropertyAddress}.
	 */
	readonly mapping?: ToRESOOptions
}

/**
 * Options for {@link geocodeToRESO}.
 */
export interface GeocodeToRESOOptions extends MailwomanClientOptions {
	/**
	 * Extra fields forwarded in the `POST /geocode` JSON request body (e.g. `include_standardized`, `postal_standard`).
	 */
	readonly request?: Readonly<Record<string, unknown>>
}

/**
 * Options for {@link parseToRESO}.
 */
export interface ParseToRESOOptions extends MailwomanClientOptions {
	/**
	 * Extra fields forwarded in the `POST /parse` JSON request body (e.g. `input_mode`).
	 */
	readonly request?: Readonly<Record<string, unknown>>
}

function buildEndpointUrl(baseUrl: string, pathname: string): string {
	return `${baseUrl.replace(/\/+$/, "")}${pathname}`
}

async function postJson<TResponse>(
	pathname: string,
	payload: Record<string, unknown>,
	options: MailwomanClientOptions
): Promise<TResponse> {
	const fetchImpl = options.fetch ?? globalThis.fetch
	const url = buildEndpointUrl(options.baseUrl ?? DEFAULT_BASE_URL, pathname)

	const headers: Record<string, string> = {
		"content-type": "application/json",
		accept: "application/json",
		...options.headers,
	}

	if (options.apiKey !== undefined && options.apiKey.length) {
		headers["authorization"] = `Bearer ${options.apiKey}`
	}

	const init: RequestInit = {
		method: "POST",
		headers,
		body: JSON.stringify(payload),
		...(options.signal !== undefined ? { signal: options.signal } : {}),
	}

	const response = await fetchImpl(url, init)

	if (!response.ok) {
		const bodyText = await response.text().catch(() => "")
		throw new MailwomanRESOError(response.status, url, bodyText)
	}

	return (await response.json()) as TResponse
}

/**
 * Geocode a freeform address via Mailwoman `POST /geocode` and map the result directly to RESO Data Dictionary 2.0
 * `Property` address fields.
 */
export async function geocodeToRESO(address: string, options: GeocodeToRESOOptions = {}): Promise<RESOPropertyAddress> {
	const body: Record<string, unknown> = {
		...options.request,
		address,
	}

	const response = await postJson<MailwomanGeocodeResponse>("/geocode", body, options)

	return toRESOPropertyAddress(response, options.mapping)
}

/**
 * Parse a freeform address via Mailwoman `POST /parse` and map the result directly to RESO Data Dictionary 2.0
 * `Property` address fields.
 */
export async function parseToRESO(address: string, options: ParseToRESOOptions = {}): Promise<RESOPropertyAddress> {
	const body: Record<string, unknown> = {
		...options.request,
		address,
	}

	const response = await postJson<MailwomanParseResponse>("/parse", body, options)

	return toRESOPropertyAddress(response, options.mapping)
}
