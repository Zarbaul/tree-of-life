import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type WheelEvent,
} from "react";
import "./App.css";
import { loadTolArchive } from "./data/loadTolArchive";
import type {
  AssetLicence,
  LoadedTolPack,
  Reference,
  TaxonNode,
  TimelineSettings,
} from "./data/contentPackTypes";

type NodePosition = {
  x: number;
  y: number;
};

type ViewportTransform = {
  x: number;
  y: number;
  scale: number;
};

type TickMark = {
  value: number;
  x: number;
  label: string;
};

type TaxonImageProps = {
  label: string;
  imagePath: string;
  assetUrls?: Record<string, string>;
};

type CollapsibleDetailCardProps = {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
};

type PackStats = {
  nodeCount: number;
  relationshipCount: number;
  referenceCount: number;
  imageCount: number;
};

const WORLD_WIDTH = 2400;
const WORLD_HEIGHT = 820;
const WORLD_X_PADDING = 180;
const WORLD_Y_CENTRE = 420;
const ROW_SPACING = 170;

const DEFAULT_VIEWPORT: ViewportTransform = {
  x: -620,
  y: -120,
  scale: 0.9,
};

function CollapsibleDetailCard({
  title,
  children,
  defaultOpen = true,
  className = "",
}: CollapsibleDetailCardProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section className={`detail-card collapsible-card ${className}`}>
      <button
        type="button"
        className="collapsible-card-header"
        onClick={() => setIsOpen((current) => !current)}
      >
        <span>{title}</span>
        <span className="collapse-indicator">{isOpen ? "−" : "+"}</span>
      </button>

      {isOpen && <div className="collapsible-card-body">{children}</div>}
    </section>
  );
}

function TaxonImage({ label, imagePath, assetUrls }: TaxonImageProps) {
  const imageUrl = assetUrls?.[imagePath] ?? imagePath;

  return (
    <figure className="taxon-image-card">
      <img src={imageUrl} alt={`${label}: ${imagePath}`} />
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function formatYearsBeforePresent(years: number): string {
  if (years === 0) {
    return "present";
  }

  if (years >= 1_000_000) {
    return `${(years / 1_000_000).toFixed(1).replace(".0", "")} mya`;
  }

  if (years >= 1_000) {
    return `${Math.round(years / 1_000)} kya`;
  }

  return `${years} years ago`;
}

function getNodeMidpoint(node: TaxonNode): number {
  return (node.startDate + node.endDate) / 2;
}

function getXFromYearsBeforePresent(
  yearsBeforePresent: number,
  timeline: TimelineSettings,
): number {
  const timelineLength = timeline.start - timeline.end;
  const normalisedX = (timeline.start - yearsBeforePresent) / timelineLength;
  const clampedX = Math.min(Math.max(normalisedX, 0), 1);

  return WORLD_X_PADDING + clampedX * (WORLD_WIDTH - WORLD_X_PADDING * 2);
}

function getNodePosition(
  node: TaxonNode,
  timeline: TimelineSettings,
): NodePosition {
  const nodeMidpoint = getNodeMidpoint(node);
  const x = getXFromYearsBeforePresent(nodeMidpoint, timeline);

  const row = node.row ?? 0;
  const y = WORLD_Y_CENTRE + row * ROW_SPACING;

  return { x, y };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function buildTimelineTicks(timeline: TimelineSettings): TickMark[] {
  const ticks: TickMark[] = [];

  for (
    let value = timeline.start;
    value >= timeline.end;
    value -= timeline.majorTickInterval
  ) {
    ticks.push({
      value,
      x: getXFromYearsBeforePresent(value, timeline),
      label: formatYearsBeforePresent(value),
    });
  }

  if (!ticks.some((tick) => tick.value === timeline.end)) {
    ticks.push({
      value: timeline.end,
      x: getXFromYearsBeforePresent(timeline.end, timeline),
      label: formatYearsBeforePresent(timeline.end),
    });
  }

  return ticks;
}

function isReference(reference: Reference | undefined): reference is Reference {
  return reference !== undefined;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function App() {
  const [loadedPack, setLoadedPack] = useState<LoadedTolPack | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedTaxonId, setSelectedTaxonId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const [viewport, setViewport] =
    useState<ViewportTransform>(DEFAULT_VIEWPORT);

  const [isDragging, setIsDragging] = useState(false);

  const lastPointerPosition = useRef<{ x: number; y: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const treeCanvasRef = useRef<HTMLDivElement | null>(null);

  const manifest = loadedPack?.manifest ?? null;
  const content = loadedPack?.content ?? null;

  const selectedTaxon = useMemo(() => {
    if (!content) {
      return null;
    }

    return content.nodes.find((node) => node.id === selectedTaxonId) ?? null;
  }, [content, selectedTaxonId]);

  const selectedReferences = useMemo(() => {
    if (!content || !selectedTaxon?.referenceIds) {
      return [];
    }

    return selectedTaxon.referenceIds
      .map((referenceId) =>
        content.references.find((reference) => reference.id === referenceId),
      )
      .filter(isReference);
  }, [content, selectedTaxon]);

  const selectedImageLicences = useMemo<AssetLicence[]>(() => {
    if (!content || !selectedTaxon?.images || !content.licences) {
      return [];
    }

    const imagePaths = Object.values(selectedTaxon.images).filter(isString);

    return content.licences.filter((licence) =>
      imagePaths.includes(licence.assetPath),
    );
  }, [content, selectedTaxon]);

  const nodePositions = useMemo(() => {
    const positions: Record<string, NodePosition> = {};

    if (!content) {
      return positions;
    }

    content.nodes.forEach((node) => {
      positions[node.id] = getNodePosition(node, content.timeline);
    });

    return positions;
  }, [content]);

  const timelineTicks = useMemo(() => {
    if (!content) {
      return [];
    }

    return buildTimelineTicks(content.timeline);
  }, [content]);

  const searchResults = useMemo(() => {
    if (!content) {
      return [];
    }

    const query = searchQuery.trim().toLowerCase();

    if (query.length === 0) {
      return [];
    }

    return content.nodes
      .filter((node) => {
        const searchableText = [
          node.name,
          node.scientificName,
          node.commonName,
          node.rank,
          node.summary,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return searchableText.includes(query);
      })
      .slice(0, 8);
  }, [content, searchQuery]);

  const packStats = useMemo<PackStats>(() => {
    if (!content) {
      return {
        nodeCount: 0,
        relationshipCount: 0,
        referenceCount: 0,
        imageCount: 0,
      };
    }

    const imageCount = content.nodes.reduce((count, node) => {
      if (!node.images) {
        return count;
      }

      return (
        count +
        Object.values(node.images).filter((imagePath) => Boolean(imagePath))
          .length
      );
    }, 0);

    return {
      nodeCount: content.nodes.length,
      relationshipCount: content.relationships.length,
      referenceCount: content.references.length,
      imageCount,
    };
  }, [content]);

  function resetViewport() {
    setViewport(DEFAULT_VIEWPORT);
  }

  function zoomBy(multiplier: number) {
    setViewport((current) => ({
      ...current,
      scale: clamp(current.scale * multiplier, 0.35, 3),
    }));
  }

  function centreViewportOnTaxon(taxonId: string) {
    const position = nodePositions[taxonId];
    const canvasElement = treeCanvasRef.current;

    if (!position || !canvasElement) {
      return;
    }

    const canvasRect = canvasElement.getBoundingClientRect();

    setViewport((current) => ({
      ...current,
      x: canvasRect.width / 2 - position.x * current.scale,
      y: canvasRect.height / 2 - position.y * current.scale,
    }));
  }

  function selectTaxon(taxonId: string, centreOnTaxon = false) {
    setSelectedTaxonId(taxonId);
    setIsSearchOpen(false);

    if (centreOnTaxon) {
      centreViewportOnTaxon(taxonId);
    }
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") {
      return;
    }

    event.preventDefault();

    const firstResult = searchResults[0];

    if (firstResult) {
      selectTaxon(firstResult.id, true);
    }
  }

  function openContentPackPicker() {
    fileInputRef.current?.click();
  }

  async function handleContentPackSelected(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    try {
      const pack = await loadTolArchive(file);
      const initialTaxonId = pack.content.nodes[0]?.id ?? "";

      setLoadedPack(pack);
      setLoadError(null);
      setSelectedTaxonId(initialTaxonId);
      setSearchQuery("");
      resetViewport();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "An unknown error occurred while loading the .tol file.";

      setLoadError(message);
    } finally {
      event.target.value = "";
    }
  }

  function handleCanvasPointerDown(event: PointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;

    if (target.closest(".taxon-node") || target.closest(".canvas-toolbar")) {
      return;
    }

    event.preventDefault();

    setIsDragging(true);
    lastPointerPosition.current = {
      x: event.clientX,
      y: event.clientY,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleCanvasPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!isDragging || !lastPointerPosition.current) {
      return;
    }

    event.preventDefault();

    const deltaX = event.clientX - lastPointerPosition.current.x;
    const deltaY = event.clientY - lastPointerPosition.current.y;

    setViewport((current) => ({
      ...current,
      x: current.x + deltaX,
      y: current.y + deltaY,
    }));

    lastPointerPosition.current = {
      x: event.clientX,
      y: event.clientY,
    };
  }

  function handleCanvasPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!isDragging) {
      return;
    }

    event.preventDefault();

    setIsDragging(false);
    lastPointerPosition.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleCanvasWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();

    const rect = event.currentTarget.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    setViewport((current) => {
      const zoomMultiplier = event.deltaY < 0 ? 1.12 : 0.88;
      const nextScale = clamp(current.scale * zoomMultiplier, 0.35, 3);

      const worldX = (mouseX - current.x) / current.scale;
      const worldY = (mouseY - current.y) / current.scale;

      return {
        scale: nextScale,
        x: mouseX - worldX * nextScale,
        y: mouseY - worldY * nextScale,
      };
    });
  }

  if (loadError) {
    return (
      <main className="app-shell">
        <section className="landing-screen">
          <div className="landing-card error-landing-card">
            <p className="panel-kicker">Content Pack Error</p>
            <h1>Could not load content pack</h1>
            <p className="error-message">{loadError}</p>

            <button type="button" onClick={openContentPackPicker}>
              Try Another .tol File
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".tol"
              className="hidden-file-input"
              onChange={handleContentPackSelected}
            />
          </div>
        </section>
      </main>
    );
  }

  if (!manifest || !content) {
    return (
      <main className="app-shell">
        <section className="landing-screen">
          <div className="landing-card">
            <p className="panel-kicker">Tree of Life Program</p>
            <h1>Load a Tree of Life content pack</h1>
            <p>
              This prototype reads compressed <strong>.tol</strong> files
              containing evolutionary tree data, images, references, and asset
              licences.
            </p>

            <button type="button" onClick={openContentPackPicker}>
              Load Content Pack
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".tol"
              className="hidden-file-input"
              onChange={handleContentPackSelected}
            />

            <p className="landing-note">
              Select the bundled human-evolution demo pack to begin.
            </p>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="top-bar-title">
          <h1>Tree of Life Program</h1>
          <p>{manifest.title}</p>
        </div>

        <div className="taxon-search">
          <input
            type="search"
            value={searchQuery}
            placeholder="Search taxa..."
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setIsSearchOpen(true);
            }}
            onFocus={() => setIsSearchOpen(true)}
            onBlur={() => {
              window.setTimeout(() => setIsSearchOpen(false), 120);
            }}
            onKeyDown={handleSearchKeyDown}
          />

          {isSearchOpen && searchQuery.trim().length > 0 && (
            <div className="search-results">
              {searchResults.length > 0 ? (
                searchResults.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    className="search-result-item"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      selectTaxon(node.id, true);
                    }}
                  >
                    <span>{node.name}</span>
                    <small>
                      {formatYearsBeforePresent(node.startDate)} –{" "}
                      {formatYearsBeforePresent(node.endDate)}
                    </small>
                  </button>
                ))
              ) : (
                <div className="search-empty-state">No matching taxa found.</div>
              )}
            </div>
          )}
        </div>

        <div className="top-bar-actions">
          <button type="button" onClick={openContentPackPicker}>
            Load Content Pack
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".tol"
            className="hidden-file-input"
            onChange={handleContentPackSelected}
          />
        </div>
      </header>

      <section className="workspace">
        <section className="tree-area">
          <div
            ref={treeCanvasRef}
            className={`tree-canvas ${isDragging ? "dragging" : ""}`}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onWheel={handleCanvasWheel}
          >
            <div className="pack-summary">
              <h2>{content.title}</h2>
              {content.subtitle && <p>{content.subtitle}</p>}
            </div>

            <div className="pack-info-card">
              <h3>Pack Info</h3>

              <dl>
                <div>
                  <dt>Author</dt>
                  <dd>{manifest.author ?? "Unknown"}</dd>
                </div>

                <div>
                  <dt>Format</dt>
                  <dd>.tol v{manifest.formatVersion}</dd>
                </div>

                <div>
                  <dt>Nodes</dt>
                  <dd>{packStats.nodeCount}</dd>
                </div>

                <div>
                  <dt>Relationships</dt>
                  <dd>{packStats.relationshipCount}</dd>
                </div>

                <div>
                  <dt>References</dt>
                  <dd>{packStats.referenceCount}</dd>
                </div>

                <div>
                  <dt>Images</dt>
                  <dd>{packStats.imageCount}</dd>
                </div>
              </dl>
            </div>

            <div className="canvas-toolbar">
              <button type="button" onClick={() => zoomBy(1.15)}>
                +
              </button>
              <button type="button" onClick={() => zoomBy(0.85)}>
                −
              </button>
              <button type="button" onClick={resetViewport}>
                Reset View
              </button>
            </div>

            <div className="tree-legend">
              <h3>Branch Key</h3>

              <div className="legend-row">
                <span className="legend-line solid-line" />
                <span>Representative pathway</span>
              </div>

              <div className="legend-row">
                <span className="legend-line dashed-line" />
                <span>Possible or uncertain relationship</span>
              </div>

              <div className="legend-row">
                <span className="legend-line side-branch-line" />
                <span>Side branch / close relative</span>
              </div>
            </div>

            <div
              className="tree-world"
              style={{
                width: `${WORLD_WIDTH}px`,
                height: `${WORLD_HEIGHT}px`,
                transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})`,
              }}
            >
              <svg
                className="relationship-layer"
                width={WORLD_WIDTH}
                height={WORLD_HEIGHT}
                aria-hidden="true"
              >
                {content.relationships.map((relationship) => {
                  const fromPosition = nodePositions[relationship.from];
                  const toPosition = nodePositions[relationship.to];

                  if (!fromPosition || !toPosition) {
                    return null;
                  }

                  return (
                    <line
                      key={relationship.id}
                      x1={fromPosition.x}
                      y1={fromPosition.y}
                      x2={toPosition.x}
                      y2={toPosition.y}
                      className={`relationship-line certainty-${relationship.certainty}`}
                    />
                  );
                })}
              </svg>

              {content.nodes.map((node) => {
                const position = nodePositions[node.id];
                const isSelected = node.id === selectedTaxonId;
                const nodeScale = 1 / viewport.scale;

                return (
                  <button
                    key={node.id}
                    type="button"
                    className={`taxon-node ${isSelected ? "selected" : ""}`}
                    style={
                      {
                        left: `${position.x}px`,
                        top: `${position.y}px`,
                        "--node-scale": nodeScale.toString(),
                      } as CSSProperties
                    }
                    onClick={() => selectTaxon(node.id)}
                  >
                    <span className="taxon-name">{node.name}</span>
                    <span className="taxon-date">
                      {formatYearsBeforePresent(node.startDate)} –{" "}
                      {formatYearsBeforePresent(node.endDate)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="timeline-viewport">
            <div
              className="timeline-world"
              style={
                {
                  width: `${WORLD_WIDTH}px`,
                  transform: `translateX(${viewport.x}px) scaleX(${viewport.scale})`,
                  "--timeline-scale": viewport.scale.toString(),
                } as CSSProperties
              }
            >
              <div
                className="timeline-track"
                style={{
                  left: `${WORLD_X_PADDING}px`,
                  width: `${WORLD_WIDTH - WORLD_X_PADDING * 2}px`,
                }}
              />

              {timelineTicks.map((tick) => (
                <div
                  key={tick.value}
                  className="timeline-tick-anchor"
                  style={{ left: `${tick.x}px` }}
                >
                  <div className="timeline-tick-content">
                    <div className="timeline-tick-mark" />
                    <span>{tick.label}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="details-panel">
          {selectedTaxon ? (
            <>
              <p className="panel-kicker">Selected Taxon</p>
              <h2>{selectedTaxon.name}</h2>

              {selectedTaxon.rank && (
                <p className="taxon-rank">{selectedTaxon.rank}</p>
              )}

              <CollapsibleDetailCard title="Time Range">
                <p>
                  {formatYearsBeforePresent(selectedTaxon.startDate)} –{" "}
                  {formatYearsBeforePresent(selectedTaxon.endDate)}
                </p>
              </CollapsibleDetailCard>

              <CollapsibleDetailCard title="Summary">
                <p>{selectedTaxon.summary}</p>
              </CollapsibleDetailCard>

              {selectedTaxon.images && (
                <CollapsibleDetailCard title="Images">
                  <div className="taxon-image-grid">
                    {selectedTaxon.images.fossil && (
                      <TaxonImage
                        label="Fossil"
                        imagePath={selectedTaxon.images.fossil}
                        assetUrls={loadedPack?.assetUrls}
                      />
                    )}

                    {selectedTaxon.images.reconstruction && (
                      <TaxonImage
                        label="Reconstruction"
                        imagePath={selectedTaxon.images.reconstruction}
                        assetUrls={loadedPack?.assetUrls}
                      />
                    )}

                    {selectedTaxon.images.map && (
                      <TaxonImage
                        label="Map"
                        imagePath={selectedTaxon.images.map}
                        assetUrls={loadedPack?.assetUrls}
                      />
                    )}
                  </div>
                </CollapsibleDetailCard>
              )}

              {selectedImageLicences.length > 0 && (
                <CollapsibleDetailCard
                  title="Image Credits & Licences"
                  defaultOpen={false}
                >
                  <div className="source-list">
                    {selectedImageLicences.map((licence) => (
                      <div key={licence.assetPath} className="source-item">
                        {licence.title && <strong>{licence.title}</strong>}

                        {licence.creator && <p>Creator: {licence.creator}</p>}

                        <p>Licence: {licence.licence}</p>

                        {licence.sourceUrl && (
                          <a
                            href={licence.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            View source
                          </a>
                        )}

                        {licence.notes && (
                          <p className="source-note">{licence.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </CollapsibleDetailCard>
              )}

              {selectedTaxon.keyTraits && selectedTaxon.keyTraits.length > 0 && (
                <CollapsibleDetailCard title="Key Traits">
                  <ul>
                    {selectedTaxon.keyTraits.map((trait) => (
                      <li key={trait}>{trait}</li>
                    ))}
                  </ul>
                </CollapsibleDetailCard>
              )}

              {selectedTaxon.locations &&
                selectedTaxon.locations.length > 0 && (
                  <CollapsibleDetailCard title="Known Locations">
                    <ul>
                      {selectedTaxon.locations.map((location) => (
                        <li key={`${location.name}-${location.country ?? ""}`}>
                          {location.name}
                          {location.country ? `, ${location.country}` : ""}
                        </li>
                      ))}
                    </ul>
                  </CollapsibleDetailCard>
                )}

              {selectedReferences.length > 0 && (
                <CollapsibleDetailCard title="References" defaultOpen={false}>
                  <div className="source-list">
                    {selectedReferences.map((reference) => (
                      <div key={reference.id} className="source-item">
                        <strong>{reference.title}</strong>

                        {reference.citation && <p>{reference.citation}</p>}

                        {reference.notes && (
                          <p className="source-note">{reference.notes}</p>
                        )}

                        {reference.url && (
                          <a
                            href={reference.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Open reference
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </CollapsibleDetailCard>
              )}

              {selectedTaxon.uncertaintyNote && (
                <CollapsibleDetailCard
                  title="Uncertainty Note"
                  className="uncertainty-card"
                >
                  <p>{selectedTaxon.uncertaintyNote}</p>
                </CollapsibleDetailCard>
              )}
            </>
          ) : (
            <>
              <h2>Selected Taxon</h2>
              <div className="empty-state">
                <p>Select a species or fossil node to view details here.</p>
              </div>
            </>
          )}
        </aside>
      </section>
    </main>
  );
}

export default App;