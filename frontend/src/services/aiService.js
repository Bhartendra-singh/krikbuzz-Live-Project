import api from "./api";
import { DEFAULT_MATCH_ID } from "@/constants/config";

// Ask a question about the live match
export const askMatchQuestion = async (
  question,
  matchId = DEFAULT_MATCH_ID
) => {
  const cleanedQuestion = question.trim();

  if (!cleanedQuestion) {
    throw new Error("Please enter a question.");
  }

  if (cleanedQuestion.length > 300) {
    throw new Error("Question cannot exceed 300 characters.");
  }

  const response = await api.post(
    `/matches/${matchId}/ask`,
    {
      question: cleanedQuestion,
    }
  );

  return response.data.answer;
};