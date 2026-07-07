import { useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api.js";
import { useFeedback } from "../hooks/useFeedback.js";
import MessageBanner from "../components/MessageBanner.jsx";

export default function RegisterPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { feedback, showError, showSuccess, clear, bindInput } = useFeedback();

  async function handleSubmit(event) {
    event.preventDefault();
    clear();
    setLoading(true);
    try {
      const res = await apiFetch("/auth/register", {
        method: "POST",
        body: { email, password },
      });
      if (res.ok) {
        showSuccess(res.data?.message || "Please check your inbox.");
      } else {
        showError(res.data?.error || "Registration failed. Please try again.");
      }
    } catch {
      showError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h2>Create an account</h2>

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
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={bindInput(setPassword)}
            required
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? "Please wait…" : "Sign up"}
        </button>
      </form>

      <p className="link-row">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </div>
  );
}
