import argon2 from "argon2";
import prisma from "../config/db.js";
import generateToken from "../utils/generateToken.js";

// SIGNUP

export const signup = async (req, res) => {
  try {
    const { name, email, password } = req.body ?? {};

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !name.trim()
    ) {
      return res.status(400).json({
        message: "Name, email and password are required",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (
      normalizedEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
    ) {
      return res.status(400).json({
        message: "Invalid email address",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        message: "Password must contain 8 to 128 characters",
      });
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: "FAN",
      },
      select: {
        id: true,
      },
    });

    const token = generateToken(user.id);

    return res.status(201).json({ token });

  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        message: "Email already registered",
      });
    }

    console.error("Signup error:", error.code);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};

// LOGIN

export const login = async (req, res) => {
  try {
    const { email, password } = req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password ||
      password.length > 128
    ) {
      return res.status(400).json({
        message: "Valid email and password are required",
      });
    }

    const user = await prisma.user.findUnique({
      where: {
        email: email.trim().toLowerCase(),
      },
    });

    if (!user) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const isPasswordValid = await argon2.verify(
      user.passwordHash,
      password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const token = generateToken(user.id);

    return res.status(200).json({ token });

  } catch (error) {
    console.error("Login error:", error.code);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};