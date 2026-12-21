import prisma from "./config/db.js";

async function testConnection() {
  try {
    await prisma.$connect();

    console.log("Database Connected Successfully");

    const users = await prisma.user.count();

    console.log("Total Users:", users);

    const matches = await prisma.match.count();

    console.log("Total Matches:", matches);

  } catch (error) {
    console.error("Database Error:", error.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();