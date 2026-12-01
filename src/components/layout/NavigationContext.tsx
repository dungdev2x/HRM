'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { NavGroup } from './navigation';

const NavigationContext = createContext<NavGroup[]>([]);

/** Cung cap cau truc menu (da loc theo quyen) cho cac client component nhu Breadcrumbs */
export function NavigationProvider({ groups, children }: { groups: NavGroup[]; children: ReactNode }) {
  return <NavigationContext.Provider value={groups}>{children}</NavigationContext.Provider>;
}

export function useNavigation(): NavGroup[] {
  return useContext(NavigationContext);
}
