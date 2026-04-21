import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, ScanSearch, ChevronDown, Image } from 'lucide-react';
import { SAMPLE_INPUTS } from '../../data/sampleData';
import Tooltip from '../shared/Tooltip';

const TYPE_OPTIONS = [
  { value: 'email', label: 'Email', icon: Mail },
  { value: 'general', label: 'General Input', icon: ScanSearch },
  { value: 'deepfake', label: 'Deepfake Media', icon: Image },
];

function AnalyzePanel({ onAnalyze, isLoading = false, prefillValue = '' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlType = searchParams.get('type') || 'email';
  
  const [type, setType] = useState(urlType);
  const [mode, setMode] = useState('auto');
  const [input, setInput] = useState('');
  const [file, setFile] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    if (urlType !== type) {
      setType(urlType);
    }
  }, [urlType]);

  function handleTypeChange(newType) {
    if (newType !== type) {
      setInput('');
      setFile(null);
    }
    setType(newType);
    setDropdownOpen(false);
    setSearchParams({ type: newType });
  }

  /* ── when an email is chosen from GmailInbox, auto-fill and auto-analyze ── */
  useEffect(() => {
    if (prefillValue) {
      setType('email');
      setSearchParams({ type: 'email' });
      setInput(prefillValue);
      setDropdownOpen(false);
      onAnalyze({ mode: 'typed', type: 'email', input: prefillValue });
    }
  }, [prefillValue, onAnalyze, setSearchParams]);

  const currentType = TYPE_OPTIONS.find((t) => t.value === type);
  const CurrentIcon = currentType.icon;
  function handleLoadSample() {
    const sample = SAMPLE_INPUTS[type];
    if (sample) {
      setInput(sample.content);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (type === 'deepfake') {
      if (!file) return;
      onAnalyze({ mode: 'deepfake', type: 'deepfake', file });
      return;
    }
    if (!input.trim()) return;
    const submitMode = type === 'email' ? 'typed' : mode;
    onAnalyze({ mode: submitMode, type, input: input.trim() });
  }

  return (
    <form onSubmit={handleSubmit} className="bg-panel backdrop-blur-xl rounded-3xl border border-border/50 shadow-sm p-6 sm:p-8 transition-shadow hover:shadow-md">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-bold text-text">Analyze Input</h2>
      </div>

      {/* Type selector */}
      <div className="relative mb-3">
        <label className="block text-xs font-medium text-muted mb-1.5" id="type-label">
          Analysis Type
        </label>
        <Tooltip content="Select the exact analysis engine modality (Email parsing vs raw OSINT input)" position="top" width="w-48" className="w-full">
          <button
            type="button"
            onClick={() => setDropdownOpen((o) => !o)}
            className="flex items-center gap-2 w-full px-4 py-3 text-sm bg-bg border border-border/50 rounded-2xl hover:border-accent/40 shadow-sm transition-all text-left"
            aria-labelledby="type-label"
            aria-expanded={dropdownOpen}
            aria-haspopup="listbox"
          >
            <CurrentIcon className="w-5 h-5 text-muted" />
            <span className="flex-1 font-medium">{currentType.label}</span>
            <ChevronDown className={`w-4 h-4 text-muted transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
          </button>
        </Tooltip>
        {dropdownOpen && (
          <div className="absolute z-10 top-full mt-1 w-full bg-bg border border-border rounded-lg shadow-lg py-1 animate-fade-in" role="listbox">
            {TYPE_OPTIONS.map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="option"
                aria-selected={type === value}
                onClick={() => handleTypeChange(value)}
                className={`flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-panel transition-colors ${
                  type === value ? 'text-accent font-medium' : 'text-text'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Input area - Text or File */}
      {type === 'deepfake' ? (
        <div className="mb-3">
          <label className="text-xs font-medium text-muted block mb-1.5">
            Upload File (Image, Video, Audio)
          </label>
          <div className="w-full relative border-2 border-dashed border-border rounded-xl p-8 hover:border-accent hover:bg-accent/5 transition-colors cursor-pointer text-center flex flex-col items-center justify-center gap-3">
            <input
              type="file"
              onChange={(e) => setFile(e.target.files[0])}
              accept="image/*,video/*,audio/*"
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            {file ? (
              <div className="text-xs font-medium text-accent truncate max-w-full px-4">{file.name}</div>
            ) : (
              <>
                <Image className="w-8 h-8 text-muted" />
                <div className="text-sm font-medium text-text">Click or drag file to upload</div>
                <div className="text-xs text-muted">Supports PNG, JPG, MP4, MP3, WAV</div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="mb-3">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="analyze-input" className="text-xs font-medium text-muted">
              Input Content
            </label>
            {SAMPLE_INPUTS[type] && (
              <button
                type="button"
                onClick={handleLoadSample}
                className="text-xs text-accent hover:text-accent/80 font-medium transition-colors"
              >
                Load sample
              </button>
            )}
          </div>
          <textarea
            id="analyze-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Paste ${currentType.label.toLowerCase()} content here...`}
            rows={type === 'email' || type === 'login_log' ? 8 : 3}
            className="w-full px-3 py-2.5 text-sm bg-panel border border-border rounded-lg resize-y focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent font-mono leading-relaxed"
            aria-label={`${currentType.label} input for analysis`}
          />
        </div>
      )}

      {/* Submit */}
      <Tooltip 
        content={(type === 'deepfake' && !file) || (type !== 'deepfake' && !input.trim()) ? "You must enter content or select a file to scan" : "Fires a real-time request to the threat engine and consumes 1 scan limit."} 
        position="top" 
        width="w-56" 
        className="w-full"
      >
        <button
          type="submit"
          disabled={((type === 'deepfake' && !file) || (type !== 'deepfake' && !input.trim())) || isLoading}
          className="w-full py-3.5 bg-accent text-white text-base font-semibold rounded-2xl hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-accent/20 hover:shadow-accent/30 active:scale-[0.98]"
        >
          {isLoading ? (
            <>
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Analyzing...
            </>
          ) : (
            'Analyze'
          )}
        </button>
      </Tooltip>

      {/* How-to hint */}
      <p className="text-xs text-muted mt-3 text-center">
        Paste content or click "Load sample" for a pre-filled demo
      </p>
    </form>
  );
}

export default AnalyzePanel;


