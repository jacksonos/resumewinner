import { Suspense } from 'react';
import OfferView from './OfferView';

export default function Page() {
  return <Suspense fallback={<main><p>Loading...</p></main>}><OfferView /></Suspense>;
}
