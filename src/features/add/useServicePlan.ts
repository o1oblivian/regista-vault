import { useState } from 'react';

import { addMonthsIso, todayIso } from '@/lib/dates';

import { monthsLabel, nearest, SERVICE_CHOICES } from './guidedFormat';
import type { GuidedParams } from './guidedParams';

/** Whether the item is serviced, how often, and the date of the first service. */
export function useServicePlan(params: GuidedParams) {
  const suggestedServiceDays = Number(params.serviceDays) > 0 ? Number(params.serviceDays) : 0;
  const needsService = suggestedServiceDays > 0;
  // Whether the item needs servicing is the owner's call; the category only suggests the answer.
  const [serviceOn, setServiceOn] = useState(needsService);
  const [serviceMonths, setServiceMonths] = useState(
    needsService ? nearest(suggestedServiceDays / 30.4, SERVICE_CHOICES) : 12
  );
  /** A date picked on the calendar. Empty means: use today plus the chosen interval. */
  const [pickedServiceDate, setPickedServiceDate] = useState('');
  const serviceDate = pickedServiceDate || addMonthsIso(todayIso(), serviceMonths);
  const serviceDateIsPast = serviceDate < todayIso();
  const serviceOptions = SERVICE_CHOICES.map((value) => ({ value, label: `Every ${monthsLabel(value)}` }));
  const needsOptions = [
    { value: 1, label: 'Yes, it needs servicing' },
    { value: 0, label: 'No' },
  ];
  return {
    needsService,
    serviceOn,
    setServiceOn,
    serviceMonths,
    setServiceMonths,
    setPickedServiceDate,
    serviceDate,
    serviceDateIsPast,
    serviceOptions,
    needsOptions,
  };
}
