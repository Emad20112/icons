import { defineEventHandler, readBody, createError } from "h3";
import { getAuthContext } from "../../../utils/supabaseClient";
import { AssetService } from "../../../services/assetService";
import { RepositoryService } from "../../../services/repositoryService";
import { storageService } from "../../../services/storageService";
import { dbStore } from "../../../utils/mockStore";
import { sanitizeSvg } from "../../../../lib/sanitizer/svgSanitizer";

interface SaveIconBody {
  prefix: string;
  name: string;
  svg: string;
  repositoryId?: string;
}

export default defineEventHandler(async (event) => {
  const auth = await getAuthContext(event);
  if (!auth.userId || !auth.role) {
    throw createError({
      statusCode: 401,
      statusMessage: "Authentication required",
    });
  }

  const body = await readBody<SaveIconBody>(event);
  if (!body?.prefix || !body?.name || !body?.svg) {
    throw createError({
      statusCode: 400,
      statusMessage: "prefix, name, and svg are required",
    });
  }

  let cleanSvg: string;
  try {
    cleanSvg = sanitizeSvg(body.svg);
  } catch (err: any) {
    throw createError({
      statusCode: 400,
      statusMessage: err?.message || "Invalid SVG content",
    });
  }

  if (body.repositoryId) {
    const targetRepo = dbStore.repositories.get(body.repositoryId);
    if (!targetRepo) {
      throw createError({
        statusCode: 404,
        statusMessage: "Repository not found",
      });
    }
    if (targetRepo.owner_id !== auth.userId && auth.role !== "ADMIN") {
      throw createError({
        statusCode: 403,
        statusMessage: "You do not have permission to add items to this repository",
      });
    }
  }

  // 1. Sanitize SVG and create Asset record
  const cleanPrefix = String(body.prefix).trim().toLowerCase();
  const cleanName = String(body.name).trim().toLowerCase();
  const assetName = `${cleanPrefix}:${cleanName}`;

  // Pick default MIT license if available, or first available license
  const defaultLicense =
    Array.from(dbStore.licenses.values()).find((l) => l.slug === "mit") ||
    Array.from(dbStore.licenses.values())[0];

  const newAsset = await AssetService.createAsset(
    {
      name: assetName,
      type: "ICON",
      description: `Imported icon ${assetName} from Iconify API`,
      status: "DRAFT",
      license_id: defaultLicense?.id || null,
      metadata: {
        source: "iconify",
        prefix: cleanPrefix,
        name: cleanName,
        imported_at: new Date().toISOString(),
      },
    },
    auth.userId,
    auth.role,
  );

  // 2. Upload SVG to storage bucket and attach file
  const fileName = `${cleanPrefix}-${cleanName}.svg`;
  const cleanFileName = storageService.sanitizeFilename(fileName);
  const filePath = `assets/files/${newAsset.id}/svg/${cleanFileName}`;

  const uploadResult = await storageService.uploadFile({
    bucket: "assets",
    path: filePath,
    file: Buffer.from(cleanSvg, "utf-8"),
    mimeType: "image/svg+xml",
  });

  await AssetService.attachFile(
    {
      asset_id: newAsset.id,
      format: "SVG",
      file_path: uploadResult.path,
      file_size: uploadResult.size,
      mime_type: "image/svg+xml",
      width: 24,
      height: 24,
      metadata: { fullUrl: uploadResult.fullUrl, rawContent: cleanSvg },
    },
    auth.userId,
    auth.role,
  );

  // 3. Optional: Add to user's repository if requested
  let repositoryItem = null;
  if (body.repositoryId) {
    try {
      repositoryItem = await RepositoryService.addItemToRepository(
        body.repositoryId,
        "ASSET",
        newAsset.id,
        auth.userId,
        auth.role,
      );
    } catch (err: any) {
      throw createError({
        statusCode: err?.statusCode || 400,
        statusMessage: err?.message || "Failed to add icon to repository",
      });
    }
  }

  return {
    success: true,
    data: {
      asset: newAsset,
      repositoryItem,
    },
  };
});
