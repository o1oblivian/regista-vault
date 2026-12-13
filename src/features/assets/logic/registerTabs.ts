export interface RegisterTab {
  id: 'all' | 'work' | 'school' | 'luxury';
  label: string;
}

/**
 * The tabs on Assets, in the order All, Work, School, Luxury. All and Luxury are always there. Work appears on a
 * Commercial plan, and also whenever an item has been filed as Work, so a Residential account is not stuck
 * without it. School appears once something is filed as School / Kids. The item's name and its product category
 * do not add a tab.
 */
export function registerTabs(input: { commercial: boolean; workCount: number; schoolCount: number }): RegisterTab[] {
  const tabs: RegisterTab[] = [{ id: 'all', label: 'All' }];
  if (input.commercial || input.workCount > 0) tabs.push({ id: 'work', label: 'Work' });
  if (input.schoolCount > 0) tabs.push({ id: 'school', label: 'School' });
  tabs.push({ id: 'luxury', label: 'Luxury' });
  return tabs;
}
