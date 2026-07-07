import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../api.js";
import { useFeedback } from "../hooks/useFeedback.js";
import MessageBanner from "../components/MessageBanner.jsx";

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [notVerified, setNotVerified] = useState(false);
  const { feedback, showError, showSuccess, clear } = useFeedback();

  // Field changes start a new action: clear any message and the
  // "not verified" block.
  function handleFieldChange(setValue) {
    return (event) => {
      clear();
      setNotVerified(false);
      setValue(event.target.value);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    clear();
    setNotVerified(false);
    setLoading(true);
    try {
      const res = await apiFetch("/auth/login", {
        method: "POST",
        body: { email, password },
      });

      if (res.ok) {
        navigate("/board");
        return;
      }
      if (res.status === 403 && res.data?.code === "email_not_verified") {
        setNotVerified(true);
        return;
      }
      showError(res.data?.error || "Sign in failed. Please try again.");
    } catch {
      showError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    clear();
    try {
      const res = await apiFetch("/auth/resend-verification", {
        method: "POST",
        body: { email },
      });
      showSuccess(
        res.data?.message || "If the account exists, a new email has been sent."
      );
    } catch {
      showError("Network error. Please try again.");
    }
  }

  return (
    <div className="card">
      <h2>Sign in</h2>

      <MessageBanner feedback={feedback} />

      {notVerified && (
        <div className="message error">
          Please verify your email address before signing in.
          <div style={{ marginTop: 8 }}>
            <button type="button" className="secondary" onClick={handleResend}>
              Resend verification email
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={handleFieldChange(setEmail)}
            required
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={handleFieldChange(setPassword)}
            required
          />
        </label>
        <button type="submit" disabled={loading}>
          {loading ? "Please wait…" : "Sign in"}
        </button>
      </form>

      <p className="link-row">
        No account yet? <Link to="/register">Sign up</Link>
      </p>
    </div>
  );
}
