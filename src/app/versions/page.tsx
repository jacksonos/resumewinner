'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

interface Row { id: string; offerId: string; createdAt: string; title: string; company: string; dropped: number }

export default function Versions() {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { void fetch('/api/versions').then((r) => r.json()).then(setRows); }, []);

  return (
    <main>
      <h1>Versions</h1>
      {!rows ? <p>Loading...</p> : rows.length === 0 ? <p>No versions yet. <Link href="/offers/new">Analyze an offer</Link>.</p> : (
        <table border={1} cellPadding={4}>
          <thead><tr><th>Date</th><th>Offer</th><th>Dropped bullets</th><th>Download</th></tr></thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id}>
                <td>{v.createdAt.slice(0, 16).replace('T', ' ')}</td>
                <td><Link href={`/offers/${v.offerId}`}>{v.title} - {v.company}</Link></td>
                <td>{v.dropped}</td>
                <td>
                  {(['md', 'docx', 'pdf'] as const).map((f) => (
                    <span key={f}><a href={`/api/versions/${v.id}/export?format=${f}`}>{f}</a>{' '}</span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
