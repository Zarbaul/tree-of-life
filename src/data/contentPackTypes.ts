/**
 * Metadata for a compressed .tol content pack.
 *
 * This file will eventually come from:
 * manifest.json
 */
export interface TolManifest {
  format: "tree-of-life-content-pack";
  formatVersion: number;

  packId: string;
  title: string;
  author?: string;

  createdWith?: string;
  minimumAppVersion?: string;

  description?: string;
  previewImage?: string;
}

/**
 * Certainty labels for evolutionary relationships.
 *
 * These help us avoid presenting uncertain fossil relationships as settled fact.
 */
export type RelationshipCertainty =
  | "confirmed"
  | "likely"
  | "possible"
  | "uncertain"
  | "representative";

/**
 * The type of relationship between two nodes in the evolutionary tree.
 */
export type RelationshipType =
  | "ancestor"
  | "descendant"
  | "possible_ancestor"
  | "close_relative"
  | "sister_group"
  | "side_branch"
  | "representative_pathway";

/**
 * A source used to support claims in the content pack.
 */
export interface Reference {
  id: string;
  title: string;
  url?: string;
  citation?: string;
  notes?: string;
}

/**
 * A fossil discovery or relevant geographic location.
 */
export interface FossilLocation {
  name: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  notes?: string;
}

/**
 * Paths to bundled image assets inside the .tol archive.
 *
 * Example:
 * images/fossils/homo_erectus_skull.jpg
 */
export interface TaxonImages {
  fossil?: string;
  reconstruction?: string;
  map?: string;
}

/**
 * Licence information for a bundled asset.
 */
export interface AssetLicence {
  id: string;
  assetPath: string;
  title?: string;
  creator?: string;
  licence: string;
  sourceUrl?: string;
  notes?: string;
}

/**
 * A single species, fossil, clade, or taxon node shown in the tree.
 *
 * Dates are stored as years before present.
 *
 * Example:
 * 7,000,000 years ago = 7000000
 * present day = 0
 */
export interface TaxonNode {
  id: string;

  name: string;
  scientificName?: string;
  commonName?: string;
  rank?: string;

  startDate: number;
  endDate: number;

  /**
   * Optional manual vertical placement.
   *
   * Horizontal placement should come from time.
   * Vertical placement can be guided for readability.
   */
  row?: number;

  summary: string;
  description?: string;

  keyTraits?: string[];
  locations?: FossilLocation[];
  images?: TaxonImages;

  referenceIds?: string[];
  uncertaintyNote?: string;
}

/**
 * A relationship between two taxon nodes.
 *
 * The 'from' and 'to' fields refer to TaxonNode IDs.
 */
export interface EvolutionaryRelationship {
  id: string;
  from: string;
  to: string;

  type: RelationshipType;
  certainty: RelationshipCertainty;

  notes?: string;
  referenceIds?: string[];
}

/**
 * Timeline settings for this content pack.
 */
export interface TimelineSettings {
  start: number;
  end: number;
  label: string;
  majorTickInterval: number;
}

/**
 * Main tree data for a content pack.
 *
 * This file will eventually come from:
 * pack.json
 */
export interface ContentPack {
  packId: string;
  title: string;
  subtitle?: string;
  description: string;

  timeline: TimelineSettings;

  nodes: TaxonNode[];
  relationships: EvolutionaryRelationship[];
  references: Reference[];
  licences?: AssetLicence[];
}

/**
 * Fully loaded .tol package data once the app has unpacked and parsed it.
 */
export interface LoadedTolPack {
  manifest: TolManifest;
  content: ContentPack;

  /**
   * Later, this can hold resolved image URLs created from unpacked files.
   */
  assetUrls?: Record<string, string>;
}