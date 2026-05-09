import JSZip from "jszip";
import type {
  ContentPack,
  LoadedTolPack,
  TolManifest,
} from "./contentPackTypes";
import { validateLoadedPack } from "./validateContentPack";

/**
 * Loads a compressed .tol content pack archive.
 *
 * A .tol file is a ZIP archive with a custom extension. Version 1 requires:
 *
 * - manifest.json
 * - pack.json
 *
 * Optional assets can be stored under:
 *
 * - assets/images/fossils/
 * - assets/images/reconstructions/
 * - assets/images/maps/
 */
export async function loadTolArchive(file: File): Promise<LoadedTolPack> {
  validateTolFileName(file);

  const archiveBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(archiveBuffer);

  const manifestFile = zip.file("manifest.json");
  const packFile = zip.file("pack.json");

  if (!manifestFile) {
    throw new Error("Selected .tol file is missing manifest.json.");
  }

  if (!packFile) {
    throw new Error("Selected .tol file is missing pack.json.");
  }

  const manifestJson = await manifestFile.async("string");
  const packJson = await packFile.async("string");

  const manifest = parseJson<TolManifest>(manifestJson, "manifest.json");
  const content = parseJson<ContentPack>(packJson, "pack.json");

  validateLoadedPack(manifest, content);

  const assetUrls = await createAssetUrls(zip);

  return {
    manifest,
    content,
    assetUrls,
  };
}

/**
 * Performs a light filename check before trying to parse the archive.
 */
function validateTolFileName(file: File): void {
  if (!file.name.toLowerCase().endsWith(".tol")) {
    throw new Error("Please select a valid .tol content pack file.");
  }
}

/**
 * Parses JSON and gives a useful error if the file is malformed.
 */
function parseJson<T>(jsonText: string, fileName: string): T {
  try {
    return JSON.parse(jsonText) as T;
  } catch {
    throw new Error(`${fileName} contains invalid JSON.`);
  }
}

/**
 * Creates browser object URLs for image assets inside the .tol archive.
 *
 * The returned map uses archive-relative paths as keys.
 *
 * Example:
 * assetUrls["assets/images/fossils/homo_erectus_skull.jpg"]
 */
async function createAssetUrls(zip: JSZip): Promise<Record<string, string>> {
  const assetUrls: Record<string, string> = {};
  const supportedImageExtensions = [
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
    ".svg",
  ];

  const assetFiles = Object.values(zip.files).filter((zipEntry) => {
    if (zipEntry.dir) {
      return false;
    }

    const lowerPath = zipEntry.name.toLowerCase();

    return (
      lowerPath.startsWith("assets/images/") &&
      supportedImageExtensions.some((extension) => lowerPath.endsWith(extension))
    );
  });

  await Promise.all(
    assetFiles.map(async (zipEntry) => {
      const blob = await zipEntry.async("blob");
      assetUrls[zipEntry.name] = URL.createObjectURL(blob);
    }),
  );

  return assetUrls;
}