/**
 * A short reference note for the claim and records PDFs, for owners in Australia. It states what the law says in
 * general terms and where to read more. It is not legal advice and is worded as information only: Regista does
 * not decide whether a guarantee applies to any item or what remedy is owed. Reword only after legal review.
 */
export interface RightsNote {
  heading: string;
  /** Paragraphs, in order. */
  body: readonly string[];
  /** Where to read the official guidance. */
  source: string;
}

export const AUSTRALIAN_CONSUMER_LAW_NOTE: RightsNote = {
  heading: 'Consumer guarantees and warranties (Australia)',
  body: [
    'Under the Australian Consumer Law, goods bought from a business come with consumer guarantees, including that they are of acceptable quality, match their description and work as a reasonable buyer would expect for a reasonable time.',
    'These guarantees apply automatically. They are separate from any manufacturer or extended warranty shown in this record, and they can last longer than a warranty period. A warranty end date in this record is therefore not necessarily the end of a buyer\'s rights.',
    'Whether a guarantee applies to a particular item, and what remedy is available, depends on the facts. This note is general information only and is not legal advice.',
  ],
  source: 'Official guidance: accc.gov.au and consumerlaw.gov.au',
};

/** The note for owners whose records are kept in Australian dollars, and nothing for anyone else. */
export function rightsNoteFor(currency: string): RightsNote | null {
  return currency.toUpperCase() === 'AUD' ? AUSTRALIAN_CONSUMER_LAW_NOTE : null;
}
