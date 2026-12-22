import {
  getVapidPublicKey,
  subscribeUser,
  unsubscribeUser,
} from "../services/pushService.js";

// ========================================
// GET VAPID PUBLIC KEY
// GET /api/push/public-key
// ========================================

export const fetchPublicKey = (
  req,
  res,
  next
) => {
  try {
    const publicKey = getVapidPublicKey();

    return res.status(200).json({
      publicKey,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// SUBSCRIBE TO PUSH NOTIFICATIONS
// POST /api/push/subscribe
// ========================================

export const subscribeToNotifications = async (
  req,
  res,
  next
) => {
  try {
    const userId = req.user.id;

    const { subscription } = req.body ?? {};

    // Validate subscription object

    if (
      !subscription ||
      typeof subscription !== "object" ||
      Array.isArray(subscription)
    ) {
      return res.status(400).json({
        message: "Valid subscription is required",
      });
    }

    // Validate subscription endpoint

    if (
      typeof subscription.endpoint !== "string" ||
      !subscription.endpoint.trim()
    ) {
      return res.status(400).json({
        message: "Subscription endpoint is required",
      });
    }

    // Validate subscription keys

    if (
      !subscription.keys ||
      !subscription.keys.p256dh ||
      !subscription.keys.auth
    ) {
      return res.status(400).json({
        message: "Subscription keys are required",
      });
    }

    // Save subscription in PostgreSQL

    const result = await subscribeUser(
      userId,
      subscription
    );

    return res.status(200).json({
      message:
        "Push notifications enabled successfully",

      subscription: result,
    });

  } catch (error) {
    next(error);
  }
};

// ========================================
// UNSUBSCRIBE FROM PUSH NOTIFICATIONS
// POST /api/push/unsubscribe
// ========================================

export const unsubscribeFromNotifications = async (
  req,
  res,
  next
) => {
  try {
    const userId = req.user.id;

    const { endpoint } = req.body ?? {};

    // Validate endpoint

    if (
      typeof endpoint !== "string" ||
      !endpoint.trim()
    ) {
      return res.status(400).json({
        message: "Subscription endpoint is required",
      });
    }

    // Remove subscription from database

    const result = await unsubscribeUser(
      userId,
      endpoint
    );

    return res.status(200).json({
      message:
        "Push notifications disabled successfully",

      subscribed: result.subscribed,
    });

  } catch (error) {
    next(error);
  }
};