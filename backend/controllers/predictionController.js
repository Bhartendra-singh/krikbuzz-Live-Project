import {
  createPrediction,
  getLeaderboard,
  getUserPredictions,
  getPredictionWindow,
} from "../services/predictionService.js";

// ========================================
// M4 - SUBMIT PREDICTION
// POST /api/matches/:id/predictions
// ========================================

export const submitPrediction = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const userId = req.user.id;

    const {
      innings,
      over,
      bucket,
      round,
    } = req.body ?? {};

    // Validate required fields

    if (
      innings === undefined ||
      over === undefined ||
      bucket === undefined
    ) {
      return res.status(400).json({
        message:
          "Innings, over and bucket are required",
      });
    }

    // Validate innings and over

    if (
      !Number.isInteger(innings) ||
      !Number.isInteger(over)
    ) {
      return res.status(400).json({
        message:
          "Innings and over must be integers",
      });
    }

    // Validate optional round

    if (
      round !== undefined &&
      (!Number.isInteger(round) || round < 1)
    ) {
      return res.status(400).json({
        message: "Invalid round number",
      });
    }

    // Create prediction

    const prediction = await createPrediction({
      userId,
      matchId: id,
      innings,
      over,
      bucket,
      round,
    });

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// M4 - GET LIVE LEADERBOARD
// GET /api/matches/:id/leaderboard
// ========================================

export const fetchLeaderboard = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const leaderboard = await getLeaderboard(id);

    return res.status(200).json({
      leaderboard,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// GET LOGGED-IN USER PREDICTIONS
// GET /api/matches/:id/predictions/me
// ========================================

export const fetchUserPredictions = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const userId = req.user.id;

    const predictions = await getUserPredictions(
      userId,
      id
    );

    return res.status(200).json({
      predictions,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// GET AVAILABLE PREDICTION WINDOW
// GET /api/matches/:id/prediction-window
// ========================================

export const fetchPredictionWindow = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const predictionWindow =
      await getPredictionWindow(id);

    return res.status(200).json({
      predictionWindow,
    });

  } catch (error) {
    next(error);
  }
};