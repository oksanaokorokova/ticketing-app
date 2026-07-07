import { useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api.js";
import { useFeedback } from "../hooks/useFeedback.js";
import MessageBanner from "../components/MessageBanner.jsx";

export default function ResendVerificationPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const { feedback, showError, showSuccess, clear, bindInput } = useFeedback();

  async function handleSubmit(event) {
    event.preventDefault();
    clear();
    setLoading(true);
    try {
      const res = await apiFetch("/auth/resend-verification", {
        method: "POST",
        body: { email },
      });
      // Neutral response either way.
      showSuccess(
        res.data?.message || "If the account exists, a new email has been sent."
      );
    } catch {
      showError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h2>Resend verification email</h2>

      <MessageBanner feedback={feedback} />

      <form onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={bindInput(setEmail)}
            required
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? "Please wait…" : "Send email"}
        </button>
      </form>

      <p className="link-row">
        <Link to="/login">Back to sign in</Link>
      </p>
    </div>
  );
}
