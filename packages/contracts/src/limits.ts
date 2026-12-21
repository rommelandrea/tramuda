/**
 * Request size limits shared by the browser, the BFF and every service.
 *
 * Every HTTP request body stays at or under MAX_REQUEST_BODY_BYTES so that
 * restrictive corporate proxies never block an upload. Files are therefore
 * split client-side into chunks and reassembled server-side.
 */

export const KiB = 1024
export const MiB = 1024 * KiB

/** Default maximum size of any HTTP request body (2 MiB). */
export const DEFAULT_MAX_REQUEST_BODY_BYTES = 2 * MiB

/** Lowest and highest value accepted for MAX_REQUEST_BODY_BYTES. */
export const MIN_REQUEST_BODY_BYTES = 256 * KiB
export const MAX_REQUEST_BODY_BYTES_CEILING = 16 * MiB

/** Default chunk size decided by the server for uploads (1 MiB). */
export const DEFAULT_CHUNK_SIZE_BYTES = 1 * MiB

/** Room kept in each request for headers, multipart framing and future metadata. */
export const CHUNK_OVERHEAD_MARGIN_BYTES = 64 * KiB

/**
 * Checks that a chunk size fits in the request body limit with margin.
 * Services call this at startup and refuse to boot on a bad combination.
 */
export function assertChunkSizeFits(chunkSizeBytes: number, maxRequestBodyBytes: number): void {
  if (!Number.isSafeInteger(chunkSizeBytes) || chunkSizeBytes <= 0) {
    throw new RangeError(`chunk size must be a positive integer, got ${chunkSizeBytes}`)
  }
  if (chunkSizeBytes + CHUNK_OVERHEAD_MARGIN_BYTES > maxRequestBodyBytes) {
    throw new RangeError(
      `chunk size ${chunkSizeBytes} B plus a ${CHUNK_OVERHEAD_MARGIN_BYTES} B margin exceeds the request body limit of ${maxRequestBodyBytes} B`,
    )
  }
}
