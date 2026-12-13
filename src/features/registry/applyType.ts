import { newSpecRow, type AssetFormValues } from '@/features/assets/form/formValues';
import { addMonthsIso } from '@/lib/dates';

import { findGroup, type RegistryType } from './registry';

/**
 * Starts an add form from a registry type: the broad category, a typical warranty, the usual place it lives,
 * the service it usually needs, and the facts worth recording as empty rows. Everything stays editable;
 * these are starting points, not claims about the particular item.
 */
export function applyRegistryType(values: AssetFormValues, type: RegistryType): AssetFormValues {
  const group = findGroup(type.group);

  return {
    ...values,
    itemType: type.id,
    category: type.category,
    warrantyEndDate: addMonthsIso(values.purchaseDate, type.warrantyMonths),
    location: group?.defaultLocation ?? values.location,
    maintenanceIntervalDays: type.service ? String(type.service.everyDays) : '',
    serviceNotes: type.service?.task ?? values.serviceNotes,
    specs: type.specs.length > 0 ? type.specs.map((key) => newSpecRow(key, '')) : [newSpecRow()],
  };
}
