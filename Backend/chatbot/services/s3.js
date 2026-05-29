const { S3Client, PutObjectCommand, ListObjectsV2Command } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const REGION = process.env.AWS_REGION || "ap-southeast-1";
const BUCKET_NAME = process.env.S3_VECTOR_KB; // Injected via Terraform

let s3Client = null;
try {
  s3Client = new S3Client({ region: REGION });
  console.log(`S3 Client initialized. Bucket configured: "${BUCKET_NAME}"`);
} catch (err) {
  console.warn("Unable to initialize AWS S3 Client. Falling back to local simulated links.");
}

/**
 * Generates a secure, temporary S3 Presigned PUT URL for direct frontend client uploads
 */
async function getPresignedUploadUrl(sessionId, filename) {
  const sanitizedFilename = filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  const key = `uploads/${sessionId}-${sanitizedFilename}`;

  if (!s3Client || !BUCKET_NAME) {
    console.log("[S3 Mock] Generating simulated upload URL for local offline runs.");
    return `https://offline-simulation-s3-bucket.s3.amazonaws.com/${key}?mock-signature=123456789`;
  }

  try {
    const command = new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
    });

    // Presigned URL valid for 15 minutes (900 seconds)
    const presignedUrl = await getSignedUrl(s3Client, command, { expiresIn: 900 });
    console.log(`[S3 Presigned URL] Generated successfully for key: "${key}"`);
    return presignedUrl;
  } catch (err) {
    console.error("Failed to generate S3 presigned URL:", err);
    throw err;
  }
}

/**
 * Retrieve the list of uploaded files for a specific sessionId/userId from S3
 */
async function listUserFiles(sessionId) {
  if (!s3Client || !BUCKET_NAME) {
    console.log("[S3 Mock] Listing simulated files for offline runs.");
    return [];
  }

  try {
    const prefix = `uploads/${sessionId}-`;
    const command = new ListObjectsV2Command({
      Bucket: BUCKET_NAME,
      Prefix: prefix
    });

    const response = await s3Client.send(command);
    if (!response.Contents) {
      return [];
    }

    // Map S3 keys back to file names
    // Key format: uploads/${sessionId}-${sanitizedFilename}
    const files = response.Contents.map(item => {
      const key = item.Key;
      const filenameWithSession = key.replace("uploads/", "");
      const prefixLength = `${sessionId}-`.length;
      return filenameWithSession.substring(prefixLength);
    });

    return files;
  } catch (err) {
    console.error("Failed to list S3 files:", err);
    return [];
  }
}

module.exports = {
  getPresignedUploadUrl,
  listUserFiles
};
