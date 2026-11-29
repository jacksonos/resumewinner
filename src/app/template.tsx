'use client';

import { useEffect } from 'react';
import { LazyMotion, MotionConfig } from 'motion/react';
import * as m from 'motion/react-m';

const loadFeatures = () => import('./_lib/motion-features').then((mod) => mod.default);

// First paint must be visible even if hydration fails; client navigations animate.
let hasMounted = false;

export default function Template({ children }: { children: React.ReactNode }) {
  useEffect(() => { hasMounted = true; }, []);

  return (
    <LazyMotion features={loadFeatures} strict>
      <MotionConfig reducedMotion="user">
        <m.div
          initial={hasMounted ? { opacity: 0, y: 6 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          {children}
        </m.div>
      </MotionConfig>
    </LazyMotion>
  );
}
