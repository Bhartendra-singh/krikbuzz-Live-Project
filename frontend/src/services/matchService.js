import api from "./api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Get all available matches
export const getMatches = async () => {
  const response = await api.get("/matches");

  return response.data.matches;
};

// Get live scoreboard of a match
export const getMatchDetails = async (
  matchId = DEFAULT_MATCH_ID
) => {
  const response = await api.get(`/matches/${matchId}`);

  return response.data.match;
};

// Get deliveries after the given sequence number
export const getMatchBalls = async (
  matchId = DEFAULT_MATCH_ID,
  since = 0
) => {
  const response = await api.get(
    `/matches/${matchId}/balls`,
    {
      params: { since },
    }
  );

  return response.data.balls;
};

// Generate a new delivery (Admin only)
export const simulateDelivery = async (
  matchId = DEFAULT_MATCH_ID
) => {
  const response = await api.post(
    `/matches/${matchId}/simulate`
  );

  return response.data;
};