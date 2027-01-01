import type { ReactNode } from 'react';

export type ResourceIconName = 'breathing' | 'sounds' | 'safety' | 'journal' | 'habits' | 'groups';

/*
 * Os mesmos desenhos do lucide (activity, headphones, shield-check, book-open,
 * sprout e users-round), separados em partes para cada uma se mover ao passar
 * o mouse. Os gestos ficam em index.css (.resource-card). O livro é dividido
 * em duas páginas. pathLength=1 deixa o traço "se desenhar".
 */
const SHAPES: Record<ResourceIconName, ReactNode> = {
  breathing: (
    <path className="ri-pulse" pathLength={1} d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2" />
  ),
  sounds: (
    <path className="ri-phones" d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
  ),
  safety: (
    <>
      <path className="ri-shield" d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path className="ri-check" pathLength={1} d="m9 12 2 2 4-4" />
    </>
  ),
  journal: (
    <>
      <path d="M12 7v14" />
      <path className="ri-page-left" d="M12 21a3 3 0 0 0-3-3H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4" />
      <path className="ri-page-right" d="M12 21a3 3 0 0 1 3-3h6a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-5a4 4 0 0 0-4 4" />
    </>
  ),
  habits: (
    <>
      <path d="M7 20h10" />
      <path className="ri-stem" pathLength={1} d="M10 20c5.5-2.5.8-6.4 3-10" />
      <path className="ri-leaf-left" d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z" />
      <path className="ri-leaf-right" d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z" />
    </>
  ),
  groups: (
    <>
      <g className="ri-person">
        <path d="M18 21a8 8 0 0 0-16 0" />
        <circle cx="10" cy="8" r="5" />
      </g>
      <path className="ri-friend" d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3" />
    </>
  ),
};

const ResourceIcon = ({ name }: { name: ResourceIconName }) => (
  <svg
    className="h-6 w-6 overflow-visible"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.1}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {SHAPES[name]}
  </svg>
);

export default ResourceIcon;
