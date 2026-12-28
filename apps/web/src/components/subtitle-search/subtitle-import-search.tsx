'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SubtitleSearchItem, SubtitleSearchRequest, SubtitleSearchResponse } from '../../../../../packages/contracts/subtitle-search';
import { importMediaLibrarySubtitle, importQueueSubtitle, searchSubtitles } from '../../lib/subtitle-search/client';
import type { SubtitleDestination } from '../../lib/subtitle-search/destination';
import styles from './subtitle-import-search.module.css';

export function SubtitleImportSearch({ destination }: { destination: SubtitleDestination }) {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('en');
  const [submitted, setSubmitted] = useState<SubtitleSearchRequest | null>(null);
  const [results, setResults] = useState<SubtitleSearchResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const operation = useRef<AbortController | null>(null);

  useEffect(() => () => { operation.current?.abort(); }, []);

  function begin(): AbortController | null {
    if (operation.current) return null;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    setMessage('');
    setFailed(false);
    return controller;
  }

  function finish(controller: AbortController) {
    if (operation.current === controller) operation.current = null;
    if (!controller.signal.aborted) setBusy(false);
  }

  async function search(input: SubtitleSearchRequest) {
    const controller = begin();
    if (!controller) return;
    setResults(null);
    try {
      const response = await searchSubtitles(input, controller.signal);
      if (controller.signal.aborted) return;
      setSubmitted(input);
      setResults(response);
      if (!response.items.length) setMessage('No subtitles found. Try another title or release.');
    } catch (error) {
      if (controller.signal.aborted) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Could not search subtitles.');
    } finally { finish(controller); }
  }

  async function importResult(item: SubtitleSearchItem) {
    const file = item.files[0];
    if (!item.downloadToken || !file || item.files.length !== 1) return;
    const controller = begin();
    if (!controller) return;
    // A ticket may be consumed even when the destination save fails.
    setResults(null);
    const selection = { fileId: file.id, token: item.downloadToken };
    try {
      if (destination.kind === 'library') await importMediaLibrarySubtitle(destination.assetId, selection, controller.signal);
      else await importQueueSubtitle(destination.roomId, destination.itemId, selection, controller.signal);
      if (!controller.signal.aborted) setMessage('Subtitle saved. Search again to add another track.');
    } catch (error) {
      if (controller.signal.aborted) return;
      setFailed(true);
      setMessage((error instanceof Error ? error.message : 'Could not save the subtitle.') + ' Search again before retrying.');
    } finally { finish(controller); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search({ query: query.trim(), language: language.trim().toLowerCase(), page: 1 });
  }

  return (
    <div className={styles.container}>
      <form className={styles.form} onSubmit={submit}>
        <label>Title or release<input value={query} onChange={(event) => setQuery(event.target.value)} minLength={2} maxLength={120} required /></label>
        <label>Language code<input value={language} onChange={(event) => setLanguage(event.target.value)} pattern="[A-Za-z]{2,3}(-[A-Za-z]{2})?" maxLength={6} required /></label>
        <button className="button-primary" type="submit" disabled={busy}>{busy ? 'Working…' : 'Search subtitles'}</button>
      </form>
      <p>Saving a subtitle uses a provider download. Only single-part subtitles can be saved here.</p>
      {message ? <p role={failed ? 'alert' : 'status'}>{message}</p> : null}
      {results ? (
        <>
          <ul className={styles.results}>
            {results.items.map((item) => (
              <li key={item.id}>
                <div><strong>{item.title}</strong>{item.year ? ` (${item.year})` : ''}</div>
                <span>{item.release} · {item.language}{item.hearingImpaired ? ' · Hearing impaired' : ''}</span>
                {item.downloadToken ? (
                  <button className="button-secondary" type="button" disabled={busy} onClick={() => void importResult(item)}>Save subtitle</button>
                ) : <span>Unavailable for single-track import.</span>}
              </li>
            ))}
          </ul>
          {submitted && results.totalPages > 1 ? (
            <nav className={styles.pages} aria-label="Subtitle results pages">
              <button className="button-secondary" type="button" disabled={busy || results.page <= 1}
                onClick={() => void search({ ...submitted, page: results.page - 1 })}>Previous</button>
              <span>Page {results.page} of {results.totalPages}</span>
              <button className="button-secondary" type="button" disabled={busy || results.page >= results.totalPages}
                onClick={() => void search({ ...submitted, page: results.page + 1 })}>Next</button>
            </nav>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
