import "dotenv/config";

import { PrismaClient } from "../generated/prisma/client.ts";

import { PrismaPg } from "@prisma/adapter-pg";

// ========================================
// DATABASE CONFIGURATION
// ========================================

const DATABASE_URL = process.env.DATABASE_URL;

// Validate database connection string

if (!DATABASE_URL?.trim()) {
  throw new Error(
    "DATABASE_URL is missing"
  );
}

// ========================================
// POSTGRESQL CONNECTION POOL
// ========================================

const adapter = new PrismaPg({
  connectionString: DATABASE_URL,

  // Maximum database connections per instance
  max: 10,

  // Maximum wait for database connection
  connectionTimeoutMillis: 10000,

  // Release unused database connections
  idleTimeoutMillis: 30000,

  // Enable TCP keep-alive
  keepAlive: true,

  // Start keep-alive after 10 seconds
  keepAliveInitialDelayMillis: 10000,

  // Limit client-side query waiting time
  query_timeout: 20000,

  // Identify backend database connections
  application_name: `krikbuzz-backend-${
    process.env.PORT || 5000
  }`,
});

// ========================================
// PRISMA CLIENT
// ========================================

const prisma = new PrismaClient({
  adapter,

  // Interactive transaction configuration
  transactionOptions: {
    maxWait: 5000,

    timeout: 15000,
  },
});

// ========================================
// EXPORT SHARED DATABASE CLIENT
// ========================================

export default prisma;