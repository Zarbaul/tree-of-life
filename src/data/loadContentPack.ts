import type {
  ContentPack,
  LoadedTolPack,
  TolManifest,
} from "./contentPackTypes";
import { validateLoadedPack } from "./validateContentPack";

/**
 * Loads a content pack from the public content_packs folder.
 *
 * This is a temporary development loader. It lets us test the same structure
 * that will eventually be compressed into a .tol archive.
 */
export async function loadBundledContentPack(
  packFolderName: string,
): Promise<LoadedTolPack> {
  const basePath = `/content_packs/${packFolderName}`;

  const [manifestResponse, packResponse] = await Promise.all([
    fetch(`${basePath}/manifest.json`),
    fetch(`${basePath}/pack.json`),
  ]);

  if (!manifestResponse.ok) {
    throw new Error(
      `Could not load manifest.json for content pack: ${packFolderName}`,
    );
  }

  if (!packResponse.ok) {
    throw new Error(
      `Could not load pack.json for content pack: ${packFolderName}`,
    );
  }

  const manifest = (await manifestResponse.json()) as TolManifest;
  const content = (await packResponse.json()) as ContentPack;

  validateLoadedPack(manifest, content);

  return {
    manifest,
    content,
  };
}