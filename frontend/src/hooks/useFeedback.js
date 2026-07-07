import { useCallback, useState } from "react";

// Shared success/error message state for forms.
//
// Prevents stale messages: an old message is cleared as soon as a new action
// starts. Apply the same two rules on every form:
//   1. call clear() at the start of each action handler (submit, rename, ...)
//   2. use bindInput(setter) on inputs so typing clears any stale message
//
// feedback is either null or { type: "success" | "error", text }.
export function useFeedback() {
  const [feedback, setFeedback] = useState(null);

  const clear = useCallback(() => setFeedback(null), []);
  const showError = useCallback((text) => setFeedback({ type: "error", text }), []);
  const showSuccess = useCallback(
    (text) => setFeedback({ type: "success", text }),
    []
  );

  // Wraps a state setter: clears feedback first, then updates the value.
  const bindInput = useCallback(
    (setValue) => (event) => {
      setFeedback(null);
      setValue(event.target.value);
    },
    []
  );

  return { feedback, showError, showSuccess, clear, bindInput };
}
