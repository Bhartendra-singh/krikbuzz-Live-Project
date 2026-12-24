import {
  DEFAULT_MATCH_ID,
  STORAGE_KEYS,
} from "@/constants/config";

// Create a separate storage key for each match
function getStorageKey(matchId) {
  return `${STORAGE_KEYS.LAST_SCORECARD}-${matchId}`;
}

// Check whether the scoreboard data is valid
function isValidScorecard(match) {
  return (
    match &&
    typeof match.id === "string" &&
    typeof match.teamA === "string" &&
    typeof match.teamB === "string" &&
    Number.isInteger(match.runs) &&
    match.runs >= 0 &&
    Number.isInteger(match.wickets) &&
    match.wickets >= 0 &&
    match.wickets <= 10 &&
    Number.isSafeInteger(match.seq) &&
    match.seq >= 0 &&
    Number.isInteger(match.legalBalls) &&
    match.legalBalls >= 0 &&
    typeof match.overs === "string" &&
    Array.isArray(match.batsmen) &&
    Array.isArray(match.currentOver)
  );
}

// Save the latest scoreboard
export function saveScorecard(match) {
  if (!isValidScorecard(match)) {
    return false;
  }

  try {
    const key = getStorageKey(match.id);

    const previous = getSavedScorecard(match.id);

    // Prevent older scores from replacing newer scores
    if (previous && previous.match.seq > match.seq) {
      return false;
    }

    const data = {
      match,
      savedAt: Date.now(),
    };

    localStorage.setItem(key, JSON.stringify(data));

    return true;
  } catch (error) {
    console.warn(
      "Unable to save offline scorecard:",
      error.message
    );

    return false;
  }
}

// Get the last saved scoreboard
export function getSavedScorecard(
  matchId = DEFAULT_MATCH_ID
) {
  try {
    const key = getStorageKey(matchId);

    const savedData = localStorage.getItem(key);

    if (!savedData) {
      return null;
    }

    const data = JSON.parse(savedData);

    // Ignore invalid or corrupted data
    if (
      !isValidScorecard(data?.match) ||
      data.match.id !== matchId ||
      !Number.isFinite(data.savedAt) ||
      data.savedAt <= 0
    ) {
      localStorage.removeItem(key);

      return null;
    }

    return data;
  } catch (error) {
    console.warn(
      "Unable to read offline scorecard:",
      error.message
    );

    return null;
  }
}

// Remove saved match data
export function clearSavedScorecard(
  matchId = DEFAULT_MATCH_ID
) {
  try {
    const key = getStorageKey(matchId);

    localStorage.removeItem(key);

    return true;
  } catch (error) {
    console.warn(
      "Unable to remove offline scorecard:",
      error.message
    );

    return false;
  }
}

// Format the last updated time
export function getLastUpdatedText(timestamp) {
  if (!Number.isFinite(timestamp)) {
    return "Unknown";
  }

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - timestamp) / 1000)
  );

  if (seconds < 5) {
    return "Just now";
  }

  if (seconds < 60) {
    return `${seconds} seconds ago`;
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  }

  return new Date(timestamp).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Check browser network status
export function isOnline() {
  return navigator.onLine;
}