import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, FileText, AlertTriangle, CheckCircle, XCircle, Shield, File, Download, Trash2, Loader2 } from 'lucide-react';
import { scanAttachment } from '../lib/api';

const ALLOWED_TYPES = {
  'application/pdf': 'PDF Document',
  'application/msword': 'Word Document',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'Word Document',
  'application/vnd.ms-excel': 'Excel Spreadsheet',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'Excel Spreadsheet',
  'application/zip': 'ZIP Archive',
  'application/x-zip-compressed': 'ZIP Archive',
  'image/jpeg': 'Image',
  'image/png': 'Image',
  'image/gif': 'Image',
  'image/webp': 'Image',
};

const MAX_SIZE_MB = 10;

function AttachmentScanPage() {
  const [file, setFile] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  function handleFileSelect(selectedFile) {
    if (!selectedFile) return;
    const sizeMB = selectedFile.size / (1024 * 1024);
    if (sizeMB > MAX_SIZE_MB) {
      setError(`File too large (${sizeMB.toFixed(1)} MB). Maximum is ${MAX_SIZE_MB} MB.`);
      return;
    }
    setFile(selectedFile);
    setError(null);
    setResult(null);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  }

  async function handleScan() {
    if (!file) return;
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await scanAttachment(file);
      setResult(response);
    } catch (err) {
      setError(err.message || 'Failed to scan attachment.');
    } finally {
      setIsLoading(false);
    }
  }

  function handleReset() {
    setFile(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  const verdictColor = {
    HIGH: 'text-danger',
    MEDIUM: 'text-warning',
    LOW: 'text-accent',
    SAFE: 'text-green-400',
  };

  const verdictBg = {
    HIGH: 'bg-danger/10 border-danger/30',
    MEDIUM: 'bg-warning/10 border-warning/30',
    LOW: 'bg-accent/10 border-accent/30',
    SAFE: 'bg-green-400/10 border-green-400/30',
  };

  const verdictIcon = {
    HIGH: XCircle,
    MEDIUM: AlertTriangle,
    LOW: Shield,
    SAFE: CheckCircle,
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-text">Attachment Scanner</h1>
        <p className="text-sm text-muted mt-1">Upload files to detect malware, macros, phishing keywords, and suspicious patterns.</p>
      </div>

      {/* Upload Zone */}
      {!result && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all ${
            dragOver
              ? 'border-accent bg-accent/5'
              : file
                ? 'border-green-400/50 bg-green-400/5'
                : 'border-border/50 hover:border-accent/40 hover:bg-panel/50'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files[0])}
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.jpg,.jpeg,.png,.gif,.webp,.docm,.xlsm,.pptm"
          />
          <Upload className={`w-12 h-12 mx-auto mb-4 ${file ? 'text-green-400' : 'text-muted'}`} />
          {file ? (
            <>
              <p className="text-lg font-semibold text-text">{file.name}</p>
              <p className="text-sm text-muted mt-1">{(file.size / 1024).toFixed(1)} KB</p>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold text-text">Drop your file here</p>
              <p className="text-sm text-muted mt-1">or click to browse · PDF, DOCX, XLSX, ZIP, images · Max {MAX_SIZE_MB} MB</p>
            </>
          )}
        </div>
      )}

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-danger/10 border border-danger/30 rounded-xl p-4 flex items-start gap-3"
          >
            <XCircle className="w-5 h-5 text-danger shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-danger">{error}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Actions */}
      {!result && (
        <div className="flex gap-3">
          <button
            onClick={handleScan}
            disabled={!file || isLoading}
            className="flex-1 py-3 bg-accent text-white font-semibold rounded-xl hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Scanning...
              </>
            ) : (
              <>
                <Shield className="w-5 h-5" />
                Scan Attachment
              </>
            )}
          </button>
          {file && !isLoading && (
            <button
              onClick={handleReset}
              className="px-4 py-3 border border-border rounded-xl text-muted hover:text-text hover:bg-panel transition-colors"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>
      )}

      {/* Results */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Verdict Banner */}
          <div className={`rounded-2xl border p-6 ${verdictBg[result.verdict]}`}>
            <div className="flex items-center gap-4">
              {(() => { const Icon = verdictIcon[result.verdict] || Shield; return <Icon className={`w-8 h-8 ${verdictColor[result.verdict]}`} />; })()}
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <span className={`text-3xl font-bold ${verdictColor[result.verdict]}`}>{result.risk_score}</span>
                  <span className="text-sm text-muted">/ 100</span>
                </div>
                <p className={`text-lg font-semibold ${verdictColor[result.verdict]}`}>{result.verdict} Risk</p>
                <p className="text-sm text-muted mt-1">{result.threat_type}</p>
              </div>
              <button
                onClick={handleReset}
                className="px-4 py-2 border border-border rounded-lg text-sm text-muted hover:text-text hover:bg-panel transition-colors"
              >
                Scan Another
              </button>
            </div>
          </div>

          {/* Explanation */}
          {result.explanation && (
            <div className="bg-panel rounded-xl border border-border/50 p-5">
              <h3 className="text-sm font-semibold text-text mb-2">Analysis Summary</h3>
              <p className="text-sm text-muted leading-relaxed">{result.explanation}</p>
            </div>
          )}

          {/* File Metadata */}
          {result.file_metadata && (
            <div className="bg-panel rounded-xl border border-border/50 p-5">
              <h3 className="text-sm font-semibold text-text mb-3">File Information</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-muted">Filename</span>
                  <p className="text-text font-mono text-xs mt-0.5">{result.file_metadata.filename}</p>
                </div>
                <div>
                  <span className="text-muted">Type</span>
                  <p className="text-text font-mono text-xs mt-0.5">{result.file_metadata.file_type}</p>
                </div>
                <div>
                  <span className="text-muted">Size</span>
                  <p className="text-text font-mono text-xs mt-0.5">{result.file_metadata.size_kb} KB</p>
                </div>
                <div>
                  <span className="text-muted">MD5</span>
                  <p className="text-text font-mono text-xs mt-0.5">{result.file_metadata.md5}</p>
                </div>
              </div>
              {result.file_metadata.urls_found?.length > 0 && (
                <div className="mt-3">
                  <span className="text-muted text-xs">URLs Found ({result.file_metadata.urls_found.length})</span>
                  <div className="mt-1 space-y-1">
                    {result.file_metadata.urls_found.map((url, i) => (
                      <p key={i} className="text-xs font-mono text-accent break-all">{url}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Signals */}
          {result.signals && result.signals.length > 0 && (
            <div className="bg-panel rounded-xl border border-border/50 p-5">
              <h3 className="text-sm font-semibold text-text mb-3">Detection Signals</h3>
              <div className="space-y-2">
                {result.signals.map((signal, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm">
                    {signal.toLowerCase().includes('dangerous') || signal.toLowerCase().includes('malicious') || signal.toLowerCase().includes('macro') ? (
                      <XCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
                    ) : signal.toLowerCase().includes('safe') || signal.toLowerCase().includes('no threat') ? (
                      <CheckCircle className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                    )}
                    <span className="text-muted">{signal}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recommendations */}
          {result.recommendations && result.recommendations.length > 0 && (
            <div className="bg-panel rounded-xl border border-border/50 p-5">
              <h3 className="text-sm font-semibold text-text mb-3">Recommendations</h3>
              <ul className="space-y-2">
                {result.recommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent shrink-0 mt-1.5" />
                    <span className="text-muted">{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}

export default AttachmentScanPage;
