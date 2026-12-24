'use client';

import { createContext } from 'react';

/** ticker → จำนวนวันที่มีราคา ของหุ้น IPO · ค่ามาจาก app/layout.tsx ผ่าน Shell */
export const NewListingContext = createContext<ReadonlyMap<string, number>>(new Map());
