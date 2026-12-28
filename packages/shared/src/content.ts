/** Content tree types: the shape the backend API returns for the generic catalog. */

/** One unit of the shared content tree (collection, section, book, chapter, …). */
export type ContentUnit = {
  id: number;
  /** Stable key, e.g. `tanakh.joshua.1`; null for a user's own content. */
  catalogKey: string | null;
  parentId: number | null;
  rootId: number;
  /** Code from unit types, e.g. `book`, `chapter`, `daf`. */
  unitType: string;
  titleHe: string;
  /** Short label within the parent, e.g. `א׳`, `קי״ט`. */
  labelHe: string | null;
  number: number | null;
  /** Order among siblings (1..n). */
  position: number;
  /** 0 for a collection. */
  depth: number;
  /** True when the unit has no children (the unit that is marked as learned). */
  isLeaf: boolean;
  /**
   * Number of units this unit is counted as, at its collection's counting level (the leaves
   * when it has none): 1 for such a unit itself.
   */
  leafCount: number;
  /**
   * Type of those units (`chapter`, `daf`, …), or null when they are of different types.
   */
  leafType: string | null;
  /** Sefaria reference, e.g. `Joshua 1`. */
  sefariaRef: string | null;
  /** The reading screen can show its text: it has a reference, and its collection a text version. */
  readable: boolean;
};

/** An ancestor in a unit's breadcrumbs. */
export type ContentUnitRef = Pick<ContentUnit, 'id' | 'catalogKey' | 'unitType' | 'titleHe'>;

/** A unit with its ancestors, from the collection down to the parent. */
export type ContentUnitWithAncestors = ContentUnit & { ancestors: ContentUnitRef[] };

/**
 * A topic of a unit: a named run of its children, from `firstUnitId` to `lastUnitId`
 * (הלכות שבת: simanim רמ״ב–שמ״ד of אורח חיים).
 */
export type ContentTopic = {
  id: number;
  titleHe: string;
  firstUnitId: number;
  lastUnitId: number;
};

/** Statistics of one shared collection. */
export type CollectionStats = {
  id: number;
  catalogKey: string;
  titleHe: string;
  /** Units in the collection (the collection itself included). */
  unitCount: number;
  leafCount: number;
  /** Number of units of each type, e.g. `{ section: 3, book: 39, chapter: 929 }`. */
  unitTypeCounts: Record<string, number>;
};

/** `GET /api/catalog/stats`. */
export type CatalogStats = { collections: CollectionStats[] };
