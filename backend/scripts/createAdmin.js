import "dotenv/config";

import argon2 from "argon2";

import prisma from "../config/db.js";

// ========================================
// ADMIN CONFIGURATION
// ========================================

const ADMIN_NAME =
  process.env.ADMIN_NAME?.trim() ||
  "Krikbuzz Admin";

const ADMIN_EMAIL =
  process.env.ADMIN_EMAIL?.trim().toLowerCase();

const ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD;

// ========================================
// VALIDATE ADMIN CREDENTIALS
// ========================================

function validateAdminCredentials() {
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD are required"
    );
  }

  const emailPattern =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (
    !emailPattern.test(ADMIN_EMAIL) ||
    ADMIN_EMAIL.length > 254
  ) {
    throw new Error(
      "Invalid admin email address"
    );
  }

  if (
    ADMIN_PASSWORD.length < 12 ||
    ADMIN_PASSWORD.length > 128
  ) {
    throw new Error(
      "Admin password must contain 12 to 128 characters"
    );
  }
}

// ========================================
// CREATE ADMIN ACCOUNT
// ========================================

async function createAdmin() {
  try {
    // Validate environment variables

    validateAdminCredentials();

    // Connect to PostgreSQL

    await prisma.$connect();

    console.log(
      "Database connected successfully"
    );

    // ====================================
    // CHECK EXISTING ACCOUNT
    // ====================================

    const existingUser =
      await prisma.user.findUnique({
        where: {
          email: ADMIN_EMAIL,
        },

        select: {
          id: true,
          name: true,
          role: true,
        },
      });

    // Prevent duplicate admin creation

    if (existingUser) {
      if (existingUser.role === "ADMIN") {
        console.log(
          "Admin account already exists"
        );

        console.log(
          "No changes were made"
        );

        return;
      }

      // Prevent automatic privilege escalation

      throw new Error(
        "Email already belongs to a FAN account. " +
        "Please use a different admin email."
      );
    }

    // ====================================
    // HASH ADMIN PASSWORD
    // ====================================

    const passwordHash = await argon2.hash(
      ADMIN_PASSWORD,
      {
        type: argon2.argon2id,
      }
    );

    // ====================================
    // SAVE ADMIN IN DATABASE
    // ====================================

    const admin = await prisma.user.create({
      data: {
        name: ADMIN_NAME,

        email: ADMIN_EMAIL,

        passwordHash,

        role: "ADMIN",
      },

      select: {
        id: true,

        name: true,

        email: true,

        role: true,

        createdAt: true,
      },
    });

    // ====================================
    // SUCCESS MESSAGE
    // ====================================

    console.log("--------------------------------");

    console.log("Admin created successfully");

    console.log(`Name: ${admin.name}`);

    console.log(`Email: ${admin.email}`);

    console.log(`Role: ${admin.role}`);

    console.log(`Created At: ${admin.createdAt}`);

    console.log("--------------------------------");

  } catch (error) {
    if (error.code === "P2002") {
      console.error(
        "An account with this email already exists"
      );
    } else {
      console.error(
        "Admin creation failed:",
        error.message
      );
    }

    process.exitCode = 1;

  } finally {
    // Close database connection

    await prisma.$disconnect();

    console.log(
      "Database connection closed"
    );
  }
}

// ========================================
// EXECUTE SCRIPT
// ========================================

createAdmin();