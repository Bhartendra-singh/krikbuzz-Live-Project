import api from "./api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Send a message to the match chat
export const sendChatMessage = async (
  text,
  matchId = DEFAULT_MATCH_ID
) => {
  const response = await api.post(
    `/matches/${matchId}/chat`,
    {
      text: text.trim(),
    }
  );

  return response.data.message;
};

// Get previous chat messages
export const getChatHistory = async (
  matchId = DEFAULT_MATCH_ID,
  limit = 50
) => {
  const response = await api.get(
    `/matches/${matchId}/chat`,
    {
      params: { limit },
      skipAuth: true,
    }
  );

  return response.data.messages;
};