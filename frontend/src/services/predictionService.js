import api from "./api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Submit user's prediction for an upcoming over
export const submitPrediction = async (
  prediction,
  matchId = DEFAULT_MATCH_ID
) => {
  const { innings, over, bucket, round } = prediction;

  const response = await api.post(
    `/matches/${matchId}/predictions`,
    {
      innings,
      over,
      bucket,
      round,
    }
  );

  return response.data;
};

// Get current leaderboard
export const getLeaderboard = async (
  matchId = DEFAULT_MATCH_ID
) => {
  const response = await api.get(
    `/matches/${matchId}/leaderboard`
  );

  return response.data.leaderboard;
};

// Get logged-in user's prediction history
export const getUserPredictions = async (
  matchId = DEFAULT_MATCH_ID
) => {
  const response = await api.get(
    `/matches/${matchId}/predictions/me`
  );

  return response.data.predictions;
};

// Check which over is available for prediction
export const getPredictionWindow = async (
  matchId = DEFAULT_MATCH_ID
) => {
  const response = await api.get(
    `/matches/${matchId}/prediction-window`
  );

  return response.data.predictionWindow;
};