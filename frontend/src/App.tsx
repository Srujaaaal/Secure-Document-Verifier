import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, Check, FileText, FileUp, Lock, RefreshCw, ShieldCheck, Trash2, UploadCloud, X } from 'lucide-react'
import './App.css'
import { useVideoScrub } from './useVideoScrub'
import { deleteFile, fetchFiles, type SecureFileRecord, uploadFile } from './services/secureFileService'

const VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260821_114821_a8ca298f-be2c-4613-a4dd-51b69e16bbde.mp4'

const sections = [
  {
    eyebrow: 'Scene 01',
    title: 'Student submission',
    copy:
      'Students upload test papers, assignments, or exam notes securely, while the teacher receives a protected document that can be verified later without exposing raw content.',
  },
  {
    eyebrow: 'Scene 02',
    title: 'Teacher vault',
    copy:
      'The vault keeps all submissions organized in one place, so a teacher can review, compare, and manage student work without storing large plain-text copies of everything.',
  },
  {
    eyebrow: 'Scene 03',
    title: 'Verification workflow',
    copy:
      'Each file can be checked later against its original hash, and the encrypted key approach helps reduce storage pressure while preserving file integrity.',
  },
]

const useCaseCards = [
  {
    title: '1. Patient record handling',
    description: 'Hospitals and clinics can securely collect patient forms, reports, and consent documents while keeping sensitive information protected from plain-text exposure.',
    tone: 'info',
  },
  {
    title: '2. Legal and compliance submissions',
    description: 'Law firms and compliance teams can receive signed statements, contracts, and evidence files without risking tampering or losing a reliable record of what was submitted.',
    tone: 'success',
  },
  {
    title: '3. Academia',
    description: 'Teachers can collect assignments, test papers, and student notes in a secure vault, verify later whether the exact file was submitted, and reduce storage pressure by keeping encrypted records and keys.',
    tone: 'accent',
  },
]

const waitForFileHash = async (file: File) => {
  const buffer = await file.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
}

const readFileToBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result !== 'string') {
        reject(new Error('Unable to read file content.'))
        return
      }

      const base64 = result.includes(',') ? result.split(',')[1] : result
      resolve(base64)
    }
    reader.onerror = () => reject(new Error('File read failed.'))
    reader.readAsDataURL(file)
  })

const formatFileSize = (bytes: number) => {
  if (!bytes) {
    return '0 KB'
  }

  const units = ['Bytes', 'KB', 'MB', 'GB']
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** index
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[index]}`
}

function App() {
  const pageRef = useRef<HTMLDivElement | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const { canvasRef, videoRef, isReady: frameReady } = useVideoScrub(VIDEO_URL)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileHash, setFileHash] = useState('')
  const [files, setFiles] = useState<SecureFileRecord[]>([])
  const [uploading, setUploading] = useState(false)
  const [checkingExists, setCheckingExists] = useState(false)
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [status, setStatus] = useState('Ready to secure a file')
  const [verificationStatus, setVerificationStatus] = useState('No file verified yet')
  const [errorMessage, setErrorMessage] = useState('')
  const [, setActivity] = useState<Array<{ type: 'info' | 'success' | 'error'; text: string }>>([
    { type: 'info', text: 'Server is ready for secure transfer.' },
  ])

  const addActivity = (text: string, type: 'info' | 'success' | 'error' = 'info') => {
    setActivity((current) => [{ type, text }, ...current].slice(0, 5))
  }

  const refreshFiles = async () => {
    try {
      setLoadingFiles(true)
      const nextFiles = await fetchFiles()
      setFiles(nextFiles)
      addActivity('Vault refreshed successfully.', 'success')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to refresh vault.'
      setErrorMessage(message)
      addActivity(message, 'error')
    } finally {
      setLoadingFiles(false)
    }
  }

  useEffect(() => {
    const updateProgress = () => {
      const total = pageRef.current ? pageRef.current.scrollHeight - window.innerHeight : 0
      const progress = total > 0 ? window.scrollY / total : 0
      const nextIndex = Math.min(sections.length - 1, Math.max(0, Math.round(progress * (sections.length - 1))))
      setActiveIndex(nextIndex)
    }

    void refreshFiles()
    updateProgress()
    window.addEventListener('scroll', updateProgress, { passive: true })
    return () => window.removeEventListener('scroll', updateProgress)
  }, [])

  useEffect(() => {
    if (!selectedFile) {
      setFileHash('')
      setVerificationStatus('No file verified yet')
      return
    }

    void (async () => {
      try {
        const hash = await waitForFileHash(selectedFile)
        setFileHash(hash)
        setStatus(`Prepared: ${selectedFile.name}`)
        setVerificationStatus('SHA-256 ready. Click “Check if exists” to compare against the vault.')
        setErrorMessage('')
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Hash calculation failed.'
        setErrorMessage(message)
        addActivity(message, 'error')
      }
    })()
  }, [selectedFile])

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null
    setSelectedFile(file)
    setErrorMessage('')

    if (!file) {
      return
    }

    const allowedExtensions = ['.pdf', '.txt']
    const fileExtension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
    const isAllowedType = allowedExtensions.includes(fileExtension)
    const isAllowedSize = file.size <= 10 * 1024 * 1024

    if (!isAllowedType) {
      setErrorMessage('Only PDF and TXT files are allowed.')
      setSelectedFile(null)
      event.target.value = ''
      addActivity('Rejected upload: unsupported file type.', 'error')
      return
    }

    if (!isAllowedSize) {
      setErrorMessage('File size must be 10 MB or less.')
      setSelectedFile(null)
      event.target.value = ''
      addActivity('Rejected upload: file exceeds 10 MB limit.', 'error')
      return
    }

    addActivity(`Selected ${file.name} for secure upload.`, 'info')
  }

  const handleCheckIfExists = () => {
    if (!selectedFile) {
      setErrorMessage('Choose a file before checking the vault.')
      return
    }

    setCheckingExists(true)
    setErrorMessage('')

    try {
      const duplicateMatch = files.find((record) => record.sha256 === fileHash)

      if (!duplicateMatch) {
        const message = 'Verified: this file does not exist in the secure vault.'
        setVerificationStatus(message)
        setStatus(`No duplicate found for: ${selectedFile.name}`)
        addActivity(message, 'success')
        return
      }

      const message = `This exact file already exists in the vault as ${duplicateMatch.fileName}`
      setVerificationStatus('Warning: duplicate content found in the vault')
      setErrorMessage(message)
      setStatus(`Duplicate detected: ${selectedFile.name}`)
      addActivity(message, 'error')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to check duplicate status.'
      setErrorMessage(message)
      setStatus('Check failed')
      addActivity(message, 'error')
    } finally {
      setCheckingExists(false)
    }
  }

  const handleUpload = async () => {
    if (!selectedFile) {
      setErrorMessage('Choose a file before uploading.')
      return
    }

    const duplicateMatch = files.find((record) => record.sha256 === fileHash)

    if (duplicateMatch) {
      const message = `This exact file already exists in the vault as ${duplicateMatch.fileName}`
      setErrorMessage(message)
      setVerificationStatus('Warning: duplicate content found in the vault')
      addActivity(message, 'error')
      return
    }

    try {
      setUploading(true)
      setErrorMessage('')
      setStatus('Preparing secure upload...')
      addActivity('Preparing file contents for upload.', 'info')

      const contentBase64 = await readFileToBase64(selectedFile)
      const response = await uploadFile(selectedFile.name, contentBase64)

      const hashMatches = Boolean(response.sha256) && fileHash === response.sha256
      setVerificationStatus(hashMatches ? 'Verified: file matches the original upload' : 'Verification pending: hash does not match the stored value')
      setStatus(hashMatches ? `Transfer complete and verified: ${response.fileName}` : `Transfer complete: ${response.fileName}`)
      addActivity(`Uploaded ${response.fileName} successfully.`, 'success')
      setSelectedFile(null)
      const input = document.getElementById('secure-file-input') as HTMLInputElement | null
      if (input) {
        input.value = ''
      }
      await refreshFiles()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed.'
      setErrorMessage(message)
      setStatus('Upload failed')
      addActivity(message, 'error')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (file: SecureFileRecord) => {
    try {
      setDeletingId(file.fileId)
      setErrorMessage('')
      setStatus(`Deleting ${file.fileName}...`)
      addActivity(`Deleting ${file.fileName} from the secure vault.`, 'info')

      await deleteFile(file.fileId || file.fileName)
      await refreshFiles()
      setStatus(`Deleted: ${file.fileName}`)
      addActivity(`Removed ${file.fileName} from the vault.`, 'success')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Delete failed.'
      setErrorMessage(message)
      setStatus('Delete failed')
      addActivity(message, 'error')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="app-shell" ref={pageRef}>
      <div className="scroll-track">
        <div className="sticky-scene">
          <video
            ref={videoRef}
            src={VIDEO_URL}
            className="video-layer"
            muted
            playsInline
            preload="auto"
          />
          <canvas
            ref={canvasRef}
            className={`video-canvas ${frameReady ? 'is-visible' : ''}`}
            width={1920}
            height={1080}
          />

          <header className="topbar">
            <div className="brand-block">
              <span className="brand-badge">SF</span>
              <span className="brand-name">Secure File Transfer</span>
            </div>

            <nav className="nav-wrap" aria-label="Main navigation">
              <button type="button" className="nav-pill nav-pill--desktop" onClick={() => document.getElementById('upload-panel')?.scrollIntoView({ behavior: 'smooth' })}>
                Transfer
              </button>
              <button type="button" className="nav-pill nav-pill--desktop" onClick={() => document.getElementById('vault-panel')?.scrollIntoView({ behavior: 'smooth' })}>
                Vault
              </button>
              <button type="button" className="nav-pill nav-pill--desktop" onClick={() => document.getElementById('security-panel')?.scrollIntoView({ behavior: 'smooth' })}>
                Security
              </button>
              <button type="button" className="nav-trigger" onClick={() => setMobileOpen((open) => !open)}>
                {mobileOpen ? <X size={18} /> : <FileUp size={18} />}
              </button>
            </nav>
          </header>

          {mobileOpen && (
            <div className="mobile-panel">
              <button type="button" onClick={() => document.getElementById('upload-panel')?.scrollIntoView({ behavior: 'smooth' })}>Transfer</button>
              <button type="button" onClick={() => document.getElementById('vault-panel')?.scrollIntoView({ behavior: 'smooth' })}>Vault</button>
              <button type="button" onClick={() => document.getElementById('security-panel')?.scrollIntoView({ behavior: 'smooth' })}>Security</button>
            </div>
          )}

          <div className="scene-copy" aria-live="polite">
            {sections.map((item, index) => (
              <article
                key={item.title}
                className={`copy-panel ${activeIndex === index ? 'is-active' : ''}`}
                style={{ opacity: activeIndex === index ? 1 : 0, transform: `translateY(${activeIndex === index ? 0 : 24}px)` }}
              >
                <p className="eyebrow">{item.eyebrow}</p>
                <h1>{item.title}</h1>
                <p className="body-copy">{item.copy}</p>
                <button
                  type="button"
                  className="cta-button"
                  onClick={() => document.getElementById('upload-panel')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  Start secure transfer
                  <ArrowRight size={16} />
                </button>
              </article>
            ))}
          </div>

          <div className="transfer-shell" id="upload-panel">
            <div className="upload-card">
              <div className="card-header">
                <span className="title-badge">
                  <UploadCloud size={15} />
                </span>
                <span>Secure upload</span>
              </div>

              <label htmlFor="secure-file-input" className="file-dropzone">
                <input id="secure-file-input" type="file" onChange={handleFileChange} />
                <div className="drop-inner">
                  <FileText size={22} />
                  <span>{selectedFile ? selectedFile.name : 'Choose a file to secure'}</span>
                </div>
              </label>

              <div className="selection-meta">
                <div>
                  <span className="meta-label">File size</span>
                  <strong>{selectedFile ? formatFileSize(selectedFile.size) : 'No file selected'}</strong>
                </div>
                <div>
                  <span className="meta-label">SHA-256</span>
                  <strong>{fileHash ? `${fileHash.slice(0, 16)}...` : 'Hash pending'}</strong>
                </div>
              </div>

              <div className="action-row">
                <button type="button" className="primary-action" onClick={handleUpload} disabled={!selectedFile || uploading}>
                  {uploading ? 'Uploading...' : 'Encrypt & upload'}
                </button>
                <button type="button" className="secondary-action" onClick={handleCheckIfExists} disabled={!selectedFile || checkingExists}>
                  {checkingExists ? 'Checking...' : 'Check if exists'}
                </button>
              </div>

              <div className="status-row">
                <Lock size={16} />
                <span>{status}</span>
              </div>

              <div className="status-row verification-row">
                <ShieldCheck size={16} />
                <span>{verificationStatus}</span>
              </div>

              {errorMessage && <div className="error-banner">{errorMessage}</div>}
            </div>

            <div className="vault-card" id="vault-panel">
              <div className="card-header">
                <span className="title-badge success">
                  <ShieldCheck size={15} />
                </span>
                <span>Secure vault</span>
              </div>

              <div className="vault-head">
                <strong>{files.length} files</strong>
                <button type="button" className="ghost-button" onClick={() => void refreshFiles()}>
                  {loadingFiles ? 'Refreshing...' : 'Refresh'}
                  <RefreshCw size={14} className={loadingFiles ? 'spin' : ''} />
                </button>
              </div>

              <div className="vault-list">
                {files.length === 0 ? (
                  <div className="empty-state">No encrypted files are available yet.</div>
                ) : (
                  files.map((file) => (
                    <div className="vault-item" key={file.fileId || file.fileName}>
                      <div className="vault-filename-wrap">
                        <FileText size={15} />
                        <span>{file.fileName}</span>
                      </div>
                      <div className="vault-actions">
                        <button type="button" className="delete-button" onClick={() => void handleDelete(file)} disabled={deletingId === file.fileId}>
                          {deletingId === file.fileId ? 'Deleting...' : 'Delete'}
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="scroll-case-grid" id="security-panel">
            {useCaseCards.map((card, index) => (
              <div
                key={card.title}
                className={`scroll-case-card ${card.tone} ${activeIndex === index ? 'is-visible' : ''}`}
              >
                <div className="detail-icon">
                  {card.tone === 'success' ? <ShieldCheck size={20} /> : card.tone === 'accent' ? <FileUp size={20} /> : <Lock size={20} />}
                </div>
                <h3>{card.title}</h3>
                <p>{card.description}</p>
              </div>
            ))}
          </div>

          <div className="bottom-rail">
            <span className="scroll-text">Scroll</span>
            <ArrowDown size={16} />
            <span className="scroll-progress">{Math.round((activeIndex / (sections.length - 1)) * 100)}%</span>
            <Check size={16} className="chevron" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
