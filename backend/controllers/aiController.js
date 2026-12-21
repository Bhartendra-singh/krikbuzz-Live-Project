import {
  askMatch,
} from "../services/aiService.js";

// ========================================
// M6 - ASK THE MATCH
// POST /api/matches/:id/ask
// ========================================

export const askMatchQuestion = async (
  req,
  res,
  next
) => {
  try {
    const { id } = req.params;

    const { question } = req.body ?? {};

    // Validate question

    if (
      typeof question !== "string" ||
      !question.trim()
    ) {
      return res.status(400).json({
        message: "Question is required",
      });
    }

    // Normalize question

    const cleanedQuestion = question.trim();

    // Validate question length

    if (cleanedQuestion.length > 300) {
      return res.status(400).json({
        message:
          "Question cannot exceed 300 characters",
      });
    }

    // Get answer from AI service

    const result = await askMatch(
      id,
      cleanedQuestion
    );

    // Return response according to
    // company API contract

    return res.status(200).json({
      answer: result.answer,
    });

  } catch (error) {
    next(error);
  }
};