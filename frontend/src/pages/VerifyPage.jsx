import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiFetch } from "../api.js";

// Landing screen for the link in the verification email:
// /verify?token=... — it calls the backend and shows the result.
// The backend treats an already-used token as success (idempotent), so
// duplicate requests (StrictMode, scanners, refresh) never show a false error.
export default function VerifyPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState("loading"); // loading | success | error
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("This verification link is invalid.");
      return;
    }
    apiFetch(`/auth/verify?token=${encodeURIComponent(token)}`)
      .then((res) => {
        if (res.ok) {
          setStatus("success");
          setMessage(res.data?.message || "Your email has been verified.");
        } else {
          setStatus("error");
          setMessage(res.data?.error || "Verification failed.");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Network error. Please try again.");
      });
  }, [token]);

  return (
    <div className="card">
      <h2>Email verification</h2>

      {status === "loading" && <p className="muted">Verifying…</p>}

      {status === "success" && (
        <>
          <div className="message success">{message}</div>
          <p className="link-row">
            <Link to="/login">Go to sign in</Link>
          </p>
        </>
      )}

      {status === "error" && (
        <>
          <div className="message error">{message}</div>
          <p className="link-row">
            The link may have expired or already been used.{" "}
            <Link to="/resend">Request a new verification email</Link>
          </p>
        </>
      )}
    </div>
  );
}
