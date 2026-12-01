import { StudioEmptyState } from '@/components/StudioEmptyState';

interface AssetsEmptyStateProps {
  /** The category filtering the list, or null when showing everything. */
  filterLabel: string | null;
  query: string;
}

function describeEmptyState({ filterLabel, query }: Pick<AssetsEmptyStateProps, 'filterLabel' | 'query'>) {
  if (query.trim() !== '') {
    return {
      title: 'No matches',
      hint: `Nothing found for "${query.trim()}". Try a different name, brand or model.`,
    };
  }
  if (filterLabel === null) {
    return {
      title: 'Your passport is empty',
      hint: 'Tap + below to add your first item. Regista tracks its warranty and service for you.',
    };
  }
  const label = filterLabel.toLowerCase();
  return { title: `Nothing in ${label} yet`, hint: `Items you register under ${label} will show up here.` };
}

export function AssetsEmptyState({ filterLabel, query }: AssetsEmptyStateProps) {
  const { title, hint } = describeEmptyState({ filterLabel, query });
  return <StudioEmptyState title={title} hint={hint} />;
}
