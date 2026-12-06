export type Rect = [number, number, number, number]
export interface Word { rect: Rect; text: string }
export interface Product { name: string; quantity: number }
export interface PackingRow { product: string; quantity: number; parcels: number }
export interface LabelSummary { file: string; page: number; half: 'top' | 'bottom'; products: Product[] }
export interface CutterInput { name: string; bytes: ArrayBuffer }
export interface LabelPlacement { scalePercent: number; rightMm: number; downMm: number }
export const labelPapers = {
  A4: { label: 'A4', width: 595, height: 842, columns: 2, labelsPerPage: 4 },
  '4x6': { label: '4 × 6 inch', width: 288, height: 432, columns: 1, labelsPerPage: 1 },
} as const
export type LabelPaper = keyof typeof labelPapers
export interface CutterOptions { packingList: boolean; paper?: LabelPaper; placement?: LabelPlacement }
export interface CutterFonts { normal: ArrayBuffer; bold: ArrayBuffer }
export interface CutterResult {
  pdf: Uint8Array<ArrayBuffer>
  packingPdf?: Uint8Array<ArrayBuffer>
  packingCsv?: string
  labels: number
  units: number
  pages: number
  paper: LabelPaper
  sources: { name: string; labels: number }[]
  products: PackingRow[]
}
export type CutterMessage = { type: 'progress'; message: string } | { type: 'done'; result: CutterResult } | { type: 'error'; message: string }
export type CutterRequest =
  | { type: 'cut'; inputs: CutterInput[]; options: CutterOptions; fonts: CutterFonts }
  | { type: 'preview'; pdf: Uint8Array<ArrayBuffer>; pageIndex: number }
export type LabelPreviewMessage = { type: 'preview'; png: Uint8Array<ArrayBuffer> } | { type: 'error'; message: string }
