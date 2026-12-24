import { useState, useRef, useEffect } from 'react';
import '../styles/TranscriptPanel.css';

const TranscriptPanel = ({ 
  segments = [], 
  isOpen, 
  onToggle, 
  meetingCode,
  onDownload,
  isTranscribing 
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filteredSegments, setFilteredSegments] = useState([]);
  const segmentsEndRef = useRef(null);
  const panelRef = useRef(null);

  // Update filtered segments when segments or search changes
  useEffect(() => {
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const filtered = segments.filter(segment =>
        segment.text.toLowerCase().includes(query) ||
        segment.speaker.toLowerCase().includes(query)
      );
      setFilteredSegments(filtered);
    } else {
      setFilteredSegments(segments);
    }
  }, [segments, searchQuery]);

  // Auto-scroll to bottom when new segments arrive
  useEffect(() => {
    if (isOpen && segmentsEndRef.current) {
      segmentsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [filteredSegments, isOpen]);

  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const handleCopyAll = () => {
    const text = filteredSegments
      .map(segment => `[${formatTime(segment.timestamp)}] ${segment.speaker}: ${segment.text}`)
      .join('\n');
    
    navigator.clipboard.writeText(text)
      .then(() => {
        // Show success briefly
        const btn = document.querySelector('.transcript-copy-btn');
        if (btn) {
          const originalText = btn.textContent;
          btn.textContent = '✓ Copied';
          setTimeout(() => {
            btn.textContent = originalText;
          }, 2000);
        }
      })
      .catch(err => {
        console.error('Failed to copy transcript:', err);
        alert('Failed to copy transcript');
      });
  };

  const handleDownload = () => {
    if (onDownload) {
      onDownload();
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="transcript-panel" ref={panelRef}>
      <div className="transcript-header">
        <div className="transcript-header-info">
          <h3>Live Transcript</h3>
          {isTranscribing && (
            <span className="transcript-status transcript-status-active">
              <span className="transcript-pulse"></span>
              Recording
            </span>
          )}
          {!isTranscribing && segments.length > 0 && (
            <span className="transcript-status transcript-status-stopped">
              Stopped
            </span>
          )}
        </div>
        <button
          className="transcript-close-btn"
          onClick={onToggle}
          aria-label="Close transcript"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="transcript-toolbar">
        <div className="transcript-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
          <input
            type="text"
            className="transcript-search-input"
            placeholder="Search transcript..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              className="transcript-clear-search"
              onClick={handleClearSearch}
              aria-label="Clear search"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}
        </div>
        
        <div className="transcript-actions">
          <button
            className="transcript-action-btn transcript-copy-btn"
            onClick={handleCopyAll}
            disabled={filteredSegments.length === 0}
            title="Copy all"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
            Copy
          </button>
          <button
            className="transcript-action-btn transcript-download-btn"
            onClick={handleDownload}
            disabled={segments.length === 0}
            title="Download"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download
          </button>
        </div>
      </div>

      <div className="transcript-segments">
        {filteredSegments.length === 0 && !isTranscribing && (
          <div className="transcript-empty">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 2v20M17 7H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
            <p>No transcript segments yet</p>
            <p className="transcript-empty-hint">
              {searchQuery ? 'Try a different search term' : 'Click "Start Transcription" to begin'}
            </p>
          </div>
        )}

        {filteredSegments.length === 0 && isTranscribing && (
          <div className="transcript-empty">
            <div className="transcript-waiting">
              <div className="transcript-waiting-pulse"></div>
              <p>Listening for speech...</p>
            </div>
          </div>
        )}

        {filteredSegments.map((segment, index) => (
          <div key={index} className="transcript-segment">
            <div className="transcript-segment-header">
              <span className="transcript-speaker">{segment.speaker}</span>
              <span className="transcript-time">{formatTime(segment.timestamp)}</span>
            </div>
            <div className="transcript-segment-text">
              {segment.text}
            </div>
            {segment.confidence && segment.confidence < 0.8 && (
              <div className="transcript-confidence-warning" title="Low confidence">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2L2 22h20L12 2zm0 5l7 13H5l7-13zm-1 9h2v2h-2v-2zm0-6h2v4h-2v-4z" />
                </svg>
              </div>
            )}
          </div>
        ))}
        
        <div ref={segmentsEndRef} />
      </div>

      {searchQuery && filteredSegments.length > 0 && (
        <div className="transcript-footer">
          {filteredSegments.length} of {segments.length} segments
        </div>
      )}
    </div>
  );
};

export default TranscriptPanel;
