/**
 * The bytes of a base64 data URL. Fonts imported with `?inline` come as data
 * URLs, so there are no files to ship next to the function; satori takes them
 * as an ArrayBuffer.
 */
export function dataUrlBytes(url: string): ArrayBuffer {
  const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}
