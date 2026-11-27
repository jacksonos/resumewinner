import { Suspense } from 'react';
import OfferView from './OfferView';

export default function Page() {
  return <Suspense fallback={<main id="main" tabIndex={-1} className="page"><p className="muted">Cargando… / Loading…</p></main>}><OfferView /></Suspense>;
}
