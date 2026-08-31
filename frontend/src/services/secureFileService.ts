const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000'

export type SecureFileRecord = {
  fileId: string
  fileName: string
  storageName?: string
  sha256?: string
  size?: number
  uploadedAt?: string
  status?: string
}

export async function fetchFiles(): Promise<SecureFileRecord[]> {
  const response = await fetch(`${API_BASE_URL}/api/files`)

  if (!response.ok) {
    throw new Error('Unable to load secure vault contents.')
  }

  const payload = (await response.json()) as {
    files?: Array<SecureFileRecord | string>
  }

  if (!payload.files) {
    return []
  }

  return payload.files.map((entry) => {
    if (typeof entry === 'string') {
      return { fileId: entry, fileName: entry }
    }
    return entry
  })
}

export async function uploadFile(fileName: string, contentBase64: string): Promise<SecureFileRecord> {
  const response = await fetch(`${API_BASE_URL}/api/upload`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      fileName,
      contentBase64,
    }),
  })

  const payload = (await response.json()) as { error?: string } & Partial<SecureFileRecord>

  if (!response.ok) {
    throw new Error(payload.error ?? 'Secure upload failed.')
  }

  return {
    fileId: payload.fileId ?? '',
    fileName: payload.fileName ?? fileName,
    sha256: payload.sha256,
    status: payload.status,
    size: payload.size,
    uploadedAt: payload.uploadedAt,
  }
}

export async function downloadFile(fileIdOrName: string): Promise<{ fileId: string; fileName: string; contentBase64: string }> {
  const params = fileIdOrName.includes('.') || fileIdOrName.length > 32
    ? `fileName=${encodeURIComponent(fileIdOrName)}`
    : `fileId=${encodeURIComponent(fileIdOrName)}`

  const response = await fetch(`${API_BASE_URL}/api/download?${params}`)

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(payload.error ?? 'Unable to download file.')
  }

  const payload = (await response.json()) as { fileId?: string; fileName?: string; contentBase64?: string }

  if (!payload.fileId || !payload.fileName || !payload.contentBase64) {
    throw new Error('Download payload was incomplete.')
  }

  return {
    fileId: payload.fileId,
    fileName: payload.fileName,
    contentBase64: payload.contentBase64,
  }
}

export async function deleteFile(fileIdOrName: string): Promise<void> {
  const params = fileIdOrName.includes('.') || fileIdOrName.length > 32
    ? `fileName=${encodeURIComponent(fileIdOrName)}`
    : `fileId=${encodeURIComponent(fileIdOrName)}`

  const response = await fetch(`${API_BASE_URL}/api/delete?${params}`, {
    method: 'DELETE',
  })

  const payload = (await response.json().catch(() => ({}))) as { error?: string }

  if (!response.ok) {
    throw new Error(payload.error ?? 'Unable to delete file.')
  }
}
