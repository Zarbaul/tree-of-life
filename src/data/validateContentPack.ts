import type {
  ContentPack,
  EvolutionaryRelationship,
  RelationshipCertainty,
  RelationshipType,
  TaxonNode,
  TolManifest,
} from "./contentPackTypes";

const VALID_RELATIONSHIP_TYPES: RelationshipType[] = [
  "ancestor",
  "descendant",
  "possible_ancestor",
  "close_relative",
  "sister_group",
  "side_branch",
  "representative_pathway",
];

const VALID_RELATIONSHIP_CERTAINTIES: RelationshipCertainty[] = [
  "confirmed",
  "likely",
  "possible",
  "uncertain",
  "representative",
];

/**
 * Performs structural validation on a loaded content pack.
 *
 * This does not check scientific accuracy. It only checks that the content pack
 * is structured safely enough for the viewer to display.
 */
export function validateLoadedPack(
  manifest: TolManifest,
  content: ContentPack,
): void {
  validateManifest(manifest);
  validateContentPack(content);
  validateManifestMatchesContent(manifest, content);
  validateNodes(content);
  validateRelationships(content);
}

/**
 * Validates the package-level metadata from manifest.json.
 */
function validateManifest(manifest: TolManifest): void {
  if (!manifest) {
    throw new Error("Missing manifest.json data.");
  }

  if (manifest.format !== "tree-of-life-content-pack") {
    throw new Error("Invalid content pack format.");
  }

  if (manifest.formatVersion !== 1) {
    throw new Error(
      `Unsupported content pack format version: ${manifest.formatVersion}`,
    );
  }

  if (!isNonEmptyString(manifest.packId)) {
    throw new Error("manifest.json is missing a valid packId.");
  }

  if (!isNonEmptyString(manifest.title)) {
    throw new Error("manifest.json is missing a valid title.");
  }
}

/**
 * Validates the main tree data from pack.json.
 */
function validateContentPack(content: ContentPack): void {
  if (!content) {
    throw new Error("Missing pack.json data.");
  }

  if (!isNonEmptyString(content.packId)) {
    throw new Error("pack.json is missing a valid packId.");
  }

  if (!isNonEmptyString(content.title)) {
    throw new Error("pack.json is missing a valid title.");
  }

  if (!content.timeline) {
    throw new Error("pack.json is missing timeline data.");
  }

  if (!isFiniteNumber(content.timeline.start)) {
    throw new Error("Timeline is missing a valid start value.");
  }

  if (!isFiniteNumber(content.timeline.end)) {
    throw new Error("Timeline is missing a valid end value.");
  }

  if (content.timeline.start <= content.timeline.end) {
    throw new Error(
      "Timeline start must be greater than timeline end when using years before present.",
    );
  }

  if (!isFiniteNumber(content.timeline.majorTickInterval)) {
    throw new Error("Timeline is missing a valid majorTickInterval value.");
  }

  if (content.timeline.majorTickInterval <= 0) {
    throw new Error("Timeline majorTickInterval must be greater than zero.");
  }

  if (!Array.isArray(content.nodes)) {
    throw new Error("pack.json must include a nodes array.");
  }

  if (content.nodes.length === 0) {
    throw new Error("Content pack must include at least one node.");
  }

  if (!Array.isArray(content.relationships)) {
    throw new Error("pack.json must include a relationships array.");
  }

  if (!Array.isArray(content.references)) {
    throw new Error("pack.json must include a references array.");
  }
}

/**
 * Ensures manifest.json and pack.json refer to the same content pack.
 */
function validateManifestMatchesContent(
  manifest: TolManifest,
  content: ContentPack,
): void {
  if (manifest.packId !== content.packId) {
    throw new Error(
      `Manifest packId '${manifest.packId}' does not match content packId '${content.packId}'.`,
    );
  }
}

/**
 * Validates all taxon nodes in the content pack.
 */
function validateNodes(content: ContentPack): void {
  const nodeIds = new Set<string>();

  content.nodes.forEach((node, index) => {
    validateNode(node, index, content);

    if (nodeIds.has(node.id)) {
      throw new Error(`Duplicate node ID found: '${node.id}'.`);
    }

    nodeIds.add(node.id);
  });
}

/**
 * Validates one taxon node.
 */
function validateNode(
  node: TaxonNode,
  index: number,
  content: ContentPack,
): void {
  const nodeLabel = node?.id ?? `node at index ${index}`;

  if (!node) {
    throw new Error(`Invalid node at index ${index}.`);
  }

  if (!isNonEmptyString(node.id)) {
    throw new Error(`Node at index ${index} is missing a valid id.`);
  }

  if (!isNonEmptyString(node.name)) {
    throw new Error(`Node '${nodeLabel}' is missing a valid name.`);
  }

  if (!isFiniteNumber(node.startDate)) {
    throw new Error(`Node '${nodeLabel}' is missing a valid startDate.`);
  }

  if (!isFiniteNumber(node.endDate)) {
    throw new Error(`Node '${nodeLabel}' is missing a valid endDate.`);
  }

  if (node.startDate < node.endDate) {
    throw new Error(
      `Node '${nodeLabel}' has startDate earlier than endDate. Dates should use years before present.`,
    );
  }

  if (node.startDate > content.timeline.start) {
    throw new Error(
      `Node '${nodeLabel}' starts before the timeline begins. Increase the timeline start value.`,
    );
  }

  if (node.endDate < content.timeline.end) {
    throw new Error(`Node '${nodeLabel}' ends after the timeline end value.`);
  }

  if (!isNonEmptyString(node.summary)) {
    throw new Error(`Node '${nodeLabel}' is missing a summary.`);
  }

  if (node.row !== undefined && !isFiniteNumber(node.row)) {
    throw new Error(`Node '${nodeLabel}' has an invalid row value.`);
  }
}

/**
 * Validates all evolutionary relationships in the content pack.
 */
function validateRelationships(content: ContentPack): void {
  const nodeIds = new Set(content.nodes.map((node) => node.id));
  const relationshipIds = new Set<string>();

  content.relationships.forEach((relationship, index) => {
    validateRelationship(relationship, index, nodeIds);

    if (relationshipIds.has(relationship.id)) {
      throw new Error(`Duplicate relationship ID found: '${relationship.id}'.`);
    }

    relationshipIds.add(relationship.id);
  });
}

/**
 * Validates one evolutionary relationship.
 */
function validateRelationship(
  relationship: EvolutionaryRelationship,
  index: number,
  nodeIds: Set<string>,
): void {
  const relationshipLabel = relationship?.id ?? `relationship at index ${index}`;

  if (!relationship) {
    throw new Error(`Invalid relationship at index ${index}.`);
  }

  if (!isNonEmptyString(relationship.id)) {
    throw new Error(`Relationship at index ${index} is missing a valid id.`);
  }

  if (!isNonEmptyString(relationship.from)) {
    throw new Error(
      `Relationship '${relationshipLabel}' is missing a valid from node ID.`,
    );
  }

  if (!isNonEmptyString(relationship.to)) {
    throw new Error(
      `Relationship '${relationshipLabel}' is missing a valid to node ID.`,
    );
  }

  if (!nodeIds.has(relationship.from)) {
    throw new Error(
      `Relationship '${relationshipLabel}' points from unknown node '${relationship.from}'.`,
    );
  }

  if (!nodeIds.has(relationship.to)) {
    throw new Error(
      `Relationship '${relationshipLabel}' points to unknown node '${relationship.to}'.`,
    );
  }

  if (relationship.from === relationship.to) {
    throw new Error(
      `Relationship '${relationshipLabel}' cannot point from a node to itself.`,
    );
  }

  if (!VALID_RELATIONSHIP_TYPES.includes(relationship.type)) {
    throw new Error(
      `Relationship '${relationshipLabel}' has invalid type '${relationship.type}'.`,
    );
  }

  if (!VALID_RELATIONSHIP_CERTAINTIES.includes(relationship.certainty)) {
    throw new Error(
      `Relationship '${relationshipLabel}' has invalid certainty '${relationship.certainty}'.`,
    );
  }
}

/**
 * Returns true when the value is a usable non-empty string.
 */
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * Returns true when the value is a finite number.
 */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}