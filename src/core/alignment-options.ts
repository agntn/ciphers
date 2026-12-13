/** How to split the two texts. */
export const alignmentTokens = [
  'words',
  'whitespace',
  'apostrophes',
  'hyphens',
  'joined',
  'letters',
] as const

export type AlignmentTokens = (typeof alignmentTokens)[number]

/** When two tokens count as equal. */
export const alignmentCompares = ['exact', 'canonical', 'caseless', 'unaccented'] as const

export type AlignmentCompare = (typeof alignmentCompares)[number]

/** What a row says happened between the two texts. */
export const alignmentOperations = ['equal', 'replace', 'insert', 'delete'] as const

export type AlignmentOperation = (typeof alignmentOperations)[number]

/** Table cells one alignment may fill: left tokens plus one, times right tokens plus one. */
export const MAX_ALIGNMENT_CELLS = 8_000_000

/** Problems `checkAlignment` spells out before it only counts. */
export const MAX_ALIGNMENT_PROBLEMS = 50
