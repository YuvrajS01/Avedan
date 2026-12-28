import type { Route } from './routes'

interface RouteInfo {
  /** Short navigation label. */
  label: string
  /** Browser tab title. */
  title: string
  /** One-line description for the home page. */
  hint: string
}

export const ROUTE_INFO: Record<Route, RouteInfo> = {
  home: { label: 'Home', title: 'Form-ready photos & signatures', hint: '' },
  photo: { label: 'Photo', title: 'Prepare a photo', hint: 'Crop, resize and compress to exact limits' },
  signature: { label: 'Signature', title: 'Prepare a signature', hint: 'Draw one, or clean up a photo of a signed paper' },
  thumb: { label: 'Thumb', title: 'Prepare a thumb impression', hint: 'Trim and size a scanned impression' },
  kit: { label: 'Kit', title: 'Application kit', hint: 'Collect every file one form needs' },
  batch: { label: 'Batch', title: 'Batch processing', hint: 'Prepare many files with the same settings' },
  document: { label: 'Scan', title: 'Document scan', hint: 'Straighten a photographed page' },
  forms: { label: 'Forms', title: 'Form requirements', hint: 'Start from a form’s size limits' },
}
