import {
  MATCH_ID,
  getAllMatches,
  getMatchById,
  getLiveScore,
  getBallsSince,
} from "../services/matchService.js";

import {
  manualSimulation,
} from "../services/simulatorService.js";

// ========================================
// GET ALL MATCHES
// GET /api/matches
// ========================================

export const getMatches = async (req, res, next) => {
  try {
    const matches = await getAllMatches();

    return res.status(200).json({
      matches,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// GET SINGLE MATCH DETAILS
// GET /api/matches/:id
// ========================================

export const getMatchDetails = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const match = await getMatchById(id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    const scoreboard = await getLiveScore(id);

    return res.status(200).json({
      match: scoreboard,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// GET BALL BY BALL HISTORY
// GET /api/matches/:id/balls?since=5
// ========================================

export const getMatchBalls = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const { since = "0" } = req.query;

    // Validate sequence number

    if (
      typeof since !== "string" ||
      !/^\d+$/.test(since)
    ) {
      return res.status(400).json({
        message: "Invalid sequence number",
      });
    }

    const sequenceNumber = Number(since);

    if (
      !Number.isSafeInteger(sequenceNumber) ||
      sequenceNumber < 0 ||
      sequenceNumber > 2147483647
    ) {
      return res.status(400).json({
        message: "Invalid sequence number",
      });
    }

    // Check whether match exists

    const match = await getMatchById(id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    // Retrieve all missed deliveries

    const balls = await getBallsSince(
      id,
      sequenceNumber
    );

    return res.status(200).json({
      balls,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// ADMIN MANUAL BALL SIMULATION
// POST /api/matches/:id/simulate
// ========================================

export const simulateDelivery = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    // Only allow the demo match

    if (id !== MATCH_ID) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    // Verify match existence

    const match = await getMatchById(id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    // Generate a new delivery immediately

    const ball = await manualSimulation();

    return res.status(200).json({
      message: "Delivery simulated successfully",
      ball,
    });

  } catch (error) {
    next(error);
  }
};