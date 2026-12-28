/** Save a blob or object URL under `fileName` without leaving the page. */
export function downloadUrl(url: string, fileName: string): void {
  if (!url) return
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
