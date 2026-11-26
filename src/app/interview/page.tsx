'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Question } from '@/application/interview';

export default function Interview() {
  const [qs, setQs] = useState<Question[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [text, setText] = useState('');

  const load = useCallback(async () => setQs(await (await fetch('/api/interview')).json()), []);
  useEffect(() => { void load(); }, [load]);

  const q = qs?.find((x) => !skipped.includes(x.id));
  const answer = async (body: object) => {
    if (!q) return;
    const r = await fetch('/api/interview/answer', { method: 'POST', body: JSON.stringify({ questionId: q.id, ...body }) });
    if (r.ok) setQs(await r.json());
    setText('');
  };

  if (!qs) return <main><h1>Interview</h1><p>Loading...</p></main>;
  if (!q) return <main><h1>Interview</h1><p>No more questions. <a href="/vault">Back to the vault</a></p></main>;
  return (
    <main>
      <h1>Interview</h1>
      <p><small>{qs.length - skipped.length} left</small></p>
      <p><strong>{q.prompt}</strong></p>
      {q.kind !== 'metric' && (
        <>
          <button onClick={() => answer({ action: 'confirm' })}>Yes, confirm</button>{' '}
          <button onClick={() => answer({ action: 'reject' })}>No, reject</button>{' '}
        </>
      )}
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={q.kind === 'metric' ? 'Real number / metric' : 'Corrected text'} />{' '}
      <button disabled={!text.trim()} onClick={() => answer({ action: 'edit', text })}>Save</button>{' '}
      <button onClick={() => setSkipped([...skipped, q.id])}>Skip</button>
    </main>
  );
}
