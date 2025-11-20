/* eslint-disable react-hooks/exhaustive-deps */
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(initialValue);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) {
        setValue(JSON.parse(raw));
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue];
}

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function HomePage() {
  const [sources, setSources] = useLocalStorage('agentic:sources', [
    'https://www.theverge.com/rss/index.xml',
    'https://feeds.bbci.co.uk/news/rss.xml'
  ]);
  const [newSource, setNewSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [segments, setSegments] = useLocalStorage(`agentic:episode:${todayKey()}`, []);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const utteranceRef = useRef(null);
  const [deepDiveFor, setDeepDiveFor] = useState(null);
  const [wiki, setWiki] = useState(null);
  const [wikiLoading, setWikiLoading] = useState(false);

  const canPlay = segments && segments.length > 0;

  const addSource = useCallback(() => {
    const url = newSource.trim();
    if (!url) return;
    try {
      new URL(url);
      if (!sources.includes(url)) setSources([...sources, url]);
      setNewSource('');
    } catch {
      alert('Please enter a valid URL.');
    }
  }, [newSource, sources, setSources]);

  const removeSource = useCallback((url) => {
    setSources(sources.filter((s) => s !== url));
  }, [sources, setSources]);

  const generateEpisode = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/aggregate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sources, limitPerFeed: 4 })
      });
      const data = await res.json();
      setSegments(data.segments || []);
      setCurrentIdx(0);
      setIsPlaying(false);
      stopSpeech();
    } catch (e) {
      console.error(e);
      alert('Failed to generate episode. Check your sources and try again.');
    } finally {
      setLoading(false);
    }
  }, [sources]);

  function stopSpeech() {
    try {
      window.speechSynthesis?.cancel();
    } catch {}
    utteranceRef.current = null;
  }

  const speakCurrent = useCallback(() => {
    if (!canPlay) return;
    const seg = segments[currentIdx];
    if (!seg) return;
    stopSpeech();
    const u = new SpeechSynthesisUtterance(seg.scriptText);
    u.onend = () => {
      setIsPlaying(false);
      setTimeout(() => {
        handleNext(true);
      }, 100);
    };
    utteranceRef.current = u;
    setIsPlaying(true);
    window.speechSynthesis.speak(u);
  }, [segments, currentIdx, canPlay]);

  const pause = useCallback(() => {
    try {
      window.speechSynthesis?.pause();
      setIsPlaying(false);
    } catch {}
  }, []);

  const resume = useCallback(() => {
    try {
      window.speechSynthesis?.resume();
      setIsPlaying(true);
    } catch {}
  }, []);

  const handlePlayPause = useCallback(() => {
    if (!canPlay) return;
    if (isPlaying) {
      pause();
    } else {
      if (window.speechSynthesis.speaking && window.speechSynthesis.paused) {
        resume();
      } else {
        speakCurrent();
      }
    }
  }, [isPlaying, speakCurrent, pause, resume, canPlay]);

  const handlePrev = useCallback(() => {
    stopSpeech();
    setIsPlaying(false);
    setCurrentIdx((i) => Math.max(0, i - 1));
    setTimeout(() => speakCurrent(), 50);
  }, [speakCurrent]);

  const handleNext = useCallback((auto = false) => {
    if (!segments || segments.length === 0) return;
    const nextIdx = currentIdx + 1;
    if (nextIdx >= segments.length) {
      stopSpeech();
      if (!auto) alert('Reached end of episode.');
      setIsPlaying(false);
      return;
    }
    stopSpeech();
    setCurrentIdx(nextIdx);
    setTimeout(() => speakCurrent(), 50);
  }, [currentIdx, segments, speakCurrent]);

  useEffect(() => {
    return () => stopSpeech();
  }, []);

  const current = segments[currentIdx] || null;

  const deepDive = useCallback(async (seg) => {
    setDeepDiveFor(seg);
    setWiki(null);
    setWikiLoading(true);
    try {
      const query = encodeURIComponent(seg.title?.split('?')[0] || seg.title || '');
      const res = await fetch(`/api/wiki?query=${query}`);
      const data = await res.json();
      setWiki(data.result);
    } catch (e) {
      setWiki(null);
    } finally {
      setWikiLoading(false);
    }
  }, []);

  return (
    <div className="container">
      <div className="header">
        <div className="title">Agentic Daily</div>
        <div className="muted">AI podcast from your news sources</div>
      </div>

      <div className="card">
        <div style={{ marginBottom: 8, fontWeight: 600 }}>Sources</div>
        <div className="row" style={{ marginBottom: 8 }}>
          <input
            className="input"
            placeholder="Add RSS feed URL (e.g. https://example.com/rss.xml)"
            value={newSource}
            onChange={(e) => setNewSource(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addSource()}
          />
          <button className="btn" onClick={addSource}>Add</button>
          <button className="btn secondary" onClick={() => setSources([])}>Clear</button>
        </div>
        <div className="list">
          {sources.length === 0 && <div className="muted">No sources yet. Add RSS URLs above.</div>}
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {sources.map((s) => (
              <div key={s} className="tag">
                <span>{s}</span>
                <span className="x" onClick={() => removeSource(s)}>?</span>
              </div>
            ))}
          </div>
        </div>
        <div className="divider" />
        <div className="row">
          <button className="btn" disabled={sources.length === 0 || loading} onClick={generateEpisode}>
            {loading ? 'Generating?' : 'Generate Today?s Episode'}
          </button>
          <div className="muted">Saved per day: {todayKey()}</div>
        </div>
      </div>

      <div className="card">
        <div style={{ marginBottom: 8, fontWeight: 600 }}>Player</div>
        <div className="player">
          <button className="btn secondary" onClick={handlePrev} disabled={!canPlay || currentIdx === 0}>? Prev</button>
          <button className="btn" onClick={handlePlayPause} disabled={!canPlay}>
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button className="btn secondary" onClick={() => handleNext(false)} disabled={!canPlay || currentIdx >= segments.length - 1}>Next ?</button>
          <button className="btn danger" onClick={() => { stopSpeech(); setIsPlaying(false); }}>Stop</button>
          <div className="muted">{canPlay ? `Segment ${currentIdx + 1} of ${segments.length}` : 'No episode yet'}</div>
        </div>
      </div>

      <div className="card">
        <div style={{ marginBottom: 8, fontWeight: 600 }}>Segments</div>
        <div className="segments">
          {segments.length === 0 && <div className="muted">No segments. Generate an episode.</div>}
          {segments.map((seg, i) => (
            <div key={seg.id || i} className={`segment ${i === currentIdx ? 'active' : ''}`}>
              <div className="meta">{seg.sourceTitle} ? {seg.publishedAt ? new Date(seg.publishedAt).toLocaleString() : 'Unknown date'}</div>
              <div className="title">{seg.title}</div>
              <div className="summary">{seg.summary}</div>
              <div className="row" style={{ marginTop: 8 }}>
                <a className="link" href={seg.url} target="_blank" rel="noreferrer">Open article</a>
                <button className="btn secondary" onClick={() => { setCurrentIdx(i); setTimeout(() => speakCurrent(), 50); }}>Play this</button>
                <button className="btn secondary" onClick={() => deepDive(seg)}>Deep dive</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {deepDiveFor && (
        <div className="modal" onClick={() => setDeepDiveFor(null)}>
          <div className="panel" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 700 }}>{deepDiveFor.title}</div>
              <button className="btn danger" onClick={() => setDeepDiveFor(null)}>Close</button>
            </div>
            <div className="muted" style={{ marginTop: 6 }}>{deepDiveFor.sourceTitle} ? {deepDiveFor.publishedAt ? new Date(deepDiveFor.publishedAt).toLocaleString() : 'Unknown'}</div>
            <div className="divider" />
            <div style={{ marginBottom: 8 }}>
              <a className="link" href={deepDiveFor.url} target="_blank" rel="noreferrer">Read original article</a>
            </div>
            <div style={{ marginBottom: 8 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>Background (Wikipedia)</div>
              {wikiLoading && <div className="muted">Loading?</div>}
              {!wikiLoading && wiki && (
                <div>
                  <div style={{ fontWeight: 600 }}>{wiki.title}{wiki.description ? ` ? ${wiki.description}` : ''}</div>
                  <div style={{ margin: '6px 0 10px' }}>{wiki.extract}</div>
                  <a className="link" href={wiki.url} target="_blank" rel="noreferrer">View on Wikipedia</a>
                </div>
              )}
              {!wikiLoading && !wiki && <div className="muted">No background found.</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

