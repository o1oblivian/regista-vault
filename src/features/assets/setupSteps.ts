/** Step numbers on Attach proof & set up. A receipt or warranty card already on the item is left off. */
export interface SetupStepPlan {
  receipt: number | null;
  details: number | null;
  warranty: number | null;
  maintenance: number;
  claim: number;
}

export function setupStepPlan(receiptAlready: boolean, warrantyAlready: boolean, showDetails: boolean): SetupStepPlan {
  let step = 0;
  const next = () => {
    step += 1;
    return step;
  };
  return {
    receipt: receiptAlready ? null : next(),
    details: showDetails ? next() : null,
    warranty: warrantyAlready ? null : next(),
    maintenance: next(),
    claim: next(),
  };
}
