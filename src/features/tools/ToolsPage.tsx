import { useEffect, useRef, useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { startLabelCutter, startLabelPreview } from '../../adapters/browser/labelCutter'
import { labelPapers, type CutterResult, type LabelPaper } from '../../adapters/amazon-labels/types'
import { saveGeneratedFile } from './saveGeneratedFile'
import { androidDevice } from '../../adapters/device/bridge'
import './tools.css'

function useDownloadUrl(data: Uint8Array<ArrayBuffer> | string | undefined, type: string) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (data === undefined) { setUrl(''); return }
    const next = URL.createObjectURL(new Blob([data], { type }))
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [data, type])
  return url
}
function LabelPdfPreview({ pdf, pages, paper }: Pick<CutterResult, 'pdf' | 'pages' | 'paper'>) {
  const [pageIndex, setPageIndex] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [page, setPage] = useState<{ index: number; png?: Uint8Array<ArrayBuffer>; error?: string }>()
  const current = page?.index === pageIndex ? page : undefined
  const url = useDownloadUrl(current?.png, 'image/png')
  useEffect(() => {
    let active = true
    const preview = startLabelPreview(pdf, pageIndex)
    void preview.result.then(
      png => { if (active) setPage({ index: pageIndex, png }) },
      error => { if (active) setPage({ index: pageIndex, error: error instanceof Error ? error.message : 'Could not render the PDF preview.' }) },
    )
    return () => { active = false; preview.cancel() }
  }, [pdf, pageIndex])
  return <section className="pdf-sheet-preview" aria-label="Labels PDF preview">
    <div className="pdf-preview-actions">
      <button type="button" className="secondary" disabled={pageIndex === 0} onClick={() => setPageIndex(index => index - 1)}>Previous</button>
      <span aria-live="polite">Sheet {pageIndex + 1} of {pages}</span>
      <button type="button" className="secondary" disabled={pageIndex + 1 >= pages} onClick={() => setPageIndex(index => index + 1)}>Next</button>
      <button type="button" className="secondary" aria-pressed={zoom} onClick={() => setZoom(value => !value)}>{zoom ? 'Fit sheet' : 'Zoom in'}</button>
    </div>
    {current?.error ? <p role="alert">{current.error} The PDF is still available to download.</p> :
      current?.png && url ? <div className={zoom ? 'pdf-preview-image is-zoomed' : 'pdf-preview-image'} tabIndex={zoom ? 0 : undefined}>
        <img src={url} alt={`Prepared ${labelPapers[paper].label} label sheet ${pageIndex + 1}`} />
      </div> : <p role="status">Rendering sheet…</p>}
  </section>
}
function DownloadResult({ result }: { result: CutterResult }) {
  const paperLabel = labelPapers[result.paper].label
  const pdfUrl = useDownloadUrl(androidDevice ? undefined : result.pdf, 'application/pdf')
  const [showPreview, setShowPreview] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const mounted = useRef(true)
  const savingNow = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  async function save(data: Uint8Array<ArrayBuffer> | string, name: string, mime: string) {
    if (savingNow.current) return
    savingNow.current = true; setSaving(true); setSaveError(''); setSaveMessage('')
    try {
      const outcome = await saveGeneratedFile(data, name, mime)
      if (mounted.current) setSaveMessage(outcome === 'saved' ? `${name} saved.` : outcome === 'cancelled' ? 'Save cancelled. Your prepared files are still available.' : 'Download requested. Check your browser downloads.')
    } catch (error) { if (mounted.current) setSaveError(error instanceof Error ? error.message : 'Could not save the file. Try again.') }
    finally { savingNow.current = false; if (mounted.current) setSaving(false) }
  }
  return <section className="pdf-result" aria-label="Prepared labels">
    <div role="status"><h3>Your labels are ready</h3><p><strong>{result.labels} labels</strong> · {result.units} ordered units · {result.pages}{result.paper === 'A4' ? ' A4' : ''} {result.pages === 1 ? 'sheet' : 'sheets'}{result.paper === '4x6' ? ` · ${paperLabel}` : ''}</p></div>
    <div className="pdf-downloads" aria-busy={saving}><button type="button" className="secondary" aria-expanded={showPreview} onClick={() => setShowPreview(value => !value)}>{showPreview ? 'Hide PDF preview' : 'Preview labels PDF'}</button><button className="primary" disabled={saving} onClick={() => void save(result.pdf, 'amazon-labels.pdf', 'application/pdf')}>{saving ? 'Saving…' : 'Download labels PDF'}</button>{result.packingPdf ? <button className="secondary" disabled={saving} onClick={() => void save(result.packingPdf!, 'amazon-labels-packing-list.pdf', 'application/pdf')}>Packing list PDF</button> : null}{result.packingCsv !== undefined ? <button className="secondary" disabled={saving} onClick={() => void save(result.packingCsv!, 'amazon-labels-packing-list.csv', 'text/csv')}>Packing list CSV</button> : null}</div>
    {showPreview ? <LabelPdfPreview pdf={result.pdf} pages={result.pages} paper={result.paper} /> : null}
    {saveError ? <p className="pdf-error" role="alert">{saveError}</p> : null}{saveMessage ? <p role="status">{saveMessage}</p> : null}
    {androidDevice ? <p>Choose a folder in Android’s Save file dialog, then tap Save.</p> : null}
    <p className="pdf-print-note"><strong>Print on {paperLabel} paper at actual size / 100%.</strong> Choose one PDF page per sheet. {result.paper === 'A4' ? 'Each sheet holds up to four labels.' : 'Each sheet holds one label.'} Check a printed sample before a large batch.</p>
    <details><summary>View file counts and products</summary><ul>{result.sources.map((source, index) => <li key={index}>{source.name} — {source.labels} labels</li>)}</ul><div className="pdf-product-list">{result.products.map((p, index) => <div key={index}><span>{p.product}</span><strong>{p.quantity} units · {p.parcels} parcels</strong></div>)}</div></details>
    {pdfUrl ? <p><a href={pdfUrl} target="_blank" rel="noreferrer">Open PDF preview in a new tab</a></p> : null}
  </section>
}
export function ToolsPage() {
  const [files, setFiles] = useState<File[]>([]), [packingList, setPackingList] = useState(false)
  const [paper, setPaper] = useState<LabelPaper>('A4')
  const [adjustPlacement, setAdjustPlacement] = useState(false)
  const [placement, setPlacement] = useState({ scalePercent: '92', rightMm: '0', downMm: '0' })
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState(''), [error, setError] = useState('')
  const [result, setResult] = useState<CutterResult | null>(null), [dragging, setDragging] = useState(false)
  const job = useRef<ReturnType<typeof startLabelCutter> | null>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => () => { job.current?.cancel(); job.current = null }, [])
  function addFiles(incoming: File[]) {
    if (busy) return
    if (incoming.some(file => !/\.pdf$/i.test(file.name))) { setError('Choose PDF files only.'); return }
    setFiles(current => [...current, ...incoming.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)])
    setError(''); setResult(null)
  }
  function updateFiles(next: File[]) { setFiles(next); setResult(null); setError('') }
  function move(index: number, delta: number) { const next = [...files]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; updateFiles(next) }
  async function generate() {
    setBusy(true); setError(''); setResult(null)
    const current = startLabelCutter(files, { packingList, paper, placement: paper === 'A4' && adjustPlacement ? {
      scalePercent: placement.scalePercent.trim() ? Number(placement.scalePercent) : NaN,
      rightMm: Number(placement.rightMm), downMm: Number(placement.downMm),
    } : undefined }, setProgress)
    job.current = current
    try { const next = await current.result; if (job.current === current) setResult(next) }
    catch (error) { if (job.current === current && !(error instanceof DOMException && error.name === 'AbortError')) setError(error instanceof Error ? error.message : 'Unable to prepare these PDFs.') }
    finally { if (job.current === current) { job.current = null; setBusy(false); setProgress('') } }
  }
  function cancel() { job.current?.cancel(); job.current = null; setBusy(false); setProgress(''); setError('Processing cancelled. No output was created.') }
  return <div className="tools-page">
    <PageHeader eyebrow="Workspace" title="Tools" description="Everyday seller tools. Your files stay on your device." />
    <section className="pdf-cutter" aria-labelledby="pdf-cutter-title">
      <div className="pdf-cutter-intro"><span className="eyebrow">Print preparation</span><h2 id="pdf-cutter-title">Amazon PDF Cutter</h2><p>Turn original Easy Ship PDFs into shipping labels with full product names and bold order quantities.</p></div>
      <div className={`pdf-dropzone ${dragging ? 'is-dragging' : ''}`} onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); addFiles(Array.from(event.dataTransfer.files)) }}>
        <span className="pdf-drop-icon" aria-hidden="true">⇧</span><h3>Choose your original Amazon PDFs</h3><p>Select one or several PDFs.</p><button className="secondary" disabled={busy} onClick={() => input.current?.click()}>Choose PDFs</button><input ref={input} type="file" accept=".pdf,application/pdf" multiple aria-label="Amazon label PDFs" disabled={busy} onChange={event => { addFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} /><small>Connect for the first run. Reuse offline once the tool has loaded.</small>
      </div>
      {files.length ? <div className="pdf-queue"><div className="pdf-queue-heading"><h3>{files.length} {files.length === 1 ? 'file' : 'files'} selected</h3><button className="text-btn" disabled={busy} onClick={() => updateFiles([])}>Clear files</button></div><p>Labels follow this file order, then page order. Use the arrows to rearrange files.</p><ol>{files.map((file, index) => <li key={`${index}:${file.name}`}><span className="pdf-file-name">{file.name}<small>{(file.size / 1024 / 1024).toFixed(1)} MB</small></span><div className="pdf-file-actions"><button className="secondary" aria-label={`Move ${file.name} up`} disabled={busy || index === 0} onClick={() => move(index, -1)}>↑</button><button className="secondary" aria-label={`Move ${file.name} down`} disabled={busy || index === files.length - 1} onClick={() => move(index, 1)}>↓</button><button className="text-btn" aria-label={`Remove ${file.name}`} disabled={busy} onClick={() => updateFiles(files.filter((_, i) => i !== index))}>Remove</button></div></li>)}</ol></div> : null}
      <div className="pdf-placement-fields pdf-paper-choice"><label>Paper size<select value={paper} disabled={busy} onChange={event => { setPaper(event.target.value as LabelPaper); setResult(null); setError('') }}>
        <option value="A4">A4 · 4 labels per sheet</option>
        <option value="4x6">4 × 6 inch · 1 label per sheet</option>
      </select></label></div>
      {paper === 'A4' ? <label className="pdf-packing-choice"><input type="checkbox" checked={adjustPlacement} disabled={busy} onChange={event => { setAdjustPlacement(event.target.checked); setResult(null); setError('') }} /><span>Adjust for pre-cut sticker paper <small>Scale each label in its own quarter of the sheet and shift the whole layout to match your paper.</small></span></label> : null}
      {paper === 'A4' && adjustPlacement ? <div className="pdf-placement">
        <div className="pdf-placement-fields">
          {([['scalePercent', 'Label scale (%)'], ['rightMm', 'Horizontal shift (mm)'], ['downMm', 'Vertical shift (mm)']] as const).map(([key, label]) =>
            <label key={key}>{label}<input type="number" disabled={busy} step={key === 'scalePercent' ? 1 : 0.5} min={key === 'scalePercent' ? 85 : undefined} max={key === 'scalePercent' ? 100 : undefined}
              value={placement[key]} onChange={event => { setPlacement(current => ({ ...current, [key]: event.target.value })); setResult(null); setError('') }} /></label>)}
        </div>
        <p>Positive shifts move labels right or down. Test on plain A4 at actual size / 100%, hold it against the sticker sheet, then check that a printed barcode scans.</p>
      </div> : null}
      <label className="pdf-packing-choice"><input type="checkbox" checked={packingList} disabled={busy} onChange={event => { setPackingList(event.target.checked); setResult(null) }} /><span>Also create a product-wise packing list <small>PDF and CSV with ordered quantities and parcel counts.</small></span></label>
      <div className="pdf-run-actions"><button className="primary" disabled={busy || !files.length} onClick={() => void generate()}>{busy ? 'Preparing labels…' : 'Prepare labels'}</button>{busy ? <button className="secondary" onClick={cancel}>Cancel</button> : null}</div>
      {busy ? <p role="status" aria-live="polite">{progress}</p> : null}
      {error ? <p className="pdf-error" role="alert">{error}</p> : null}
      {result ? <DownloadResult result={result} /> : null}
      <details className="pdf-supported"><summary>Supported files and output</summary><p>Use original, unrotated A4 Amazon PDFs with two labels per page (1216 × 1824 or 1200 × 1800 label images). Business labels followed by their two invoice pages are supported too.</p><p>The output keeps the original shipping images and barcode pixels. Separate invoices are excluded. Product names, sizes and pack descriptions remain complete; QTY counts ordered units or packs.</p><p>Duplicate labels, unsupported layouts, uncertain quantities and names that cannot fit legibly stop the whole batch with an error.</p></details>
    </section>
  </div>
}
