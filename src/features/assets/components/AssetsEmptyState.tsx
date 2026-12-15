import { StudioEmptyState } from '@/components/StudioEmptyState';

interface AssetsEmptyStateProps {
  /** The category filtering the list, or null when showing everything. */
  filterLabel: string | null;
  query: string;
  /** Loads the sample items. Offered only when the whole list is empty, not when a search or category has no match. */
  onLoadSamples?: () => void;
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

export function AssetsEmptyState({ filterLabel, query, onLoadSamples }: AssetsEmptyStateProps) {
  const { title, hint } = describeEmptyState({ filterLabel, query });
  const offerSamples = onLoadSamples !== undefined && filterLabel === null && query.trim() === '';
  return (
    <StudioEmptyState
      title={title}
      hint={hint}
      actionLabel={offerSamples ? 'Load sample items' : undefined}
      onAction={offerSamples ? onLoadSamples : undefined}
    />
  );
}
