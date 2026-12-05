import { ForensicCheck, ImageMetadataSummary } from './types';

const IMAGE_EDITOR_SIGNATURES: { pattern: RegExp; label: string }[] = [
  { pattern: /adobe\s*photoshop|photoshop/i, label: 'Adobe Photoshop' },
  { pattern: /\bgimp\b|gnu\s*image\s*manipulation/i, label: 'GIMP' },
  { pattern: /picsart/i, label: 'PicsArt' },
  { pattern: /snapseed/i, label: 'Snapseed' },
  { pattern: /canva/i, label: 'Canva' },
  { pattern: /photopea/i, label: 'Photopea' },
  { pattern: /affinity\s*photo/i, label: 'Affinity Photo' },
  { pattern: /pixelmator/i, label: 'Pixelmator' },
  { pattern: /lightroom/i, label: 'Adobe Lightroom' },
  { pattern: /paint\.net/i, label: 'Paint.NET' },
  { pattern: /corel\s*(paintshop|photopaint|draw)/i, label: 'Corel Graphics' },
  { pattern: /fotor/i, label: 'Fotor' },
  { pattern: /meitu/i, label: 'Meitu' },
  { pattern: /8bim/i, label: 'Photoshop 8BIM Resource Block' },
];

function detectImageFormat(bytes: Uint8Array): 'JPEG' | 'PNG' | 'UNKNOWN' {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'JPEG';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'PNG';
  }
  return 'UNKNOWN';
}

function formatAspectRatio(width: number, height: number): string {
  if (!width || !height) return 'Unknown';
  const ratio = width / height;
  return `${ratio.toFixed(2)}:1`;
}

async function readImageDimensions(
  bytes: Uint8Array,
  mimeType: string
): Promise<{ width: number; height: number }> {
  const safeSlice = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
  const blob = new Blob([safeSlice], { type: mimeType || 'image/png' });

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const dims = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return dims;
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 0, height: 0 });
    };
    img.src = url;
  });
}

function scanBinaryAsciiHeader(bytes: Uint8Array): {
  detectedSoftware: string[];
  hasExifData: boolean;
  markerSummary: string;
} {
  const headLimit = Math.min(bytes.length, 262_144);
  const decoder = new TextDecoder('latin1');
  let asciiText = decoder.decode(bytes.subarray(0, headLimit));

  if (bytes.length > headLimit) {
    const tailStart = Math.max(headLimit, bytes.length - 32_768);
    asciiText += '\n' + decoder.decode(bytes.subarray(tailStart));
  }

  const detectedSoftware: string[] = [];
  for (const sig of IMAGE_EDITOR_SIGNATURES) {
    if (sig.pattern.test(asciiText) && !detectedSoftware.includes(sig.label)) {
      detectedSoftware.push(sig.label);
    }
  }

  const hasExifData = /Exif\0\0|eXIf|http:\/\/ns\.adobe\.com\/xap/i.test(asciiText);
  const hasJpegSoiCount = (asciiText.match(/\xff\xd8\xff/g) || []).length;
  const hasPngTextChunk = /\b(tEXt|iTXt|zTXt)\b/.test(asciiText);

  const markers: string[] = [];
  if (hasExifData) markers.push('EXIF/XMP metadata present');
  if (hasJpegSoiCount > 1) markers.push(`${hasJpegSoiCount} JPEG SOI headers (embedded preview/re-save)`);
  if (hasPngTextChunk) markers.push('PNG text/software chunks present');
  if (markers.length === 0) markers.push('Minimal/stripped metadata headers');

  return {
    detectedSoftware,
    hasExifData,
    markerSummary: markers.join('; '),
  };
}

export interface ImageInspectionOutput {
  checks: ForensicCheck[];
  metadata: ImageMetadataSummary;
}

export async function inspectImage(
  bytes: Uint8Array,
  mimeType: string
): Promise<ImageInspectionOutput> {
  const format = detectImageFormat(bytes);
  const { width, height } = await readImageDimensions(bytes, mimeType);
  const { detectedSoftware, hasExifData, markerSummary } = scanBinaryAsciiHeader(bytes);

  const pixelCount = width * height;
  const bytesPerPixel = pixelCount > 0 ? Math.round((bytes.length / pixelCount) * 1000) / 1000 : 0;
  const aspectRatio = formatAspectRatio(width, height);

  const checks: ForensicCheck[] = [];

  if (detectedSoftware.length > 0) {
    checks.push({
      id: 'image-software-signatures',
      title: 'Photo & Graphics Editor Signatures',
      status: 'FLAG',
      explanation: `Detected image-editing software signature(s) in file metadata: ${detectedSoftware.join(', ')}. Scans or photos of official documents should normally come directly from a scanner or camera without photo-editor re-exporting.`,
      reviewerAction:
        'Zoom into text fields, dates, ID numbers, and stamps to inspect for mismatched sharpness, cloning artifacts, or pasted layers.',
    });
  } else {
    checks.push({
      id: 'image-software-signatures',
      title: 'Photo & Graphics Editor Signatures',
      status: 'PASS',
      explanation:
        'No common consumer photo-editor strings (Photoshop, GIMP, PicsArt, Snapseed, Canva) were found in metadata headers.',
      reviewerAction:
        'Still perform a quick visual check for font alignment, as metadata can be stripped before upload.',
    });
  }

  if (width === 0 || height === 0) {
    checks.push({
      id: 'image-dimensions',
      title: 'Image Dimensions & Aspect Ratio',
      status: 'FLAG',
      explanation:
        'Unable to decode image dimensions. The file extension may not match its true binary format or the image is malformed.',
      reviewerAction: 'Request a valid uncorrupted PNG or JPG copy.',
    });
  } else {
    const maxDim = Math.max(width, height);
    const ratio = width / height;

    if (maxDim < 450 || ratio < 0.35 || ratio > 3.2) {
      checks.push({
        id: 'image-dimensions',
        title: 'Image Dimensions & Aspect Ratio',
        status: 'WARN',
        explanation: `Unusual resolution or cropped aspect ratio (${width}×${height}px, ratio ${aspectRatio}). Standard scanned documents or ID cards rarely fall into extreme aspect ratios or very low resolutions.`,
        reviewerAction:
          'Ask for a full-frame, uncropped high-resolution image showing all four corners of the document.',
      });
    } else {
      checks.push({
        id: 'image-dimensions',
        title: 'Image Dimensions & Aspect Ratio',
        status: 'PASS',
        explanation: `Dimensions (${width}×${height}px, ratio ${aspectRatio}) are within normal document scan/photo bounds.`,
        reviewerAction: 'Confirm all document margins and seals are clearly legible.',
      });
    }
  }

  if (format === 'JPEG' && bytesPerPixel > 0 && bytesPerPixel < 0.14) {
    checks.push({
      id: 'image-compression',
      title: 'Re-Save & Compression Indicators',
      status: 'WARN',
      explanation: `Low byte density (${bytesPerPixel} bytes/pixel) for a JPEG suggests heavy compression or multiple messaging-app re-saves, which can obscure fine tampering traces.${!hasExifData ? ' Original EXIF camera/scanner headers are also absent.' : ''}`,
      reviewerAction:
        'Look closely around text edges for uneven JPEG blockiness ("halo" artifacts), or ask for an uncompressed scan.',
    });
  } else if (format === 'JPEG' && !hasExifData) {
    checks.push({
      id: 'image-compression',
      title: 'Re-Save & Compression Indicators',
      status: 'WARN',
      explanation:
        'JPEG contains no EXIF/XMP origin headers. Stripped EXIF is common after screenshots, social/chat forwarding, or web re-exports.',
      reviewerAction:
        'Verify the document details directly with the issuer if the file arrived via an informal messaging channel.',
    });
  } else {
    checks.push({
      id: 'image-compression',
      title: 'Re-Save & Compression Indicators',
      status: 'PASS',
      explanation: `Image compression and header structure appear consistent (${format}, ${bytesPerPixel} bytes/pixel; ${markerSummary}).`,
      reviewerAction: 'No severe re-compression anomaly detected.',
    });
  }

  return {
    checks,
    metadata: {
      kind: 'image',
      format,
      width,
      height,
      aspectRatio,
      bytesPerPixel,
      detectedSoftware,
      hasExifData,
      markerSummary,
    },
  };
}
