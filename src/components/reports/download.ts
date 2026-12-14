import { m } from '@/paraglide/messages'

/**
 * Downloads a report from one of the /reports routes, which answer with the file as an
 * attachment. Going through fetch (not a plain link) lets the button show a spinner and
 * turn failures into a toast.
 */
export async function downloadReport(url: string, contentType: string): Promise<void> {
  const response = await fetch(url)
  // Signed out, the proxy redirects to the login page, which is a 200 in HTML.
  const isExpectedType = response.headers.get('Content-Type') === contentType
  if (!response.ok || !isExpectedType) {
    const body: { error?: string } | null = await response.json().catch(() => null)
    throw new Error(body?.error ?? m.reports_download_failed())
  }

  const disposition = response.headers.get('Content-Disposition') ?? ''
  const fileName = /filename="(.+)"/.exec(disposition)?.[1] ?? m.reports_default_file_name()
  const objectUrl = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = fileName
  link.click()
  // Give the browser a moment to start the download before freeing the file.
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl)
  }, 1000)
}
