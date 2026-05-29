const { SecretsManagerClient, GetSecretValueCommand } = require("@aws-sdk/client-secrets-manager");

const REGION = process.env.AWS_REGION || "ap-southeast-1";
const SECRETS_ARN = process.env.SECRETS_ARN;

let secretsClient = null;
let cachedSecrets = null;

try {
  if (SECRETS_ARN) {
    secretsClient = new SecretsManagerClient({ 
      region: REGION, 
      maxAttempts: 1 
    });
    console.log("Secrets Manager client initialized successfully.");
  }
} catch (err) {
  console.warn("Unable to initialize Secrets Manager client. Will use offline fallbacks.");
}

/**
 * Retrieve credentials (username, password, api keys) dynamically from Secrets Manager
 */
async function getDatabaseCredentials() {
  if (cachedSecrets) return cachedSecrets;

  const offlineFallback = {
    API_KEY: "capstone-super-secure-api-key-12345",
    DB_USER: "w7_capstone_user",
    DB_PASSWORD: "w7_capstone_highly_secure_password_99"
  };

  if (!secretsClient || !SECRETS_ARN) {
    console.log("[Secrets Manager] SECRETS_ARN not set or offline. Using local development fallback credentials.");
    return offlineFallback;
  }

  try {
    console.log(`[Secrets Manager] Fetching database credentials from ARN: ${SECRETS_ARN}...`);
    const command = new GetSecretValueCommand({ SecretId: SECRETS_ARN });
    const response = await secretsClient.send(command);

    if (response.SecretString) {
      cachedSecrets = JSON.parse(response.SecretString);
      console.log("[Secrets Manager] Database credentials successfully fetched and cached.");
      return cachedSecrets;
    }
    return offlineFallback;
  } catch (err) {
    console.error("[Secrets Manager] Failed to retrieve secret from AWS, switching to local offline fallbacks:", err.message);
    return offlineFallback;
  }
}

module.exports = {
  getDatabaseCredentials
};
